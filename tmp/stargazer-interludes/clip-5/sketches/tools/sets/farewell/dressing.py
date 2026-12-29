"""Reconcile the original gallery addresses with the movie's extra lights."""

from pathlib import Path
import bpy
from mathutils import Vector

from assemble import group
from coordinates import FILES, local, xyz
from lighting import lamp
from linked import Cast, transform
from measurements import ORIGINAL


def library(name):
    path=FILES/(name+'.blend')
    present=next((s for s in bpy.data.scenes if s.library and Path(s.library.filepath).name==path.name),None)
    if present:return present
    with bpy.data.libraries.load(str(path),link=True) as (src,chosen):
        chosen.scenes=list(src.scenes)
    return chosen.scenes[0]


def address(path,addresses):
    if not path:return path
    root,number,*rest=path.split('.')
    return '.'.join([root,str(addresses.get(int(number),number)),*rest])


def shift(cast,addresses):
    def key(path):return address(path,addresses)
    cast.ids={key(path):body for path,body in cast.ids.items()}
    cast.instances={(key(path),i):obj for (path,i),obj in cast.instances.items()}
    for path,body in cast.ids.items():
        body['stage_id']=path


def include(cast,source,places,section):
    """Link a new subject to the scene. Localise only the moving parents."""
    def active(body):
        path=body.get('stage_id') or (body.parent or {}).get('stage_id')
        return path and int(path.split('.')[1]) in places
    crew=Cast(cast.scene,FILES/(source+'.blend'),accept=active,prefix=section+' · ',setup=False)
    shift(crew,places)
    cast.ids.update(crew.ids)
    cast.instances.update(crew.instances)


def obtain(run,scene):
    key=run.key
    origin=ORIGINAL[key]
    def wanted(body):
        if key!='23':return True
        path=body.get('stage_id','')
        return body.type=='CAMERA' or path=='s.16' or path.startswith('s.16.')
    cast=Cast(scene,FILES/(origin+'.blend'),accept=wanted)
    if key=='19':
        include(cast,'26-afterwards',{14:41},'41 · Visitor')
    if key=='22':
        shift(cast,{11:16,12:17,13:18,14:19,15:20,16:21,17:22,18:23,19:31,20:32,21:33})
        include(cast,'14-first-light',{33:24},'24 · Amber lamps')
    if key=='23':shift(cast,{16:9})
    if key=='25':
        shift(cast,{15:22,16:23,17:24})
        include(cast,'14-first-light',{33:15},'15 · Amber lamps')
    return cast,library(origin)


def fixtures(run,cast):
    rack=group(cast.scene,'91 · Guided light')
    for item in run.extras['lamps']:
        path=item['path']
        if path in cast.ids:continue
        beam=lamp(item,rack,None)
        if not beam:continue
        beam['stage_id']=path
        beam.visible_glossy=False
        beam.visible_transmission=False
        cast.ids[path]=beam
    for path in {'19':['s.43'],'23':['s.10']}.get(run.key,[]):
        target='s.'+str(int(path[2:])+1)
        body=bpy.data.objects.new('Follow the swimmer',None)
        rack.objects.link(body)
        body.empty_display_size=.08
        transform(body,run.curves[target])
        follow=cast.ids[path].constraints.new('DAMPED_TRACK')
        follow.target=body
        follow.track_axis='TRACK_NEGATIVE_Z'


def green_return(cast):
    """Convert the same registered caustic spectra used by the first experiment."""
    # Linear RGB transform from greenAnswer in film-proof-of-life.mjs.
    hue=Vector((.067,.94,.21))
    channels=Vector((.24,.67,.32))
    gold=Vector((.61,.24,.087))
    for path,part in cast.ids.items():
        if not path.startswith('s.32.') or not part.active_material:continue
        graph=part.active_material.node_tree
        glow=next((n for n in graph.nodes if n.label=='Scattered light'),None)
        if not glow:continue
        socket=glow.inputs['Color']
        colour=socket.links[0].from_socket
        centre=graph.nodes.new('ShaderNodeCombineXYZ')
        centre.label='Green answer'
        centre.location=glow.location.x-240,glow.location.y+250
        for i in range(3):
            mix=graph.nodes.new('ShaderNodeVectorMath')
            mix.operation='DOT_PRODUCT'
            mix.location=centre.location.x-240,centre.location.y-170*i
            row=channels*hue[i]
            row.x+=gold[i]
            row[2-i]+=.09
            mix.inputs[1].default_value=row*.39
            graph.links.new(colour,mix.inputs[0])
            graph.links.new(mix.outputs['Value'],centre.inputs[i])
        graph.links.new(centre.outputs[0],socket)

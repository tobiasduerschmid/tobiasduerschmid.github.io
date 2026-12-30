"""The original two wing assemblies and 216 schoolmates in the warm channel."""
import json
import numpy as np
from stagecraft import ASSETS, group, rig
from coordinates import layer, scalar, triangles, positions
from optics import Graph
from gait import fluke, channels, attach, path, arrange


def band(g,value,a,b):
    node=g.node('MapRange','Pigment',interpolation_type='SMOOTHSTEP')
    node.inputs['From Min'].default_value=a
    node.inputs['From Max'].default_value=b
    g.link(value,node.inputs['Value'])
    return node.outputs[0]


def skin(name,bronze,night):
    g=Graph(name+' · Fine scales',(.45,.28,.12),.282,.446)
    p=g.node('TexCoord').outputs['Object']
    _,y,z=g.separate(p)
    along=g.math('MULTIPLY',y,-1.)
    m=g.math
    size=m('SUBTRACT',.112,m('MULTIPLY',.097,band(g,along,-.145,.29)))
    size=m('SUBTRACT',size,m('MULTIPLY',.08,m('SUBTRACT',1.,band(g,along,-.49,-.275))))
    side=m('DIVIDE',z,m('MAXIMUM',.015,size))
    pearl=g.mix((.94,.81,.62),(.11,.37,.43),band(g,side,-.68,.04))
    iridium=g.mix((.012,.085,.16),(.40,.09,.019),bronze)
    golden=g.mix((.057,.40,.50),(.92,.35,.046),bronze)
    pigment=g.mix(pearl,golden,band(g,side,-.15,.35))
    pigment=g.mix(pigment,iridium,band(g,side,.07,.77))
    stripe=m('ADD',.18,m('MULTIPLY',.12,m('SINE',m('SUBTRACT',m('MULTIPLY',along,7.),.64))))
    flank=m('ABSOLUTE',m('SUBTRACT',side,stripe))
    fleck=g.noise(p,235.,3,.598,'Mother of pearl')
    gleam=m('MULTIPLY',m('SUBTRACT',1.,band(g,flank,.029,.089)),band(g,along,-.319,-.242))
    pigment=g.mix(pigment,(1.,.92,.74),gleam)
    g.set('Base Color',g.mix(pigment,fleck,.28,'MULTIPLY','Flecking'))
    g.set('Normal',g.bump(fleck,.00039,.42))
    g.set('Coat Weight',.62)
    g.set('Coat Roughness',.168)
    g.set('Thin Film IOR',1.42)
    g.set('Thin Film Thickness',m('ADD',210.,m('MULTIPLY',fleck,176.)))
    edge=m('POWER',g.node('LayerWeight').outputs['Facing'],2.28)
    if night:
        glow=g.mix((.088,.238,.332),(1.673,.72,.143),band(g,z,.022,.077))
        g.illuminate(glow,m('ADD',.49,m('ADD',m('MULTIPLY',gleam,2.15),m('MULTIPLY',edge,.84))))
    else:
        g.illuminate(pigment,m('ADD',.106,m('MULTIPLY',gleam,.37)))
    return g.finish()


def membrane(name,wing,night,bronze,ribs,rods=False):
    g=Graph(name+' · '+('Opal' if wing else 'Silk')+' · '+str(ribs),(.091,.37,.46),.227,.318)
    m=g.math
    if rods:
        pigment=(.79,.58,.32)
        accent=.13
    else:
        u,w,_=g.separate(g.uv('Projection'))
        flutes=m('COSINE',m('MULTIPLY',u,2.*np.pi*ribs))
        seam=m('POWER',m('MAXIMUM',0.,flutes),8.)
        banding=m('ADD',w,m('MULTIPLY',.094,m('SINE',m('MULTIPLY',5.,u))))
        ocellus=m('ABSOLUTE',m('SUBTRACT',banding,.806))
        fringe=band(g,w,.944,.989)
        if wing:
            pigment=g.mix((.018,.109,.22),(.089,.62,.69),w)
            trim=m('POWER',m('SUBTRACT',1.,u),4.)
            pigment=g.mix(pigment,(.84,.206,.017),m('MULTIPLY',.68,trim))
        else:
            honey=g.mix((.016,.22,.27),(.84,.206,.017),bronze)
            pigment=g.mix((.85,.64,.41),honey,band(g,w,.0,.65))
        pigment=g.mix((.005,.029,.057),pigment,band(g,ocellus,.014,.068))
        accent=m('ADD',m('MULTIPLY',seam,.24),m('MULTIPLY',fringe,.95))
        pigment=g.mix(pigment,(.56,.81,.86),accent,'ADD','Rays')
        g.set('Normal',g.bump(seam,.00041,.29))
        g.thin(.12 if wing else .18)
    g.set('Base Color',pigment)
    g.set('Coat Weight',.46)
    g.illuminate((.142,1.089,1.44) if night else (.32,.39,.32),
                 m('ADD',accent,.217 if night else .054))
    return g.finish()


def solo(scene,take,index,name,creature):
    poses=channels(take,index)
    bronze=poses[0]['bronze']
    night=poses[0]['nocturnal']>0
    shelf=group(scene,'03 · '+name)
    root=rig(shelf,name)
    path(root,poses)
    body=fluke(name+' · Propulsion',poses)
    glide=fluke(name+' · Wing hinges',poses,wing=True)
    plate=fluke(name+' · Gill plates',poses,plate=True)
    fins={'Wing':20,'Tail':23,'Keel':11,'Crest':17,'Pelvic':9}
    materials={'Nacre':skin(name,bronze,night)}
    for stock in creature.values():
        for source in stock.objects:
            key=source.name.split(' ')[0].split('.')[0]
            wing=key=='Wing'
            mesh=source.data
            if wing:
                # The library stores the closed resting key. Give this actor
                # a neutral hinge before applying the animated modifier.
                mesh=mesh.copy()
                mesh.shape_keys.key_blocks['Reef'].value=0.
            obj=rig(shelf,name+' · '+source.name,mesh,root)
            hinge=plate if key in ('Operculum','Gilded') else body
            attach(obj,glide if wing else hinge)
            slot=source.data.materials[0].name
            if key in fins:
                kind=(key,slot)
                if kind not in materials:
                    materials[kind]=membrane(name,wing,night,bronze,fins[key],slot=='Ray')
                slot=kind
            if slot in materials:
                obj.material_slots[0].link='OBJECT'
                obj.material_slots[0].material=materials[slot]
            if night:
                for at,off in changes(poses):
                    obj.hide_render=obj.hide_viewport=off
                    obj.keyframe_insert(data_path='hide_render',frame=at)
                    obj.keyframe_insert(data_path='hide_viewport',frame=at)
    return root


def changes(poses):
    last=None
    for pose in poses:
        if pose['visible']!=last:
            yield pose['f'],not pose['visible']
            last=pose['visible']


def small_body(name,bronze):
    base=ASSETS/'models/lagoon-glider-shoal'
    meta=json.loads(base.with_suffix('.json').read_text())
    raw=base.with_suffix('.bin').read_bytes()
    def read(slot):
        block=np.frombuffer(raw,dtype=slot['type'],count=slot['count']*slot.get('size',1),offset=slot['offset'])
        return block.astype(np.float32)/65535. if slot.get('size')==2 and slot['type']=='uint16' else block
    points,faces,sections,span,uv=[],[],[],[],[]
    count=0
    for part in meta['meshes']:
        attr=part['attributes']
        block=positions(read(attr['position']))
        index=read(part['index']).astype(np.int32).reshape((-1,3))
        points.append(block)
        faces.append(index+count)
        wing=part['name'].startswith('Wing')
        sections.extend([2 if wing else 0 if part['name']=='Mantle' else 1]*len(index))
        span.extend([float(wing)]*len(block))
        uv.append(read(attr['uv']).reshape((-1,2)) if 'uv' in attr else np.zeros((len(block),2)))
        count+=len(block)
    indices=np.vstack(faces)
    mesh=triangles(name,np.vstack(points),indices)
    scalar(mesh,'Pectoral',np.asarray(span))
    layer(mesh,'Projection',np.vstack(uv),indices)
    mesh.materials.append(skin(name,bronze,False))
    mesh.materials.append(membrane(name,False,False,bronze,17))
    mesh.materials.append(membrane(name,True,False,bronze,20))
    mesh.polygons.foreach_set('material_index',np.array(sections,dtype=np.int32))
    return mesh


def school(scene,take,index,name):
    poses=channels(take,index)
    shelf=group(scene,'04 · '+name)
    movement=fluke(name+' · Swimming',poses,school=True)
    mesh=small_body(name,poses[0]['bronze'])
    count=len(poses[0]['matrices'])//16
    for i in range(count):
        obj=rig(shelf,name+' · %03d'%(i+1),mesh)
        arrange(obj,movement,i,poses)

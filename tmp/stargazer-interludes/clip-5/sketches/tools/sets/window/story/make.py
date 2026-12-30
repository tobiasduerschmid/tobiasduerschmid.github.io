"""The filmed memories at the window. All frames are absolute, at 24 fps.

Run record.mjs once. Then use blend.sh light with this path and one
of 7, 8, 9, 10, 27, 40, 41, 43 or 68. The four lines at sea share a set.
"""
import argparse
import json
from pathlib import Path
import sys
import bpy
import numpy as np

HERE=Path(__file__).resolve().parent
SETS=HERE.parents[1]
sys.path[:0]=[str(HERE),str(HERE.parent),str(SETS),str(SETS/'lagoon'),str(SETS/'starwater'),str(SETS/'crossing')]
from assemble import Workshop, fresh, save, group
from coordinates import Stage, FILES, CACHE, xyz
from lighting import look, lamp
from optics import Graph
from performance import Performance
from build import focus, reflected_light, room as facing_bay
import pigment
import fins
import materials

LABELS={7:'07 - Last gaps',8:'08 - Three children',9:'09 - Three choices',10:'10 - The signs',
        27:'27-30 - Under the stars',40:'40 - Every evening',41:'41 - One window',
        43:'43 - Twenty years',68:'68 - The last street'}
ROOT=FILES/'window'/'story'


class Take(Stage):
    def __init__(self,n):
        self.number=n
        self.key='window-'+str(n)
        self.folder=CACHE/self.key
        self.info=json.loads((self.folder/'stage.json').read_text())
        self.friends=n in (8,9) and any(p.get('name')=='Light in the crooked lamp'
                                           for p in self.info['items'])
        raw=self.folder/'surfaces.bin'
        self.raw=np.memmap(raw,mode='r',dtype='u1') if raw.stat().st_size else None

    def colour_map(self,name):
        # The texture is data in our own transfer. Never replace the common
        # artist's pattern while assembling one actor or a distant school.
        data=self.read(self.info['organs'][name],dtype='u1').tobytes()
        path=self.folder/('cup-'+name+'.png')
        if not path.exists() or path.read_bytes()!=data: path.write_bytes(data)
        return path


def link(scene,name,members):
    filepath=FILES/name
    with bpy.data.libraries.load(str(filepath),link=True,relative=True) as (source,book):
        missing=set(members).difference(source.collections)
        if missing: raise KeyError('Missing set '+', '.join(sorted(missing)))
        book.collections=members
    for collection in book.collections:
        scene.collection.children.link(collection)
    return book.collections


def nursery(scene):
    """The archive uses three-dimensional moulds at their actual scale.
    Its light-bearing pearls have independent positions in the room.
    """
    group_=group(scene,'07 · The night watch')
    with bpy.data.libraries.load(str(FILES/'window/08.blend'),link=True,relative=True) as (_,book):
        book.collections=['07 • Nursery']
    room=book.collections[0]
    scene.collection.children.link(room)
    bpy.context.view_layer.update()
    for part in room.objects:
        path=part.get('stage_id','')
        if part.type=='LIGHT' or (path.startswith('s.10.26.0.') and not path.startswith('s.10.26.0.5')):
            ob=part.copy()
            ob.parent=None
            ob.matrix_world=part.matrix_world
            group_.objects.link(ob)
    scene.collection.children.unlink(room)
    maker=Workshop(Take(0),scene)
    maker.add_set(label='07 · Moulds of the archive')


def house(scene,n):
    """Independent performances share the same editable physical house."""
    structure=['08 • The old window']
    if n!=68:
        link(scene,'window/08.blend',structure+['06 • Orrery','09 • The chart'])
        nursery(scene)
    else:
        with bpy.data.libraries.load(str(FILES/'window/08.blend'),link=True,relative=True) as (_,book):
            book.collections=structure
        quiet=group(scene,'08 · The darkened house')
        metal=Graph('Old manganese',(.019,.047,.054),.591,.53)
        spec=metal.noise(metal.node('TexCoord').outputs['Object'],38.,5,.63)
        metal.set('Normal',metal.bump(spec,.0072,.57))
        mat=metal.finish()
        room=book.collections[0]
        scene.collection.children.link(room)
        bpy.context.view_layer.update()
        for other in room.objects:
            if other.type!='MESH':continue
            ob=other.copy()
            ob.parent=None
            ob.matrix_world=other.matrix_world
            quiet.objects.link(ob)
            for slot in ob.material_slots:
                slot.link='OBJECT'
                slot.material=mat
        scene.collection.children.unlink(room)
    base=Stage('08')
    if n!=68:
        fixtures=group(scene,'90 · The observatory lights')
        for item in base.info['items']:
            path=item['path']
            if path not in ['s.2','s.12','s.13','s.14','s.16']: continue
            light=lamp(item,fixtures,None)
            if not light: continue
            focus(light,path)
            light.visible_glossy=False
            light.visible_transmission=False
            if n==40:light.data.energy*=.21
    look(scene,base if n!=68 else Take(68))


def reflected_panes(scene,n):
    # These narrow physical softboxes are the long reflections of two
    # windows behind the camera. At night only the explorer's probe remains.
    shelf=group(scene,'91 · Light from the upper windows')
    target=xyz(facing_bay((-.3,-1.38,7.27)))
    def panel(name,at,power,rgb,width,height):
        data=bpy.data.lights.new(name,'AREA')
        data.shape='RECTANGLE'
        data.size=width
        data.size_y=height
        data.energy=power
        data.color=rgb
        panel=bpy.data.objects.new(name,data)
        panel.location=xyz(facing_bay(at))
        panel.rotation_euler=(target-panel.location).to_track_quat('-Z','Y').to_euler()
        shelf.objects.link(panel)
    if n==68:
        panel('Bounce off the probe',(.52,-.27,10.27),11,(.54,.72,1.),2.1,1.4)
    else:
        scale=1. if n==10 else .44
        panel('Mother of pearl',(-.94,-.6,9.06),39*scale,(1.,.83,.64),1.29,.39)
        panel('The cool pane',(.59,-1.59,9.66),11*scale,(.37,.78,1.),.62,1.83)


def dusk(scene,n):
    """Linked reef collections keep spires, gardens and stone in register."""
    if n==41:
        parts=['66 · City · 04 · Architecture']
        back=[.002,.012,.06]
    else:
        parts=['44 · City · 04 · Architecture','44 · City · 01 · Builders','44 | Supper',
               '44 | Seven years','44 | Eleven years','44 & 66 | Nothing was moved','44 & 66 | Beds']
        back=[.003,.007,.042]
    streets=link(scene,'garden/With-City.blend',parts)
    if n==43:
        from twilight import late_houses, surface
        late_houses(scene,streets[0])
        surface(scene)
    stage=Take(n)
    stage.info['back']=back
    look(scene,stage)


class Players(Workshop):
    def add(self,i,item):
        if item.get('name')=='lamps' or item['type']=='HemisphereLight':return
        if item.get('name')=='Seven years of silt':return self.silt(i,item)
        # Pre-conversation captures used an unlabelled one-piece fish.
        if self.stage.number==8 and not self.stage.friends:
            label={'s.1':'Crooked lamp','s.4':'Gold fish','s.1.16':'First lamp'}.get(item['path'])
            if label:item=dict(item,name=label)
        super().add(i,item)
        obj=self.objects.get(i)
        if not obj:return
        path=item['path']
        if obj.type=='LIGHT':
            obj.visible_glossy=self.stage.number in (10,40,41,68)
            obj.visible_transmission=False
            if self.stage.number==8 or self.stage.friends:
                point='s.59.1.17' if item.get('name')=='Light in the crooked lamp' else 's.59'+path[1:]
                focus(obj,point)
            else:
                scale={10:.46,27:.51,40:.49,41:1.07,68:.71}.get(self.stage.number,.46)
                obj.data.energy*=scale
                obj['watts per unit']*=scale
        if item.get('material') is not None:
            info=self.data['materials'][item['material']]
            if info['kind']=='glass': obj.visible_shadow=False

    def silt(self,i,item):
        """The local grit need not occupy a thousand outliner entries."""
        from coordinates import triangles,positions,local
        desc=self.data['meshes'][item['mesh']]
        vertices=self.stage.read(desc['position'],3)
        homog=np.column_stack([vertices,np.ones(len(vertices))])
        transforms=self.stage.read(item['instances'],16).reshape((-1,4,4))
        grit=(homog @ transforms)[:,:,:3].reshape((-1,3))
        index=np.arange(len(vertices)) if 'index' not in desc else self.stage.read(desc['index'],1,'<u4').ravel()
        faces=(index+np.arange(len(transforms))[:,None]*len(vertices)).reshape((-1,3))
        mesh=triangles('Silt',positions(grit),faces)
        mesh.materials.append(self.finish(item,self.data['materials'][item['material']]))
        obj=bpy.data.objects.new('Seven years of settling',mesh)
        obj.parent=self.objects.get(item['parent'])
        obj.matrix_basis=local(item['matrix'])
        self.container('03 · Silt').objects.link(obj)
        self.objects[i]=obj

    def geometry(self,item,info,name):
        if item.get('name')=='Gold fish mantle' or (
                self.stage.number==8 and item['path']=='s.4' and 'mesh' in item):
            mesh=fins.body(self.stage,'Gold fish',23,self.data['meshes'][item['mesh']])
            mesh.materials.append(fins.scales(23))
            return mesh
        return super().geometry(item,info,name)

    def finish(self,item,info):
        key=item['material']
        if key not in self.coats:
            if info['kind']=='organ':
                title=self.data['items'][item['parent']]['name']
                n=int(title.split(' · ')[1])
                mat=pigment.wing(self.stage,info,n)
            elif item.get('name')=='First lamp':mat=materials.lamp_seed(info)
            elif info['kind']=='glass':mat=materials.clear()
            elif item.get('name') in ('Fresh cuts','Weathered grooves'):
                mat=pigment.score(self.stage.number==68)
            elif info['kind']=='nacre' and max(info.get('light',[0]))>.021:
                mat=materials.lamp_seed(info)
            else:
                return super().finish(item,info)
            self.coats[key]=mat
        return self.coats[key]

    def build(self):
        for i,item in enumerate(self.data['items']):self.add(i,item)
        action=Performance(self.stage)
        action.animate(self)
        if self.stage.number==8 or self.stage.friends:self.childs_light(action)
        return action

    def childs_light(self,motion):
        if self.stage.friends:
            objects={item.get('name'):i for i,item in enumerate(self.data['items'])}
            lamp=self.objects[objects['Crooked lamp']]
            source=self.data['items'][objects['Light in the crooked lamp']]['path']
        else:
            lamp=self.objects[4]
            source='s.1.17'
        room=self.container('90 · Lamps')
        reflected_light(lamp,room)
        glints=[child for child in lamp.children if child.type=='LIGHT' and 'watts per unit' not in child]
        seed=next(child for child in lamp.children if child.name.startswith('First lamp'))
        shader=next(n for n in seed.data.materials[0].node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        strength=shader.inputs['Emission Strength']
        light=next(d for d in motion.track['parts'] if d['path']==source)
        for event in light['keys']:
            k=event['power']
            strength.default_value=k*7.76
            strength.keyframe_insert(data_path='default_value',frame=event['f'])
            for glint in glints:
                glint.data.energy=k*(11. if glint.name.startswith('Light') else 4.8)
                glint.data.keyframe_insert(data_path='energy',frame=event['f'])


def build(n):
    stage=Take(n)
    if n==27:
        import sea
        from swell import billow
        scene=sea.build()
        scene.name=LABELS[n]
        action=Players(stage,scene).build()
        billow(scene,action)
    else:
        scene=fresh()
        scene.name=LABELS[n]
        if n in (8,9,10,40,68):house(scene,n)
        elif n in (41,43):dusk(scene,n)
        else:look(scene,stage)
        action=Players(stage,scene).build()
        if n in (10,40,68):reflected_panes(scene,n)
        if n in (7,43):
            from shell import observatory
            observatory(scene,action,n==7)
    scene['study']=stage.key
    scene['format']='Stargazer · absolute frames · 24 fps'
    scene.cycles.texture_limit_render='2048'
    scene.cycles.use_light_tree=False
    scene.render.use_simplify=True
    scene.cycles.diffuse_bounces=2
    exposure={7:.5,8:.10,9:.24,10:.08,27:.63,40:.115,41:.57,43:.41,68:.16}
    scene.view_settings.exposure=.10 if stage.friends else exposure[n]
    for material in bpy.data.materials:
        if material.library is None:material.cycles.emission_sampling='NONE'
    bpy.context.view_layer.update()
    print('Objects',len(scene.objects),'frames',scene.frame_start,scene.frame_end,flush=True)
    save(ROOT/(LABELS[n]+'.blend'))


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('number',type=int,choices=sorted(LABELS))
    build(parser.parse_args().number)

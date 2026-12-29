"""The glass hall of the Listeners' ship and its moving school."""

from pathlib import Path
import sys
import bpy
import numpy as np
from mathutils import Matrix

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
from assemble import Workshop, fresh, group
from constellations import to_points
from coordinates import Stage, local, matrix, UP, paint, scalar, positions, triangles
from optics import Graph
from choreography import CROSSING, frame_of, motion, move, move_camera, save_crossing, sky


def bronze():
    g=Graph('Deep-sea bronze',(.46,.23,.09),.291,.86)
    alloy=g.attribute('Alloy')
    coord=g.node('TexCoord').outputs['Object']
    grit=g.noise(coord,12,5,.58)
    g.set('Base Color',g.mix(alloy,(.086,.051,.029),g.math('MULTIPLY',grit,.31)))
    g.illuminate(alloy,.038)
    g.set('Normal',g.bump(grit,.002,.19))
    g.set('Coat Weight',.32)
    return g.finish()


def glazing(name,lens=False):
    g=Graph(name,(.73,.85,.97),.079,.07)
    g.set('Transmission Weight',.89)
    g.set('Coat Weight',.19)
    g.set('IOR',1.38)
    if lens:g.illuminate((1.,.53,.21),.74)
    g.thin(.54 if lens else .95,(1.,.97,.94))
    return g.finish()


def water(scene):
    """An optically thin volume inside the ship, clear of the front pane."""
    g=Graph('A column of seawater')
    g.tree.links.remove(g.end.inputs['Surface'].links[0])
    medium=g.node('VolumePrincipled','Scattering in blue water')
    g.link(.0046,medium.inputs['Density'])
    g.link(.43,medium.inputs['Anisotropy'])
    g.link((.086,.362,.81),medium.inputs['Color'])
    g.link(medium.outputs[0],g.end.inputs['Volume'])
    bpy.ops.mesh.primitive_cylinder_add(vertices=64,radius=10.13,depth=69.,location=(0.,0.,34.62))
    column=bpy.context.object
    column.name='Sea inside the hull'
    column.data.materials.append(g.finish())
    column.display_type='WIRE'
    column.visible_shadow=False
    column.select_set(False)


def motes(stage,collection):
    """Materialise the same cylindrical cloud used by the vertex shader."""
    item=next((o for o in stage.info['items'] if o['path']=='s.7.0'),None)
    if not item:return
    desc=stage.info['meshes'][item['mesh']]
    radius,height,theta=stage.read(desc['position'],3).T
    points=positions(np.column_stack([radius*np.cos(theta),height,radius*np.sin(theta)]))
    scatter=triangles('Flecks in the water',points,None)
    strength=np.random.default_rng(11).random(len(points))
    scalar(scatter,'Radius',.0005+.0027*strength**3)
    paint(scatter,'Light on skin',np.column_stack((.19+.45*strength,.28+.31*strength,.46+.21*strength)))
    obj=bpy.data.objects.new(scatter.name,scatter)
    collection.objects.link(obj)
    g=Graph('Flecks lit by the window')
    g.radiance(g.attribute('Light on skin'),.64)
    to_points(obj,g.finish())
    obj.visible_shadow=False
    obj.visible_diffuse=False


def lit_wing(material,young):
    """Amber light transmitted by thin, ribbed parts of the membrane."""
    tree=material.node_tree
    out=next(n for n in tree.nodes if n.type=='OUTPUT_MATERIAL')
    skin=out.inputs['Surface'].links[0].from_socket
    def node(kind,x,y):
        unit=tree.nodes.new('ShaderNode'+kind)
        unit.location=x,y
        return unit
    links=tree.links
    bed=node('Attribute',-1520,-1220)
    bed.attribute_name='Mantle'
    mask=node('SeparateXYZ',-1280,-1220)
    links.new(bed.outputs['Color'],mask.inputs[0])
    mapping=node('UVMap',-1520,-920)
    mapping.uv_map='Lamellae'
    strip=node('SeparateXYZ',-1280,-920)
    links.new(mapping.outputs['UV'],strip.inputs[0])
    ramp=node('ValToRGB',-1020,-925)
    palette=ramp.color_ramp.elements
    palette[0].color=(.068,.002,.003,1.)
    palette[1].color=(1.,.676,.147,1.)
    for d,rgb in [(.19,(.555,.014,.005)),(.42,(.92,.129,.027)),(.72,(1.,.464,.104))]:
        palette.new(d).color=(*rgb,1.)
    links.new(strip.outputs['X'],ramp.inputs[0])
    grain=next(n for n in tree.nodes if n.type=='TEX_IMAGE' and n.image and
               n.image.name.startswith('pair-wing-master'))
    ripple=node('Math',-987,-1265)
    ripple.operation='MULTIPLY_ADD'
    links.new(grain.outputs['Color'],ripple.inputs[0])
    ripple.inputs[1].default_value=1.28
    ripple.inputs[2].default_value=.22
    weight=node('Math',-748,-1265)
    weight.operation='MULTIPLY'
    links.new(mask.outputs['X'],weight.inputs[0])
    links.new(ripple.outputs[0],weight.inputs[1])
    daylight=node('Math',-511,-1265)
    daylight.operation='MULTIPLY'
    links.new(weight.outputs[0],daylight.inputs[0])
    daylight.inputs[1].default_value=1.2 if young else .92
    glow=node('Emission',-327,-987)
    links.new(ramp.outputs[0],glow.inputs[0])
    links.new(daylight.outputs[0],glow.inputs[1])
    add=node('AddShader',132,-110)
    links.new(skin,add.inputs[0])
    links.new(glow.outputs[0],add.inputs[1])
    out.location=(378,0)
    links.new(add.outputs[0],out.inputs['Surface'])
    return daylight.inputs[1]


class Ship(Workshop):
    def __init__(self,*args):
        super().__init__(*args)
        self.fans={}
    def geometry(self,item,info,name):
        key=item['mesh'],item['material']
        fresh=key not in self.meshes
        proto=super().geometry(item,info,name)
        desc=self.data['meshes'][item['mesh']]
        if fresh and proto and item['path'].startswith('s.1.') and 'tint' in desc:
            paint(proto,'Alloy',self.stage.read(desc['tint'],3))
        return proto

    def finish(self,item,info):
        path=item['path']
        if info['kind']=='organ':
            key=tuple(info.get('tint',[]))
            if key not in self.fans:
                mat=super().finish(item,info)
                gain=lit_wing(mat,info.get('young'))
                self.fans[key]=mat,gain,gain.default_value
            return self.fans[key][0]
        if path.startswith('s.1.'):
            key=item['material']
            if key not in self.coats:
                optics={'s.1.3.0':'Lenses','s.1.3.1':'Rose window','s.1.3.2':'Pressure glass'}
                if path in optics:
                    self.coats[key]=glazing(optics[path],path.endswith('.0'))
                else:self.coats[key]=bronze()
            return self.coats[key]
        return super().finish(item,info)

    def container(self,label):
        return super().container(getattr(self,'department',None) or label)

    def add(self,index,item):
        root=item['path'].split('.')[1:2]
        self.department={'1':'02 · Glass and bronze','2':'03 · The whirl',
                         '3':'01 · The two who stay','7':'04 · Moving water'}.get(root[0] if root else '')
        try:super().add(index,item)
        finally:self.department=None

    def animate(self,track):
        objects={item['path']:self.objects[i] for i,item in enumerate(self.data['items']) if i in self.objects}
        members=[objects['s.2.'+str(i)] for i in range(len(track['poses'][0]['crew']))]
        # The captured body matrices include the vertical drift of the whole school.
        objects['s.2'].matrix_world=Matrix.Identity(4)
        lamps=[ob for ob in objects.values() if ob.type=='LIGHT']
        for state in track['poses']:
            frame=state['at']
            for body,pose in zip(members,state['crew'],strict=True):
                move(body,frame,local(pose),scale=True)
            sun=state['light'][0]/track['poses'][0]['light'][0]
            for _,gain,base in self.fans.values():
                gain.default_value=base*(.077+.923*sun)
                gain.keyframe_insert('default_value',frame=frame)
            for lamp,level in zip(lamps,state['light'],strict=True):
                lamp.data.energy=level*lamp['watts per unit']
                lamp.data.keyframe_insert('energy',frame=frame)
        self.scene.camera.data.clip_end=800000
        move_camera(self.scene.camera,track)
        other=next(o for o in self.scene.objects if o.type=='CAMERA' and o!=self.scene.camera)
        _,world,fov,focus,_=track['lenses'][-3]
        other.name='B · The joined hands'
        other.matrix_world=UP @ matrix(world)
        other.data.clip_end=800000
        other.data.lens=36.*9./32./np.tan(np.radians(fov)/2)
        other.data.dof.focus_distance=focus


def eclipse(scene,track):
    # The linked shell is shared with the flight. Only the luminosity of the
    # photosphere changes here, so it gets a local material.
    parts=sky(scene)
    origin=parts[9]
    scene.collection.children.unlink(origin)
    native=group(scene,'09 · The eclipses')
    for source in origin.objects:
        if source.type!='MESH' or source.data.name!='Photosphere':
            native.objects.link(source)
            continue
        sun=source.copy()
        native.objects.link(sun)
        star=sun.data.materials[0].copy()
        slot=sun.material_slots[0]
        slot.link='OBJECT'
        slot.material=star
        math=next(n for n in star.node_tree.nodes if n.type=='MATH' and n.operation=='MULTIPLY_ADD')
        day=track['poses'][0]['light'][0]
        for state in track['poses']:
            strength=state['light'][0]/day
            for index,power in ((1,-35.8),(2,42.)):
                math.inputs[index].default_value=power*strength
                math.inputs[index].keyframe_insert('default_value',frame=state['at'])


def build():
    workshop=Ship(Stage('34'),fresh())
    scene=workshop.build()
    scene.name='34 · The whirl'
    track=motion(scene,'34')
    workshop.animate(track)
    eclipse(scene,track)
    water(scene)
    motes(workshop.stage,workshop.container('04 · Moving water'))
    scene.frame_set(frame_of(track,350.82))
    save_crossing(CROSSING/'34 - The whirl.blend')


if __name__=='__main__':
    build()

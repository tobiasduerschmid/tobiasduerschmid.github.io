"""Shot 37. Build both a keyframed Blender macro set and a packet for the moving camera."""
import math
from pathlib import Path
import sys
import bpy
import numpy as np
from mathutils import Matrix,Vector

sys.path.insert(0,str(Path(__file__).resolve().parent))
from pack import pack
from film_surface import polish
from stage import Library,STUDIO,ORIGIN,make_material,named_group,create_scene,lens,light
from export import TURN,INVERSE,source,values,material
from water import frame_in_editor
from bark import bark,flakes,lichen,foliage
from cicada_pose import CAST,motion,rig

FPS = 24
END = 6.56
LAST = math.ceil(FPS*END)
SKY = (.089,.129,.035)


def lighting(scene,group):
    lamps = []
    focus = (1.61,0.,0.)
    for name,pos,tint,power,shadow in [
        ('Under the leaves',(7.42,5.17,-1.71),(1.,.549,.169),8.81,2048),
        ('Open sky',(-.514,6.48,4.31),(.675,.824,1.),1.51,0),
        ('Ground bounce',(-5.11,-2.06,4.38),(.99,.567,.273),.61,0)
    ]:
        lamp = light(group,name,pos,kind='SUN',target=focus,tint=tint,intensity=power,shadow=shadow)
        lamp.location -= ORIGIN
        lamp.data.angle = math.radians(2.66 if shadow else 28.)
        lamps.append(lamp)
    scene.world.name = 'Evening above the tree'
    return lamps


def surfaces():
    wood = make_material('Oak bark',roughness=.895,bump=.61)
    leaf = make_material('Understory',roughness=.63,transmission=.39,bump=.021)
    amber = make_material('Cuticle',roughness=.32,metal=.081,bump=.126)
    foil = make_material('Membrane',roughness=.219,metal=.057,bump=.033)
    base = amber.node_tree.nodes.get('Principled BSDF')
    base.inputs['Coat Weight'].default_value = .246
    base.inputs['Coat Roughness'].default_value = .24
    base = foil.node_tree.nodes.get('Principled BSDF')
    base.inputs['Thin Film Thickness'].default_value = 413.
    base.inputs['Thin Film IOR'].default_value = 1.39
    base.inputs['Alpha'].default_value = .256
    base.inputs['Transmission Weight'].default_value = .34
    return {m.name:m for m in (wood,leaf,amber,foil)}


def optics(scene,group):
    cam = lens(scene,group,(0.,0.,7.),(0.,0.,0.),fov=31.,focus=7.46,aperture=.584)
    cam.name = 'Kite remembers Earth'
    data = cam.data
    data.dof.aperture_fstop = 5.6
    data.dof.aperture_blades = 9
    data.clip_start = .024
    marks = []
    for frame in range(LAST+1):
        u = frame/LAST
        ease = .5-.5*math.cos(u*math.pi)
        x = .46*u+.54*ease
        eye = Vector((.213+3.82*x,-8.11+1.09*x,.883+.477*ease))
        aim = Vector((1.916+.661*x,.037+.243*x,-.273+.555*ease))
        cam.location = eye
        cam.rotation_euler = (aim-eye).to_track_quat('-Z','Y').to_euler()
        fov = 35.11-1.68*ease
        data.lens = data.sensor_width*.5*9./16/math.tan(math.radians(fov)*.5)
        follow = max(0.,min(1.,(u-.22)*1.9))
        follow = follow*follow*(3.-2.*follow)
        focus = (aim-eye).length - .956 + .723*follow
        data.dof.focus_distance = focus
        for key in ('location','rotation_euler'):
            cam.keyframe_insert(data_path=key,frame=frame+1)
        data.keyframe_insert(data_path='lens',frame=frame+1)
        data.dof.keyframe_insert(data_path='focus_distance',frame=frame+1)
        marks.append(values([*(TURN@eye),*(TURN@aim),fov,focus,2.52+.61*follow]))
    return marks


def place(ob,matrix):
    here,rot,size = matrix.decompose()
    ob.location = here
    ob.rotation_mode = 'QUATERNION'
    if rot.dot(ob.rotation_quaternion)<0.:
        rot.negate()
    ob.rotation_quaternion = rot
    ob.scale = size


def animate(scene,library,which,paints):
    parts = rig(library,which,paints)
    group = named_group(scene,which.name)
    props = {label:library.instance(group,mesh,(0.,0.,0.),label=which.name+' • '+label)
             for label,mesh in parts.items()}
    moves = {label:dict(label=props[label].name,mesh=mesh,frames=[]) for label,mesh in parts.items()}
    last = 0 if which.dye.shed else LAST
    for i in range(last+1):
        for label,pose in motion(which,i/FPS):
            obj = props[label]
            place(obj,pose)
            if last:
                for key in ('location','rotation_quaternion','scale'):
                    obj.keyframe_insert(data_path=key,frame=i+1)
            p,q,s = (TURN@pose@INVERSE).decompose()
            moves[label]['frames'].append(values([*p,q.x,q.y,q.z,q.w,*s]))
    return list(moves.values())


def tree(scene,library,paints):
    group = named_group(scene,'The tree and the leaves')
    result = []
    for name,model,surface in [
        ('Trunk',bark,'Oak bark'),('Fissures',flakes,'Oak bark'),
        ('Lichen',lichen,'Oak bark'),('Leaves',foliage,'Understory')
    ]:
        library.add(name,model(),paints[surface])
        prop = library.instance(group,name,(0.,0.,0.))
        if name=='Leaves':
            prop.visible_shadow=False
        result.append(dict(label=name,mesh=name,frames=[]))
    # The reverse angle sees past the west edge of the trunk. Keep a second
    # linked stand of foliage there at a different distance from the bark.
    back = library.instance(group,'Leaves',(-49.4,1.5,-1.6),scale=1.29,label='West branches')
    back.visible_shadow = False
    p,q,s = (TURN@back.matrix_basis@INVERSE).decompose()
    pose = values([*p,q.x,q.y,q.z,q.w,*s])
    result.append(dict(label=back.name,mesh='Leaves',frames=[pose]))
    return result


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    blank = bpy.context.scene
    scene = create_scene(37,SKY)
    scene.unit_settings.scale_length = .01
    scene.unit_settings.length_unit = 'CENTIMETERS'
    scene.cursor.location = (0.,0.,0.)
    scene.frame_start,scene.frame_end = 1,LAST+1
    bpy.context.window.scene = scene
    bpy.data.scenes.remove(blank)
    library = Library()
    paints = surfaces()
    stage = named_group(scene,'A shaft of evening sun')
    lamps = lighting(scene,stage)
    camera = optics(scene,stage)
    assembly = tree(scene,library,paints)
    for which in CAST:
        assembly += animate(scene,library,which,paints)
    scene.collection.children.link(library.group)
    library.group.hide_viewport = False
    scene.frame_set(94)
    bpy.context.view_layer.update()
    info = dict(fps=FPS,sky=SKY,units='cm',actors=assembly,camera=camera,
                lights=[source(obj) for obj in lamps],
                materials={name:material(obj) for name,obj in library.index.items()})
    pack('film-garden-cicadas',library.index,info)
    polish('film-garden-cicadas',[])
    library.group.hide_viewport = True
    frame_in_editor(scene)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(STUDIO/'Cicadas.blend'),compress=True)


if __name__=='__main__':
    build()

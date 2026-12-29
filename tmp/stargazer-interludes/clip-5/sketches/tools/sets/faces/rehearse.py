"""Create a fully editable lounge performance, with world, crew and three lenses."""
from pathlib import Path
import json
import sys
from math import radians

import bpy
from mathutils import Vector, Matrix

HERE = Path(__file__).resolve().parent
for folder in (HERE.parent, HERE.parent/'cast', HERE):
    sys.path.insert(0,str(folder))
import crew
import groom
from cast_rig import rotate
from packet import study
from portrait_uv import OUTPUT
from native_skin import install
from coordinates import FILES, xyz
from assemble import save
from blocking import export


def spotlight(scene,title,location,aim,watts,colour,size):
    data = bpy.data.lights.new(title,'AREA')
    data.shape = 'DISK'
    data.energy = watts
    data.size = size
    data.color = colour
    ob = bpy.data.objects.new(title,data)
    scene.collection.objects.link(ob)
    ob.location = xyz(location)
    ob.rotation_euler = (xyz(aim)-ob.location).to_track_quat('-Z','Y').to_euler()


def room():
    # Keep the physical lounge and lamp intact. Drop the previous single-view
    # study in memory before appending the full, animated character.
    bpy.ops.wm.open_mainfile(filepath=str(FILES/'lounge/03.blend'),load_ui=False)
    scene = bpy.context.scene
    study_group = bpy.data.collections.get('01 • Sophia')
    if study_group is None:
        raise ValueError('Missing character study in lounge')
    for ob in list(study_group.objects):
        bpy.data.objects.remove(ob,do_unlink=True)
    bpy.data.collections.remove(study_group)
    for ob in list(scene.objects):
        if 'stage_id' in ob:
            del ob['stage_id']
    bpy.data.orphans_purge(do_recursive=True)
    scene.render.engine = 'CYCLES'
    scene.render.fps = 24
    scene.cycles.use_light_tree = False
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = .06
    front,side = sorted((o for o in scene.objects if o.type=='CAMERA'),key=lambda o:o.name)
    group = side.users_collection[0]
    profile = bpy.data.objects.new('C • Along the window',side.data.copy())
    group.objects.link(profile)
    for camera,eye,aim in [(side,(.402,1.45,.636),(.005,1.41,.068)),
                           (profile,(-.542,1.443,.534),(.019,1.42,.052))]:
        camera.location = xyz(eye)
        camera.rotation_euler = (xyz(aim)-camera.location).to_track_quat('-Z','Y').to_euler()
        camera.data.dof.focus_distance = (xyz(aim)-camera.location).length
        camera.data.dof.aperture_fstop = 3.6
        camera['pupil'] = .35
    scene.camera = front
    front.data.dof.aperture_fstop = 3.6
    front['pupil'] = .33
    spotlight(scene,'Amber return',(.38,1.54,.308),(.02,1.4,0),3.15,(1.,.682,.48),.41)
    spotlight(scene,'Between the stars',(-.29,1.58,.378),(0,1.4,0),1.12,(.36,.62,1.),.52)
    spotlight(scene,'Ledge',(.29,1.61,-.09),(.01,1.45,.05),4.1,(1.,.52,.24),.23)
    return scene


def performance(take,when):
    offset = max(0.,(when-take['start'])*take['fps'])
    def sample(values):
        start = min(len(values)-1,int(offset))
        end = min(len(values)-1,start+1)
        return values[start]+(offset-start)*(values[end]-values[start])
    return {k:sample(v) for k,v in take['channels'].items()}


def gaze(rig,eye,center,yaw,nod):
    rotate(rig,eye.name,yaw=yaw,nod=nod)
    # The exported aiming joint is sometimes behind the actual orbit.
    # Keep the center of each specific globe fixed while rotating it.
    basis = eye.bone.matrix_local.to_3x3().normalized()
    pivot = basis.transposed()@(Vector(center)-eye.bone.head_local)
    eye.location = pivot-eye.rotation_quaternion@pivot


def pose(member,eyes,acting,frame,location):
    rig = member.rig
    rig.location = xyz(location)+Vector((0.,0.,acting['breath']))
    rig.rotation_euler.z = radians(acting['body'])
    rig.keyframe_insert('location',frame=frame)
    rig.keyframe_insert('rotation_euler',frame=frame)
    member.turn(acting['yaw'],acting['nod'],acting['lean'])
    for name in ('neck_01','neck_02','head'):
        rig.pose.bones[name].keyframe_insert('rotation_quaternion',frame=frame)
    for eye,center,convergence in zip(member.eyes,eyes[::-1],(-1.32,1.32)):
        gaze(rig,eye,center,acting['eyeYaw']+convergence,acting['eyeNod'])
        eye.keyframe_insert('rotation_quaternion',frame=frame)
        eye.keyframe_insert('location',frame=frame)
    for shape in member.head.data.shape_keys.key_blocks:
        if shape.name in acting:
            shape.value = acting[shape.name]
            shape.keyframe_insert('value',frame=frame)


def build(key='sophia',line='03',start=12.278,count=101):
    scene = room()
    scene['study'] = line
    scene['film_start'] = start
    member = crew.load(scene,key)
    member.rest_arms()
    packet = study(key)
    eyes = install(member,packet)
    groom.attach(member)
    take = json.loads((OUTPUT/(line+'.json')).read_text())
    mean = eyes.mean(axis=0)
    location = (-.012,1.442-mean[2],.074+mean[1])
    scene.frame_start = 1
    scene.frame_end = count
    for i in range(count+1):
        time = start+i/24
        pose(member,eyes,performance(take,time),i+1,location)
    scene.frame_set(1+round((13.8-start)*24) if line=='03' else 1+count//2)
    scene.timeline_markers.new('First syllable',frame=7)
    if line=='03':
        scene.timeline_markers.new('On Mara',frame=35)
        scene.timeline_markers.new('Yes',frame=70)
    bpy.context.view_layer.update()
    export(scene)
    save(FILES/'crew'/(line+'.blend'))


if __name__=='__main__':
    build()

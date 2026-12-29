"""Add the travelling lamp to a furnished lounge at the absolute 24 fps film clock.

Call attach(scene, actor, lamp) after seating Sophia. The actor is a CastMember
whose unparented rig has chair placement baked in location and XYZ Euler rotation.
Lamp is the original unparented “Portable lamp” Empty from 03.blend. It carries
the bulb and six mesh children named “Loop • …” with local axes at rest.
An optional object named “Their star” receives the two dimming cues. Use the
returned camera for shot 75. Existing head, neck and expression channels are
untouched. The caller retains the scene range and all other camera markers.
"""
from math import floor, radians, tan
import bpy
import numpy as np
from mathutils import Quaternion,Vector
from cast_seated import DIRECTORY


def native(p):
    return Vector((p[0],-p[2],p[1]))


def hinge(lamp):
    loops = [o for o in lamp.children if o.name.startswith('Loop •')]
    if not loops:
        raise ValueError('Expected the original portable lamp with its moving service loop')
    pivot = bpy.data.objects.new('Service loop',None)
    lamp.users_collection[0].objects.link(pivot)
    pivot.empty_display_size = .024
    pivot.parent = lamp
    pivot.location = (0.,0.,.356)
    for mesh in loops:
        mesh.parent = pivot
        mesh.location -= pivot.location
    return pivot


def mask(body,indices):
    # A reversible mask beneath the right armhole. No skin or weights are removed.
    group = body.vertex_groups.new(name='Inside the raised sleeve')
    group.add(indices.tolist(),1.,'REPLACE')
    modifier = body.modifiers.new('Wardrobe • inside seam','MASK')
    modifier.vertex_group = group.name
    modifier.invert_vertex_group = True


def camera(scene):
    data = bpy.data.cameras.new('75 • Through the glass')
    lens = bpy.data.objects.new(data.name,data)
    scene.collection.objects.link(lens)
    data.display_size = .072
    data.clip_start,data.clip_end = .015,85.
    data.sensor_width = 36.
    data.dof.use_dof = True
    data.dof.aperture_blades = 9
    lens.rotation_mode = 'QUATERNION'
    return lens


def photograph(lens,t,dolly):
    eye = native(dolly[:3])
    aim = native(dolly[3:6])
    fov,aperture,focus = dolly[6:9]
    q = (aim-eye).to_track_quat('-Z','Y')
    if q.dot(lens.rotation_quaternion)<0.:
        q.negate()
    lens.location,lens.rotation_quaternion = eye,q
    for prop in ('location','rotation_quaternion'):
        lens.keyframe_insert(data_path=prop,frame=t)
    data = lens.data
    data.lens = 18./((16/9)*tan(radians(fov)*.5))
    data.keyframe_insert(data_path='lens',frame=t)
    data.dof.focus_distance = focus
    data.dof.aperture_fstop = max(1.8,.91/max(.03,aperture))
    for prop in ('focus_distance','aperture_fstop'):
        data.dof.keyframe_insert(data_path=prop,frame=t)


def place(obj,t,pose):
    obj.location = native(pose[:3])
    q = Quaternion((pose[6],pose[3],-pose[5],pose[4]))
    obj.rotation_euler = q.to_euler('XYZ',obj.rotation_euler)
    for prop in ('location','rotation_euler'):
        obj.keyframe_insert(data_path=prop,frame=t)


def attach(scene,actor,lamp):
    """Append #75's prop, camera, armature and star keys. Return its camera."""
    rig = actor.rig
    if actor.key!='sophia' or rig.parent or lamp.parent:
        raise ValueError('Use an unparented Sophia rig and portable lamp Empty')
    with np.load(DIRECTORY/'Carry.npz') as data:
        take = dict(data)
    names = take['joints']
    joints = [rig.pose.bones[n] for n in names]
    mask(actor.body,take['covered'])
    pivot = hinge(lamp)
    lens = camera(scene)
    rig.rotation_mode = lamp.rotation_mode = 'XYZ'
    star = scene.objects.get('Their star')
    first = float(take['start']*take['rate'])
    if star:
        size = star.scale.copy()
        star.keyframe_insert(data_path='scale',frame=floor(first))
    for row,angles,optics in zip(take['track'],take['rotations'],take['camera'],strict=True):
        frame = first+row[0]*take['rate']
        place(rig,frame,row[1:8])
        place(lamp,frame,row[8:15])
        pivot.rotation_euler.x = row[15]
        pivot.keyframe_insert(data_path='rotation_euler',index=0,frame=frame)
        for bone,q in zip(joints,angles,strict=True):
            bone.rotation_quaternion = q
            bone.keyframe_insert(data_path='rotation_quaternion',frame=frame)
        if star:
            star.scale = size*row[16]
            star.keyframe_insert(data_path='scale',frame=frame)
        photograph(lens,frame,optics)
    for label,seconds in [('Takes the lamp',2.8),('Sets it on the ledge',5.98)]:
        scene.timeline_markers.new(label,frame=round(first+seconds*take['rate']))
    return lens

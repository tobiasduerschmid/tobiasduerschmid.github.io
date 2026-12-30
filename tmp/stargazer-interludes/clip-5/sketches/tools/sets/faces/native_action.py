"""Attach sampled face controls to the same Blender performer in any set."""
import numpy as np
from curves import trace
from mathutils import Vector
from cast_rig import rotate
from wrinkle_fields import REGIONS


def gaze(rig,eye,center,yaw,nod):
    rotate(rig,eye.name,yaw=yaw,nod=nod)
    # The exported aiming joint is sometimes behind the actual orbit.
    # Keep the center of each specific globe fixed while rotating it.
    basis = eye.bone.matrix_local.to_3x3().normalized()
    pivot = basis.transposed()@(Vector(center)-eye.bone.head_local)
    eye.location = pivot-eye.rotation_quaternion@pivot


def eyes_and_neck(member, anchors, times, acting):
    """Each eye rotates about the centre of its fitted cornea and globe."""
    eyes = member.eyes
    pivot = tuple(member.rig.pose.bones[n] for n in ('neck_01', 'neck_02', 'head'))
    rotation = np.empty((len(times), 5, 4), 'f4')
    offset = np.empty((len(times), 2, 3), 'f4')
    for i in range(len(times)):
        member.turn(acting['yaw'][i], acting['nod'][i], acting['lean'][i])
        for j, eye in enumerate(eyes):
            sign = -1 if j == 0 else 1
            gaze(member.rig, eye, anchors[1-j],
                 acting['eyeYaw'][i]+sign*acting['convergence'][i],
                 acting['eyeNod'][i]+sign*acting['slant'][i])
            offset[i, j] = eye.location
        rotation[i] = [tuple(bone.rotation_quaternion) for bone in pivot+eyes]
    for j, bone in enumerate(pivot+eyes):
        trace(bone, 'rotation_quaternion', times, rotation[:, j])
    for j, eye in enumerate(eyes):
        trace(eye, 'location', times, offset[:, j])


def expression(member, times, acting):
    """Animate the actual tissue and the finer crease signals separately."""
    head = member.head
    for shape in head.data.shape_keys.key_blocks:
        if shape.name not in acting:
            continue
        values = acting[shape.name]
        if np.any(values > shape.slider_max+.0001) or np.any(values < shape.slider_min-.0001):
            raise ValueError(f'{member.key} · {shape.name} outside key range')
        if np.any(values):
            trace(shape, 'value', times, values)
    for region in REGIONS:
        for suffix in ('L', 'R'):
            key = region+suffix
            trace(head, '["'+key+'"]', times, acting[key])


def act(member, anchors, times, acting):
    eyes_and_neck(member, anchors, times, acting)
    expression(member, times, acting)
    for owner, label in ((member.rig, 'Performance'), (member.head.data.shape_keys, 'Speech'),
                         (member.head, 'Tension')):
        if owner.animation_data and owner.animation_data.action:
            owner.animation_data.action.name = member.group.name+' · '+label

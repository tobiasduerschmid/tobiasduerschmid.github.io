"""Small conversational hand performances on the absolute film clock."""
import numpy as np
from cast_seated import DIRECTORY,set_controls
from hand_surface import tint


def take(member,*,directory=DIRECTORY):
    with np.load(directory/(member.key+'-hands.npz')) as data:
        return dict(data)


def contact(member,t,*,directory=DIRECTORY):
    """For a static contact study, apply the interpolated pose at film time t."""
    data = take(member,directory=directory)
    times = data['times']
    f = max(0,min(len(times)-2,np.searchsorted(times,t)-1))
    u = np.clip((t-times[f])/(times[f+1]-times[f]),0.,1.)
    first,last = data['rotations'][f:f+2]
    angles = (1.-u)*first+u*last
    angles /= np.linalg.norm(angles,axis=1,keepdims=True)
    set_controls(member,dict(zip(data['joints'],angles,strict=True)))


def keys(poses):
    """Skip the interior of holds, preserving their exact first and last samples."""
    change = np.max(np.abs(np.diff(poses,axis=0)),axis=1)>1.e-7
    return np.flatnonzero(np.r_[True,change]|np.r_[change,True])


def channel(rig,bone,times,quaternions):
    """Seed an animation slot, then fill its four quaternion curves in bulk."""
    bone.rotation_quaternion = quaternions[0]
    bone.keyframe_insert(data_path='rotation_quaternion',frame=float(times[0]))
    animation = rig.animation_data
    action = animation.action
    path = bone.path_from_id('rotation_quaternion')
    found = []
    for layer in action.layers:
        for strip in layer.strips:
            bag = strip.channelbag(animation.action_slot)
            if bag is not None:
                found.extend(curve for curve in bag.fcurves if curve.data_path==path)
    if len(found)!=4 or any(len(c.keyframe_points)>1 for c in found):
        # Retain existing keys if a caller has already begun an action.
        for t,q in zip(times[1:],quaternions[1:],strict=True):
            bone.rotation_quaternion = q
            bone.keyframe_insert(data_path='rotation_quaternion',frame=float(t))
        return
    import bpy
    linear = bpy.types.Keyframe.bl_rna.properties['interpolation'].enum_items['LINEAR'].value
    mode = np.full(len(times),linear,dtype='i4')
    for curve in found:
        co = np.column_stack((times,quaternions[:,curve.array_index])).astype('f4')
        curve.keyframe_points.add(len(times)-1)
        curve.keyframe_points.foreach_set('co',co.ravel())
        curve.keyframe_points.foreach_set('interpolation',mode)
        curve.update()


def apply_hands(member,*,directory=DIRECTORY):
    """Key an already seated CastMember's upper body, arms and fingers.

    Call after seated(member) and before carry_action.attach for Sophia. Preserves
    chair placement, legs, neck, eyes, expression keys and the separate galley mug.
    """
    tint(member,directory=directory)
    data = take(member,directory=directory)
    if 'covered' in data:
        from carry_action import mask
        mask(member.body,data['covered'])
    bones = [member.rig.pose.bones[name] for name in data['joints']]
    times = data['times']*24.
    for i,bone in enumerate(bones):
        poses = data['rotations'][:,i]
        keep = keys(poses)
        channel(member.rig,bone,times[keep],poses[keep])

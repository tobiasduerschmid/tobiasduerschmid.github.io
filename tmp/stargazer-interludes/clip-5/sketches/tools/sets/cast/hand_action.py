"""Small conversational hand performances on the absolute film clock."""
import numpy as np
from cast_seated import DIRECTORY,set_controls
from hand_surface import tint


def take(member):
    with np.load(DIRECTORY/(member.key+'-hands.npz')) as data:
        return dict(data)


def contact(member,t):
    """For a static contact study, apply the interpolated pose at film time t."""
    data = take(member)
    times = data['times']
    f = max(0,min(len(times)-2,np.searchsorted(times,t)-1))
    u = np.clip((t-times[f])/(times[f+1]-times[f]),0.,1.)
    first,last = data['rotations'][f:f+2]
    angles = (1.-u)*first+u*last
    angles /= np.linalg.norm(angles,axis=1,keepdims=True)
    set_controls(member,dict(zip(data['joints'],angles,strict=True)))


def apply_hands(member):
    """Key only the arm and finger controls of an already seated CastMember.

    Call after seated(member) and before carry_action.attach for Sophia. Preserves
    chair placement, legs, neck, eyes, expression keys and the separate galley mug.
    """
    tint(member)
    data = take(member)
    bones = [member.rig.pose.bones[name] for name in data['joints']]
    for t,rotations in zip(data['times'],data['rotations'],strict=True):
        for bone,q in zip(bones,rotations,strict=True):
            bone.rotation_quaternion = q
            bone.keyframe_insert(data_path='rotation_quaternion',frame=float(t)*24)

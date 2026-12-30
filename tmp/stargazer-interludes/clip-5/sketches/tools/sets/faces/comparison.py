"""Recover the original two portrait cameras for a matched framing check.

A single articulated head is seen through both lenses. Both are ordinary
perspective projections. The ear, lid, lip and nose anchors have fixed vertex
indices, and no reference image is present in the comparison scene.
"""
import json
from pathlib import Path
from functools import lru_cache
import numpy as np
from scipy.spatial.transform import Rotation
from scipy.optimize import least_squares

from portrait_uv import SOURCE, SITES, IDENTITY, smooth
if __package__:
    from . import sculpt
else:
    import sculpt

FOCAL = 1440./724.


def coordinates(p):
    return np.asarray(p)[:,[0,2,1]]*[1.,1.,-1.]


def at(p,offset,angles):
    return Rotation.from_rotvec(angles).apply(p)+offset


def image(p,focal=FOCAL):
    return .5+focal*p[:,:2]*[1.,-1.]/(-p[:,2:3])


def perspective(points,landmarks,idx,centre,angle):
    start = np.r_[angle,0.,.035,-.79]
    def residual(x):
        location = at(points[idx]-centre,x[3:],x[:3])
        return (image(location)-landmarks).ravel()*724.
    result = least_squares(residual,start,loss='soft_l1',f_scale=2.2)
    return result.x


def reference(key,points,centre,front):
    role = IDENTITY[key]
    ids = np.array(json.loads((SOURCE/(role+'-sites.json')).read_text()))
    # Use points distributed over the face, not just the near eye and mouth.
    start = np.deg2rad([0.,0.,0.] if front else [-5.,22.,-2.])
    if not front:
        raw = sculpt.printed(key)
        idx = ids
        anchors = raw[idx]
        return perspective(points,anchors,idx,centre,start)
    detector = json.loads((SOURCE/(role+'-master.landmarks.json')).read_text())
    idx = ids[list(SITES)]
    anchors = np.array(detector['points'])[list(SITES.values()),:2]
    return perspective(points,anchors,idx,centre,start)


@lru_cache(maxsize=1)
def calibrated_cameras():
    """Use measured camera intrinsics for actors with both portrait plates."""
    return json.loads(Path(__file__).with_name('portrait_lenses.json').read_text())


def rest_view(key,points,eyes,straight=False):
    v = coordinates(points)
    center = coordinates(eyes*.001).mean(0)
    saved = calibrated_cameras().get(key,{}).get('front' if straight else 'turn')
    if saved is not None:
        pose = dict(saved,center=center.tolist())
        rays = Rotation.from_quat(pose['rotation']).apply(v-center)+pose['shift']
        return pose,image(rays,pose['lens'])
    lens = reference(key,v,center,straight)
    a = Rotation.from_rotvec(lens[:3])
    yaw,tilt,roll = a.as_euler('YXZ',degrees=True)
    pose = dict(rotation=a.as_quat().tolist(),center=center.tolist(),
                shift=lens[3:].tolist(),lens=FOCAL,
                angles=[yaw,tilt,roll])
    return pose,image(at(v-center,lens[3:],lens[:3]))


def turn_skin(key,data,rings,eyes):
    from portrait_uv import register
    uv,coverage = register(data,key,rings,eyes,True)
    return np.c_[uv,coverage]

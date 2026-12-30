"""Bake true self-occlusion in each source camera, before any performance."""
from pathlib import Path
import sys

import bpy
from mathutils.bvhtree import BVHTree
import numpy as np
from scipy.spatial.transform import Rotation

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from portrait_uv import DATA, frame_axes, smooth
from sculpt import CAST, NAMES, fit
from comparison import rest_view
from aperture import fit_lids


def visibility(key):
    with np.load(CAST/(NAMES[key]+'.npz')) as file:
        data = dict(file)
    data['head_v'] = fit(key)[1].copy()
    fit_lids(data,key)
    p = data['head_v']
    tri = data['head_tri'][data['head_mat']==0]
    skin = np.unique(tri)
    wall = BVHTree.FromPolygons(p.tolist(),tri.tolist(),all_triangles=True)
    valid = np.zeros((len(p),2))
    for column,front in enumerate([True,False]):
        pose,_ = rest_view(key,p,frame_axes(data),front)
        camera = (np.array(pose['center']) -
                  Rotation.from_quat(pose['rotation']).inv().apply(pose['shift']))
        eye = camera[[0,2,1]]*[1,-1,1]
        ray = p-eye
        depth = np.linalg.norm(ray,axis=1)
        origin = eye.tolist()
        rays = (ray/depth[:,None]).tolist()
        distance = np.array([wall.ray_cast(origin,rays[i],depth[i]+.001)[3] or depth[i] for i in skin])
        valid[skin,column] = smooth(.0034,.0001,depth[skin]-distance)
    print(key, 'visible',valid.sum(axis=0).astype(int))
    np.save(DATA/(key+'-sight.npy'),np.rint(valid*255.).astype('u1'))


if __name__=='__main__':
    for actor in sys.argv[1:] or NAMES:
        visibility(actor)

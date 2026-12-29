"""Rest-space visibility for fine folds, the underside of the jaw and the concha."""
import sys
from pathlib import Path
import numpy as np
import bpy
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from packet import IDENTITIES, ARCHIVE
from portrait_uv import DATA
from sculpt import fit


def inspect(who):
    with np.load(ARCHIVE/'source'/(IDENTITIES[who]+'.npz')) as d:
        p = fit(who)[1]
        t = d['head_tri'][d['head_mat']==0]
        normals = np.zeros_like(p)
        face = np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]])
        for k in range(3):
            np.add.at(normals,t[:,k],face)
        normals /= np.maximum(1.e-15,np.linalg.norm(normals,axis=1)[:,None])
    wall = BVHTree.FromPolygons(p.tolist(),t.tolist(),all_triangles=True)
    n = 104
    k = np.arange(n)+.5
    z = k*2./n-1
    r = np.sqrt(1-z*z)
    rays = np.stack([r*np.cos(k*2.3999632),r*np.sin(k*2.3999632),z],axis=1)
    weights = np.maximum(.0,normals@rays.T)
    availability = np.ones(len(p))
    origins = (p+normals*.00013).tolist()
    directions = rays.tolist()
    for i in np.unique(t):
        total = 0.
        for j in np.nonzero(weights[i]>.04)[0]:
            distance = wall.ray_cast(origins[i],directions[j],.084)[3]
            if distance is not None:
                total += weights[i,j]*max(0.,1.-distance/.084)**1.45
        availability[i] = 1.-total/(n*.25)
    np.save(DATA/(who+'-visibility.npy'),availability.astype('f4'))
    print(who,np.percentile(availability[t.ravel()],[1,10,50,90]))


if __name__ == '__main__':
    for key in sys.argv[1:] or IDENTITIES:
        inspect(key)

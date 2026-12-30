"""Transmission guides for the mobile cartilage, all lengths in millimetres.

Trace from inside the skin in nine directions. Only an exit crossing
counts, so a neighbouring fold behind the tragus cannot soften its ridge.
Keep a signed curvature alongside the thickness for soft contact return.
"""
import numpy as np


def measure(points, triangles, weight):
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector

    p = points.astype(float)
    a,b,c = p[triangles].transpose(1,0,2)
    normal = np.zeros_like(p)
    face = np.cross(b-a,c-a)
    for indices in triangles.T:
        np.add.at(normal,indices,face)
    normal /= np.maximum(1.e-9,np.linalg.norm(normal,axis=1)[:,None])

    # Mean signed normal curvature, in inverse mm. If normals diverge
    # the surface is convex. Filter across edges, never across a crevice.
    start,end = np.vstack((triangles[:,[0,1]],triangles[:,[1,2]],triangles[:,[2,0]])).T
    chord = p[start]-p[end]
    delta = normal[start]-normal[end]
    size = np.maximum(.10,np.sum(chord*chord,axis=1))
    samples = np.clip(np.sum(chord*delta,axis=1)/size,-1.,1.)
    count = np.maximum(1,np.bincount(start,minlength=len(p)))
    bend = np.bincount(start,weights=samples,minlength=len(p))/count
    output = np.zeros((len(p),2),np.float32)
    active = np.flatnonzero(weight>.007)
    output[active,1] = bend[active]

    wall = BVHTree.FromPolygons(p.tolist(),triangles.tolist(),all_triangles=True)
    phases = np.arange(8)*(np.pi/4.)
    cs = list(zip(np.cos(phases),np.sin(phases)))
    for i in active:
        n = Vector(normal[i])
        u = n.orthogonal().normalized()
        v = n.cross(u)
        head = Vector(p[i])-n*.068
        thickness = []
        for x,y in [(0.,0.), *cs]:
            ray = (u*(x*.48)+v*(y*.48)-n).normalized()
            _,exit_normal,_,length = wall.ray_cast(head,ray,15.)
            if exit_normal is not None and exit_normal.dot(ray)>.1:
                thickness.append(.068-length*n.dot(ray))
        # A low, robust percentile suppresses long tangent paths.
        if len(thickness)<3:
            output[i,0] = 15.
        else:
            thickness.sort()
            output[i,0] = max(.48,thickness[len(thickness)//3])
    for _ in range(2):
        for j in range(2):
            total = np.bincount(start,weights=output[end,j],minlength=len(p))
            output[active,j] = .58*output[active,j]+.42*total[active]/count[active]
    return output

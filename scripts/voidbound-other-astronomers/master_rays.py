"""Bake local ambient visibility against the actual Blender geometry in rest pose."""
from math import cos, pi, sin, sqrt

import bpy
from mathutils.bvhtree import BVHTree
import numpy as np


def tangent_axes(normals):
    """Orthonormal frame with no pole near either vertical axis."""
    x, y, z = normals.T
    sign = np.copysign(1., z)
    a = -1/(sign+z)
    b = x*y*a
    return (np.column_stack((1+sign*x*x*a, sign*b, -sign*x)),
            np.column_stack((b, sign+y*y*a, -y)))


def hemisphere(samples):
    """Fibonacci disk lifted to a cosine-weighted hemisphere."""
    for i in range(samples):
        a = i*pi*(3-sqrt(5))
        r = sqrt((i+.5)/samples)
        yield r*cos(a), r*sin(a), sqrt(1-r*r)


def sky_access(obj, part, samples):
    """A byte per rest vertex. 255 is fully exposed, 0 completely occluded.

    Only include the part's own geometry. A closed fist or an incoming pod
    must never leave a permanent shadow after it moves away.
    """
    tree = BVHTree.FromObject(obj, bpy.context.evaluated_depsgraph_get())
    p, n = part.positions, part.normals
    radius = float(np.max(np.ptp(p, axis=0))) * .035
    return visibility(tree, p, n, radius, samples)


def visibility(tree, p, n, radius, samples):
    """Cosine-weighted access from the receiver to a hemisphere of given radius."""
    access = np.empty((len(p), 1), np.uint8)
    for start in range(0, len(p), 8192):
        chunk = slice(start, start+8192)
        origins = (p[chunk] + n[chunk]*(radius*.001)).tolist()
        u, v = tangent_axes(n[chunk])
        shadow = np.zeros(len(origins))
        for x, y, z in hemisphere(samples):
            directions = (x*u+y*v+z*n[chunk]).tolist()
            shadow += np.fromiter((blocked(tree.ray_cast(at, toward, radius)[3], radius)
                                   for at, toward in zip(origins, directions)), dtype=float, count=len(origins))
        access[chunk, 0] = np.rint(255*(1-shadow/samples))
    return access


def blocked(hit, radius):
    return 0 if hit is None else (1-hit/radius)**2


def bake_access(family, obj, part, samples):
    values = sky_access(obj, part, samples)
    if family == 'glass-world':
        # The custom bronze shader reads ambient visibility from finish.g.
        finish = part.layers['finish'].copy()
        finish[:, 1] = values[:, 0]
        part = part.with_layers(finish=finish)
    return part.with_access(values)

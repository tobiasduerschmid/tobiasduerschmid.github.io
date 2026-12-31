"""Short-range visibility of a neutral mesh, distances in millimetres.

One offline integration. Evaluate cosine-weighted solid angle above each
tangent plane. Nearby surfaces count more than remote ones. Neither camera
position nor pigment enters the estimate. Requires NumPy and Numba.
"""
import numpy as np
from numba import njit


def hierarchy(vertices):
    """Depth-first boxes. The end of each subtree is a jump on a miss."""
    lower = vertices.min(1)
    upper = vertices.max(1)
    center = .5*(lower + upper)
    low, high, slots, after, order = [], [], [], [], []

    def build(ids):
        first = len(slots)
        low.append(lower[ids].min(0))
        high.append(upper[ids].max(0))
        slots.append((-1, 0))
        after.append(0)
        if len(ids) <= 7:
            slots[first] = (len(order), len(ids))
            order.extend(ids)
        else:
            axis = np.argmax(high[first] - low[first])
            k = len(ids)//2
            group = ids[np.argpartition(center[ids, axis], k)]
            build(group[:k])
            build(group[k:])
        after[first] = len(slots)

    build(np.arange(len(vertices)))
    edges = vertices[order].copy()
    edges[:, 1:] -= edges[:, 0, None]
    return np.asarray(low), np.asarray(high), np.asarray(slots), np.asarray(after), edges


@njit
def contact(px, py, pz, dx, dy, dz, low, high, slots, after, faces, limit):
    """Nearest positive intersection within the integration radius."""
    ix = 1./dx if dx else 1.e30
    iy = 1./dy if dy else 1.e30
    iz = 1./dz if dz else 1.e30
    k = 0
    near = limit
    while k < len(low):
        a, b = (low[k, 0]-px)*ix, (high[k, 0]-px)*ix
        c, d = (low[k, 1]-py)*iy, (high[k, 1]-py)*iy
        e, f = (low[k, 2]-pz)*iz, (high[k, 2]-pz)*iz
        if max(min(a,b), min(c,d), min(e,f), 0.) > min(max(a,b), max(c,d), max(e,f), near):
            k = after[k]
            continue
        start, count = slots[k]
        k += 1
        for i in range(start, start+count):
            # Möller–Trumbore with two-sided occluders.
            tx, ty, tz = px-faces[i, 0, 0], py-faces[i, 0, 1], pz-faces[i, 0, 2]
            ax, ay, az = faces[i, 1]
            bx, by, bz = faces[i, 2]
            lx, ly, lz = dy*bz-dz*by, dz*bx-dx*bz, dx*by-dy*bx
            det = ax*lx + ay*ly + az*lz
            if abs(det) < 1.e-11:
                continue
            u = (tx*lx + ty*ly + tz*lz)/det
            if u < 0. or u > 1.:
                continue
            sx, sy, sz = ty*az-tz*ay, tz*ax-tx*az, tx*ay-ty*ax
            v = (dx*sx + dy*sy + dz*sz)/det
            if v < 0. or u+v > 1.:
                continue
            distance = (bx*sx + by*sy + bz*sz)/det
            if .025 < distance < near:
                near = distance
    return near


@njit
def integrate(source, normals, rays, tree, radius):
    measured = np.zeros(len(source), np.float64)
    for i in range(len(source)):
        x, y, z = source[i]
        nx, ny, nz = normals[i]
        total = blocked = close = 0.
        for dx, dy, dz in rays:
            cosine = nx*dx + ny*dy + nz*dz
            if cosine <= 0:
                continue
            total += cosine
            distance = contact(x, y, z, dx, dy, dz, *tree, radius)
            if distance < radius:
                blocked += cosine
                close += cosine*np.exp(-.5*(distance/8.)**2)
        if total > 0:
            measured[i] = .65*(blocked/total) + .35*(close/total)
    return measured


def obscurance(points, faces, normals, sites, count=2048, radius=17.):
    """Return one blocked fraction at each vertex, zero outside sites."""
    values = np.zeros(len(points))
    if not len(sites):
        return values
    box = points[sites]
    tri = points[faces]
    nearby = ((tri.max(1) > box.min(0)-radius).all(1) &
              (tri.min(1) < box.max(0)+radius).all(1))
    if not nearby.any():
        return values
    tree = hierarchy(tri[nearby])
    phi = (np.arange(count)+.36)*np.pi*(3.-np.sqrt(5))
    height = 2*(np.arange(count)+.5)/count-1.
    ring = np.sqrt(1.-height*height)
    rays = np.column_stack((ring*np.sin(phi), height, ring*np.cos(phi)))
    values[sites] = integrate(box + .025*normals[sites], normals[sites], rays, tree, radius)
    return values

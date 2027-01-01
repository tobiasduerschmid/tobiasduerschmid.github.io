"""Small rasterizers on the processor."""
import numpy as np
from numba import njit, prange


@njit(cache=False)
def depth(px, z, tri, n):
    out = np.full((n, n), 1e9)
    for t in range(len(tri)):
        a, b, c = tri[t]
        x0, y0, x1, y1, x2, y2 = px[a, 0], px[a, 1], px[b, 0], px[b, 1], px[c, 0], px[c, 1]
        lx, hx = int(max(0, np.floor(min(x0, x1, x2)))), int(min(n-1, np.ceil(max(x0, x1, x2))))
        ly, hy = int(max(0, np.floor(min(y0, y1, y2)))), int(min(n-1, np.ceil(max(y0, y1, y2))))
        den = (y1-y2)*(x0-x2)+(x2-x1)*(y0-y2)
        if abs(den) < 1e-12:
            continue
        for y in range(ly, hy+1):
            for x in range(lx, hx+1):
                u = ((y1-y2)*(x-x2)+(x2-x1)*(y-y2))/den
                v = ((y2-y0)*(x-x2)+(x0-x2)*(y-y2))/den
                s = 1-u-v
                if u < -1e-4 or v < -1e-4 or s < -1e-4:
                    continue
                d = u*z[a]+v*z[b]+s*z[c]
                if d < out[y, x]:
                    out[y, x] = d
    return out


@njit(cache=False)
def _cell(x, y, z, size):
    ax, ay, az = abs(x), abs(y), abs(z)
    if ax >= ay and ax >= az:
        f, u, v, w = (0 if x > 0 else 1), y, z, ax
    elif ay >= az:
        f, u, v, w = (2 if y > 0 else 3), x, z, ay
    else:
        f, u, v, w = (4 if z > 0 else 5), x, y, az
    i, j = int((u/w*.5+.5)*size), int((v/w*.5+.5)*size)
    return f, min(max(i, 0), size-1), min(max(j, 0), size-1)


def cube_directions(size):
    g = (np.arange(size)+.5)/size*2-1
    u, v = np.meshgrid(g, g, indexing='ij')
    o = np.ones_like(u)
    faces = [(o, u, v), (-o, u, v), (u, o, v), (u, -o, v), (u, v, o), (u, v, -o)]
    d = np.stack([np.stack(f, -1) for f in faces])
    return d/np.linalg.norm(d, axis=-1, keepdims=True)


@njit(cache=False, parallel=True)
def look_up(d, cube, near, dirs, field, soft):
    """Values of a field on a sphere of points at directions d: the nearest point and its neighbours, by distance."""
    n, k, c = len(d), near.shape[1], field.shape[1]
    out = np.zeros((n, c))
    size = cube.shape[1]
    for q in prange(n):
        x, y, z = d[q]
        f, i, j = _cell(x, y, z, size)
        a = cube[f, i, j]
        total = 0.
        for e in range(k):
            b = near[a, e]
            s = (dirs[b, 0]-x)**2+(dirs[b, 1]-y)**2+(dirs[b, 2]-z)**2
            w = 1/(s+soft)**2
            total += w
            for g in range(c):
                out[q, g] += w*field[b, g]
        for g in range(c):
            out[q, g] /= total
    return out

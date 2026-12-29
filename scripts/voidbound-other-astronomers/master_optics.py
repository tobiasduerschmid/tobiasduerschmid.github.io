"""Machined secondary parts for the recording eye, in the lens's original metres."""
from dataclasses import replace
from math import tau

import numpy as np
from numpy import cos, sin

from master_geometry import unit


def rings(profile, center=(0, 0, 0), sides=192):
    """Turn a closed, bevelled radial cross section around the optical axis."""
    radius, z = np.array(profile, dtype=np.float32).T[:, :, None]
    theta = tau*np.arange(sides, dtype=np.float32)/sides
    x, y = radius*cos(theta), radius*sin(theta)
    p = np.stack([x, y, np.broadcast_to(z, x.shape)], axis=-1) + np.array(center, np.float32)
    rows = np.arange(len(profile)*sides, dtype=np.int32).reshape(-1, sides)
    next_row, across = np.roll(rows, -1, axis=0), np.roll(rows, -1, axis=1)
    faces = np.stack((rows, across, next_row, across, np.roll(across, -1, axis=0), next_row), -1)
    return p.reshape(-1, 3), faces.reshape(-1, 3)


def engraved_ring():
    """Indexed ebony inlays with a longer stroke at each twelfth of the focus sleeve."""
    n = 72
    theta = tau*np.arange(n, dtype=np.float32)/n
    length = np.where(np.arange(n) % 6, .0035, .009)
    rows = []
    for outer, depth, half_width in ((0, -.099, .006), (.00045, -.1013, .005), (.001, -.10167, .003)):
        strokes = []
        for i, sign in ((0, -1), (0, 1), (1, 1), (1, -1)):
            r = .1965 - length*i + outer*(2*i-1)
            a = theta + sign*half_width
            strokes.append(np.stack([r*cos(a), r*sin(a), np.full(n, depth)], axis=-1))
        rows.append(np.stack(strokes, axis=1))
    p = np.stack(rows, axis=1).reshape(-1, 3)
    wall = np.array([(j, (j+1)%4, 4+j) for j in range(4)] +
                    [((j+1)%4, 4+(j+1)%4, 4+j) for j in range(4)])
    teeth = np.vstack((wall, wall+4, [[8, 9, 10], [8, 10, 11]]))
    f = teeth[None, :, ::-1]+12*np.arange(n)[:, None, None]
    return p.astype(np.float32), f.reshape(-1, 3).astype(np.int32)


def objective_parts(name):
    if name == 'black':
        yield engraved_ring()
        # The aperture blades lie at z=-.054. These teeth are inside the throat.
        for i in range(6):
            z = -.031+i*.010
            r = .084-(z+.027)*.06
            yield rings([(r-.004,z-.0005), (r,z-.002), (r+.001,z+.0016), (r-.0038,z+.0002)])
    if name == 'brass':
        yield rings([(.172,-.088), (.1735,-.090), (.175,-.090), (.176,-.088), (.175,-.086)])
        yield rings([(.0195,-.054), (.021,-.056), (.023,-.055), (.023,-.052), (.020,-.052)],
                    (-.186, .194, 0), 80)
        # Collars and washers on the twelve spring stops.
        for a in tau*np.arange(12)/12:
            center = (.2335*cos(a), .2335*sin(a), 0)
            yield rings([(.0018,-.083), (.0022,-.085), (.004,-.085), (.005,-.082), (.003,-.078)], center, 24)


def install(part):
    """Attach the fittings to the existing shader slots. Neither grip changes size."""
    points, faces, normals = [part.positions], [part.faces], [part.normals]
    first = len(part.positions)
    for p, f in objective_parts(part.name):
        a, b, c = p[f].transpose(1, 0, 2)
        n = np.zeros_like(p)
        for corners in f.T:
            np.add.at(n, corners, unit(np.cross(b-a, c-a)))
        points.append(p)
        faces.append(f+first)
        normals.append(unit(n))
        first += len(p)
    return replace(part.with_layers(position=np.vstack(points), normal=np.vstack(normals)), faces=np.vstack(faces))

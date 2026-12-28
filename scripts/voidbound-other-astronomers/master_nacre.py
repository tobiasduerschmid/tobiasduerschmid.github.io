"""Early dwellings grown from thick nacre.

A shell and its four mouths form one continuous skin. Each opening borrows
its outermost ring directly from the wall, turns back on itself at the
polished edge, then recesses into a darker, rounded room.
"""
from dataclasses import replace
from math import tau

import numpy as np
from numpy import cos, sin

from master_geometry import shading


# Angle, fraction of wall height and radius from the original city yard.
MOUTHS = ((.3, .42, .72), (2.2, .52, .60), (3.6, .38, .78), (5.1, .58, .52))
PHASE = np.random.default_rng(8).random(2)*tau
HEIGHT = 4.4
WALL, LIP, ROOM = (159, 11), (159, 0), (191, 11)


def shell_radius(angle, level, grade):
    body = 2.3*sin(np.pi*(.1+.9*level))**.62*(1-.42*level)
    swell = 1+.09*sin(2*angle+PHASE[0]+2.2*level)+.06*sin(3*angle+PHASE[1]-3*level)
    # Fourteen seasons of growth and two tactile necklaces of small pearls.
    rings = 14*tau*level+.34*sin(4*angle-5*level)+.16*cos(7*angle+level)
    swell += .006-.0035*cos(rings)
    beads = np.exp(-((level-.80)/.012)**2)+np.exp(-((level-.86)/.012)**2)
    knobs = np.exp(1.45*(cos(36*angle)-1)) if grade < 2 else .37
    return body*swell+.047*beads*knobs


def cylindrical(angle, level, radius):
    return np.stack((sin(angle)*radius, level*HEIGHT-1, cos(angle)*radius), axis=-1)


def strips(grid):
    """Each ring is counterclockwise looking in. No duplicated closing vertices."""
    along = np.roll(grid, -1, axis=1)
    a, b, c, d = grid[:-1], along[:-1], along[1:], grid[1:]
    return np.stack((a, b, c, a, c, d), axis=-1)


def cap(ring, center):
    return np.column_stack((np.full_like(ring, center), ring, np.roll(ring, -1)))


def cut_wall(grid, keep, azimuth, levels, door, radius):
    """Cut a rectangle and return its boundary in the mouth's own polar coordinates."""
    angle, level, size = door
    margin = size+.31
    left, right = np.searchsorted(azimuth, angle+np.array([-margin, margin])/radius)
    low, high = np.searchsorted(levels, level+np.array([-margin, margin])/HEIGHT)
    left, low = left-1, low-1
    if left < 0 or right >= len(azimuth) or not keep[low:high, left:right].all():
        raise ValueError('Mouth crosses another doorway or the wall seam')
    keep[low:high, left:right] = False
    edge = np.r_[grid[low, left:right], grid[low:high, right],
                 grid[high, right:left:-1], grid[high:low:-1, left]]
    rows, cols = np.unravel_index(edge, grid.shape)
    x, y = radius*(azimuth[cols]-angle), HEIGHT*(levels[rows]-level)
    return edge, np.unwrap(np.arctan2(y, x)), np.hypot(x, y)


def turned_section(grade):
    """Distance across and out from a door's centerline in multiples of lip thickness."""
    # The small shoulder travels up a broad bevel into a rounded roll.
    # The inside wall steepens and flares out again within the room.
    profile = np.array([
        [1.58, 0], [1.43, .03], [1.27, .12], [1.08, .36], [.94, .64],
        [.79, .84], [.58, 1.02], [.34, 1.13], [.08, 1.18], [-.18, 1.16],
        [-.42, 1.09], [-.61, .97], [-.79, .79], [-.93, .55], [-1.01, .30],
        [-1.04, 0], [-1.03, -.36], [-.98, -.75], [-.86, -1.2], [-.75, -1.75],
        [-.78, -2.3], [-1., -2.8], [-1.45, -3.21], [-2.2, -3.59],
    ])
    if grade == 2:
        profile = profile[[0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 23]]
    return profile.T[:, :, None]


def return_lip(door, radius, t, reach, grade):
    """Loft the wall patch into a mouth, retaining the angular order of its boundary."""
    angle, level, size = door
    thickness = .13*size+.05
    offset, lift = turned_section(grade)
    q = size+offset*thickness
    # Curved back to the alcove, with the centre of a lamp emerging from
    # its socket. Carry the same UVs around the turn and across the back.
    back = np.array([.86, .69, .52, .39, .28, .19, .11, .05])[:, None]
    q = np.vstack((q, q[-1]*back))
    lift = np.vstack((lift, -3.94+.35*back**2+.72*np.exp(-13*back**2)))
    # Transition from the rectangular boundary to the circular opening.
    blend = np.linspace(1., 0., (9, 6, 5)[grade])[1:-1, None]
    distance = np.vstack([q[0]+blend*(reach-q[0]), np.broadcast_to(q, (len(q), len(t)))])
    lift = np.r_[np.zeros((len(blend), 1)), lift]*thickness
    u = angle+distance*cos(t)/radius
    v = level+distance*sin(t)/HEIGHT
    # Twelve worn contact points are part of the shoulder, so a passing
    # highlight can round each knob without a dark seam underneath it.
    knobs = .039*np.exp(2.4*(cos(12*t)-1))*np.exp(-((distance-q[0])/.057)**2)
    wall = shell_radius(u, v, grade)
    # Ease across a fixed width. Basing the falloff on the rectangular cut
    # itself would carry its four corners into the highlights on the rim.
    easing = np.clip((size+.30-distance)/.39, 0., 1.)
    ring = wall+.32*easing**2*(3-2*easing)*(radius-wall)+lift+knobs
    points = cylindrical(u, v, ring)
    center = cylindrical(angle, level, radius-3.22*thickness)[None]
    kind = np.where(lift < -.60*thickness, ROOM, LIP)
    kind[:len(blend)] = WALL
    paint = np.vstack([np.repeat(kind, len(t), axis=0), ROOM])
    span = distance/size
    uv = np.stack((span*cos(t), span*sin(t)), axis=-1)
    coordinates = np.vstack([uv.reshape(-1, 2), [[0, 0]]])
    # Three radii across hold even the widest part of the turned lip.
    signed = np.rint(84*np.clip(coordinates, -1.5, 1.5))
    return np.vstack([points.reshape(-1, 3), center]), np.column_stack((paint, 128+signed))


def finish(points, normal, surface):
    """Pack the same nacre, window, openness and wear channels as the city shader."""
    x, y, z = points.T
    room = surface[:, 0] == ROOM[0]
    lip = surface[:, 1] == LIP[1]
    up = normal[:, 1]
    wear = 128+47*sin(2*x+z)*cos(3*y)+25*sin(7*x-2*y+5*z)
    open_sky = np.where(room, 26, 226+24*up)
    above = np.where(room, 14, 133+112*up)
    lamp = np.where(lip, 24, 4)
    light = np.column_stack((open_sky, above, lamp, wear)).astype(np.uint8)
    return dict(position=points, normal=normal, skin=surface.astype(np.uint8), light=light)


def dwelling(control):
    """Use the same anchor, orientation and grade names as the animated city."""
    grade = int(control.name[-1])
    sides, steps = ((216, 136), (144, 84), (72, 48))[grade]
    azimuth = -.46+np.arange(sides)*(tau/sides)
    levels = np.r_[np.arange(steps)/steps, 1-np.array([.45, .15, .035])/steps]
    u, v = np.meshgrid(azimuth, levels)
    body = cylindrical(u, v, shell_radius(u, v, grade)).reshape(-1, 3)
    points = [body, [[0, -1, 0], [0, HEIGHT-1, 0]]]
    paint = [np.tile((*WALL, 128, 128), (len(body)+2, 1))]
    grid = np.arange(len(body), dtype=np.int32).reshape(u.shape)
    keep = np.ones((len(levels)-1, sides), dtype=bool)
    faces = [cap(grid[0, ::-1], len(body)), cap(grid[-1], len(body)+1)]
    cursor = len(body)+2
    for door in MOUTHS:
        radius = shell_radius(*door[:2], grade)
        edge, t, reach = cut_wall(grid, keep, azimuth, levels, door, radius)
        rows, surface = return_lip(door, radius, t, reach, grade)
        points.append(rows)
        paint.append(surface)
        center = cursor+len(rows)-1
        rings = np.arange(cursor, center, dtype=np.int32).reshape(-1, len(edge))
        faces.extend([strips(np.vstack([edge, rings])).reshape(-1, 3), cap(rings[-1], center)])
        cursor = center+1
    faces.append(strips(grid)[keep].reshape(-1, 3))
    # Compact away all original points inside a cut before tracing visibility.
    used, ids = np.unique(np.vstack(faces).ravel(), return_inverse=True)
    faces = ids.reshape(-1, 3).astype(np.int32)
    p = np.vstack(points)[used].astype(np.float32)
    layers = finish(p, shading(p, faces), np.vstack(paint)[used])
    return replace(control, faces=faces, layers=layers)

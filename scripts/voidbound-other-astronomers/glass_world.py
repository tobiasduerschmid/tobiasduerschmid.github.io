"""The builders' air furnace, unfinished house and glass harp in the archive prints.

Adapted from the glass workshop. Dimensions and mounting points stay fixed
for the air bubble, players' hands and strings that glass-photos.mjs adds.
"""
from math import pi, tau

import bpy
import numpy as np
from numpy import sin, cos, exp

from glass_branch import grown, pearl, ring, smooth, wire
from pack import pack


HEIGHT = 9.2


def furnace():
    """Six roots support the scorched rim of a 2.1 metre air bubble."""
    limbs = []
    for angle in (np.arange(6)+.5)*tau/6:
        def at(radius, height, width, step=0):
            a = angle + step*tau/6
            return radius*cos(a), height, radius*sin(a), width

        limbs.append(smooth([at(1.075, 1.72, .014), at(1.10, 1.30, .026),
                             at(1.02, .84, .034), at(1.12, .38, .044),
                             at(1.50, .10, .055), at(2.05, -.10, .030)]))
        limbs.append(smooth([at(1.03, .86, .024), at(.88, 1.13, .017, .5), at(1.03, .86, .024, 1)]))
        limbs.append(smooth([at(1.02, .82, .020), at(.70, .80, .014), at(.42, .86, .016)]))
    limbs += [ring(1.72, 1.08, .020), ring(.86, 1.02, .018), ring(.86, .42, .017)]
    return grown('furnace', limbs, .006, 86000)


def burner():
    limbs = [smooth([(0, .80, 0, .05), (0, 1.0, 0, .030), (0, 1.13, 0, .052), (0, 1.17, 0, .056)])]
    for a in np.arange(6)*tau/6:
        limbs.append(smooth([(.42*cos(a), .86, .42*sin(a), .013),
                             (.2*cos(a), .84, .2*sin(a), .012), (0, .92, 0, .02)]))
    for x in (-.46, .46):
        for z in (-.27, .27):
            limbs.append(smooth([(x*2.6, .02, z*1.8, .022), (x*1.35, .05, z*1.1, .016),
                                 (x, .12, z, .014), (x, .46, z, .012)]))
        for y in (.12, .46):
            limbs.append([(x, y, -.27, .012), (x, y, 0, .011), (x, y, .27, .012)])
    return grown('burner', limbs, .004, 38000)


def combs():
    wires = [[(x+dx, .12, z), (x+dx, .46, z)] for x in (-.46, .46)
             for z in np.linspace(-.25, .25, 21) for dx in (-.02, .02)]
    return wire('combs', wires, .0035)


def radius(t):
    """Three curved storeys taper into a narrow spire."""
    taper = 1 - np.clip((t-.62)/.38, 0, 1)**1.4*.96
    belly = 1.9*sin(pi*np.clip(t/.80, 0, 1)**.72)**.8*(1-.38*t)
    floors = .20*cos(t*tau*3)*exp(-((t-.42)/.30)**2)
    return (.35+belly+floors)*taper


def on(a, t, out=0.):
    r = radius(t)+out
    return np.stack(np.broadcast_arrays(r*cos(a), HEIGHT*t+.5, r*sin(a)), -1)


def ribs():
    t = np.linspace(0, 1, 90)
    limbs = [np.c_[on(a, t), .052-.034*t] for a in np.arange(12)*tau/12]
    for level, width in ((.10, .05), (.30, .045), (.48, .040), (.66, .030)):
        limbs.append(ring(HEIGHT*level+.5, radius(level), width))
    for a in np.arange(5)*tau/5+.3:
        limbs.append(smooth([(*on(a, .06), .06), (1.5*cos(a), .35, 1.5*sin(a), .085),
                             (2.2*cos(a), -.2, 2.2*sin(a), .13)]))
    return grown('ribs', limbs, .013, 99000)


def net():
    """Two spiral directions, rings and uprights under the emerging skin."""
    t = np.linspace(.03, .95, 100)
    ways = [on(k*tau/48, t) for k in range(48) if k % 4]
    ways += [on(np.linspace(0, tau, 121), y) for y in np.linspace(.05, .93, 46)]
    ways += [on(k*tau/24+s*t*tau*.55, t) for k in range(24) for s in (-1, 1)]
    return wire('net', ways, .0055)


def shell():
    """The shell grows from the ribs inward, with irregular edges and round doors."""
    around, levels = 576, 336
    a, t = np.meshgrid(np.linspace(0, tau, around+1), np.linspace(.035, .93, levels+1))
    harmonics = ((3, 9, .4, 1., .10), (7, 21, 1.7, .3, .07), (13, 37, 2.2, 2., .05),
                 (29, 90, .3, 1.1, .03), (61, 170, 2., .6, .018))
    wave = sum(cos(a*n+p)*sin(t*m+q)*w for n, m, p, q, w in harmonics)
    rib = abs(((a/tau*12+.5) % 1)-.5)*2
    floor = np.min([abs(t-q) for q in (.10, .30, .48, .66)], 0)/.10
    front = .58+.42*exp(-(rib/.20)**2)+.20*exp(-(floor/.30)**2)+wave*1.3-.12*cos(a-1.2)
    keep = t[:-1, :-1] < front[:-1, :-1]*.62
    ripple = .010*sin(t*HEIGHT*46+1.5*sin(a*5))+.03*sin(pi*np.clip(rib, 0, 1))
    points = on(a, t, ripple).reshape(-1, 3)
    ix = np.arange(len(points)).reshape(t.shape)
    faces = np.stack([ix[:-1, :-1], ix[1:, :-1], ix[1:, 1:], ix[:-1, 1:]], -1)[keep]
    centers = points[faces].mean(1)
    doors = [on((k+.5)*tau/12, y) for y in (.20, .40) for k in range(0, 12, 3)]
    outside = np.min([np.linalg.norm(centers-d, axis=1) for d in doors], 0) > .42
    return pearl('shell', points, faces[outside])


def harp():
    """Two paired arches joined over a common root, with 22 small cross braces."""
    limbs = []
    q = np.linspace(0, pi, 79)
    for side in (-1, 1):
        arch = np.c_[side*(1.55+.55*sin(q)), 3.3*sin(q), 1.35*cos(q), .075-.030*sin(q)]
        twin = arch.copy()
        twin[:, 0] += side*.16*sin(q)
        twin[:, 1] += .13*sin(q)
        twin[:, 3] *= .5
        limbs.extend([arch, twin])
        for i in range(8, 72, 6):
            limbs.append([(*arch[i, :3], .022), (*twin[i, :3], .018)])
        for z in (-1.35, 1.35):
            limbs.append(smooth([(side*1.55, .02, z, .08), (side*1.9, -.12, z*1.25, .11),
                                 (side*2.5, -.3, z*1.5, .10)]))
            limbs.append(smooth([(side*1.55, .02, z, .07), (side*.8, .05, z*.72, .055),
                                 (0, .02, z*.55, .06)]))
    limbs.append([(0, .02, z, .055) for z in np.linspace(-.75, .75, 12)])
    return grown('harp', limbs, .011, 86000)


def write_controls(folder):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objects = [furnace(), burner(), combs(), ribs(), net(), shell(), harp()]
    pack('glass-world', {obj.name: obj for obj in objects}, about={'high': HEIGHT}, folder=folder)

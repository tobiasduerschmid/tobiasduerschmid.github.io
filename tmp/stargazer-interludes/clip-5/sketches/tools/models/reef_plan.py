"""The plan of the city: the way of the camera, the road of moving water, the arch, and where towers and free rocks stand so that they leave both ways open."""
import json
from pathlib import Path

import numpy as np

# Where the camera and the child swim in the take of 'reef', 'spots' and 'window'. js/reef-journey.mjs has the exact path.
ROUTE = np.array([(5., -7., 72.), (6., -8., 66.), (4., -11., 54.), (1., -13., 44.), (-2., -13., 34.), (-5., -10., 24.), (-9.5, -5., 14.), (-12., -.8, 5.), (-11., 0., 1.)])
# The middle of the road of moving water, in the direction in which it flows.
ROAD = np.array([(16., 4., 92.), (13.5, -1.5, 78.), (12.5, -6., 66.), (14., -8.8, 54.), (13.5, -10., 42.), (8., -9., 31.), (5.5, -6.5, 20.), (11., -3.5, 9.), (23., -2.5, 1.), (39., -4., -7.), (58., -7., -14.)])
# The arch: points with a radius each.
ARCH = np.array([(39., -11., 36., 5.5), (32., -5.5, 33., 4.), (25., -4.2, 29.5, 3.2), (20.5, -7., 25., 3.4), (18.5, -14., 21., 4.4)])
# Terraced gardens round the foot of two towers: which tower, radius of the uppermost wall, width of a terrace, how many.
GARDENS = [(8, 4.2, 2.3, 6), (12, 3., 1.9, 4)]
RISE = .42                              # how much higher each terrace lies than the one below it
CAPS = { 'drum':4.6, 'bulb':3.8, 'deck':4.2, 'ring':5., 'net':3.8 }


def between(p, way):
    """The shortest way from P to a line of points, as a vector towards P."""
    best = None
    for a, b in zip(way[:-1], way[1:]):
        d = b-a; t = np.clip(((p-a)@d)/(d@d), 0, 1); v = p-a-t*d
        if best is None or v@v < best@best: best = v
    return best

def gardens():
    """x, z, radius of the uppermost wall, width of a terrace, how many."""
    plan = towers(); return [(plan[k]['x'], plan[k]['z'], *rest) for k, *rest in GARDENS]

def towers():
    """The towers of reef_towers.json, moved aside where they would stand in the way."""
    plan = json.loads((Path(__file__).parent/'reef_towers.json').read_text())
    for _ in range(60):
        for t in plan:
            low = t['stack'][1] if t.get('stack') else -25.; wide = max([CAPS[k]*s for k, s in t['storeys']]+[t['stack'][0]*1.3 if t.get('stack') else 0]); push = np.zeros(2)
            for way, room in ((ROUTE, 2.6), (ROAD, 4.9)):
                for y in np.arange(low, low+t['shaft']+sum(6*s for _, s in t['storeys']), 2.):
                    v = between(np.array([t['x'], y, t['z']]), way); far = np.hypot(v[0], v[2])
                    if abs(v[1]) < 3.5 and far < wide+room: push += v[[0, 2]]/max(far, .1)*(wide+room-far)*.25
            for o in plan:
                if o is t: continue
                v = np.array([t['x']-o['x'], t['z']-o['z']]); far = np.hypot(*v); need = .78*(wide+max(CAPS[k]*s for k, s in o['storeys']))
                if far < need: push += v/max(far, .1)*(need-far)*.2
            t['x'] += float(np.clip(push[0], -1, 1)); t['z'] += float(np.clip(push[1], -1, 1))
    return plan

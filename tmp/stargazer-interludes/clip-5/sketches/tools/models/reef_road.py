"""The road of moving water: great slender hoops, grown like bone, that keep a stream together on its way through the city.

    tools/models/blend.sh light tools/models/reef_road.py"""
import math

import numpy as np

from reef_city import BRONZE, LAMP, NACRE, TWELVE, Yard, finished, spot
from reef_ground import heights
from reef_kit import ball, lathe, sheet, tube, way
from reef_plan import ROAD

RADIUS, APART = 3.3, 6.4


def wing(radius, long, thick, points):
    """The section of a hoop: thick in front, thin behind, so that the stream closes smoothly after it. y is the way of the stream."""
    t = np.linspace(0, 1, points); half = thick*(1.48*np.sqrt(t)-.63*t-1.758*t**2+1.42*t**3-.512*t**4); y = (t-.32)*long
    return np.concatenate([np.c_[radius+half[::-1], y[::-1]], np.c_[radius-.55*half[1:], y[1:]]])[::-1]

def hoop(yard):
    """A ring with twelve vanes that keep the water from turning. Where a vane begins the ring is thicker, as a branch is."""
    yard.add(lathe(wing(RADIUS, .86, .15, yard.steps(17, 9, 5)), yard.steps(144, 72, 36), wobble=lambda a, k: 1+.012*np.cos(6*a)**2), BRONZE)
    def vane(angle):
        n, m = yard.steps(9, 5, 3), yard.steps(9, 5, 4); rows = []
        for q in np.linspace(0, 1, n):
            reach = RADIUS+.02-.62*q; long = .50*(1-.55*q)+.35*(1-q)**6; thick = .040*(1-.6*q)+.10*(1-q)**5; s = wing(0, long, thick, m)[:-1]
            rows.append([spot(angle, reach, y+.10*q)+np.array([math.cos(angle), 0, -math.sin(angle)])*x for x, y in s])
        yard.add(sheet(np.array(rows), round_v=True), BRONZE)
    yard.around(vane, TWELVE); yard.ring(RADIUS-.61, .06, .035, .16, steps=yard.steps(96, 48, 24))
    if yard.fine:
        def bead(angle): yard.add(ball(.05, yard.steps(10, 6, 4)).scaled(1, 1.9, 1).moved(*spot(angle, RADIUS-.10, -.02)), LAMP, (math.degrees(angle)/30+.5)/12)
        yard.around(bead, TWELVE+15)

def seed(yard):
    """What they send along the road: a load in a shell like a seed, 2.3 m long, with its point behind."""
    k = np.linspace(0, 1, max(5, yard.steps(22, 12, 6))); r = .52*np.sin(np.pi*k**.72)**.8; y = (k-.42)*2.3; yard.add(lathe(np.c_[r.clip(.004), -y][::-1], yard.steps(36, 18, 10)), NACRE, .5/12, .5)
    def rib(angle): line = np.array([spot(angle+.5*q, a+.012, -b) for a, b, q in zip(r[1:-1], y[1:-1], k[1:-1])]); yard.add(tube(line, .022, yard.steps(6, 4, 3)), BRONZE)
    yard.around(rib, np.arange(6)*60.)

def stations():
    """The middle line of the road, how far along each of its points is, where the hoops stand, and which way the water flows there."""
    line = way(ROAD, .1); run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]; at = np.arange(2., run[-1], APART)
    there = lambda s: np.stack([np.interp(s, run, line[:, k]) for k in range(3)], 1); return line, run, there(at), (there(at+.2)-there(at-.2))/.4

def lines():
    """Every third hoop has a stalk that is rooted in the ground. The cords from hoop to hoop are drawn in js/reef-road.mjs, because they move with the road."""
    yard = Yard(2, 9); line, run, at, ahead = stations()
    for k in range(1, len(at), 3):
        x, y, z = at[k]; s = np.cross(ahead[k], (0, 1., 0)); s /= np.linalg.norm(s); foot = heights(np.array([[x, z]]))[0][:2].max()
        if foot > y-RADIUS-1 or foot < -45: continue
        bottom, top = np.array([x, foot-.5, z]), np.array([x, y-RADIUS-.05, z]); bow = way([bottom, bottom*.72+top*.28+s*.5, bottom*.3+top*.7+s*.35, top], .5); q = np.linspace(0, 1, len(bow))
        yard.add(tube(bow, .085+.24*(1-q)**9+.10*q**14, 12), BRONZE)
        for b in range(5):
            a = b*1.257+k; o = np.array([math.sin(a), 0, math.cos(a)]); root = way([bow[0]+(0, 1.1, 0), bow[0]+.35*o+(0, .6, 0), bow[0]+1.2*o+(0, .25, 0), bow[0]+1.9*o-(0, .5, 0)], .25); yard.add(tube(root, np.linspace(.12, .05, len(root)), 7), BRONZE)
        for hand in (-1, 1): fork = way([top-(0, 1.3, 0), top+s*hand*.55-(0, .55, 0), top+s*hand*1.15+(0, .22, 0)], .15); yard.add(tube(fork, np.linspace(.07, .05, len(fork)), 7), BRONZE)
    return yard


if __name__ == '__main__':
    from reef_store import store
    made = {}
    for fine, rays in ((2, 64), (1, 32), (0, 16)):
        for name, make in (('hoop', hoop), ('seed', seed)): yard = Yard(fine, 3); make(yard); made[f'{name}-{2-fine}'] = finished(yard, rays)
    made['lines'] = finished(lines(), 24); line, run, at, ahead = stations(); rounded = lambda v: [[round(float(x), 3) for x in p] for p in v]
    even = np.stack([np.interp(np.linspace(0, run[-1], 257), run, line[:, k]) for k in range(3)], 1)
    store('reef-road', made, { 'radius':RADIUS, 'first':2., 'apart':APART, 'length':round(float(run[-1]), 2), 'line':rounded(even), 'hoops':rounded(at) }, sharp=40)

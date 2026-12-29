"""The houses of the builders: round storeys, each closed from above and from below by a shell of twelve petals, the stems and spires that make towers of them, and what is hung between the towers.

    tools/models/blend.sh light tools/models/reef_city.py

The storeys are written once in three forms: near, middle and far. js/city.mjs stacks them, so that no two towers are alike; "about" says where.
Two attributes: "light" (open sky, light from above, lamplight, wear) and "skin" (what it is made of, which window, chance, how high in the pane)."""
import math
import sys

import numpy as np

from reef_kit import Shape, ball, fbm_at, frames, girder, joined, lathe, light, sheet, tube, way
from reef_plan import ROAD, ROUTE, between, gardens, towers as planned

# What a part is made of. OLD is thick nacre through which hardly any light comes; ROOM is the inside of such a house, seen through its mouth.
BRONZE, ROOF, NACRE, LAMP, STONE, OLD, ROOM = (k/8 for k in range(7))
TWELVE, TAU_ = np.arange(12)*30., 2*math.pi


class Yard:
    """Collects the parts of one storey. FORM: 2 near the camera, 1 in the middle, 0 far away and for shadows."""
    def __init__(self, form, seed): self.form, self.fine, self.parts, self.dice = form, 2 if form == 2 else 0, [], np.random.default_rng(seed)
    def steps(self, near, middle, far): return (far, middle, near)[self.form]
    def add(self, shape, kind, window=0., height=.5):
        n = len(shape.p); shape.painted('skin', np.c_[np.full(n, kind), np.full(n, window), np.full(n, self.dice.random()), np.broadcast_to(height, n)]); self.parts.append(shape); return shape
    def ring(self, radius, y, wide, deep, kind=BRONZE, steps=None):
        """A hoop with a rectangular section."""
        steps = steps or self.steps(60, 30, 16); e = min(wide, deep)*.22; a, b = radius-wide/2, radius+wide/2; lo, hi = y-deep/2, y+deep/2
        profile = [(a, lo+e), (a+e, lo), (b-e, lo), (b, lo+e), (b, hi-e), (b-e, hi), (a+e, hi), (a, hi-e), (a, lo+e)] if self.fine else [(a, lo), (b, lo), (b, hi), (a, hi), (a, lo)]
        return self.add(lathe(profile, steps), kind)
    def around(self, make, angles):
        for angle in angles: make(math.radians(angle))


def out(angle): return np.array([math.sin(angle), 0., math.cos(angle)])
def spot(angle, radius, y): return np.array([math.sin(angle)*radius, y, math.cos(angle)*radius])


class Wall:
    """A round wall whose radius changes with height. Panes, ribs and round openings lie on it."""
    def __init__(self, low, high, radius): self.low, self.high, self.radius = low, high, radius
    def at(self, angle, v, lift=0.):
        angle, v = np.broadcast_arrays(np.asarray(angle, float), np.asarray(v, float)); r = self.radius(v)+lift; return np.stack([np.sin(angle)*r, self.low+(self.high-self.low)*v, np.cos(angle)*r], -1)


def pane(yard, wall, a, b, low, high, window, thick=.018):
    """A thin curved piece of nacre in its frame, not quite flat."""
    n, m = yard.steps(5, 2, 1), yard.steps(5, 3, 2); u, v = np.meshgrid(np.linspace(a, b, n+1), np.linspace(low, high, m+1), indexing='ij'); swell = .05*np.sin(np.pi*(u-a)/(b-a))*np.sin(np.pi*(v-low)/(high-low))*(yard.dice.random()*1.6-.5)
    for lift, turn in ((thick/2, 1), (-thick/2, -1))[:1 if not yard.form else 2]:
        net = wall.at(u, v, lift+swell); yard.add(sheet(net if turn < 0 else net[::-1]), NACRE, window, (v if turn < 0 else v[::-1]).ravel())

def porthole(yard, wall, a, b, low, high, size, filled=None):
    """A bay of metal with a round opening, wide enough to swim through, and a rolled rim to hold on to. FILLED: the number of a window if nacre fills it."""
    middle, half = (a+b)/2, (low+high)/2; tall = wall.high-wall.low; r = wall.radius(half); wide = (b-a)*r/2; high_ = (high-low)*tall/2; size = min(size, .9*min(wide, high_)); steps = yard.steps(28 if size > .5 else 18, 18, 8); t = np.arange(steps)*2*math.pi/steps; c, s = np.cos(t), np.sin(t)
    reach = np.minimum(wide/np.maximum(np.abs(c), 1e-6), high_/np.maximum(np.abs(s), 1e-6)); place = lambda x, y, lift: wall.at(middle+x/r, half+y/tall, lift)
    rows = [place(c*k, s*k, l) for k, l in ((reach, .02), (np.minimum(reach, size*1.0+.10), .02), (size+.0, .02))]; back = [place(c*k, s*k, -.02) for k in (size, reach)]; yard.add(sheet(np.array(rows+back), round_v=True), BRONZE)
    if not yard.form: return
    line = place(c*(size+.01), s*(size+.01), .03); line = np.vstack([line, line[:1]]); across = .045*size+.02; yard.add(tube(line, across, yard.steps(6, 3, 3), caps=False), BRONZE)
    if filled is not None:
        rows = np.array([place(c*k*size, s*k*size, .05*(1-k*k)) for k in ((.0, .5, 1.) if yard.fine else (0., 1.))]); yard.add(sheet(rows[::-1], round_v=True), NACRE, filled, half); yard.add(sheet(rows, round_v=True), NACRE, filled, half)


def shell(yard, y, radius, rise, neck, reach, up=1):
    """Half of what closes a storey: twelve petals that grow out of the neck as one skin, swell, part from each other and close in again towards the middle, where they end in soft points.
    The other half is the same from the other side. Their points meet, and between them twelve tall openings are left, like lenses, through which the light falls out.
    UP: 1 for the half above, -1 for the one below. Y is the height of its shoulder, RISE from there to the neck, REACH from there to the points."""
    q = np.array(yard.steps(np.r_[np.linspace(0, .3, 4), np.linspace(.38, .72, 8), np.linspace(.79, 1, 5)], (0, .16, .3, .42, .52, .64, .78, .9, 1), (0, .2, .38, .52, .72, 1))); n, m = len(q), yard.steps(6, 4, 2); v = np.linspace(-1, 1, m+1)
    # From the neck (q = 0) over the shoulder (q = .55) to the point (q = 1).
    bend = q/.55; outer = neck+(radius-neck)*np.sin(np.minimum(bend, 1)*math.pi/2)**.85; below = np.maximum(q-.55, 0)/.45; far = outer-radius*.13*below**1.7
    high = np.where(q < .55, rise*np.cos(np.minimum(bend, 1)*math.pi/2).clip(0)**.9, -reach*below**1.12); wide = math.pi/12*np.where(q < .38, 1., np.clip((1-q)/.62, 0, 1)**1.75); wide[-1] = .012
    def petal(angle):
        a = angle+wide[:, None]*v; cup = .085*radius*np.sin(np.pi*np.clip(q, 0, 1)**.8)[:, None]*(1-v*v); r = far[:, None]+cup*np.clip(q*2, .2, 1)[:, None]; h = high[:, None]+cup*np.clip(1-1.6*q, 0, 1)[:, None]
        place = lambda lift: np.stack([np.sin(a)*(r+lift), y+up*(h+.4*lift), np.cos(a)*(r+lift)], -1); level = np.repeat(1-q, m+1); skin = place(0.); turn = up < 0
        yard.add(sheet(skin[::-1] if turn else skin), ROOF, 0, level[::-1] if turn else level)
        if yard.form == 2: inner = place(-.07); yard.add(sheet(inner if turn else inner[::-1]), ROOF, 0, level if turn else level[::-1])
        if yard.form == 0: return
        # The rib in the middle runs on over the neck into the next storey.
        spine = skin[:, m//2]+out(angle)*.025; yard.add(tube(spine, np.linspace(.075, .02, n), yard.steps(6, 3, 3), caps=False), BRONZE)
        if yard.form == 2: edge = np.vstack([skin[5:, 0], skin[5:, -1][::-1]]); yard.add(tube(edge, .030, 5, caps=False), BRONZE)
    yard.around(petal, TWELVE)

def closed(yard, h, radius, rise, neck, low_radius=None, share=.47):
    """Both halves round a wall of height H. SHARE: how far down each reaches."""
    shell(yard, h-.02*h, radius, rise+.02*h, neck, h*share, 1); shell(yard, .02*h, low_radius or radius*.96, .62*rise+.45, neck, h*share, -1)

def inside(yard, radius, low, high):
    """The lamp in the middle of the room, and the poles, shelves and hung nets that one sees before it."""
    yard.add(lathe([(.02, low+.05), (.02, high)], 6), BRONZE)
    yard.add(ball(.26, yard.steps(16, 12, 6)).scaled(1, 1.25, 1).moved(y=(low+high)/2+.2), LAMP)
    if yard.form < 2: return
    for k in range(5):
        a, r = yard.dice.random()*6.28, radius*(.45+.3*yard.dice.random()); yard.add(tube(np.array([spot(a, r, low), spot(a, r, high)]), .03, 5, caps=False), BRONZE)
        y = low+(high-low)*(.2+.5*yard.dice.random()); yard.add(lathe([(0, y-.02), (.35, y-.02), (.37, y), (.35, y+.02), (0, y+.02)], 14).moved(*spot(a, r, 0)), BRONZE)

def neck(yard, y, radius, tall):
    """The narrow waist between two storeys. The twelve ribs of the shells run through it and turn by half a petal on their way."""
    yard.add(lathe([(radius*.62, y-.2), (radius*.45, y+tall*.5), (radius*.62, y+tall+.1)], yard.steps(20, 8, 6)), BRONZE)
    if not yard.form: return
    def strand(angle): line = np.array([spot(angle+math.pi/12*q, radius*(1.02-.42*math.sin(math.pi*q)), y-.04+(tall+.08)*q) for q in np.linspace(0, 1, yard.steps(8, 4, 3))]); yard.add(tube(line, .062, yard.steps(6, 3, 3), caps=False), BRONZE)
    yard.around(strand, TWELVE if yard.form == 2 else TWELVE[::2])

def bows(yard, wall, a, b, top):
    """Two thin arches that cross in a bay, as in the panes of the lantern."""
    q = np.linspace(0, 1, yard.steps(12, 8, 3))
    for start, end in ((a, b), (b, a)): yard.add(tube(wall.at(start+(end-start)*.82*(1-np.cos(q*1.45))/(1-math.cos(1.45)), top*np.sin(q*1.45)/math.sin(1.45), .035), (.024 if yard.form == 2 else .034), yard.steps(5, 3, 3), caps=False), BRONZE)

# ---------------------------------------------------------------- the four kinds, all about 3 m in radius, from the floor (y = 0) up
def ribs(yard, wall, angles, wide=.11, deep=.16, steps=(9, 4, 3)):
    if not yard.form: return
    v = np.linspace(-.02, 1.02, yard.steps(*steps))
    def rib(angle): line = wall.at(angle, v, .02); yard.add(girder(line, wide, deep, .015, out(angle)) if yard.form == 2 else tube(line, .075, 3, caps=False), BRONZE)
    yard.around(rib, angles)

def drum(yard):
    """Panes in two rows between twelve ribs. Three bays are open."""
    r, h = 3., 2.7; wall = Wall(.10, h, lambda v: r*(.86+.05*np.sin(np.pi*np.clip(v, 0, 1)))); closed(yard, h, 4.0, 1.35, .5); ribs(yard, wall, TWELVE)
    for k in range(12):
        a, b = math.radians(30*k)+.022, math.radians(30*k+30)-.022
        if k in (1, 5, 8): porthole(yard, wall, a, b, .02, .98, .66)
        else:
            pane(yard, wall, a, b, .02, .98, (k+.5)/12)
            if yard.form: bows(yard, wall, a, b, 1.)
    for v in (.0, 1.): yard.ring(wall.radius(v)+.01, wall.low+(wall.high-wall.low)*v, .12, .10)
    inside(yard, 2.4, .1, h); neck(yard, h+1.4, .5, .9)

def bulb(yard):
    """A swelling wall of tall panes. Its bays end in arches."""
    r, h = 2.7, 3.4; wall = Wall(.10, h, lambda v: r*(.70+.32*np.sin(np.pi*(.12+.80*np.clip(v, -.05, 1.05))))); closed(yard, h, 3.5, 1.6, .42); ribs(yard, wall, TWELVE, .10, .17)
    for k in range(12):
        a, b = math.radians(30*k)+.022, math.radians(30*k+30)-.022
        if k in (3, 9): porthole(yard, wall, a, b, .16, .74, .68); continue
        pane(yard, wall, a, b, .02, .98, (k+.5)/12)
        if yard.form: bows(yard, wall, a, b, .86)
    for v in (.0, 1.): yard.ring(wall.radius(v)+.01, wall.low+(wall.high-wall.low)*v, .10, .08)
    inside(yard, 2., .1, h); neck(yard, h+1.6, .42, 1.1)

def deck(yard):
    """No walls: a lamp, posts, a double rail, and nets hung up between the posts."""
    r, h = 3.1, 2.3; wall = Wall(.05, h, lambda v: r*(.90-.10*np.clip(v, 0, 1)**2)); closed(yard, h, 3.8, 1.05, .5); ribs(yard, wall, TWELVE, .07, .09)
    for v in (.92,): yard.ring(wall.radius(v), wall.low+(wall.high-wall.low)*v, .08, .12)
    if yard.fine:
        for k in (2, 6, 7, 10):                                # a net is a grid of thin cords that sags
            a, b = math.radians(30*k), math.radians(30*k+30); n = yard.steps(7, 4, 2); sag = lambda u, v: wall.at(a+(b-a)*u, .92-.62*v+.12*(2*u-1)**2*v, -.25*np.sin(np.pi*u)*np.sin(np.pi*v))
            for q in np.linspace(0, 1, n): t = np.linspace(0, 1, 9); yard.add(tube(sag(t, np.full(9, q)), .011, 3, caps=False), BRONZE); yard.add(tube(sag(np.full(9, q), t), .011, 3, caps=False), BRONZE)
    inside(yard, 1.6, .05, h); neck(yard, h+1.0, .5, .8)

def ring(yard):
    """A low storey of metal with twenty-four round windows."""
    r, h = 3.3, 1.5; wall = Wall(.10, h, lambda v: r*(.90+.04*np.sin(np.pi*np.clip(v, 0, 1)))); closed(yard, h, 4.4, 1.15, .55, share=.2); ribs(yard, wall, TWELVE, .09, .13, (5, 3, 2))
    if yard.fine:
        for k in range(24): a = math.radians(15*k); porthole(yard, wall, a+.012, a+math.radians(15)-.012, .02, .98, .34, (k % 12+.5)/12)
    else:
        for k in range(12): a = math.radians(30*k); pane(yard, wall, a+.05, a+math.radians(30)-.05, .25, .75, (k+.5)/12)
        yard.ring(r*.90, .28, .06, .5); yard.ring(r*.90, h-.1, .06, .5)
    for v in (.0, 1.): yard.ring(wall.radius(v)+.02, wall.low+(wall.high-wall.low)*v, .13, .10)
    inside(yard, 2.6, .1, h); neck(yard, h+1.05, .55, .9)

def net(yard):
    """A storey that is still growing: a fine net under a weak current, and nacre that has begun to close on it from below."""
    h = 4.6; wall = Wall(.05, h, lambda v: 2.75*np.sqrt(np.clip(1-(1.06*np.clip(v, 0, 1)-.22)**2, .02, 1))); shell(yard, .3, 3.1, 1.1, .42, 1.2, -1); n = yard.steps(36, 14, 8); v = np.linspace(0, .97, yard.steps(13, 6, 4))
    for k in range(n):
        for turn in (-1, 1): a = k*TAU_/n; yard.add(tube(wall.at(a+turn*v*1.1, v), .013 if yard.fine > 1 else .02, 4 if yard.fine else 3, caps=False), BRONZE)
    for q in np.linspace(.08, .95, yard.steps(9, 5, 3)): t = np.linspace(0, TAU_, yard.steps(49, 25, 13)); yard.add(tube(wall.at(t, np.full(len(t), q)), .016, 4 if yard.fine else 3, caps=False), BRONZE)
    for k in range(12):
        a, b = math.radians(30*k), math.radians(30*k+30); top = .18+.26*yard.dice.random(); pane(yard, wall, a, b, .02, top, (k+.5)/12)
        if yard.fine:                                           # the edge at which it is growing just now
            t = np.linspace(a, b, 9); yard.add(tube(wall.at(t, np.full(9, top)), .022, 4, caps=False), LAMP, (k+.5)/12)
    ribs(yard, wall, TWELVE, .06, .08); inside(yard, 1.4, .05, 2.2)

RIMS = { 'net':(2.4, .1), 'drum':(4., 2.65), 'bulb':(3.5, 3.33), 'deck':(3.8, 2.25), 'ring':(4.4, 1.47) }      # radius and height of the shoulder of the upper shell, where ropes are tied
STOREYS = { 'drum':(drum, 5.0, .75), 'bulb':(bulb, 6.1, .6), 'deck':(deck, 4.1, .5), 'ring':(ring, 3.45, .55), 'net':(net, 4.6, .6) }      # how far above its floor its neck ends, how deep its bowl is below the floor


def spire(yard, tall=6.):
    """The end of a tower: a rose, rings that get smaller, and a long needle."""
    k = np.linspace(0, 1, yard.steps(14, 8, 4)); yard.add(lathe(np.c_[.42*(1-k)**1.8+.018, tall*k], yard.steps(20, 10, 6)), BRONZE)
    for y, r in ((.55, .62), (1.0, .46), (1.4, .33), (2.4, .2)):
        yard.ring(r, y, .07, .07, steps=yard.steps(36, 18, 9))
        if yard.fine:
            def spoke(angle): yard.add(tube(np.array([spot(angle, .1, y), spot(angle, r, y)]), .018, 4, caps=False), BRONZE)
            yard.around(spoke, np.arange(6)*60.)
    yard.add(ball(.085, yard.steps(12, 8, 5)).moved(y=1.95), LAMP)

def stem(yard):
    """One metre of the shaft that carries a tower. It is stretched to the length that is needed, so nothing on it runs across."""
    yard.add(lathe([(.30, 0), (.30, 1)], yard.steps(18, 10, 6)), BRONZE)
    def rod(angle): yard.add(tube(np.array([spot(angle, .46, 0), spot(angle, .46, 1)]), .055, yard.steps(7, 4, 3), caps=False), BRONZE)
    yard.around(rod, np.arange(6)*60.)

def collar(yard):
    """Holds the rods of a stem together."""
    yard.ring(.47, 0, .17, .16, steps=yard.steps(30, 18, 9)); yard.ring(.36, 0, .12, .05, steps=yard.steps(30, 18, 9))

def foot(yard):
    """Twelve roots of metal that hold on to the rock, on a plinth of old stone."""
    def root(angle):
        far = 1.5+.8*yard.dice.random(); line = way([spot(angle, .42, 1.9), spot(angle, .52, .9), spot(angle, .95, .25), spot(angle+.1*yard.dice.normal(), far, -.25), spot(angle, far+.35, -1.3)], yard.steps(.16, .5, .9))
        yard.add(girder(line, np.linspace(.12, .20, len(line)), np.linspace(.12, .16, len(line)), .02, out(angle)+(0, .6, 0)) if yard.form == 2 else tube(line, .09, 3), BRONZE)
    yard.around(root, TWELVE if yard.form else TWELVE[::2]); yard.ring(.56, .95, .12, .14, steps=yard.steps(36, 18, 9))
    yard.add(lathe([(1.35, -1.2), (1.3, -.25), (1.12, -.05), (.6, .02), (.0, .04)], yard.steps(30, 16, 8), wobble=lambda a, i: 1+.05*np.sin(3*a+i)+.04*np.sin(7*a+2*i)), STONE)

def old(yard):
    """One of the first houses: thick nacre that has grown without a plan, with round mouths worn smooth by many hands. Bands of twelve knobs run round it, made to be felt."""
    k = np.linspace(0, 1, yard.steps(34, 12, 7)); body = 2.3*np.sin(np.pi*np.clip(.10+.90*k, 0, 1))**.62*(1-.42*k); high = 4.4*k-1.; own = yard.dice.random(6)*TAU_
    lump = lambda a, i: 1+.09*np.sin(2*a+own[0]+2.2*k[i])+.06*np.sin(3*a+own[1]-3*k[i])+(.012*np.abs(np.sin(14*k[i]*np.pi)) if yard.fine else 0)
    yard.add(lathe(np.c_[body.clip(.02), high], yard.steps(60, 24, 12), wobble=lump), OLD, .5/12, .5); wall = Wall(-1., 3.4, lambda v: np.interp(v, k, body))
    for a, v, size in ((.3, .42, .72), (2.2, .52, .60), (3.6, .38, .78), (5.1, .58, .52)):
        i = np.searchsorted(k, v); swell = float(lump(np.array(a), np.array(i))); r = float(wall.radius(v))*swell; t = np.linspace(0, TAU_, yard.steps(31, 13, 8)); place = lambda q, lift: np.stack([np.sin(a+q*np.cos(t)/r)*(r+lift), -1+4.4*v+q*np.sin(t), np.cos(a+q*np.cos(t)/r)*(r+lift)], -1)
        yard.add(tube(place(size, .03), .13*size+.05, yard.steps(8, 4, 3), caps=False), OLD, 0, .5); yard.add(sheet(np.array([place(size*q, .05-.10*q) for q in (1., .6, .02)]), round_v=False), ROOM, .5/12, .5)
        if yard.fine > 1:
            for q in range(12): b = q*TAU_/12; p = np.array([math.sin(a+1.32*size*math.cos(b)/r)*(r-.01), -1+4.4*v+1.32*size*math.sin(b), math.cos(a+1.32*size*math.cos(b)/r)*(r-.01)]); yard.add(ball(.055, 8).moved(*p), OLD, 0, .5)
    if yard.fine:
        for v in (.80, .86):
            for q in range(36): b = q*TAU_/36; i = min(len(k)-1, int(v*(len(k)-1))); r = float(wall.radius(v))*float(lump(np.array(b), np.array(i))); yard.add(ball(.05, 7).moved(r*math.sin(b), -1+4.4*v, r*math.cos(b)), OLD, 0, .5)

SMALL = { 'old':old, 'spire':spire, 'stem':stem, 'collar':collar, 'foot':foot }


def finished(yard, rays):
    """Everything as one mesh, with the light that reaches it. The panes and the lamp shine."""
    shape = joined(yard.parts); kind = shape.paint['skin'][shape.t[:, 0], 0]
    shine = np.where(kind == NACRE, .32, 0.)+np.where(kind == LAMP, 2.2, 0.)+np.where(kind == ROOM, .5, 0.); got = light(shape, rays=rays, reach=5., lift=.012, lamp=shine)
    worn = np.clip(.5+.5*fbm_at(shape.p, .9, 4, 91), 0, 1); shape.painted('light', np.c_[got[:, 0], got[:, 1].clip(0, 1), (got[:, 2]*1.5).clip(0, 1), worn]); return shape


# ---------------------------------------------------------------- where the towers stand
def hung(a, b, sag, step=.35):
    n = max(16, int(np.linalg.norm(np.subtract(b, a))/step)); t = np.linspace(0, 1, n)[:, None]; line = np.asarray(a, float)*(1-t)+np.asarray(b, float)*t; line[:, 1] -= 4*sag*(t*(1-t))[:, 0]; return line

def links(towers, dice, plain=False):
    """Bridges to follow from house to house: two cables, a lattice between them, a rail above, small lamps; and plain ropes. PLAIN: for a small computer."""
    yard, lamps = Yard(2, 5), []; sides, wide_step = (3, .9) if plain else (5, .55)
    def bridge(a, b, sag):
        """A sinew: three strands that wind about each other, held apart by small rings, with a lamp in every second one."""
        line = hung(a, b, sag, wide_step); ahead, side, over = frames(line); run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]; q = run/run[-1]; wide = .34*np.sin(np.pi*q).clip(0)**.35+.03
        for k in range(3): w = run*1.1+k*TAU_/3; yard.add(tube(line+(side*np.cos(w)[:, None]+over*np.sin(w)[:, None])*wide[:, None], .040, sides), BRONZE)
        for n, k in enumerate(range(2 if plain else 3, len(line)-2, 3 if plain else 4)):
            t = np.linspace(0, TAU_, 13)[:, None]; plain or yard.add(tube(line[k]+(side[k]*np.cos(t)+over[k]*np.sin(t))*wide[k]*1.02, .020, 4, caps=False), BRONZE)
            if n % 2 == 0: lamps.append(line[k]); yard.add(ball(.062, 4 if plain else 8).moved(*line[k]), LAMP, dice.random())
    def rope(a, b, sag): yard.add(tube(hung(a, b, sag, 2. if plain else .45), .024+.014*dice.random(), 3 if plain else 5), BRONZE)
    floors = [(i, np.array(at), size, kind) for i, t in enumerate(towers) for kind, size, at in t['storeys']]; done = set()
    for i, p, size, kind in floors:
        near = sorted(((np.linalg.norm(q-p), j, q, s, k) for j, q, s, k in floors if j != i and abs(q[1]-p[1]) < 4.5), key=lambda v: v[0])[:3]
        for d, j, q, s, other in near:
            pair = (min(i, j), max(i, j))
            if pair in done or d > 27 or d < 3*(size+s)+2.5: continue
            done.add(pair); flat = (q-p)*(1, 0, 1); flat /= np.linalg.norm(flat); far = d-3*(size+s)
            if len(done) % 5 < 3: bridge(p+flat*(3*size+.05), q-flat*(3*s+.05), .035*far+.4)
            if len(done) % 5 > 1 and 'net' not in (kind, other):
                (ra, ya), (rb, yb) = RIMS[kind], RIMS[other]; rope(p+flat*ra*size+(0, ya*size, 0), q-flat*rb*s+(0, yb*s, 0), .05*far+.3)
    return yard, lamps

def placed(dice):
    """The heights of all storeys, from the list and from the ground below it."""
    from reef_ground import heights
    out_ = []
    for t in planned():
        x, z, shaft, storeys, lean = (t[k] for k in ('x', 'z', 'shaft', 'storeys', 'lean'))
        rock, sand, _, _ = heights(np.array([[x, z]], float))[0]; foot_ = max(rock, sand)-.1; y = foot_+shaft; at = lambda y: [round(float(v), 3) for v in (x+lean[0]*(y-foot_), y, z+lean[1]*(y-foot_))]
        tower = { 'foot':at(foot_), 'turn':round(float(dice.random()*6.28), 3), 'lean':lean, 'chance':round(float(dice.random()), 4), 'storeys':[] }
        for kind, size in storeys: _, tall, deep = STOREYS[kind]; y += deep*size*.85; tower['storeys'].append([kind, size, at(y)]); y += tall*size
        tower['top'] = at(y); out_.append(tower)
    return out_


def old_houses(dice, plan):
    """They stand close together at the foot of the free rocks and on the ledges, where the first people lived."""
    from reef_ground import heights
    out_ = []
    for t in plan:
        if not t.get('stack'): continue
        for k in range(5):
            a = dice.random()*TAU_; r = t['stack'][0]*(1.05+.35*dice.random())+1.5; x, z = t['x']+r*math.cos(a), t['z']+r*math.sin(a); rock, sand = heights(np.array([[x, z]]))[0][:2]; y = max(rock, sand); size = .5+.45*dice.random()
            if sand < -900 or rock > sand+3 or any(math.hypot(x-o[0], z-o[2]) < 2.1*(size+o[3]) for o in out_) or min(np.linalg.norm(between(np.array([x, y+2, z]), ROUTE)), np.linalg.norm(between(np.array([x, y+2, z]), ROAD))-2.5) < 3.4: continue
            out_.append([round(float(v), 3) for v in (x, y+.55*size, z, size, dice.random()*TAU_, dice.random())])
    return out_

def garden_walls():
    """The low walls that hold the terraces, laid by hand and long since grown together."""
    from reef_ground import heights
    yard = Yard(1, 6)
    for x, z, first, wide, many in gardens():
        for k in range(many):
            r = first+k*wide; a = np.linspace(0, TAU_, int(r*TAU_/.45)); r = r+.10*np.sin(3*a+k)+.06*np.sin(11*a+2*k); p = np.c_[x+r*np.cos(a), z+r*np.sin(a)]; own = heights(p); free = own[:, 0] < own[:, 1]+.2; y = np.maximum(own[:, 1], -40)
            for part in np.split(np.arange(len(a)), np.flatnonzero(np.diff(free.astype(int)))+1):
                if free[part[0]] and len(part) > 5: line = np.c_[p[part, 0], y[part]+.10, p[part, 1]]; q = np.linspace(0, 1, len(line)); yard.add(girder(line, .30+.05*np.sin(q*60), .62, .11, (0, 1., 0)), STONE)
    return yard

def build(rays=(80, 40, 24)):
    made = {}
    for fine, rays_ in zip((2, 1, 0), rays):
        for number, (name, make) in enumerate([(k, v[0]) for k, v in STOREYS.items()]+list(SMALL.items())):
            yard = Yard(fine, number+3); make(yard); made[f'{name}-{2-fine}'] = finished(yard, rays_)
    return made


if __name__ == '__main__':
    from reef_store import store
    dice = np.random.default_rng(4); towers = placed(dice); made = build(); yard, lamps = links(towers, dice); made['links'] = finished(yard, 24); made['links-plain'] = finished(links(towers, np.random.default_rng(8), True)[0], 16); made['walls'] = finished(garden_walls(), 24)
    store(sys.argv[1] if len(sys.argv) > 1 else 'reef-city', made, { 'towers':towers, 'old':old_houses(dice, planned()), 'deep':{ k:v[2] for k, v in STOREYS.items() } }, sharp=lambda name: 35 if name.endswith('-0') or name in ('links', 'walls') else 72)

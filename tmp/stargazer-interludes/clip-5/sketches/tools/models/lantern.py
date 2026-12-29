"""The observatory of the builders, from outside and inside: lantern_room.py builds it and what stands in it.

Metres, middle of the room at (0,0,0), the city on +z, the trench on -z. Twelve ribs stand at 15, 45, 75 ... degrees, so that a bay lies on each axis:
bay 0 looks at the city, bay 6 at the trench. In bay 6 is the round opening through which the builders come in."""
import math

import numpy as np

from lantern_kit import TAU, Heap, ball, flat_bar, frame, moved, ring_way, round_bar, smooth_way, unit, vec

HALF, WALL = 3.75, 6.70                 # half the height of the wall, and its radius at the upper and the lower edge
RIBS = [math.radians(15+30*k) for k in range(12)]
NACRE, CLEAR, ENTRY = (-2, -1, 0, 1, 2), (3, 4, 5, 7, 8, 9), 6
ENTRY_RADIUS = 1.52                     # of the clear opening
RINGS_AT = (-4.6, -.9, -2.0)           # middle of the instrument of rings
CABLES = 2.2


# ---------------------------------------------------------------- the shape of the room
def wall(y): return WALL+.35*(1-(np.asarray(y)/HALF)**2)
def dome(r): return HALF+2.1*np.sqrt(np.maximum(0., 1-(np.asarray(r)/WALL)**2))

def on_wall(angle, y, out=0.):
    r = wall(y)+out; return np.stack(np.broadcast_arrays(r*np.sin(angle), y, r*np.cos(angle)), -1)

def radial(angle): return np.stack(np.broadcast_arrays(np.sin(angle), 0., np.cos(angle)), -1)

def meridian(reach=1.2, step=.26):
    """Half a rib in (radius, height), from the rose in the floor to the rose in the ceiling, with the direction out of the room."""
    t = np.linspace(math.acos(reach/WALL), 0, 60); up = np.c_[WALL*np.cos(t), HALF+2.1*np.sin(t)]; y = np.linspace(HALF, 0, 24)[1:]; half = np.r_[up, np.c_[wall(y), y]]
    line = np.r_[half, (half*[1, -1])[::-1][1:]][::-1]; run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    at = np.linspace(0, run[-1], int(run[-1]/step)); line = np.c_[np.interp(at, run, line[:, 0]), np.interp(at, run, line[:, 1])]; d = unit(np.gradient(line, axis=0)); return line, np.c_[d[:, 1], -d[:, 0]]

def round_the_axis(line, angle, aside=0.):
    """(radius, height) at one angle. ASIDE moves it to the side, square to that angle."""
    a, s = radial(angle), np.array([math.cos(angle), 0, -math.sin(angle)]); return line[:, :1]*a+line[:, 1:2]*vec(0, 1, 0)+s*aside


# ---------------------------------------------------------------- pieces that come again and again
def truss(heap, way, out, wide=.16, bar=.032, step=.2, thick=.03, **marks):
    """Two rails with a zigzag of thin struts between them, as in the great girders that these people build later. Nothing is screwed: it has all grown together. OUT points away from the sheet in which it lies."""
    way = np.asarray(way, float); out = unit(np.broadcast_to(np.asarray(out, float), way.shape)); side = unit(np.cross(out, unit(np.gradient(way, axis=0))))
    for s in (-.5, .5): heap.bar(way+side*s*wide, flat_bar(bar, thick, plain=True), up=out, **marks)
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(way, axis=0), axis=1))]; many = max(2, int(run[-1]/step)); at = np.linspace(0, run[-1], many+1)
    take = lambda v: np.stack([np.interp(at, run, v[:, i]) for i in range(3)], 1); p, s, o = take(way), take(side), take(out); sign = np.where(np.arange(many+1) % 2, .5, -.5)[:, None]; knots = p+s*sign*wide
    for a, b, n in zip(knots[:-1], knots[1:], o): heap.strut(a, b, bar*.30, n)
    return heap

def rose(radius, deep=.16, spokes=12, fine=1.):
    """A hub like a rose window, looking along +z: rings within rings, spokes, and small rings in the gaps. FINE: how round it is; nobody comes near most of them."""
    h, r, d = Heap(), radius, deep/2; e = min(.008, deep*.1); around = lambda steps: 4*max(3, round(steps*fine/4))
    def hoop(inner, outer, low, high, **marks): h.turned([(inner, low), (outer-e, low), (outer, low+e), (outer, high-e), (outer-e, high), (inner+e, high), (inner, high-e), (inner, low)], steps=around(60), **marks)
    hoop(r*.86, r, -d, d, polish=.25); hoop(r*.79, r*.82, -d*.6, d*1.15, grade=1); hoop(r*.52, r*.60, -d*.8, d*.9, polish=.2); hoop(r*.40, r*.43, -d*.5, d*1.2, grade=1)
    h.turned([(0, -d), (r*.2, -d), (r*.26, -d*.5), (r*.26, d*.7), (r*.22, d*1.2), (r*.13, d*1.35), (r*.11, d*1.8), (r*.05, d*2.1), (0, d*2.15)], steps=around(32), polish=.4)
    for k in range(spokes):
        a = k*TAU/spokes; way = vec(math.cos(a), math.sin(a), 0); h.bar(np.array([way*r*q for q in (.22, .28, .36, .50, .56, .70, .82, .88)]), flat_bar(r*.055, d*1.1), up=(0, 0, 1), size=[2, 1.3, 1., 1.5, 1.5, 1., 1.25, 1.9], caps=False, grade=1)
        b = a+TAU/spokes/2; middle = vec(math.cos(b), math.sin(b), 0)*r*.70
        h.turned([(r*.075, -d*.4), (r*.098, -d*.4), (r*.098, d*.6), (r*.075, d*.6), (r*.075, -d*.4)], frame(middle), steps=around(16), grade=1)
    return h

def at_wall(angle, y, out=0., inward=False):
    n = radial(angle); return frame(on_wall(angle, y, out), -n if inward else n)


# ---------------------------------------------------------------- ribs, belts, arches
def rib():
    """One rib, at the angle 0."""
    h = Heap(); line, out = meridian(); up = np.c_[np.zeros(len(out)), out[:, 1], out[:, 0]]
    place = lambda offset, aside=0.: round_the_axis(line+out*offset, 0., aside)
    h.bar(place(-.36), flat_bar(.20, .035, .008), up=up, polish=.35); h.bar(place(.10), flat_bar(.26, .04, .008), up=up, growth=.5)
    for s in (-.075, .075):
        h.bar(place(-.325, s), flat_bar(.02, .05, plain=True), up=up, grade=1); h.bar(place(.065, s), flat_bar(.02, .05, plain=True), up=up, grade=1)
        inner, outer = place(-.31, s), place(.05, s); knots = np.arange(1, len(line)-1, 2)
        for i, k in enumerate(knots[:-1]):
            a, b = (inner[k], outer[knots[i+1]]) if i % 2 else (outer[k], inner[knots[i+1]]); h.strut(a, b, .021, (1, 0, 0))
    return h

def turned_to(angle):
    """From the angle 0 to ANGLE round the axis of the room."""
    c, s = math.cos(angle), math.sin(angle); m = np.eye(4); m[0, 0] = m[2, 2] = c; m[0, 2] = s; m[2, 0] = -s; return m

def bay_line(bay, start, end, out, many=9):
    """A straight way on the unrolled wall of a bay. START and END are (share of half a bay, height)."""
    t = np.linspace(0, 1, many); a = math.radians(30*bay)+math.radians(15)*(start[0]+(end[0]-start[0])*t); return on_wall(a, start[1]+(end[1]-start[1])*t, out), radial(a)

def ribs():
    h = Heap(); h.put(rib(), *[turned_to(a) for a in RIBS])
    level = lambda y, out: ring_way(wall(y)+out, 180, y); away = unit(ring_way(1., 180))
    for y in (-HALF+.06, HALF-.06):
        h.bar(level(y, -.10), flat_bar(.16, .22, .01), up=(0, 1, 0), closed=True, growth=.2); h.bar(level(y, -.27), flat_bar(.05, .06, .006), closed=True, polish=.6)
    cross, small = Heap(), rose(.36, .13, fine=.45)
    for x in (-1, 1):
        for y in (-1, 1): way, out = bay_line(0, (x*.93, y*3.58), (x*.12, y*.34), -.02); truss(cross, way, out, .15)
    bays = [math.radians(30*bay) for bay in range(12) if bay != ENTRY]; h.put(cross, *[turned_to(a) for a in bays]); h.put(small, *[at_wall(a, 0., out, inward) for a in bays for out, inward in ((-.06, True), (.05, False))])
    # Great arches, each over two bays, cross outside of the panes.
    arch = Heap(); t = np.linspace(0, 1, 44); a = RIBS[0]+math.radians(60)*t; y = -3.4+6.75*np.sqrt(np.maximum(0, 1-np.abs(2*t-1)**2.3)); arch.bar(on_wall(a, y, .17), flat_bar(.055, .07, plain=True), up=radial(a), growth=.6); h.put(arch, *[turned_to(k*TAU/12) for k in range(12)])
    entry(h); return h

def entry(h):
    """The round opening towards the trench, with a grip all round that generations of hands have worn bright."""
    a = math.radians(30*ENTRY); place = at_wall(a, 0., -.05); r = ENTRY_RADIUS
    h.turned([(r, -.20), (r+.17, -.20), (r+.19, -.17), (r+.19, .20), (r+.16, .24), (r+.03, .24), (r, .20), (r, -.20)], place, steps=84, polish=.35)
    for z in (-.27, .31): h.turned([(r+.09+.028*math.cos(u), z+.028*math.sin(u)) for u in np.linspace(0, TAU, 11)], place, steps=84, sharp=60, polish=1.)
    for u in np.arange(12)*TAU/12+TAU/24:
        d = place[:3, 0]*math.cos(u)+place[:3, 1]*math.sin(u)
        for z in (-.23, .27): h.bar(np.array([place[:3, 3]+d*(r+.09)+place[:3, 2]*(z-.05), place[:3, 3]+d*(r+.09)+place[:3, 2]*(z+.05)]), round_bar(.02, 8), polish=.5)
    for x in (-1, 1):
        for y in (-1, 1):
            corner = (x*.90, y*3.58); far = math.radians(15)*7; d = np.array([corner[0]*far, corner[1]]); d /= np.linalg.norm(d); way, out = bay_line(ENTRY, corner, (d[0]*(r+.2)/far, d[1]*(r+.2)), -.02); truss(h, way, out, .15)


# ---------------------------------------------------------------- panes
def panes(bays):
    """Each bay holds four panes between the middle and the four sides, a little domed as grown shell is."""
    h = Heap(density=26.)
    for bay in bays:
        hub = ENTRY_RADIUS+.12 if bay == ENTRY else .30; far = math.radians(15)*7
        for side in range(4):
            def place(u, v, side=side, hub=hub, bay=bay):
                w = 2*v-1; edge = [(w, 1.), (1., -w), (-w, -1.), (-1., w)][side]; ex, ey = np.asarray(edge[0])*.965*far, np.asarray(edge[1])*3.64
                long = np.hypot(ex, ey); x, y = ex*(hub/long+(1-hub/long)*u), ey*(hub/long+(1-hub/long)*u); swell = .09*(1-np.abs(w)**3)*np.sin(math.pi*u)**.7
                return on_wall(math.radians(30*bay)+x/7, y, .0+swell)
            h.surface(place, 14, 12, -1)
    return h


# ---------------------------------------------------------------- caps, spires, stem
OUTLINE = [(9.0, 4.02), (9.06, 4.12), (8.95, 4.26), (8.2, 4.55), (7.0, 5.0), (5.6, 5.62), (4.3, 6.42), (3.2, 7.4), (2.3, 8.7), (1.55, 10.4), (1.0, 12.5), (.6, 15.0), (.32, 18.0), (.13, 21.0), (.045, 23.4), (0, 23.6)]

def cap():
    """The upper cap. The lower one is its mirror image and ends sooner."""
    h = Heap(density=14.); line = smooth_way(np.c_[np.array(OUTLINE), np.zeros(len(OUTLINE))][2:], .3)[:, :2]; profile = np.r_[[(6.66, 3.86), (7.3, 3.9), (8.98, 4.0), (9.06, 4.12)], line]
    h.turned(profile, frame(z=(0, 1, 0), up=(0, 0, 1)), steps=144, sharp=30, growth=.35); d = unit(np.gradient(line, axis=0)); out = np.c_[d[:, 1], -d[:, 0]]
    ridge = Heap(density=14.); end = np.searchsorted(-line[:, 0], -.5); ridge.bar(round_the_axis(line+out*.02, 0.)[:end], flat_bar(.07, .10, plain=True), up=np.c_[np.zeros(len(out)), out[:, 1], out[:, 0]][:end], size=np.clip(line[:end, 0]/5, .22, 1), growth=.4)
    h.put(ridge, *[turned_to(k*TAU/24) for k in range(24)])
    for r, wide in ((8.95, .13), (6.2, .09), (4.0, .08), (2.4, .07), (1.5, .06), (1.0, .055), (.66, .05), (.4, .045)):
        k = np.argmin(abs(line[:, 0]-r)); h.bar(ring_way(line[k, 0]+out[k, 0]*.05, 96, line[k, 1]+out[k, 1]*.05), round_bar(wide*.8, 6), closed=True, growth=.3)
    # Turned knobs on the spire.
    for y, r in ((13.6, .95), (16.4, .56), (19.2, .33)): h.turned([(r*.6, y-.5*r), (r, y-.2*r), (r*1.12, y), (r, y+.2*r), (r*.6, y+.5*r)], frame(z=(0, 1, 0)), steps=36, sharp=60)
    # Round windows in the cap, one over each bay.
    window = rose(.42, .14, fine=.3); k = np.argmin(abs(line[:, 0]-5.1)); places = []
    for i in range(12): a = i*TAU/12+TAU/48; n = radial(a)*out[k, 0]+vec(0, out[k, 1], 0); places.append(frame(radial(a)*line[k, 0]+vec(0, line[k, 1], 0)+n*.05, n))
    h.put(window, *places)
    return h

def lower_cap():
    h = Heap(density=14.); whole = cap(); m = np.diag([1., -1., 1., 1.])
    h.parts = [part for part in whole.parts if part.points[:, 1].min() < 9.4]; h.copies = whole.copies
    lower = Heap(density=14.); lower.put(h, m); return lower

def stem():
    """A neck that leads from the lower cap to the rim of the trench, with two thin stays."""
    h = Heap(density=14.); way = smooth_way([(0, -8.0, 0), (0, -11.5, .35), (0, -15.5, 2.6), (0, -20.5, 6.2), (0, -24.6, 8.2), (0, -26.8, 8.6)], .3); t = np.linspace(0, 1, len(way)); size = np.interp(t, [0, .12, .5, .86, .95, 1], [1.9, 1.15, .85, .95, 1.5, 2.1])
    flute = np.arange(48)*TAU/48; radius = .5*(1+.07*np.cos(12*flute)); section = np.c_[np.cos(flute), np.sin(flute)]*radius[:, None]; h.bar(way, (section, unit(section+.3*.07*12*np.sin(12*flute)[:, None]*np.c_[-np.sin(flute), np.cos(flute)]*.5)), up=(1, 0, 0), size=size, growth=.6)
    for at in (.16, .34, .52, .70, .86):
        k = int(at*len(way)); d = way[k+1]-way[k-1]; s = size[k]*.5; h.turned([(s*.95, -.12), (s*1.28, -.08), (s*1.34, 0), (s*1.28, .08), (s*.95, .12)], frame(way[k], d), steps=40, sharp=60)
    for x in (-1, 1): h.bar(smooth_way([(x*3.4, -7.0, .8), (x*2.6, -13, 2.9), (x*2.5, -20, 6.4), (x*3.6, -26.8, 9.2)], .4), round_bar(.11, 10), size=1., growth=.7)
    for x, z in ((0, 8.6), (-3.6, 9.2), (3.6, 9.2)):
        s = 1. if x else 2.; h.turned([(.0, .25*s), (.35*s, .22*s), (.6*s, .1*s), (.95*s, -.1*s), (1.05*s, -.5*s)][::-1], frame((x, -26.1, z), (0, 1, 0)), steps=36, sharp=60, growth=.9)
    return h

def cables():
    """Twelve lines to the telescope, from the collar under the room straight down."""
    h = Heap(density=6.)
    h.turned([(CABLES-.22, -7.55), (CABLES-.22, -8.2), (CABLES-.16, -8.26), (CABLES+.16, -8.26), (CABLES+.22, -8.2), (CABLES+.22, -7.55)][::-1], frame(z=(0, 1, 0)), steps=96)
    for a in RIBS:
        p = radial(a)*CABLES; h.bar(np.array([p+vec(0, y, 0) for y in np.linspace(-7.6, -70, 12)]), round_bar(.055, 8), up=(0, 0, 1), growth=.3); h.turned([(.057, -8.75), (.10, -8.72), (.13, -8.3), (.13, -8.2)], frame(p, (0, 1, 0)), steps=14)
    return h

def rails():
    """Bars to hold on to: outside along the brim and inside along the wall."""
    h = Heap()
    for y in (-3.35, 3.35):
        h.bar(ring_way(wall(y)+.62, 180, y), round_bar(.03, 10), closed=True, polish=.9)
        for a in RIBS: h.bar(np.array([on_wall(a, y, .1), on_wall(a, y, .62)]), round_bar(.02, 8), polish=.4)
    for y in (-2.3,):
        for start, end in ((40, 164), (196, 320)):
            t = np.radians(np.linspace(start, end, 80)); h.bar(on_wall(t, np.full(80, y), -.62), round_bar(.026, 10), up=(0, 1, 0), polish=1.)
            for a in np.radians(np.arange(math.ceil((start-15)/30)*30+15, end, 30)): h.bar(np.array([on_wall(a, y, -.36), on_wall(a, y, -.62)]), round_bar(.018, 8), polish=.5)
    return h


# ---------------------------------------------------------------- the instrument of rings
# It shows their star and its planets, seen from above the plane of the orbits. Two upright rings carry the marks of the sky, three lying ones a planet each:
# a small burnt one, their own green world, and the ringed planet with its moon. Wheels under the star turn them, each at its own pace.
SKY, ORBITS, HORIZON = (1.36, 1.24), (1.05, .76, .47), 1.49
UP = frame(z=(0, 1, 0), up=(0, 0, 1))

def digit(h, at, up, out, hour, size, grade=1):
    """The builders' digit, raised a little: a dot with a hand that points to one of twelve hours. UP is where the twelfth hour lies."""
    up, out = unit(np.array(up, float)), unit(np.array(out, float)); side = np.cross(up, out); a = hour*TAU/12; hand = up*math.cos(a)+side*math.sin(a); r = size*.24
    h.turned([(r*math.cos(t), r*.5*math.sin(t)) for t in np.linspace(0, math.pi/2, 4)], frame(at, out), steps=8, sharp=60, polish=.95, grade=grade); h.bar(np.array([at, at+hand*size*.8]), round_bar(size*.10, 5), up=out, polish=.95, grade=grade)

def band(h, radius, wide, thick, at, marks=144, lamps=12):
    """A flat ring round the z axis of AT, divided by twelve times twelve, with a tiny lamp at every twelfth part."""
    e = min(.006, thick*.3, wide*.3); a, b, c = radius-thick/2, radius+thick/2, wide/2
    h.turned([(a+e, -c), (b-e, -c), (b, -c+e), (b, c-e), (b-e, c), (a+e, c), (a, c-e), (a, -c+e), (a+e, -c)], at, steps=128, sharp=50, polish=.5)
    turn = lambda v: np.asarray(v, float)@at[:3, :3].T
    for i in range(marks):
        d = vec(math.cos(i*TAU/marks), math.sin(i*TAU/marks), 0); long = thick*(.45 if i % 6 == 0 else .28); p = d*(b-e)+vec(0, 0, c+.0006)
        if marks == 144 and i % 12 == 0: digit(h, turn(d*radius+vec(0, 0, c)), turn(d), turn((0, 0, 1)), i//12, thick*.42); continue
        h.bar(turn([p-d*long, p]), round_bar(.0018, 5), up=turn((0, 0, 1)), caps=False, polish=.9, grade=2)
    t = (np.arange(lamps)+.5)*TAU/max(lamps, 1)
    if lamps: h.lamps(turn(np.c_[np.cos(t)*radius, np.sin(t)*radius, np.full(lamps, c-.002)]), np.tile(turn((0, 0, 1)), (lamps, 1)))

def wheel(h, radius, y, teeth, thick=.018):
    """A toothed wheel that lies level at the height Y."""
    h.turned([(radius*.80, -thick/2), (radius, -thick/2), (radius, thick/2), (radius*.80, thick/2), (radius*.80, -thick/2)], UP@moved(0, 0, y), steps=96, polish=.6)
    for i in range(teeth): d = radial(i*TAU/teeth); h.bar(np.array([d*(radius-.003), d*(radius+.016)])+vec(0, y, 0), flat_bar(TAU*radius/teeth*.5, thick*.9, plain=True), up=(0, 1, 0), polish=.7, grade=2)
    for i in range(6): d = radial(i*TAU/6); h.strut(d*.02+vec(0, y, 0), d*radius*.83+vec(0, y, 0), .006, (0, 1, 0), polish=.4)

def sky_ring(index):
    """An upright ring that turns about the upright axis, with a bearing at its top and at its foot."""
    h = Heap(density=60.); r = SKY[index]; band(h, r, .07, .045, np.eye(4), lamps=0 if index else 12)
    for s in (-1, 1): h.turned([(.018, -.045), (.04, -.045), (.05, -.03), (.05, .03), (.04, .045), (.018, .045)], frame((0, s*r, 0), (0, s, 0)), steps=20, sharp=60, polish=.8)
    return h

def orbit(index):
    """A lying ring with its planet, three arms to the axis, and the wheel that drives it."""
    h = Heap(density=60.); r = ORBITS[index]; tilt = math.radians((4, -3, 6)[index]); lean = np.eye(4); lean[1:3, 1:3] = [[math.cos(tilt), -math.sin(tilt)], [math.sin(tilt), math.cos(tilt)]]
    band(h, r, .035, .05, lean@UP); low = -.30-.085*index; wheel(h, .24-.05*index, low, 72-12*index)
    for i in range(3):
        d = radial(.4+i*TAU/3); end = lean[:3, :3]@(d*(r-.02)); way = smooth_way([d*.03+vec(0, low+.02, 0), d*.16+vec(0, low+.03, 0), end*.62+vec(0, low*.62, 0), end], .04); h.bar(way, round_bar(.0085, 8), size=1+1.3*np.abs(np.linspace(-1, 1, len(way)))**8, polish=.5)
    planet = lean[:3, :3]@(radial(0.)*r)+vec(0, .10, 0); h.strut(planet-vec(0, .10, 0), planet, .006, (1, 0, 0), flat=1., polish=.6)
    h.turned(ball((.078, .052, .034)[index]), frame(planet, (.2, 1, .1)), steps=32, sharp=60, polish=.4, enamel=(1., .66, .33)[index])
    if index == 0:
        ringed = frame(planet, (.35, 1, .12))
        for a, b in ((.105, .128), (.134, .165)): h.turned([(a, -.0012), (b, -.0012), (b, .0012), (a, .0012), (a, -.0012)], ringed, steps=64, polish=1.)
        moon = planet+vec(.21, .06, .10); h.bar(smooth_way([planet+vec(0, .07, 0), planet+vec(.08, .11, .04), moon], .02), round_bar(.003, 6), polish=.8); h.turned(ball(.016), frame(moon), steps=16, sharp=60, enamel=.2)
    return h

def stand():
    """What does not move: the level ring of the horizon, two half circles that hold it, the axis, and three feet on the floor of the room."""
    h = Heap(); r = HORIZON; band(h, r, .05, .11, UP); t = np.linspace(-math.pi, 0, 60); half = np.c_[r*np.cos(t), r*np.sin(t), np.zeros(60)]
    for turn in (0, math.pi/2): way = half@turned_to(turn)[:3, :3].T; h.bar(way, flat_bar(.045, .07), up=unit(way), polish=.3)
    h.bar(np.array([(0, -r, 0), (0, -.075, 0)]), round_bar(.0125, 12), polish=.7); h.bar(np.array([(0, SKY[0]-.05, 0), (0, SKY[0]+.09, 0)]), round_bar(.014, 10), polish=.7)
    h.turned([(.055, -r-2.3), (.05, -r-1.2), (.05, -r-.6), (.06, -r-.35), (.09, -r-.15), (.13, -r-.05), (.12, -r+.03), (.05, -r+.07), (.02, -r+.16)], frame(z=(0, 1, 0)), steps=28, sharp=50)
    for a in np.radians([90, 210, 330]):
        d = vec(math.cos(a), 0, math.sin(a)); way = smooth_way([vec(0, -r-.45, 0)+d*.03, vec(0, -r-.75, 0)+d*.40, vec(0, -r-1.6, 0)+d*.8], .08); h.bar(way, flat_bar(.05, .07), up=(0, 1, 0), size=np.linspace(1.5, .9, len(way)))
    return Heap().put(h, moved(*RINGS_AT))


def rope():
    """Fibres of glass that bring the light of the stars down from the surface. They run into the tip of the upper spire."""
    h = Heap(density=6.); t = np.linspace(0, 1, 60)
    for i in range(7): a = i*TAU/6+t*9; r = (.05 if i else 0)*(1+.5*t); h.bar(np.c_[r*np.cos(a)+.9*np.sin(t*2.2)*t, 22.8+15.2*t, r*np.sin(a)+.5*np.sin(t*3.1)*t], round_bar(.022, 6), up=(0, 0, 1))
    return h

def shell():
    """All parts by name: those that get their light from the baked picture, and those that do not, because they move or are seen from far away."""
    lit = { 'ribs':ribs(), 'caps':cap().put(lower_cap()), 'panes-nacre':panes(NACRE), 'stem':stem(), 'rails':rails(), 'rings-stand':stand() }
    return lit, { 'panes-clear':panes((*CLEAR, ENTRY)), 'cables':cables(), 'rope':rope() } | { f'rings-{i+1}':heap for i, heap in enumerate([sky_ring(0), sky_ring(1), orbit(0), orbit(1), orbit(2)]) }

ABOUT = { 'rings':{ 'at':RINGS_AT, 'turnOn':['y']*5, 'star':.07 }, 'opening':{ 'at':[0, 0, -7.05], 'radius':ENTRY_RADIUS }, 'foot':[0, -26, 8.6], 'cables':{ 'radius':CABLES, 'from':-7.6 }, 'top':23.6, 'brim':9.06 }

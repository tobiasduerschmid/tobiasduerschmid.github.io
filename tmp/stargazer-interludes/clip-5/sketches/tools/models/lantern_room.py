"""What stands in the room of the lantern: blend.sh light lantern_room.py writes it, together with the lantern itself, as assets/models/lantern-house.bin.

Here one looks from the opening at the great glass: x to the right, y up, and the glass at z=-3.4. That is the lantern turned by half a circle, and `in_lantern` turns it back."""
import math
from pathlib import Path

import numpy as np

import lantern
from lantern import digit, HALF, RIBS, WALL, dome, meridian, radial, rose, round_the_axis, truss, wall
from lantern_kit import TAU, Heap, Layout, ball, flat_bar, frame, moved, ring_way, round_bar, smooth_way, turned_z, unit, vec, write

GLASS_AT, GLASS_RADIUS, THICK, BOWL = -3.4, 4.5, .12, .30      # middle of the front of the great glass, metres; how much nearer its rim stands
RIM = GLASS_AT+BOWL
FLOOR = lambda r: -dome(r)

def in_lantern(heap): return Heap(heap.density).put(heap, lantern.turned_to(math.pi))

def round_glass(angle, radius, z):
    """A place on or beside the great ring. The angle 0 is its top."""
    return np.stack(np.broadcast_arrays(radius*np.sin(angle), radius*np.cos(angle), z), -1)

def out_of_axis(angle): return np.stack(np.broadcast_arrays(np.sin(angle), np.cos(angle), 0.), -1)


# ---------------------------------------------------------------- the great ring
def great_ring():
    h = Heap(density=64.); at = frame((0, 0, RIM))
    # The body: a deep box with steps, that grips the glass between two lips.
    body = [(4.40, .035), (4.62, .035), (4.64, .06), (4.66, .15), (4.69, .18), (4.86, .18), (4.90, .14), (4.93, .02), (4.93, -.20), (4.88, -.26), (4.60, -.26), (4.55, -.18), (4.40, -.17), (4.40, -.14), (4.46, -.13), (4.46, -.01), (4.40, .0), (4.40, .035)]
    h.turned(body[::-1], at, steps=288, sharp=25, polish=.25)
    for r, z, thick, polish in ((4.47, .052, .012, .9), (4.775, .192, .018, .6), (4.90, .158, .010, .4)): h.bar(ring_way(r, 288, RIM+z, 'z'), round_bar(thick, 8), up=(0, 0, 1), closed=True, polish=polish)
    # Marks along the front: 12 times 12, every twelfth one long.
    for i in range(288):
        a = i*TAU/288
        if i % 24 == 0: digit(h, round_glass(a, 4.75, RIM+.181), out_of_axis(a), (0, 0, 1), i//24, .055); continue
        long = .06 if i % 12 == 0 else .035; h.bar(round_glass(a, np.array([4.70, 4.70+long]), RIM+.181), flat_bar(.007, .008, plain=True), up=(0, 0, 1), caps=False, polish=.8, grade=2)
    # The grip outside, worn bright, on short posts.
    h.bar(ring_way(5.10, 288, RIM+.12, 'z'), round_bar(.027, 12), up=(0, 0, 1), closed=True, polish=1.)
    for i in range(48):
        a = (i+.5)*TAU/48
        if i % 4 in (1, 2): h.bar(round_glass(a, np.array([4.90, 5.10]), RIM+.12), round_bar(.014, 8), up=(0, 0, 1), caps=False, polish=.5); h.turned([(.03, 0), (.03, .012), (.018, .022)], frame(round_glass(a, 4.925, RIM+.12), out_of_axis(a)), steps=12, polish=.4)
    hub = rose(.40, .24, fine=.75)
    h.put(hub, *[frame(round_glass(k*TAU/12, 4.72, RIM+.10))@turned_z(-k*TAU/12) for k in range(12)])
    return h

def edge_lamps():
    """Housings on the inner lip that send light into the edge of the glass, and the slits through which one sees it."""
    places = [frame(round_glass(i*TAU/48, 4.545, RIM+.035), (0, 0, 1), out_of_axis(i*TAU/48)) for i in range(48) if i % 4]; return Heap().put(HOUSING, *places), Heap().put(SLIT, *places)

def _housing():
    h = Heap(density=64.); h.bar(np.array([(-.085, 0, .02), (.085, 0, .02)]), flat_bar(.05, .10), up=(0, 1, 0), polish=.3)
    s = Heap(); s.bar(np.array([(-.06, -.047, .022), (.06, -.047, .022)]), flat_bar(.018, .012, .002), up=(0, 1, 0)); return h, s
HOUSING, SLIT = _housing()

def struts():
    """Arms that carry the ring from the ribs of the room."""
    h = Heap(); line, out = meridian(); ribs = [round_the_axis(line-out*.38, a) for a in RIBS]
    for k in range(12):
        a = k*TAU/12; start = round_glass(a, 4.80, RIM-.24); best = min((np.linalg.norm(p-start)+(3 if p[2] > start[2]+.3 else 0), i, j) for i, way in enumerate(ribs) for j, p in enumerate(way[::4])); end = ribs[best[1]][best[2]*4]
        if np.linalg.norm(end-start) < .25: continue
        d = unit(end-start); up = unit(np.cross(d, (0, 0, 1.) if abs(d[2]) < .9 else (1., 0, 0))); truss(h, np.linspace(start, end, 6), up, .14, .03, .16)
        for p, way in ((start, d), (end, -d)): h.turned([(.0, .06), (.05, .06), (.11, .03), (.12, 0), (.12, -.05)][::-1], frame(p, way), steps=20)
    return h

def inside_cables():
    """The twelve lines from the deep. They come up through the rose in the floor, lie on the floor, and run behind the ring to its hubs."""
    h = Heap(density=30.); rng = np.random.default_rng(12); order = [6, 5, 7, 4, 8, 3, 9, 2, 10, 1, 11, 0]
    for place, k in enumerate(order):
        side = 1 if k <= 6 else -1; foot = (k*TAU/12-math.pi)*.34; b = math.pi+foot*1.9; p = vec(math.sin(b)*.8, FLOOR(.8)-.1, -math.cos(b)*-.8)
        p = vec(-foot*.9, -5.75, -.55-.25*math.cos(foot)); x = -foot*1.5
        way = [p+vec(0, -.4, .1), p, p+vec(x*.3, .28, -.45), vec(x*1.2, FLOOR(1.9)+.09, -1.8), vec(x*1.6+rng.normal()*.06, FLOOR(2.7)+.10, -2.6)]
        out = 4.99+.075*(place % 3); depth = RIM-.30-.085*(place//3); reach = np.linspace(math.pi+foot*.55, k*TAU/12 if k else TAU*side*.0, max(2, abs(k-6)*3+2)) if k != 6 else np.array([math.pi])
        way += [round_glass(a, out if i else 5.1, depth) for i, a in enumerate(reach)]; way += [round_glass(k*TAU/12, 4.86, RIM-.30)]
        h.bar(smooth_way(way, .11), round_bar(.036, 7), up=(.02, 0, 1), growth=.2); h.turned([(.04, -.02), (.075, 0), (.085, .05), (.085, .16), (.06, .2)], frame(round_glass(k*TAU/12, 4.86, RIM-.36), (0, 0, 1)), steps=16, polish=.3)
    return h


# ---------------------------------------------------------------- floor and ceiling
def floor():
    h, piece, radii = Heap(density=40.), Heap(density=40.), (1.15, 2.55, 4.1, 5.4, 6.56); a, b = .004, TAU/24-.004
    for r0, r1 in zip(radii, radii[1:]):
        def plate(u, v, r0=r0, r1=r1):
            r = r0+.02+(r1-r0-.04)*u; t = a+(b-a)*v; edge = np.minimum(np.minimum(u, 1-u)*(r1-r0), np.minimum(v, 1-v)*(b-a)*r); return np.stack([r*np.sin(t), FLOOR(r)-.02*np.exp(-edge/.012), r*np.cos(t)], -1)
        piece.surface(plate, 8, 8, 1, growth=.08, polish=.42)
    h.put(piece, *[lantern.turned_to(k*TAU/24) for k in range(24)])
    h.turned([(1.1, FLOOR(1.1)-.6), (1.1, FLOOR(1.1)), (1.2, FLOOR(1.1)+.05), (1.28, FLOOR(1.1)+.01), (1.28, FLOOR(1.28)-.1)][::-1], frame(z=(0, 1, 0)), steps=96, sharp=60, polish=.4)
    skirt(h, -1); grid = rose(1.1, .10); h.put(grid, frame((0, -5.95, 0), (0, 1, 0))); return h

def skirt(h, side):
    """A moulding that closes the corner between the wall and the floor or the ceiling."""
    h.surface(lambda u, v: np.stack([(6.56+.10*u)*np.sin(v*TAU), side*(dome(6.56)+(HALF+.1-dome(6.56))*u), (6.56+.10*u)*np.cos(v*TAU)], -1), 2, 144, -side, growth=.4); h.bar(ring_way(6.55, 144, side*dome(6.55)), round_bar(.03, 8), closed=True, polish=.2)

def ceiling():
    """Bars that divide the glass of the dome, and the rose in its middle."""
    h = Heap(density=40.)
    for r in (2.55, 4.1, 5.4): h.bar(ring_way(r, 144, dome(r)-.05), flat_bar(.07, .09, .01), closed=True, polish=.1)
    star = Heap(density=40.); t = np.linspace(0, 1, 24); r = 6.55-(6.55-1.3)*t
    for s in (-1, 1): a = s*math.radians(14)*(1-2*np.abs(((t*2) % 1)-.5)); star.bar(np.stack([r*np.sin(a), dome(r)-.03, r*np.cos(a)], 1), flat_bar(.03, .04, plain=True), up=(0, 1, 0))
    h.put(star, *[lantern.turned_to(k*TAU/12) for k in range(12)])
    skirt(h, 1); h.put(rose(1.15, .2), frame((0, dome(1.1)-.12, 0), (0, -1, 0))); return h

def sky():
    """The dark glass of the dome, in which the stars stand."""
    h = Heap(density=8.); h.surface(lambda u, v: np.stack([(1.1+5.55*u)*np.sin(v*TAU), dome(1.1+5.55*u), (1.1+5.55*u)*np.cos(v*TAU)], -1), 24, 144, -1); return h


# ---------------------------------------------------------------- racks with the plates of earlier nights
def racks():
    """Curved shelves along the wall. Returns the shelves, and the plates that stand in them."""
    frames, plates = Heap(), Heap(density=20.); rng = np.random.default_rng(7)
    for bay, levels in ((-120, (-3.0, -1.72, -.44, .84)), (120, (-3.0, -1.72, -.44, .84)), (-90, (-3.0, -1.72)), (90, (-3.0,))):
        a0, a1 = math.radians(bay-12), math.radians(bay+12)
        for level in levels:
            t = np.linspace(a0, a1, 24); inner, outer = 5.55, 6.18
            for r in (inner, outer):
                for y in (0., .86): frames.bar(radial(t)*r+vec(0, level+y, 0), flat_bar(.03, .045, .005), up=(0, 1, 0), polish=.5 if r == inner else 0.)
            for a in np.linspace(a0, a1, 5):
                for y in (0., .86): frames.bar(np.array([radial(a)*inner, radial(a)*(outer+.25)])+vec(0, level+y, 0), flat_bar(.02, .03, .003), up=(0, 1, 0))
            a = a0+.015
            while a < a1-.015:
                a += rng.uniform(.0055, .0095)*(1 if rng.random() > .06 else rng.uniform(4, 9))
                if a > a1-.01: break
                tilt = rng.normal()*.018; lean = rng.normal()*.012; pulled = rng.random() < .05; deep = .40+rng.normal()*.01; high = 1.0-rng.uniform(0, .12); r = inner-.03-(rng.uniform(.06, .2) if pulled else rng.uniform(0, .025))
                _plate(plates, radial(a)*r+vec(0, level+.025, 0), radial(a+tilt), lean, deep, high, rng.random())
        for a in (a0, a1): frames.bar(np.array([radial(a)*5.55+vec(0, levels[0]-.7, 0), radial(a)*5.55+vec(0, levels[-1]+.98, 0)]), flat_bar(.045, .045, .006), up=radial(a), polish=.2)
    return frames, plates

def _plate(heap, at, inward, lean, deep, high, shade):
    """One thin plate. Its narrow sides carry the mark 1 in `polish`: there the light that runs in the glass comes out."""
    d = unit(inward*vec(1, 0, 1)); s = unit(np.cross(vec(0, 1, 0), d)); up = unit(vec(0, 1, 0)+s*lean); half = .006
    corner = lambda x, y, z: at+s*x*half+up*y*high+d*z*deep; quads = [((1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1), s, 0.), ((-1, 0, 0), (-1, 1, 0), (-1, 1, 1), (-1, 0, 1), -s, 0.), ((-1, 0, 0), (1, 0, 0), (1, 1, 0), (-1, 1, 0), -d, 1.), ((-1, 1, 0), (1, 1, 0), (1, 1, 1), (-1, 1, 1), up, 1.)]
    for a, b, c, e, n, edge in quads:
        p = np.array([corner(*q) for q in (a, b, c, e)]); u, v = np.linalg.norm(p[1]-p[0]), np.linalg.norm(p[2]-p[1]); heap.add(p, np.tile(n, (4, 1)), [(0, 0), (u, 0), (u, v), (0, v)], [(0, 1, 2), (0, 2, 3)], polish=edge, growth=shade)


# ---------------------------------------------------------------- small lamps, tools
LAMPS = [((-5.15, -2.75, -1.35), .15), ((5.35, -2.95, -1.9), .10), ((-5.4, 1.95, .9), .08), ((5.45, 1.7, .5), .08), ((4.95, -3.0, 2.9), .10), ((-3.9, -3.55, 3.9), .09), ((0., 4.35, .6), .07), ((4.6, -.9, 2.0), .07), ((-2.7, -4.35, -1.2), .13), ((-6.35, -2.05, .25), .13), ((6.35, -2.05, .25), .12)]

def lamps():
    """Glass globes in cages. Returns the metal and the globes."""
    metal, light = Heap(), Heap()
    for (x, y, z), r in LAMPS:
        at = vec(x, y, z); light.turned([(r*math.sin(t), -r*math.cos(t)) for t in np.linspace(0, math.pi, 17)], frame(at, (0, 1, 0)), steps=24, sharp=60)
        if (x, y) == (4.6, -.9): continue  # the star in the middle of the instrument of rings has no cage
        for s in (-1, 1): metal.turned([(0, r*1.45), (r*.35, r*1.4), (r*.62, r*1.1), (r*.7, r*.86), (r*.55, r*.8)][::-1], frame(at, (0, s, 0)), steps=20, sharp=50, polish=.4)
        for k in range(6): a = k*TAU/6; t = np.linspace(.5, math.pi-.5, 12); metal.bar(at+(np.sin(t)[:, None]*radial(a)*1.13+np.cos(t)[:, None]*vec(0, 1, 0)*1.2)*r, flat_bar(.007, .010, .002), up=radial(a), caps=False, polish=.5, grade=1)
        far = math.hypot(x, z)
        if y < -4: metal.strut(at-vec(0, r*1.3, 0), (x, FLOOR(far)-.02, z), .02, (0, 0, 1), flat=1.)
        elif far > 1: hold = radial(math.atan2(x, z))*(wall(y)-.15)+vec(0, y+.35, 0); metal.bar(smooth_way([at+vec(0, r*1.4, 0), at+vec(0, r*1.4+.18, 0), (at+hold)/2+vec(0, .38, 0), hold], .05), round_bar(.016, 8), polish=.3)
        else: metal.bar(np.array([at+vec(0, r*1.4, 0), (x, dome(abs(z))-.1, z)]), round_bar(.012, 8))
    return metal, light

def tools():
    """A swinging loupe beside the glass and a board with instruments of measurement, each in its loop."""
    h = Heap(density=60.); at = round_glass(math.radians(118), 5.12, RIM+.14)
    h.bar(smooth_way([at, at+vec(.05, .10, .35), at+vec(-.35, .30, .62), at+vec(-.85, .42, .58)], .05), round_bar(.017, 10), polish=.7); end = at+vec(-1.02, .46, .56)
    h.turned([(.155, -.02), (.18, -.02), (.18, .02), (.155, .02), (.155, -.02)], frame(end, unit(vec(-.25, .1, 1))), steps=48, polish=.9)
    for i, (y, long) in enumerate(((-.2, .55), (-.2, .42), (-.2, .62), (-.2, .35), (-.2, .5))):
        p = radial(math.radians(146+3.2*i))*6.0+vec(0, y, 0); h.bar(np.array([p, p-vec(0, long*.55, 0)]), round_bar(.013, 8), polish=.9); h.bar(np.array([p-vec(0, long*.55, 0), p-vec(0, long, 0)]), round_bar(.006, 8), polish=.4); h.turned([(.035, -.006), (.045, -.006), (.045, .006), (.035, .006), (.035, -.006)], frame(p+vec(0, .045, 0), radial(math.radians(146))), steps=20, polish=.6)
    t = np.radians(np.linspace(142, 163, 12)); h.bar(radial(t)*6.03+vec(0, -.17, 0), round_bar(.012, 8), polish=.3); return h


def heads():
    """The twelve hands of the great glass, drawn at its top: a carriage on the inner rail, a thin arm one metre long that points to the middle, and the head at its end."""
    carriage, arm, head = Heap(), Heap(), Heap(); y = 4.50
    carriage.bar(np.array([(-.085, y, .085), (-.07, y, .085), (0, y, .085), (.07, y, .085), (.085, y, .085)]), flat_bar(.055, .10), up=(0, 1, 0), size=[.7, .92, 1.05, .92, .7], polish=.45); carriage.bar(np.array([(0, y+.07, .10), (0, y-.09, .10)]), round_bar(.021, 12), polish=.8); carriage.lamps([(0, y+.03, .121)], [(0, 0, 1)], .008)
    arm.bar(np.array([(0, 0, 0), (0, -1, 0)]), round_bar(.0075, 10), up=(0, 0, 1), polish=.9)
    head.turned([(0, -.064), (.004, -.062), (.012, -.035), (.022, -.02), (.022, .025), (.016, .035), (0, .035)], steps=18, sharp=60, polish=.9); head.turned([(.024, -.004), (.030, -.004), (.030, .004), (.024, .004), (.024, -.004)], frame((0, 0, .012)), steps=18, polish=.4); return { 'head-carriage':carriage, 'head-arm':arm, 'head':head }

# The sheet of the desk on the left is polished. It lies so that whoever comes in through the opening sees the great glass in it.
MIRROR, MIRROR_SIZE = (-3.25, -2.35, 1.9), 1.55; _half = unit(unit(np.array((0, 0, 9.4))-MIRROR)+unit(np.array((0, .85, GLASS_AT))-MIRROR)); MIRROR_TILT, MIRROR_TURN = math.acos(_half[1]), math.atan2(_half[0], _half[2])

SERVED = math.radians(-120)             # the rack that the quiet arm looks after

def server():
    """The arm that changes plates. The mast stands, the carriage climbs. The carriage is drawn at the height 0 and holds a plate."""
    mast, carriage, plate = Heap(), Heap(), Heap(density=20.); d = radial(SERVED); side = vec(d[2], 0, -d[0]); foot = d*5.28
    for s in (-1, 1): mast.bar(np.array([foot+side*.05*s+vec(0, -3.75, 0), foot+side*.05*s+vec(0, 2.3, 0)]), round_bar(.013, 10), polish=.8)
    for y in np.arange(-3.6, 2.4, .295): mast.strut(foot-side*.05+vec(0, y, 0), foot+side*.05+vec(0, y, 0), .006, d, polish=.2)
    for y in (-3.75, 2.3): mast.strut(foot+vec(0, y, 0), d*(wall(y*.97)-.1)+vec(0, y, 0), .022, (0, 1, 0))
    carriage.bar(np.array([foot-side*.09, foot, foot+side*.09]), flat_bar(.09, .15), size=[.8, 1.1, .8], polish=.4); carriage.lamps([foot-d*.049+vec(0, .04, 0)], [-d], .008)
    carriage.bar(smooth_way([foot-d*.03, foot-d*.20+side*.02, foot-d*.27+side*.16, foot-d*.20+side*.34], .02), round_bar(.016, 10), polish=.7)
    hold = foot-d*.20+side*.34
    for y in (-.05, .05): carriage.bar(np.array([hold+vec(0, y, 0)-side*.03, hold+vec(0, y, 0)+side*.09]), flat_bar(.018, .012), polish=.8)
    _plate(plate, hold+side*.07+vec(0, -.46, 0)-d*.02, d, 0., .40, .92, .9); return mast, carriage, plate

def desk(at, turn, tilt, size=1., laid=True):
    """A place to work, left as somebody will take it up again: a round sheet of glass in a hoop on one leg, plates on it, a loupe on an arm.
    LAID: with its sheet and what lies on it. The film itself draws the sheet that is a mirror."""
    h, plates = Heap(), Heap(density=20.); x, y, z = at; low = (FLOOR(math.hypot(x, z))-y)/size; leg = smooth_way([(0, low, 0), (.04, -.9, .02), (0, -.35, 0), (0, -.03, 0)], .06); s = np.linspace(-1, 1, len(leg)); h.bar(leg, round_bar(.030, 14), up=(0, 0, 1), size=1+3.5*np.abs(s)**14+.3*np.abs(s)**3, polish=.2)
    m = frame((0, 0, 0), (0, math.cos(tilt), math.sin(tilt)), up=(0, 1, -1)); h.turned([(.55, -.022), (.60, -.022), (.61, 0), (.60, .03), (.565, .03), (.55, -.022)], m, steps=72, sharp=60, polish=.8)
    for i in range(3): a = i*TAU/3; h.strut(m[:3, :3]@vec(0, 0, -.03), m[:3, :3]@vec(.57*math.cos(a), .57*math.sin(a), -.01), .014, m[:3, 2])
    plates.turned([(.55, -.004), (.55, .006), (0, .006)], m, steps=48, growth=.25)
    for i, (px, py, turned) in enumerate(((-.16, .10, .2), (.17, -.12, -.35), (.13, .22, .6))):
        q = m@moved(px, py, .008+.0185*(i == 2))@turned_z(turned); e = .15; corners = np.array([(-e, -e, 0), (e, -e, 0), (e, e, 0), (-e, e, 0)]); top = corners+[0, 0, .018]; put = lambda v: v@q[:3, :3].T+q[:3, 3]
        plates.add(put(top), np.tile(q[:3, 2], (4, 1)), corners[:, :2], [(0, 1, 2), (0, 2, 3)], growth=.5)
        for j in range(4): k = (j+1) % 4; n = unit(corners[j]+corners[k])@q[:3, :3].T; plates.add(put(np.array([corners[j], corners[k], top[k], top[j]])), np.tile(n, (4, 1)), [(0, 0), (.3, 0), (.3, .02), (0, .02)], [(0, 1, 2), (0, 2, 3)], polish=1., growth=.7+.1*i)
    arm = np.array([(.58, .1, .02), (.62, .12, .22), (.42, .1, .40), (.22, .04, .36)])@m[:3, :3].T; h.bar(smooth_way(arm, .04), round_bar(.009, 8), polish=.7); h.turned([(.075, -.008), (.088, -.008), (.088, .008), (.075, .008), (.075, -.008)], frame(arm[-1]+unit(arm[-1]-arm[-2])*.08, m[:3, 2]), steps=32, polish=.9)
    place = moved(x, y, z)@lantern.turned_to(turn)@np.diag([size, size, size, 1.]); return Heap().put(h, place), Heap(density=20.).put(plates, place) if laid else Heap()

def old_stone():
    """The oldest thing in the house: a stone on which somebody has carved a star with twelve rays, long before there was glass. It lies in a cradle beside the brightest lamp."""
    stone, cradle = Heap(density=160.), Heap(); at = vec(-4.62, -2.55, -.35); look = unit(vec(.80, .10, .62)); rng = np.random.default_rng(3); waves = [(rng.normal(size=3)*f, rng.uniform(0, TAU), a) for f, a in ((3, .04), (6, .02), (12, .010), (26, .004), (50, .002)) for _ in range(5)]
    def rough(d): return 1+sum(a*np.sin(d@w+p) for w, p, a in waves)
    def body(u, v):
        t, f = u*math.pi, v*TAU; d = np.stack([np.sin(t)*np.cos(f), np.sin(t)*np.sin(f), np.cos(t)], -1); p = d*[.29, .33, .15]*rough(d)[..., None]; p[..., 2] = np.minimum(p[..., 2], .095+.012*np.sin(p[..., 0]*7+1)*np.cos(p[..., 1]*9))
        x, y = p[..., 0], p[..., 1]+.01; far, a = np.hypot(x, y), np.arctan2(x, y); ray = np.abs(((a/TAU*12+.5) % 1)-.5)/12*TAU*far; long = .20+.03*np.cos(6*a)+.012*np.sin(a*3+1)
        cut = np.exp(-(ray/.0065)**2)*((far > .075) & (far < long))+np.exp(-((far-.055)/.008)**2); p[..., 2] -= .013*cut*(p[..., 2] > .05); return p
    stone.surface(body, 90, 190, 1); m = frame(at, look); cradle.turned([(.20, -.21), (.24, -.21), (.25, -.18), (.24, -.15), (.20, -.15), (.20, -.21)], m, steps=48, sharp=60, polish=.7)
    for a in np.radians([35, 145, 215, 325]): d = m[:3, 0]*math.cos(a)+m[:3, 1]*math.sin(a); cradle.bar(smooth_way([at+d*.22-look*.18, at+d*.36-look*.10, at+d*.345+look*.02, at+d*.285+look*.085], .02), flat_bar(.022, .010), up=look, polish=.8)
    cradle.bar(smooth_way([at-look*.2, at-look*.5+vec(0, -.12, 0), radial(math.radians(-105))*(wall(-3.)-.3)+vec(0, -3.0, 0)], .05), round_bar(.028, 12), polish=.3); return Heap(density=160.).put(stone, m), cradle

def reliefs():
    """Twelve panels round the rose in the ceiling. Each shows one of them with open wings, and together they are a ring of swimmers."""
    one = Heap(density=60.)
    def panel(u, v):
        r = 1.24+1.2*u; w = 2*v-1; a = .5*w*.93*TAU/12; x, y = w*.55, (u-.52)*1.15; soft = lambda e: 1/(1+np.exp(-np.clip(e/.010, -40, 40)))
        wing = np.clip(1-np.abs(x)/.47, 0, 1); lead, trail = .06+.20*wing**1.6, -.05-.23*wing+.16*np.sin(math.pi*wing); shape = soft(lead-y)*soft(y-trail)*soft(.47-np.abs(x)); rays = .5+.5*np.cos((np.abs(x)*4+(y-.1)*9)*TAU*.75)
        trunk = np.exp(-(x/.045)**2)*soft(.36-y)*soft(y+.30); tail = np.exp(-(x/.011)**2)*soft(y+.50)*soft(-.2-y); arms = sum(np.exp(-((x-s*(.06+(y-.18)*.42))/.016)**2) for s in (-1, 1))*soft(y-.16)*soft(.45-y)
        high = .035*shape*(.65+.35*rays)+.035*trunk+.02*tail+.024*arms; border = np.minimum(np.minimum(u, 1-u)*1.2, np.minimum(v, 1-v)*.53*r); high += .03*np.exp(-(border/.018)**2); return np.stack([r*np.sin(a), dome(r)-.10-high, r*np.cos(a)], -1)
    one.surface(panel, 40, 32, -1, polish=.25, grade=1)
    return Heap().put(one, *[lantern.turned_to(k*TAU/12) for k in range(12)])


def furniture():
    """All parts by name: those with baked light, and those without."""
    house, slits = edge_lamps(); shelves, plates = racks(); metal, light = lamps(); mast, carriage, held = server(); stone, cradle = old_stone(); (one, on_one), (two, on_two) = desk(MIRROR, MIRROR_TURN, MIRROR_TILT, MIRROR_SIZE, laid=False), desk((2.55, -3.45, 3.5), -2.6, .35)
    for part in (metal, tools().graded(1), mast.graded(1), cradle, one, two.graded(1)): shelves.put(part)
    for part in (on_one, on_two): plates.put(part)
    lit = { 'great-ring':great_ring().put(house), 'struts':struts(), 'lines':inside_cables(), 'floor':floor(), 'ceiling':ceiling().put(reliefs()), 'racks':shelves, 'plates':plates, 'stone':stone }
    return { name:in_lantern(heap) for name, heap in lit.items() }, { **{ name:in_lantern(heap) for name, heap in { 'sky':sky(), 'slits':slits, 'globes':light, 'server':carriage, 'server-plate':held }.items() }, **heads() }

ABOUT = { 'glass':{ 'at':GLASS_AT, 'radius':GLASS_RADIUS, 'thick':THICK, 'bowl':BOWL }, 'lamps':[{ 'at':[-x, y, -z], 'radius':r } for (x, y, z), r in LAMPS], 'mirror':{ 'at':MIRROR, 'out':_half, 'radius':.555*MIRROR_SIZE },
    'note':'The room as it stands in the lantern: the great glass at +z, seen from -z. Only the mirror is given as one sees it from the opening.' }
LIGHT = 3072                            # points along each side of the light picture

def everything():
    """Outside and inside, and the places of all their charts in the light picture."""
    outside, more = lantern.shell(); inside, extra = furniture(); return outside, more, inside, extra, Layout([*outside.values(), *inside.values()], LIGHT)

def written(outside, more, inside, extra, layout):
    write(Path(__file__).resolve().parents[2]/'assets/models/lantern-house.bin', { 'outside':outside | more, 'inside':inside | extra }, layout, { 'outside':lantern.ABOUT, 'inside':ABOUT })

if __name__ == '__main__': written(*everything())

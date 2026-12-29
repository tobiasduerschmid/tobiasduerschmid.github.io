"""What stands on the hull of the Stargazer or is cut into it: hangar, arches, command deck, masts, engines, docking ring, rails, lamps and her name."""
import numpy as np

from ship_armour import MOUTH, mount
from ship_hull import at, frame, measures, panel, scale, v_at
from ship_mesh import TILE, unit

X, Y, Z = np.eye(3)
LOW, HIGH, FACE, DEEP = -15., 37., 95., 74.     # the hangar: floor and ceiling, the plane of its mouth, and how far it goes in
CUT = 15.                               # the corners of the mouth
tau = 2*np.pi


def outline(grow=0., s0=MOUTH[0], s1=MOUTH[1], low=LOW, high=HIGH, cut=CUT):
    """The mouth: a long hexagon with its corners cut, against the clock from the lower left."""
    c = cut+.4*grow; a, b, l, h = s0-grow, s1+grow, low-grow, high+grow
    return np.array([(a+c*.7, l), (b-c*.7, l), (b, l+c), (b, h-c), (b-c, h), (a+c, h), (a, h-c), (a, l+c)], float)


def collar(yard, surface, profile, tone=.5, parts=3, blunt=.22):
    """The frame of the mouth. PROFILE lists (how far outside the opening, z) from the inner wall over the face to the outer wall. Every edge is blunted, and each of the eight sides is made of PARTS."""
    points = [profile[0]]
    for a, b, c in zip(profile, profile[1:], profile[2:]): a, b, c = map(np.asarray, (a, b, c)); points += [b+unit(a-b)*blunt, b+unit(c-b)*blunt]
    points = np.array([*points, profile[-1]], float); steps = np.diff(points, axis=0); flat_ = [np.array([-d[1], d[0]])/np.hypot(*d) for d in steps]
    for i in range(8):
        for k in range(parts):
            f, g = k/parts, (k+1)/parts; seed = yard.rnd.random(3); shade = tone+.09*(yard.rnd.random()-.5); far = 0.
            for j, d in enumerate(steps):
                ends = [outline(points[j+q][0]) for q in (0, 1)]; lines = [(e[i]+(e[(i+1) % 8]-e[i])*f, e[i]+(e[(i+1) % 8]-e[i])*g) for e in ends]; long = np.linalg.norm(lines[0][1]-lines[0][0]); way = unit(lines[0][1]-lines[0][0]); out = np.array([way[1], -way[0], 0]); steps_ = max(2, int(long/3)+1); t = np.linspace(0, 1, steps_)
                place = np.stack([np.concatenate([p+(q-p)*t[:, None], np.full((steps_, 1), points[j+n][1])], 1) for n, (p, q) in enumerate(lines)]); edge = j % 2 == 1; wide = np.hypot(*d); normal = lambda m: unit(out*flat_[m][0]+Z*flat_[m][1])
                rows = 1 if wide < 5 else 2; place = np.stack([place[0]+(place[1]-place[0])*r/rows for r in range(rows+1)]); normals = np.stack([np.broadcast_to(normal(j) if not edge else normal(j-1 if r == 0 else j+1), place[0].shape) for r in range(rows+1)])
                turn = -1 if out[1] > .5 else 1; flat = np.stack([np.stack([t*long, np.full_like(t, -(far+wide*r/rows))], -1) for r in range(rows+1)])*turn/TILE+seed[:2]; yard.grid(surface, place, normals, flat, (shade, .95 if edge else 0., .2, seed[2])); far += wide


def hangar(yard):
    """The collar of the mouth and the hall behind it: 140 m long, 52 m high, 74 m deep."""
    rnd = yard.rnd
    collar(yard, 'plates', [(2.8, 82), (2.8, 92.4), (7.4, FACE+1.6), (13, FACE+1.6), (17.5, 89), (17.5, 78), (21, 72), (21, 46)], .50, 3); collar(yard, 'works', [(0, 89.4), (0, 90), (3., 92.6), (3., 82)], .42, 8)
    # Guide lights, sunk into the slope of the inner frame.
    ring = outline(1.5); slope = unit(np.array([-2.6, 3.]))
    for i in range(8):
        a, b = ring[i], ring[(i+1) % 8]; long = np.linalg.norm(b-a); way = unit(b-a); n = max(2, int(long/6)); t = ((np.arange(n)+.5)/n*long)[:, None]; inward = np.array([-way[1], way[0], 0]); face = unit(inward*-slope[0]+Z*slope[1]); place = np.concatenate([a+way*t, np.full((n, 1), 91.3)], 1)
        yard.boxes('works', place-face*.1, [*way, 0], np.cross(face, [*way, 0]), face, (1.5, .7, .35), .1, .4); yard.boxes('lamp', place+face*.2, [*way, 0], np.cross(face, [*way, 0]), face, (.9, .26, .16), .04, .12)
    big = outline(10.6)
    for i in range(8):
        a, b = big[i], big[(i+1) % 8]; long = np.linalg.norm(b-a); way = unit(b-a); n = max(1, int(long/7)); t = (rnd.random(n)*(long-6)+3)[:, None]; place = np.concatenate([a+way*t+np.array([-way[1], way[0]])*rnd.uniform(-1.4, 1.4, (n, 1)), np.full((n, 1), FACE+1.55)], 1)
        yard.boxes('plates', place, [*way, 0], [-way[1], way[0], 0], Z, rnd.uniform((1.2, .6, .2), (4, 2., .8), (n, 3)), .1, rnd.uniform(.35, .65, n))
    s0, s1 = MOUTH; back = FACE-DEEP
    hall(yard, s0, s1, back); hall_ribs(yard, s0, s1, back); hall_wall(yard, s0, s1, back); hall_works(yard, s0, s1, back)


def hall(yard, s0, s1, back):
    """Floor, ceiling, slopes and end walls, finely divided because they carry the light of the lamps."""
    shape = outline(.0)
    for i in range(8):
        a, b = shape[i], shape[(i+1) % 8]; long = np.linalg.norm(b-a); columns, rows = int(long/2)+1, int((89.5-back)/2)+1; t, z = np.meshgrid(np.linspace(0, 1, columns), np.linspace(back, 89.5, rows))
        p = np.stack([a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, z], -1); way = unit(b-a); n = np.broadcast_to([-way[1], way[0], 0], p.shape); floor = i == 0
        flat = np.stack([(p[..., 0]-s0)/(s1-s0), (z-back)/DEEP], -1) if floor else np.stack([z, t*long], -1)/TILE*1.5
        yard.grid('deck' if floor else 'works' if i == 4 else 'plates', p, n, flat, (.5 if floor else .40, 0, .3, .3))
    t, y = np.meshgrid(np.linspace(s0, s1, 71), np.linspace(LOW, HIGH, 27)); p = np.stack([t, y, np.full_like(t, back)], -1); yard.grid('plates', p, np.broadcast_to(Z, p.shape), np.stack([t, y], -1)/TILE*1.5, (.40, 0, .35, .7))


def hall_ribs(yard, s0, s1, back):
    """Portal frames every 14 m with a lamp bar on each, girders under the ceiling and lamps between them."""
    for z in np.arange(back+7, FACE-6, 14.):
        inner, outer = outline(-3.), outline(-.0)
        for i in (2, 3, 4, 5, 6, 7, 1):
            a, b = inner[i], inner[(i+1) % 8]
            if i == 1: continue
            way = unit(b-a); long = np.linalg.norm(b-a); n = max(1, int(round(long/9))); t = (np.arange(n)+.5)[:, None]/n; foot = np.concatenate([a+(b-a)*t+np.array([way[1], -way[0]])*3., np.full((n, 1), z)], 1); inward = np.array([-way[1], way[0], 0])
            yard.boxes('plates', foot, [*way, 0], Z, inward, (long/n-.12, 2.2, 3.), .16, .44); yard.boxes('works', foot+inward*3, [*way, 0], Z, inward, (long/n-1.6, 1., .4), .1, .5)
    for z in np.arange(back+14, FACE-6, 14.):
        s = np.arange(s0+22, s1-18, 12.); lamps = np.stack([s, np.full_like(s, HIGH-1.4), np.full_like(s, z)], 1); yard.boxes('lamp', lamps, X, Z, -Y, (6.4, .9, .35), .08, .8); yard.boxes('works', lamps+Y*.9, X, Z, -Y, (7.2, 1.7, .95), .1, .4)
    for x in (s0+30, s0+70, s0+110): yard.boxes('works', (x, HIGH-.2, .5*(back+FACE)-2), Z, X, -Y, (DEEP-6, 1.4, 2.4), .12, .45)
    # Slanted lamps on the walls at both ends.
    for x, way in ((s0+.6, X), (s1-.6, -X)):
        for z in np.arange(back+14, FACE-8, 14.): yard.boxes('lamp', (x, 8, z), Y, Z, way, (11, .7, .4), .08, .7)


def hall_wall(yard, s0, s1, back):
    """The far wall: three doors to the workshops, a control room with a long window, pipes and ducts."""
    rnd = yard.rnd; wall = lambda s, y, h=0.: np.stack(np.broadcast_arrays(np.asarray(s, float), np.asarray(y, float), back+h), -1)
    for s in (s0+34, s0+70, s0+106):
        for dx in (-7.6, 7.6): yard.boxes('plates', wall(s+dx, LOW+6.5), X, Y, Z, (1.8, 13, 1.6), .15, .56)
        yard.boxes('plates', wall(s, LOW+13.6), X, Y, Z, (17, 1.8, 1.9), .15, .56); yard.boxes('plates', wall(s+np.array([-3.4, 3.4]), LOW+6.2), X, Y, Z, (6.6, 12.4, .4), .12, [.38, .40]); yard.boxes('works', wall(s+np.tile([-3.4, 3.4], 4), LOW+np.repeat([2, 5, 8, 11], 2), .4), X, Y, Z, (5.4, 1.9, .2), .08, .45)
        yard.boxes('lamp', wall(s, LOW+15.4, .3), X, Y, Z, (9, .5, .5), .06, .7)
    yard.boxes('plates', wall(s0+70, 9.), X, Y, Z, (58, 1., 6.), .2, .5); yard.boxes('plates', wall(s0+70, 16.4), X, Y, Z, (58, 1.2, 6.6), .2, .55)
    for y, h in ((9.5, 5.4),):
        s = np.linspace(s0+42, s0+98, 9); p = np.stack([np.stack([s, np.full_like(s, yy), np.full_like(s, back+h)], -1) for yy in (y, y+6.4)]); yard.grid('glass', p, np.broadcast_to(Z, p.shape), np.stack([np.stack([s-s[0], np.full_like(s, v)], -1) for v in (0., 1.)]), (.5, 0, 0, .9))
        yard.boxes('plates', wall(np.linspace(s0+42, s0+98, 8), y+3.2, h-.3), X, Y, Z, (.35, 6.4, .7), .06, .45)
    # Ducts with their boxes, in columns between the frames of the hall.
    for s in np.arange(s0+12, s1-8, 14.): yard.boxes('works', wall(s, 27.), X, Y, Z, (2.6, 17, 1.6), .2, .5); yard.boxes('plates', wall(s+3.6, rnd.uniform(24, 32)), X, Y, Z, (3.2, rnd.uniform(3, 6), 1.2), .15, .36); yard.boxes('plates', wall(s, LOW+14), X, Y, Z, (1.2, 28, 2.4), .15, .34)
    for y, r in ((19.6, .5), (21.2, .35), (30, .7)): yard.tubes('bronze', wall(s0+6, y, 2.2), wall(s1-6, y, 2.2), r, 8)
    # The gallery before the control room has a rail; a rail is 1.1 m high.
    rail(yard, np.stack([np.linspace(s0+41, s0+99, 30), np.full(30, 9.5), np.full(30, back+8.6)], 1)); yard.boxes('plates', wall(s0+70, 9., 6), X, Y, Z, (58, .4, 2.8), .08, .5)


def rail(yard, foot, up=Y, surface='works', thick=.055):
    yard.tubes(surface, foot, foot+up*1.1, thick*.8, 4)
    for h in (.55, 1.1): line = foot+up*h; yard.tubes(surface, line[:-1], line[1:], thick, 4)


def truss(yard, surface, a, b, side, up, size, thick, step=None, tone=.5):
    """A girder of four rods with diagonals between them."""
    a, b, side, up = (np.asarray(v, float) for v in (a, b, side, up)); long = np.linalg.norm(b-a); n = max(2, int(round(long/(step or size*1.1)))); t = np.linspace(0, 1, n+1)[:, None]; rods = [a+(b-a)*t+side*size*x*.5+up*size*y*.5 for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for rod in rods: yard.tubes(surface, rod[0], rod[-1], thick, 6, tone=tone)
    for i in range(4):
        p, q = rods[i], rods[(i+1) % 4]; yard.tubes(surface, p, q, thick*.55, 4, tone=tone); yard.tubes(surface, np.where(np.arange(n)[:, None] % 2, p[:-1], q[:-1]), np.where(np.arange(n)[:, None] % 2, q[1:], p[1:]), thick*.55, 4, tone=tone)


def hall_works(yard, s0, s1, back):
    """What is used in the hall: a crane, crates, tanks, tractors, service towers, and two people who wait."""
    rnd = yard.rnd; floor = lambda s, z, h=0.: np.stack(np.broadcast_arrays(np.asarray(s, float), LOW+np.asarray(h, float), np.asarray(z, float)), -1)
    truss(yard, 'bronze', (s0+96, HIGH-7, back+5), (s0+96, HIGH-7, FACE-8), X, Y, 2.6, .2); yard.boxes('plates', (s0+96, HIGH-9.4, back+40), X, Z, -Y, (5, 6, 2.4), .2, .55); yard.tubes('works', (s0+96, HIGH-11.6, back+40), (s0+96, HIGH-25, back+40), .12, 5); yard.boxes('bronze', (s0+96, HIGH-25, back+40), X, Z, -Y, (1.6, 1., 1.8), .2, .5, taper=.5)
    for s, z, n in ((s0+18, back+14, 16), (s0+122, back+13, 20), (s0+52, back+7, 9), (s0+90, back+6, 7), (s1-13, FACE-24, 7), (s0+14, FACE-26, 6)):
        size = rnd.uniform((1.8, 1.4, 1.2), (4.6, 2.6, 2.6), (n, 3)); x, z_ = s+rnd.normal(0, 4.4, n), np.clip(z+rnd.normal(0, 3.4, n), back+2, None); base = np.where(np.arange(n) % 4 == 3, 2.6, 0.); turn = rnd.normal(0, .07, n)
        yard.boxes(rnd.choice(['plates', 'plates', 'works', 'bronze']), floor(x, z_, base), np.stack([np.cos(turn), 0*turn, np.sin(turn)], 1), np.stack([np.sin(turn), 0*turn, -np.cos(turn)], 1), Y, size, .08, rnd.uniform(.3, .7, n))
    for s in (s0+27, s0+33): yard.turned('plates', floor(s, back+8), Y, [(0, 0), (0, 2.2), (6.4, 2.2), (7.6, 1.5), (8, .4), (8, 0)], 24, .6)
    for s, z in ((s0+60, back+20), (s1-24, back+34)):
        truss(yard, 'works', floor(s, z), floor(s, z, 13), X, Z, 3., .14); yard.boxes('plates', floor(s, z, 13), X, Z, Y, (5, 5, .4), .06, .5); rail(yard, floor(s+np.array([-2.4, 0, 2.4]), z+2.4, 13.4)); yard.boxes('lamp', floor(s, z+1.9, 12.6), X, Y, Z, (2.4, .4, .3), .05, .8)
    for s, z in ((s0+44, back+34), (s0+104, back+26)):
        yard.boxes('bronze', floor(s, z, .5), X, Z, Y, (5, 2.6, 1.1), .18, .6); yard.boxes('works', floor(s-1.2, z, 1.6), X, Z, Y, (1.8, 2.1, 1.3), .15, .4, taper=.85)
        for dx in (-1.6, 1.6): yard.tubes('works', floor(s+dx, z-1.5, .6), floor(s+dx, z+1.5, .6), .6, 10)
    # Catwalks along the end walls and a second crane; every one of them has its own lamps.
    for x, way in ((s0+3.4, X), (s1-3.4, -X)):
        for y in (3., 15.):
            z = np.arange(back+3, FACE-10, 6.); yard.boxes('plates', np.stack([np.full_like(z, x), np.full_like(z, y), z], 1), way, Z, Y, (3.2, 5.9, .4), .06, .5); rail(yard, np.stack([np.full_like(z, x+way[0]*1.5), np.full_like(z, y+.4), z], 1)); yard.boxes('lamp', np.stack([np.full_like(z, x), np.full_like(z, y-.1), z], 1)[::2], way, Z, -Y, (.4, 2.4, .14), .04, .45)
            yard.tubes('works', np.stack([np.full_like(z, x-way[0]*1.6), np.full_like(z, y-3), z], 1)[::2], np.stack([np.full_like(z, x+way[0]*1.4), np.full_like(z, y), z], 1)[::2], .14, 5)
    truss(yard, 'bronze', (s0+38, HIGH-7, back+5), (s0+38, HIGH-7, FACE-8), X, Y, 2.6, .2); yard.boxes('bronze', (s0+38, HIGH-9.4, back+22), X, Z, -Y, (6, 5, 2.6), .2, .6); yard.boxes('plates', (s0+38, HIGH-19, back+22), X, Z, -Y, (7.5, 3.2, 3.), .2, .62); yard.tubes('works', (s0+38, HIGH-11.6, back+22), (s0+38, HIGH-19, back+22), .12, 5)
    # Two service gantries reach over the places of the pods, with yellow arms.
    for x, way in ((s0+53, 1), (s0+87, -1)):
        for z in (FACE-25, FACE-47): truss(yard, 'bronze', floor(x, z), floor(x, z, 16), X, Z, 2.2, .16); yard.boxes('bronze', floor(x+way*5, z, 15), X, Z, Y, (12, 1.4, 1.2), .15, .62); yard.boxes('works', floor(x+way*10, z, 12.6), X, Z, Y, (1.6, 1.6, 2.4), .15, .4); yard.boxes('lamp', floor(x+way*np.array([3., 7.]), z, 14.9), X, Z, -Y, (1.6, .5, .16), .04, .8)
    for s, z, high in ((s0+20, FACE-34, 7), (s0+24, FACE-40, 5), (s1-20, FACE-44, 8), (s1-30, back+9, 6)): yard.turned('bronze' if high == 7 else 'plates', floor(s, z, 2.2)-X*high*.5, X, [(-1, .3), (-.8, 1.4), (0, 1.9), (high, 1.9), (high+.8, 1.4), (high+1, .3)], 20, .6); yard.boxes('works', floor(s+np.array([-high*.3, high*.3]), z), X, Z, Y, (.6, 3.2, 1.2), .1, .4)
    # The edge towards space, with its rail in pieces, and lamps sunk into the floor along the lane.
    for a, b in ((s0+14, s0+44), (s0+98, s1-14)): rail(yard, floor(np.arange(a, b, 2.4), 87.6))
    for z in np.arange(back+12, FACE-3, 6.): yard.boxes('lamp', floor([s0+52, s0+88], z, -.05), Z, X, Y, (1.4, .35, .14), .04, .9)
    for s, z, turn in ((s0+47.5, FACE-9, .5), (s0+93, FACE-13, -.4), (s0+95, FACE-12, .2), (s0+70, back+9.5, 0), (s0+41, FACE-20, 1.2), (s0+27, FACE-30, 2.), (s0+101, back+20, .7), (s0+79, FACE-28, -2.)): person(yard, floor(s, z), turn)
    person(yard, np.array([s0+61, 9.4, back+7.6]), .1)


def person(yard, foot, turn):
    """Somebody in a suit, 1.85 m with the helmet, standing at ease."""
    c, s = np.cos(turn), np.sin(turn); aside, ahead = np.array([c, 0, -s]), np.array([s, 0, c]); p = lambda x, y, z: foot+aside*x+Y*y+ahead*z
    for x in (-.13, .13): yard.tubes('plates', p(x*1.2, .08, 0), p(x, .92, 0), .095, 8, 1.25, .8); yard.boxes('works', p(x*1.25, 0, .05), aside, ahead, Y, (.16, .32, .12), .04, .3)
    yard.turned('plates', p(0, .86, 0), Y, [(0, .20), (.16, .23), (.42, .25), (.60, .23), (.70, .12)], 12, .82, crease=1.)
    for x in (-1, 1): yard.tubes('plates', p(.27*x, 1.44, 0), p(.36*x, 1.12, .05), .075, 7, .9, .8); yard.tubes('plates', p(.36*x, 1.12, .05), p(.27*x, .86, .16), .068, 7, .85, .8)
    yard.boxes('works', p(0, 1.22, -.2), aside, Y, -ahead, (.42, .6, .22), .06, .55); yard.turned('plates', p(0, 1.52, 0), Y, [(0, .12), (.05, .17), (.18, .185), (.29, .13), (.34, .0)], 12, .9, crease=2.)
    yard.boxes('bronze', p(0, 1.68, .14), aside, Y, ahead, (.24, .17, .06), .04, .8)


ARCHES = [(494, 25, 143, 93), (706, 23, 145, 89)]      # along the keel, width, height of the crown, reach to the side


def arches(yard):
    """The two bronze arches of the jump drive: a broad band with raised lips, plates between them and a rail of conductors inside."""
    for s, wide, crown, reach in ARCHES:
        middle = 42.; rise = crown-middle; a = np.linspace(-1.75, 1.75, 113); ring = lambda a, r, x: np.stack(np.broadcast_arrays(s+x, middle+(rise+r)*np.cos(a), (reach+r)*np.sin(a)), -1); out = lambda a: unit(np.stack([0*a, np.cos(a)/rise, np.sin(a)/reach], -1))
        def band(surface, profile, tone=.5, wear=.3):
            for (x0, r0), (x1, r1) in zip(profile, profile[1:]):
                way = np.array([x1-x0, r1-r0]); way /= np.linalg.norm(way); n = -way[1]*X[None]+way[0]*out(a); p = np.stack([ring(a, r0, x0), ring(a, r1, x1)]); flat = np.stack([np.stack([a*reach, np.full_like(a, q)], -1) for q in (0, np.hypot(x1-x0, r1-r0))])/TILE
                yard.grid(surface, p, np.stack([n, n]), flat, (tone, .9 if np.hypot(x1-x0, r1-r0) < 1 else wear, .15, .4))
        h = .5*wide; band('bronze', [(-h, -5), (-h, 2.6), (-h+.4, 3), (-h+2.2, 3), (-h+2.6, 2.6), (-h+2.6, 0), (h-2.6, 0), (h-2.6, 2.6), (h-2.2, 3), (h-.4, 3), (h, 2.6), (h, -5)]); band('works', [(h, -5), (h-3, -5), (h-3, -3), (-h+3, -3), (-h+3, -5), (-h, -5)], .5)
        steps = np.linspace(-1.36, 1.36, 47); mid = .5*(steps[1:]+steps[:-1])
        for i, t in enumerate(mid):
            along = np.array([0, -np.sin(t)*rise, np.cos(t)*reach]); long = np.linalg.norm(along)*(steps[1]-steps[0]); along = unit(along); cut = yard.rnd.uniform(.3, .7)
            for x, w in ((-h+2.9+(wide-5.8)*cut*.5, (wide-5.8)*cut-.2), (h-2.9-(wide-5.8)*(1-cut)*.5, (wide-5.8)*(1-cut)-.2)): yard.boxes('bronze', ring(t, -.05, x), along, X, out(t), (long-.3, w, yard.rnd.choice([.4, .7, 1.])), .14, yard.rnd.uniform(.38, .62))
            if i % 2: yard.boxes('bronze', ring(t, -2.9, 0), along, X, -out(t), (long*.5, wide-6.4, 3.2), .25, .42); yard.boxes('works', ring(t, .9, np.array([-h/3, h/4])), along, X, out(t), yard.rnd.uniform((.6, .6, .3), (2.6, 2.4, .8), (2, 3)), .08, .5)
            if i % 4 == 1: yard.boxes('lamp', ring(t, 2.9, np.array([-h+1.3, h-1.3])), along, X, out(t), (1.1, .4, .3), .05, .5)
            if i % 2 == 0: yard.boxes('lamp', ring(t, -4.6, np.array([-h+3.6, h-3.6])), along, X, -out(t), (1.6, .5, .3), .05, .3)
        for side in (1, -1):
            # The shoe that carries the foot: plates that step down to the hull, and pipes that bring the current.
            for (long, v0, v1, h), tone in zip(((60, .275, .50, 9.8), (46, .295, .485, 12.6), (34, .315, .47, 15.2)), (.44, .54, .62)):
                panel(yard, 'plates', s-.5*long, s+.5*long, v0, v1, 0, h, side, tone, .5, fore=-9, aft=9, step=4., grime=.2)
                if side > 0: mount(yard, side, s-.5*long+9, s+.5*long-9, v0+.01, v1-.05, h, tone, 1.)
            for x in (-14.5, 14.5): yard.pipe('bronze', [at(s+x, v, h, side)[0] for v, h in ((.25, 5), (.29, 12), (.33, 16.6), (.44, 16.6), (.48, 13), (.52, 5))], 1.1, 8, .55)
            v = np.linspace(.33, .46, 7); yard.boxes('works', *frame(np.repeat((s-19., s+19.), 7), np.tile(v, 2), 12.4, side), (2., 1.6, 1.1), .12, .45)


def ellipse(r, a, y, middle, wide=1.): return np.stack(np.broadcast_arrays(middle[0]+r*np.cos(a), middle[1]+y, wide*r*np.sin(a)), -1)


def command_deck(yard):
    """A saucer of three galleries on a waisted tower with buttresses, a dome of glass and three great spires."""
    rnd = yard.rnd; c = np.array([1035., 78., 0.]); foot = 7.
    yard.turned('works', c, Y, [(-6, 40), (6, 33), (14, 24), (22, 19), (30, 18), (34, 22)], 72, .45); yard.turned('plates', c, Y, [(32, 20), (35, 28), (36, 33), (36.6, 33.6), (38, 33.6)], 96, .5)
    decks = [(38, 33, 2.6), (42.2, 38.5, 2.8), (46.6, 45, 2.9)]
    for y, r, high in decks:
        a = np.linspace(0, tau, 121); p = np.stack([ellipse(r, a, y+q*high, c) for q in (0., 1.)]); n = np.stack([np.cos(a), 0*a, np.sin(a)], -1); yard.grid('glass', p, np.stack([n, n]), np.stack([np.stack([a*r, np.full_like(a, v)], -1) for v in (0., 1.)]), (.5, 0, 0, .1+y/60))
        m = np.arange(0, tau-.01, tau/int(r*1.05)); out = np.stack([np.cos(m), 0*m, np.sin(m)], -1); yard.boxes('plates', ellipse(r-.3, m, y+.5*high, c), np.stack([-np.sin(m), 0*m, np.cos(m)], -1), Y, out, (.4, high, .8), .06, .42)
        wide = {38: 38.7, 42.2: 45.4, 46.6: 52}[y]; yard.turned('plates', c, Y, [(y+high, r-1), (y+high, wide), (y+high+.4, wide+.7), (y+high+1.1, wide+.7), (y+high+1.4, wide+.2), (y+high+1.6, r)], 120, .58)
    top = 51.1; yard.turned('lamp', c, Y, [(50.1, 52.9), (50.5, 52.9)], 120, .55); yard.turned('plates', c, Y, [(top, 51.5), (top+1.4, 47), (top+3.4, 33), (top+3.4, 27), (top+4.4, 26.6), (top+6.6, 24), (top+6.8, 14)], 120, .60, crease=.3)
    # Plates on the roof, with joints between them.
    for r0, r1, y0, y1, n in ((50.4, 42.2, top+.3, top+2.05, 48), (41.4, 34, top+2.2, top+3.3, 36)):
        for i in range(n):
            a = (i+.5)*tau/n; out = np.array([np.cos(a), 0, np.sin(a)]); way = unit(ellipse(r1, a, y1, c)-ellipse(r0, a, y0, c)); side = np.array([-np.sin(a), 0, np.cos(a)]); up = np.cross(side, way); up = up*np.sign(up[1])
            if rnd.random() > .12: yard.boxes('plates', .5*(ellipse(r0, a, y0, c)+ellipse(r1, a, y1, c))-up*.1, side, way, up, (tau*r1/n*1.03-.3, abs(r1-r0)-.3, rnd.choice([.5, .7, 1.])), .1, rnd.uniform(.42, .7))
    for i in range(14):
        a = (i+.5)*tau/14; side = np.array([-np.sin(a), 0, np.cos(a)]); line = [ellipse(r, a, y, c) for r, y in ((44, -5), (34, 5), (25.5, 14), (21, 23), (22, 30), (30, 35.4), (37.5, 40))]
        for p, q in zip(line, line[1:]): way = unit(q-p); out = np.cross(side, way); out = out*np.sign(out@np.array([np.cos(a), 0, np.sin(a)])+1e-6); yard.boxes('plates', .5*(p+q)-out*1.2, way, side, out, (np.linalg.norm(q-p)+.5, 2.4, 2.6), .25, .5+.12*(i % 2))
    a = np.arange(0, tau, tau/20); yard.boxes('lamp', ellipse(48, a, 49.4, c), np.stack([-np.sin(a), 0*a, np.cos(a)], -1), np.stack([np.cos(a), 0*a, np.sin(a)], -1), -Y, (1.6, .5, .2), .05, .6)
    m = np.linspace(0, tau, 91); rail(yard, ellipse(50.2, m, top+.5, c), thick=.07)
    n = 60; a, r = rnd.uniform(0, tau, n), rnd.uniform(27, 47, n); yard.boxes('works', ellipse(r, a, np.interp(r, (27, 33, 47), (top+3.6, top+3.6, top+1.8)), c), np.stack([-np.sin(a), 0*a, np.cos(a)], -1), np.stack([np.cos(a), 0*a, np.sin(a)], -1), Y, rnd.uniform((.8, .8, .5), (3.4, 2.6, 2.4), (n, 3)), .12, rnd.uniform(.35, .65, n))
    y = c[1]+top+6.6; ring = np.linspace(0, tau, 61); p = np.stack([ellipse(r, ring, h, c) for r, h in ((23.4, top+4.9), (22.6, top+6.5))]);
    for dx, z, high, r in ((-2, 0, 62, 5.2), (12, 5.5, 40, 3.8), (-15, -4, 46, 4.2)): spire(yard, (c[0]+dx, y, z), high, r)
    dish(yard, (c[0]+30, c[1]+top+3, 16), 3.4); dish(yard, (c[0]-28, c[1]+top+3, 22), 2.6)


def spire(yard, foot, high, r):
    """A tower like an organ pipe: a ribbed foot, steps with windows, and a needle."""
    foot = np.asarray(foot, float); yard.turned('plates', foot, Y, [(-2, r*1.25), (.04*high, r*1.2), (.05*high, r), (.24*high, r*.84), (.25*high, r*.94), (.27*high, r*.94), (.28*high, r*.66), (.46*high, r*.5), (.47*high, r*.6), (.49*high, r*.6), (.5*high, r*.34), (.70*high, r*.2), (.71*high, r*.28), (.725*high, r*.28), (.73*high, r*.1), (high, .06)], 20, .66)
    a = np.arange(8)*tau/8; out = np.stack([np.cos(a), 0*a, np.sin(a)], -1); aside = np.stack([-np.sin(a), 0*a, np.cos(a)], -1)
    for h0, h1, k in ((.0, .22, .92), (.28, .45, .56)): yard.boxes('plates', foot+out*r*k+Y*high*.5*(h0+h1), Y, aside, out, (high*(h1-h0), r*.22, r*.34), .12, .56)
    b = a+tau/16; out, aside = np.stack([np.cos(b), 0*b, np.sin(b)], -1), np.stack([-np.sin(b), 0*b, np.cos(b)], -1)
    for h, k in ((.10, .94), (.16, .9), (.34, .6)): yard.boxes('lamp', foot+out*r*k+Y*high*h, aside, Y, out, (r*.2, .6, .16), .03, .4)
    yard.boxes('lamp', foot+Y*high*.995, X, Z, Y, (.3, .3, .3), .05, 1.)


def dish(yard, foot, r):
    foot = np.asarray(foot, float); yard.tubes('works', foot, foot+Y*r*1.2, r*.12, 8); way = unit(np.array([.5, .62, .6])); yard.turned('plates', foot+Y*r*1.3, way, [(-.1, .0), (0, .2*r), (.18*r, .6*r), (.42*r, r), (.46*r, r), (.24*r, .6*r), (.08*r, 0)], 28, .7, crease=.8); yard.tubes('works', foot+Y*r*1.3, foot+Y*r*1.3+way*r*.9, .05*r, 5)


def masts(yard):
    for s, high, r in ((212, 40, 4.6), (247, 62, 6.2), (263, 34, 4), (563, 46, 4.8), (588, 30, 3.2), (629, 36, 3.6), (806, 48, 4.6), (829, 32, 3.4), (1285, 44, 4.2), (1297, 28, 2.8), (1272, 24, 2.6)):
        top = measures(s)[0]+3; yard.boxes('plates', (s, top-2, 0), X, Z, Y, (r*5, r*4.2, 4), .4, .5); yard.boxes('works', (s, top+2, 0), X, Z, Y, (r*3.4, r*3, 1.5), .2, .45); spire(yard, (s, top+2, 0), high, r)
    rnd = yard.rnd; s = np.concatenate([rnd.uniform(120, 480, 26), rnd.uniform(520, 960, 60), rnd.uniform(1100, 1400, 20)]); v = rnd.uniform(.03, .20, len(s)); p, _, _, _ = frame(s, v, 5); tall = rnd.uniform(3, 11, len(s))
    yard.tubes('works', p, p+Y*tall[:, None], .13, 5, .4); yard.boxes('works', p, X, Z, Y, (1.4, 1.2, 1.), .1, .5)


def engines(yard):
    """Three great engines, dark now, with their inner cones and the ribs of their jackets."""
    for y, z in ((44, 0), (-34, 66), (-14, -66)):
        c = np.array([0., y, z]); yard.turned('plates', c, -X, [(-190, 14), (-150, 38), (-104, 44), (-62, 44)], 72, .5); yard.turned('works', c, -X, [(-66, 42), (-6, 40), (-4, 37)], 72, .4); yard.turned('plates', c, -X, [(-8, 42), (0, 41), (1, 40.4), (1, 38), (-6, 36)], 72, .42); yard.turned('works', c, -X, [(-6, 37), (-22, 27), (-30, 20), (-34, 0)], 72, .3)
        for i in range(36):
            a = i*tau/36; out = np.array([0, np.cos(a), np.sin(a)]); side = np.array([0, -np.sin(a), np.cos(a)]); yard.boxes('plates', c+X*35+out*41, X, side, out, (48, 4.2, 4.6), .3, .42+.1*(i % 3 == 0)); yard.boxes('plates', c+X*82+out*43.4, X, side, out, (36, 7., 2.4), .3, .5+.06*(i % 4))
            if i % 3 == 0: yard.boxes('bronze', c+X*24+out*45.4, X, side, out, (3, 5, 1.4), .3, .5)
        yard.turned('lamp', c, X, [(33, 19), (33.2, 0)], 48, .3)


def docking_ring(yard):
    """The round lock at the ship's side aft of the hangar, 40 m across."""
    s, v = 345., v_at(345, 8); p, along, up, out = frame(s, v, 0); yard.turned('plates', p, out, [(-4, 23), (9, 22), (9.6, 21.4), (9.6, 18.6), (9, 18), (6, 18)], 96, .55); yard.turned('works', p, out, [(6.4, 18.2), (6.4, 12)], 72, .4); yard.turned('bronze', p, out, [(6, 12.6), (8.4, 12.2), (8.8, 11.6), (8.8, 10.2), (8.4, 9.6), (5, 9.4)], 96, .55); yard.turned('plates', p, out, [(5.4, 9.6), (5.2, 0)], 72, .4)
    for i in range(24):
        a = i*tau/24; way = along*np.cos(a)+up*np.sin(a); side = np.cross(out, way); yard.boxes('works' if i % 2 else 'plates', p+way*15.2+out*6.3, side, way, out, (2.2, 4., 1.2+.6*(i % 3 == 0)), .15, .5)
        if i % 3 == 0: yard.boxes('lamp', p+way*20+out*9.6, side, way, out, (1.6, .5, .2), .05, .5)
    # The door is made of six leaves; one sees the joints between them.
    for i in range(6): a = i*tau/6; way = along*np.cos(a)+up*np.sin(a); yard.boxes('works', p+way*4.7+out*5.25, way, np.cross(out, way), out, (9., .5, .35), .08, .5)
    yard.turned('bronze', p, out, [(5.2, 2.2), (6., 2), (6.2, 1.6), (6.2, 0)], 32, .5)


def race(yard):
    """The bronze race that curls from the corner of the mouth down to the keel."""
    v = np.linspace(v_at(505, 34), .90, 60); t = np.linspace(0, 1, 60); s = 505-92*np.sin(t*np.pi*.5)**1.25; rows = []
    for shift, h in ((-9, 7.5), (-9, 11), (-8.4, 11.6), (-6.6, 11.6), (-6.2, 11), (-6.2, 9.8), (6.2, 9.8), (6.2, 11), (6.6, 11.6), (8.4, 11.6), (9, 11), (9, 0)): rows.append(at(s+shift, v, h))
    place = [r[0] for r in rows]; far = 0.
    for p, q in zip(place, place[1:]):
        way = np.gradient(p, axis=0); n = unit(np.cross(q-p, way)); n = n if (n*rows[0][1]).sum() > 0 or abs((n*rows[0][1]).sum()) < 10 else -n; long = np.linalg.norm((q-p)[0]); flat = np.stack([np.stack([t*210, np.full_like(t, far+k)], -1) for k in (0, long)])/TILE
        yard.grid('bronze', np.stack([p, q]), np.stack([n, n]), flat, (.5, .9 if long < 1 else .25, .1, .6)); far += long
    for i in range(1, 58):
        p, _ = at(s[i], v[i], 9.7); q, out = at(s[i+1], v[i+1], 9.7); along = unit(q-p); across = np.cross(out, along); yard.boxes('bronze', p, along, across, out, (np.linalg.norm(q-p)*.86, 11.4 if i % 5 else 8, 1.1+.35*(i % 3 == 0)), .14, .42+.12*(i % 2))


def outside_people(yard):
    """Rails along the edges of the armour and ladders between them, near the hangar only: they say how large everything is."""
    for s0, s1, v, h in ((380, 486, .152, 7.5), (512, 690, .152, 7.5), (716, 880, .152, 7.5), (690, 850, .355, 8.3), (400, 488, .355, 8.3)):
        s = np.arange(s0, s1, 2.4); p, along, up, out = frame(s, v, h); rail(yard, p, out, thick=.05)
    s = np.arange(MOUTH[0]+16, MOUTH[1]-14, 2.4); rail(yard, np.stack([s, np.full_like(s, HIGH+13.2), np.full_like(s, FACE-1.)], 1), thick=.05)
    for s in (470, 696, 742, 830):
        for v0, v1, h in ((.16, .28, 7.6), (.36, .42, 8.4)):
            v = np.arange(v0, v1, .35/scale(s)); p, along, up, out = frame(s, v, h+.25); yard.tubes('works', p-along*.3, p+along*.3, .04, 4)
            for d in (-.3, .3): yard.tubes('works', p[:-1]+along[:-1]*d, p[1:]+along[1:]*d, .05, 4)


def lamps(yard):
    """Small working lamps on arms that wash over the plates, and the running lights. Returns where they stand and where they look, for the baked light."""
    spots = []
    for s, v, h, down in [(440, .345, 8, 1), (474, .345, 8, 1), (700, .345, 8, 1), (735, .345, 8, 1), (780, .345, 8, 1), (838, .345, 8, 1), (912, .345, 8, 1), (980, .345, 8, 1), (1060, .345, 8, 1), (1140, .345, 8, 1),
            (430, .60, 6, 1), (720, .60, 6, 1), (800, .60, 6, 1), (890, .60, 6, 1), (560, .15, 8, 1), (640, .15, 8, 1), (760, .15, 8, 1), (860, .15, 8, 1), (400, .15, 8, 1), (330, .345, 8, 1), (250, .345, 8, 1), (180, .345, 8, 1), (960, .60, 5, 1), (1080, .60, 5, 1)]:
        p, along, up, out = frame(s, v, h); head = p+out*2.6+up*.5; yard.tubes('works', p, head, .1, 5); yard.boxes('works', head, along, out, -up, (1.5, .7, .4), .06, .4); yard.boxes('lamp', head-up*.4, along, out, -up, (1.2, .5, .1), .03, .9); spots.append((head-up*.7, unit(-up*.9-out*.55), 1700, 1.9))
    # In the hall: work lamps with reflectors make islands of light, and low lamps at the end walls throw long shadows over the floor.
    s0, s1, back = MOUTH[0], MOUTH[1], FACE-DEEP
    for x, z, power, wide in ((s0+70, FACE-25, 260000, .52), (s0+70, FACE-47, 200000, .50), (s0+16, back+16, 90000, .55), (s0+122, back+14, 150000, .55), (s0+24, FACE-34, 80000, .42), (s1-22, FACE-42, 120000, .5), (s0+44, back+34, 70000, .36)): spots.append((np.array([x, HIGH-4, z]), np.array([.02, -1, .03]), power, wide))
    for x, z, way, power in ((s0+3, FACE-22, X, 120000), (s1-3, FACE-30, -X, 150000), (s1-3, back+16, -X, 70000)): spots.append((np.array([x, LOW+4.5, z]), unit(way-.05*Y), power, 1.5)); yard.boxes('lamp', (x-way[0]*1.2, LOW+4.5, z), Y, Z, way, (1.6, 1.6, .5), .1, .95)
    for x in (s0+34, s0+70, s0+106): spots.append((np.array([x, LOW+15, back+2.2]), unit(np.array([0, -1, .22])), 9000, 1.5))
    for s in np.arange(150, 1480, 74.):
        for v in (.352, .69): p, along, up, out = frame(s, v, 9.); yard.boxes('lamp', p, along, up, out, (.7, .4, .25), .05, .35)
    return spots


def build(yard):
    hangar(yard); arches(yard); command_deck(yard); masts(yard); engines(yard); docking_ring(yard); race(yard); outside_people(yard); return lamps(yard)

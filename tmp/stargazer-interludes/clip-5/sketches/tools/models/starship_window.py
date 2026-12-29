"""One twelfth of the window of the Listeners' ship and of the first seven metres of its nave: what is bronze, what is mother-of-pearl, and the threads of glass with which the ship thinks.

    metal(fine)   everything of bronze. FINE adds the sieve between the ribs: pores of three sizes in a net of thin walls
    pearl()       the seal of the clear pane and the inlay of the number signs
    threads()     glass in the grooves of the collar and on the crests of the ribs
Measurements in starship_plan.py, the tool that makes a skin of all this in starship_field.py."""
import numpy as np
from scipy.spatial import Voronoi, cKDTree

from starship_field import Body
from starship_plan import *
import starship_bay as bay

UP = np.array([0, 1., 0])
floor = lambda r: .055*(np.asarray(r, float)-5.2)/2.92         # height of the middle of the sheet that carries the lenses
mirror = lambda stops, s: np.asarray(stops, float)*np.r_[s, np.ones(np.shape(stops)[1]-1)]


def strand(i, s, seed=0):
    """The way of one of the 96 last ribs: from the third fork through the window, over the rim, up the wall as a root and into the rib of the nave. Rows of degrees, radius, height, half thickness beside and above."""
    side, deep, thick, home = PIER[i]; a0 = STRANDS[i]; chance = np.random.default_rng([seed, i, s > 0]); y = np.r_[np.linspace(1.05, BEGIN+.4, 60)]
    r = wall(y); t = ease(1.0, home, y); drift = .045*np.sin(y*1.7+chance.uniform(0, 6))*np.sin(np.pi*np.clip((y-1.)/(home-1), 0, 1)); still = 1-ease(5.4, 6.4, y)
    across = rad(a0)*r*(1-t)+side*t+drift; inside = (.30-.05*i)*(1-t)+deep*t+.05*np.sin(np.pi*t)*(1-i/4)
    thin = np.interp(y, [1.0, 1.9, home*.75, home, 8], [.054, .046-.004*i, .060, thick, thick])*(1+.10*still*np.sin(y*(2.3+.3*i)+chance.uniform(0, 6)))
    root = np.stack([np.degrees(across/r), r-inside, y, thin, thin*1.12], 1)
    fork = [arm for arm in ARMS[3] if abs(arm[-1][0]-a0) < .01][0]; foot = np.array([*fork[:4], (a0, 7.30, .095, .0212, .086), (a0, 7.50, .097, .0200, .082), (a0, 7.74, .108, .0215, .084), (a0, 7.92, .140, .026, .086), (a0, 8.06, .225, .033, .080), (a0, 8.19, .365, .039, .072), (a0, 8.315, .56, .044, .064), (a0, 8.45, .80, .049, .058)])
    return mirror(soft(np.concatenate([foot, root[:1]]), 7)[:-1], s), mirror(root, s)


def sieve(spacing=.044):
    """Pores between the ribs and the seats of the lenses, as far apart as they like it, smaller where there is less room: places (metres round, radius) for one slice that follow on in the next. Also the walls between them."""
    chance = np.random.default_rng(8); slice_ = rad(30); seats = [(rad(a), r, s+(.085 if s > .2 else .06 if s > .09 else .02)) for a, r, s in lenses()]; seats += [(a-slice_, r, s) for a, r, s in seats if a > rad(14)]
    ways = [np.stack([rad(w[:, 0]), w[:, 1], w[:, 3]], 1) for level in ARMS.values() for arm in level for s in (-1, 1) for w in [mirror(soft(arm, 10), s)]]+[np.array([[rad(s*a), 7.25, .02], [rad(s*a), 8.0, .024]]) for a in STRANDS for s in (-1, 1)]
    ways += [w+np.array([k*slice_, 0, 0]) for w in ways for k in (-1, 1)]
    flat = lambda a, r: np.stack([a*6.4, r], -1)*1.; n = 260000; a, r = chance.uniform(-slice_/2, slice_/2, n), np.sqrt(chance.uniform(5.32**2, 7.30**2, n)); room = np.minimum(r-5.335, 7.29-r)
    for b, q, s in seats: room = np.minimum(room, np.hypot((a-b)*(r+q)/2, r-q)-s)
    for w in ways:
        for p, q in zip(w[:-1], w[1:]):
            m = (p[1]+q[1])/2; x, z = (a-p[0])*m, r-p[1]; u, v = (q[0]-p[0])*m, q[1]-p[1]; t = np.clip((x*u+z*v)/max(u*u+v*v, 1e-9), 0, 1); room = np.minimum(room, np.hypot(x-t*u, z-t*v)-(p[2]+q[2])/2-.012)
    keep = room > .012; a, r, room = a[keep], r[keep], room[keep]; wide = spacing*(.62+.55*ease(.0, .16, room)); area = slice_/2*(7.30**2-5.32**2)*keep.mean()
    many = int(area*np.mean(1/(.866*wide**2))); weight = 1/wide**2; pick = chance.choice(len(a), many, replace=False, p=weight/weight.sum()); seeds = np.stack([a[pick], r[pick]], 1)
    lay = lambda p: np.stack([p[:, 0]*6.35, p[:, 1]], 1); again = lambda p: np.concatenate([p, p+[slice_, 0], p-[slice_, 0]]); points = np.stack([a, r], 1)
    # Every pore moves to the middle of what is nearest to it, until all have the room they want.
    for turn in range(34):
        _, near = cKDTree(lay(again(seeds))).query(lay(points)); shift = np.where(near >= 2*many, slice_, np.where(near >= many, -slice_, 0)); near %= many; w = weight; total = np.bincount(near, w, many)
        middle = np.stack([np.bincount(near, w*(a+shift), many), np.bincount(near, w*r, many)], 1)/np.maximum(total, 1e-9)[:, None]; seeds = np.where(total[:, None] > 0, middle, seeds)
    seeds[:, 0] = (seeds[:, 0]+slice_/2) % slice_-slice_/2; d, near = cKDTree(points*[6.35, 1]).query(seeds*[6.35, 1]); room, wide = room[near], wide[near]; size = np.minimum(.335*wide, room*.8+.004)*chance.uniform(.86, 1.08, many); good = (d < .01) & (size > .0045)
    seeds, size, wide = seeds[good], size[good], wide[good]; all_ = again(seeds); cells = Voronoi(all_*[6.35, 1]); walls = []
    for (i, j), (v, w) in zip(cells.ridge_points, cells.ridge_vertices):
        if v < 0 or w < 0 or min(i, j) >= len(seeds): continue
        p, q = cells.vertices[v]/[6.35, 1], cells.vertices[w]/[6.35, 1]
        if np.linalg.norm((p-q)*[6.35, 1]) < .13: walls.append((*p, *q))
    walls = np.array(walls); middle = (walls[:, :2]+walls[:, 2:])/2; d, _ = cKDTree(points*[6.35, 1]).query(middle*[6.35, 1]); return seeds, size, walls[d < .012]


def metal(fine=False):
    body, chance = Body(12, 1), np.random.default_rng(5); ring = lambda r, y, w, h=None, **o: body.turned([(r, y)], w, h, **o)
    # What goes round the whole window: the sheet, the lip that holds the pane, and behind the rim a deep collar of four bands before a wall.
    body.plate(5.20, 8.14, 0., .055, .021, soft=.05); ring(5.238, .050, .100, .165, soft=.05, power=2.5); body.turned([(5.166, .10), (5.154, .19), (5.130, .30)], [.034, .030, .024], soft=.03); ring(5.150, .322, .036, .024, soft=.016, furrows=(5, .004, 24)); ring(5.158, -.125, .062, .050, soft=.04); ring(5.318, .150, .026, .030, soft=.03)
    body.turned([(8.20, -.03), (8.42, .22), (8.60, .50), (8.775, .82), (8.92, 1.14)], [.07, .055, .05, .05, .06], soft=.05); ring(8.38, -.12, .16, .11, soft=.08)
    for r, y, w, h, n in ((8.19, .105, .085, .070, 0), (8.372, .330, .060, .056, 420), (8.527, .575, .064, .060, 600), (8.660, .835, .056, .052, 420), (8.795, 1.125, .088, .078, 0)): ring(r, y, w, h, soft=.022, flutes=n, deep=.007, furrows=(0 if n else 11, .008, 12))
    # The ribs part again and again. Each has a crest with a furrow in which a thread lies.
    body.stage += 1; crests = []
    for level, arms in list(ARMS.items())[:2]:
        for arm in arms:
            for s in (-1, 1):
                w = mirror(soft(arm, 10), s); p = at(w[:, 0], w[:, 1], w[:, 2]); top = p+UP*(w[:, 4]-.012)[:, None]
                body.way(p, w[:, 3], w[:, 4], up=UP, soft=(.06, .05)[level-1], power=2.7, flutes=10, deep=.010); body.way(top, w[:, 3]*1.16+.010, .024, up=UP, soft=.018)
                crests.append((top+UP*.024, .0105 if level == 1 else .008))
    body.ball(at(0, 5.265, .225), (.17, .15, .13), soft=.08)
    for angle, r, size in ((7.45, 6.19, .085), (3.75, 6.87, .052), (11.25, 6.87, .052)):
        for s in (-1, 1): body.ball(at(s*angle, r, .20 if r < 6.5 else .15), (size, size*.9, size), soft=.05)
    for i in range(4):
        for s in (-1, 1):
            foot, root = strand(i, s); w = np.concatenate([foot, root]); p = at(w[:, 0], w[:, 1], w[:, 2]); inward = np.stack([-np.cos(rad(w[:, 0])), 0*w[:, 0], -np.sin(rad(w[:, 0]))], 1); t = ease(.12, .55, w[:, 2])[:, None]
            body.way(p, w[:, 3], w[:, 4], up=UP*(1-t)+inward*t, soft=.075, flutes=7, deep=.009, phase=TAU*7*TWIST*(1 if i % 2 else -1)*(w[:, 2]-BEGIN))
            # Its crest runs out where the rim begins.
            k = w[:, 1] < 8.0; f = w[k][:np.argmax(w[k][:, 1])+1]; body.way(at(f[:, 0], f[:, 1], f[:, 2]+f[:, 4]-.010), (f[:, 3]*1.14+.009)*np.interp(f[:, 1], [7.4, 7.95], [1, .55]), .017*np.interp(f[:, 1], [7.4, 7.95], [1, .55]), up=UP, soft=.018)
    y = np.linspace(4.2, 7.4, 33); t = ease(4.2, 6.6, y); body.way(np.stack([wall(y)-.33, y, 0*y], 1), .05+(CORE[0]-.05)*t, .06+(CORE[1]-.06)*t, up=(-1, 0, 0), soft=.09)
    bay.gallery(body); bay.cradle(body)
    # Between the roots thinner ones cross over: they leave one, hold on to the next and share what it carries.
    for i, y0, y1, s in ((0, 1.9, 2.5, 1), (1, 1.55, 2.25, 1), (1, 3.1, 2.6, 1), (2, 2.0, 2.9, 1), (2, 4.1, 3.5, 1), (0, 1.75, 2.45, -1), (1, 2.5, 1.8, -1), (1, 2.9, 3.5, -1), (2, 2.7, 1.9, -1), (2, 3.6, 4.3, -1)):
        a, b = strand(i, s)[1], strand(i+1, s)[1]; p, q = [np.array([np.interp(y, w[:, 2], w[:, c]) for c in range(3)]) for w, y in ((a, y0), (b, y1))]; m = (p+q)/2+[0, .03, (y1-y0)*.12]
        w = soft([p, (p*2+m)/3+[0, 0, .02], m, (q*2+m)/3-[0, 0, .02], q], 6); body.way(at(w[:, 0], w[:, 1], w[:, 2]), .020+.022*np.abs(np.linspace(-1, 1, len(w)))**2.4, up=(-1, 0, 0), soft=.07)
    # Over the gap between two ribs their outermost roots close to a pointed arch that stands on its tip.
    w = soft([(13.125, 8.57, 1.0), (13.7, 8.66, 1.22), (14.4, 8.735, 1.36), (15, 8.76, 1.41), (15.6, 8.735, 1.36), (16.3, 8.66, 1.22), (16.875, 8.57, 1.0)], 6); body.way(at(w[:, 0], w[:, 1], w[:, 2]), .040, soft=.06)
    # Seats: a flared foot, a short tube, a rolled lip.
    body.stage += 1; holes = []
    for a, r, s in lenses():
        c, big = at(a, r, float(floor(r))), 1. if s > .2 else .62 if s > .09 else 0.
        if big:
            body.turned([(s+.058*big+.006, .018)], .045*big+.008, .026*big+.006, middle=c, soft=.04*big+.01); body.turned([(s+.030*big+.004, .02), (s+.026*big+.004, .100*big+.012)], .022*big+.004, middle=c, soft=.02); body.turned([(s+.010*big+.002, .128*big+.012)], .017*big+.003, .014*big+.004, middle=c, soft=.012)
            body.turned([(s+.064*big+.004, .060*big+.006)], .011*big+.003, .022*big+.003, middle=c, soft=.010, flutes=int(TAU*(s+.06*big)/(.030*big+.012)), deep=.010*big)
        else: g = s/.08; body.turned([(s+.009*g+.004, .030+.012*g)], .008*g+.0045, .012*g+.010, middle=c, soft=.012)
        holes.append((c, s, big))
    if fine:
        pores, size, walls = sieve(); body.stage += 1
        for a, r, b, q in walls: body.way([at(np.degrees(a), r, float(floor(r))+.024), at(np.degrees(b), q, float(floor(q))+.024)], .0036, .0105, up=UP, soft=.010)
    body.cut()
    for c, s, big in holes:
        if big: body.way([c-UP*.35, c-UP*.04, c+UP*.02, c+UP*(.06*big+.02), c+UP*(.135*big+.012), c+UP*.35], [s+.02, s-.004, s+.003, s-.002*big, s-.013*big, s-.013*big], soft=.010*big+.003)
        else: body.way([c-UP*.35, c, c+UP*.35], [s+.004, s-.001, s-.005*s/.08], soft=.005)
    for p, w in crests: body.way(p, w, w*1.2, up=UP, soft=.010)
    if fine:
        for (a, r), s in zip(pores, size): c = at(np.degrees(a), r, float(floor(r))); body.way([c-UP*.2, c+UP*.2], s, soft=.005)
    # On the foot of each of the twelve ribs a shield with a number sign. It points away from the pane, to its own hour: so all twelve of them are different to whoever reads them, and one slice is enough.
    body.add(); axis = np.array([-.33, .944, 0]); out = np.array([.944, .33, 0]); c = at(0, 5.262, .345)
    body.turned([(0, 0), (.098, 0)], .024, middle=c, axis=axis, soft=.03); body.turned([(.112, .012)], .020, .019, middle=c, axis=axis, soft=.012, flutes=36, deep=.005)
    # Claws grip the rim of the pane; the longest stand in the middle between the ribs.
    for a in np.arange(-13.75, 15, 2.5):
        a += chance.normal(0, .16); reach = chance.normal(0, .009); w = soft([(a, 5.165, .200, .021), (a, 5.085, .236, .0165), (a+chance.normal(0, .06), 5.020-reach*.4, .212, .0125), (a+chance.normal(0, .10), 4.978-reach, .152, .0085), (a+chance.normal(0, .12), 4.962-reach, .104, .0045)], 6); body.way(at(w[:, 0], w[:, 1], w[:, 2]), w[:, 3]*1.25, w[:, 3], up=UP, soft=.020)
    # Four longer ones hold each large lens.
    for a, r, s in lenses()[:len(BIG)]:
        for k in range(4):
            q = rad(45+90*k)+chance.normal(0, .12); d = np.array([np.cos(q), 0, np.sin(q)]); m = np.array([np.cos(rad(a)), 0, np.sin(rad(a))]); n = np.cross(m, UP); d = m*d[0]+n*d[2]; c = at(a, r, float(floor(r)))
            w = soft([(s+.050, .100, .015), (s+.020, .150, .013), (s-.020, .150, .010), (s-.052, .118, .006), (s-.070, .098, .0035)], 5); body.way(c+d*w[:, :1]+UP*w[:, 1:2], w[:, 2]*1.3, w[:, 2], up=UP, soft=.014)
    # The rail stands before the pane on stalks that fork like the arms of a sea lily.
    ring(4.735, .500, .0265, .0285, soft=.03, matter='worn', furrows=(3, .0055, 12))
    for a in (-11.25, -3.75, 3.75, 11.25):
        a += chance.normal(0, .25); w = soft([(a, 5.235, .17, .040), (a, 5.150, .275, .026), (a, 5.040, .370, .0175), (a, 4.930, .430, .0165), (a, 4.850, .462, .020)], 8); body.way(at(w[:, 0], w[:, 1], w[:, 2]), w[:, 3], w[:, 3]*1.15, up=UP, soft=.045, flutes=5, deep=.004, twist=.6)
        for s in (-1, 1): w = soft([(a, 4.870, .455, .017), (a+s*.42, 4.812, .470, .0145), (a+s*.95, 4.765, .482, .0140), (a+s*1.55, 4.742, .492, .0165), (a+s*2.15, 4.736, .498, .0120)], 6); body.way(at(w[:, 0], w[:, 1], w[:, 2]), w[:, 3], soft=.032)
    body.cut(); size = .092; a = c = at(0, 5.262, .345)+axis*.027-out*.33*size; body.ball(c, .25*size, soft=.004); body.way([c, c+out*.80*size], .12*size, soft=.004)
    return body.sway(.007, (.35, 1.6), calm=(5.2, 6.6))


def pearl():
    body = Body(12, 1); body.turned([(5.080, .100)], .040, .040, soft=0., matter='pearl', furrows=(3, .003, 12)); body.turned([(5.032, .092)], .034, .022, soft=.010, matter='pearl', flutes=720, deep=.0045); axis = np.array([-.33, .944, 0]); out = np.array([.944, .33, 0]); size = .092
    c = at(0, 5.262, .345)+axis*.0135-out*.33*size; body.ball(c, .235*size, soft=.004, matter='pearl'); body.way([c, c+out*.80*size], .115*size, soft=.004, matter='pearl'); return body.sway(.007, (.35, 1.6))


def threads():
    """Rows of (points, half thickness, where light travels in it). They are drawn as they are, without a skin."""
    out = []; chance = np.random.default_rng(6); a = np.linspace(-15, 15, 61)
    for r, y in ((8.290, .222), (8.462, .455), (8.605, .705), (8.738, .985)):
        for k in range(2): f = TAU*np.linspace(0, 6, 61)+np.pi*k; out.append((at(a, r+.013*np.cos(f), y+.013*np.sin(f)), .0095))
    for level, arms in list(ARMS.items())[:2]:
        for arm in arms:
            for s in (-1, 1): w = mirror(soft(arm, 8), s); out.append((at(w[:, 0], w[:, 1], w[:, 2]+w[:, 4]+.012), .0068 if level == 1 else .005))
    return out


TAU = 2*np.pi

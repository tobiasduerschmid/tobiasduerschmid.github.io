"""Sophia's hair, round 7: Epic's MetaHuman strands wherever they fit her, the painted sweep, parting and fringe where they make her.

  run.sh hers.py            # -> film/assets/groom/sophia-detail.npz, then salon/pack.py packs it

From Epic's `Hair_S_UpdoBuns` (fitted to her head): the knot (its upper coil and its whorl, moved together to where the painted knot is),
the growth along temples, ears and nape, the loose wisps there. From the captured hair (`grow.py`, refined by `detail.py`): the hair combed
from the parting over the temples to the knot, the fringe, the tendrils. Brows: Epic's `Eyebrows_M_Thin`, down: Epic's `Peachfuzz_M_Thin`.
"""
import sys

import numpy as np
from scipy.spatial import cKDTree

import detail as d
from detail import FINE, FRINGE, LOOK, LOOSE, M, MASS, STORE, Book, Skin, at_shares, bends, points_for, resample, smooth, thickness, unit
from epic import load, seated
from surface import icosphere

SCALP = (50e-6, 50e-6)          # girth is then the hair's diameter in tenths of a millimetre, as Epic gives it


def turn(p, about, degrees):
    a = np.radians(degrees); about = unit(np.asarray(about, float))
    return p*np.cos(a)+np.cross(np.broadcast_to(about, p.shape), p)*np.sin(a)+about*(p@about)[..., None]*(1-np.cos(a))


def part_of(p, g, inside, least=.25):
    """The longest run of each hair inside a region, as a hair of its own."""
    n, m = inside.shape
    pad = np.concatenate((np.zeros((n, 1), int), inside.astype(int), np.zeros((n, 1), int)), 1)
    step = np.diff(pad, axis=1)
    best = np.zeros((n, 2), int)
    for i in range(n):
        a, b = np.flatnonzero(step[i] == 1), np.flatnonzero(step[i] == -1)
        if len(a):
            j = (b-a).argmax(); best[i] = a[j], b[j]
    ok = best[:, 1]-best[:, 0] > least*m
    lo, hi = best[ok, 0]/(m-1), (best[ok, 1]-1)/(m-1)
    at = lo[:, None]+(hi-lo)[:, None]*np.linspace(0, 1, m)
    q, a, f = resample(p[ok], m, at)
    return q, d.carry(g[ok], a, f), ok


def knot(p, g, rng):
    """Epic's upper coil and whorl on the painted knot. Painted (side views, `hair7/lobes.py`): a small upper lobe round (y 1.651, z -.080),
    a large lower one round (1.598, -.090), the outline farthest back at z -.119 between y 1.57 and 1.62."""
    y, z = p[..., 1], p[..., 2]
    begin = rng.uniform(0, .026, (len(p), 1))                                    # no common edge: every hair comes out of the mass at a place of its own
    coil, gc, _ = part_of(p, g, np.hypot(y-1.672, z+.086) < .037+.3*begin)
    tail = (p[:, -1, 1] < 1.500) & (p[:, -1, 2] < -.095)                         # the loose ends that hang out of Epic's bun
    whorl, gw, _ = part_of(p[~tail], g[~tail], ((z < -.092+begin) & (y > 1.478) & (y < 1.606))[~tail])
    out = []
    for q, w, was, now, size, tilt, count in ((coil, gc, (0, 1.672, -.086), (-.026, 1.6500, -.0850), (1.25, .80, .80), (0, 8, 8), 5200),
                                              (whorl, gw, (0, 1.543, -.128), (-.033, 1.5970, -.1040), (1.24, 1.0, 1.0), (12, -8, 20), 9500)):
        i = rng.choice(len(q), min(count, len(q)), replace=False)
        r = (q[i]-was)*size
        for axis, a in zip(np.eye(3), tilt):
            r = turn(r, axis, a)
        # not a wheel: a knot tied by hand is pulled out here and there
        way = unit(r)
        r = r*(1+.085*np.sin(3*way[..., :1]+1.1)*np.cos(2.6*way[..., 1:2]-.4)+.05*np.sin(7*way[..., 1:2]+4*way[..., :1]))
        out.append((r+now, w[i]))
    print('  knot: %d + %d hairs of Epic' % (len(out[0][0]), len(out[1][0])))
    return np.concatenate([o[0] for o in out]), np.concatenate([o[1] for o in out])


def onto_skin(skin, p):
    """Points moved along the line of sight of somebody in front of her onto the skin: place, normal."""
    front = skin.p[(skin.n[:, 2] > .15) & (skin.shell.pinna < .1)]
    q = p.copy()
    q[:, 2] = front[cKDTree(front[:, :2]).query(q[:, :2])[1], 2]
    for _ in range(5):
        tri, w, foot, nrm = skin.foot(q)
        q[:, 2] += ((foot-q)*nrm).sum(1)/np.maximum(nrm[:, 2], .3)
    return q, nrm


def lane(points, side):
    """The lower and upper edge of a brow (as seen from the front) along the distance from the middle of the face."""
    u, y = side*points[..., 0].ravel(), points[..., 1].ravel()
    u0, u1 = np.percentile(u, [1, 99])
    bins = np.linspace(u0, u1, 15)
    mid, low, high = [], [], []
    for a, b in zip(bins[:-1], bins[1:]):
        v = y[(u >= a) & (u < b)]
        lo, hi = np.percentile(v, [5, 95]); mid.append((a+b)/2); low.append(lo); high.append(hi)
    low, high = np.polyfit(mid, low, 4), np.polyfit(mid, high, 4)
    return u0, u1, lambda x: (np.polyval(low, np.clip(x, mid[0], mid[-1])), np.polyval(high, np.clip(x, mid[0], mid[-1])))


def brows(book, skin, rng, name='eyebrows-Eyebrows_M_Thin'):
    """Epic's brow hairs, their direction, length and thickness, laid into the shape of her painted brows (straight and flat)."""
    p, g, _ = load(name)
    p, _, _, _ = seated(skin, p, 0)
    _, _, foot, nrm = skin.foot(p.reshape(-1, 3))
    height = ((p.reshape(-1, 3)-foot)*nrm).sum(1).reshape(p.shape[:2])
    painted = np.load(STORE/'sophia-facehairs.npz')['points']
    out = p.copy()
    for side in (-1, 1):
        mine, hers = side*p[:, 0, 0] > 0, side*painted[:, 0, 0] > 0
        a0, a1, edge = lane(p[mine], side); b0, b1, goal = lane(painted[hers], side)
        u = side*p[mine][..., 0]
        lo, hi = edge(u)
        v = np.clip((p[mine][..., 1]-(lo+hi)/2)/np.maximum((hi-lo)/2, .0008), -1.7, 1.7)
        reach = b0-.0042                                         # painted, a few thin upright hairs stand nearer to the nose than the traced ones
        x = reach+(u-a0)/(a1-a0)*(b1-reach)
        lo, hi = goal(x)
        y = (lo+hi)/2+v*np.maximum((hi-lo)/2, .0010)
        out[mine, :, 0], out[mine, :, 1] = side*x, y
        print('  brow %+d: Epic %.1f mm long, hers %.1f; height at the middle %.1f / %.1f mm' % (side, 1e3*(a1-a0), 1e3*(b1-b0), 1e3*np.subtract(*edge((a0+a1)/2)[::-1]), 1e3*np.subtract(*goal((b0+b1)/2)[::-1])))
    # The inner end is not an edge: it begins at different places, thins out towards the nose and sends single hairs ahead.
    first = np.abs(out[:, 0, 0]); inner = np.array([np.percentile(first[side*out[:, 0, 0] > 0], 1) for side in (-1, 1)])[(out[:, 0, 0] > 0).astype(int)]
    far = first-inner
    row = out[:, 0, 1]*2900
    out[..., 0] += (np.sign(out[:, 0, 0])*(.0011*np.sin(row*1.7)+.0008*np.sin(row*4.1+1)+rng.normal(0, .0009, len(out)))*(1-smooth(far/.008)))[:, None]
    stay = rng.random(len(out)) < .34+.66*smooth((far+.0005)/.0095)
    last = np.array([np.percentile(first[side*out[:, 0, 0] > 0], 99) for side in (-1, 1)])[(out[:, 0, 0] > 0).astype(int)]
    stay &= rng.random(len(out)) < .35+.65*smooth((last-first)/.007)
    out, g, height, far = out[stay], g[stay], height[stay], far[stay]
    # Her painted brows are fuller than this thin one (3 to 3.7 stops darker than the forehead): copies of its hairs beside them, from a little behind the inner end on.
    i = np.flatnonzero(rng.random(len(out)) < 1.*smooth((far-.004)/.011))
    twin = out[i].copy()
    k = np.array([0., 0, 1])
    turn_ = rng.normal(0, .10, (len(i), 1))
    v = (twin-twin[:, :1])*rng.uniform(.75, 1.1, (len(i), 1, 1))
    twin = twin[:, :1]+v*np.cos(turn_)[..., None]+np.cross(np.broadcast_to(k, v.shape), v)*np.sin(turn_)[..., None]
    twin[..., 0] += rng.normal(0, .0009, (len(i), 1)); twin[..., 1] += rng.normal(0, .00042, (len(i), 1))
    out, g, height = np.concatenate((out, twin)), np.concatenate((g, g[i]*rng.uniform(.8, 1.05, (len(i), 1)))), np.concatenate((height, height[i]*rng.uniform(.6, 1.3, (len(i), 1))))
    skin_at, n = onto_skin(skin, out.reshape(-1, 3))
    u = np.linspace(0, 1, M)[None]
    lift = np.maximum(height, .00012+.00035*np.sin(np.pi*np.minimum(u*1.25, 1)))
    lift[:, 0] = -.0002
    out = (skin_at+n*lift.reshape(-1, 1)).reshape(out.shape)
    tri, w, _, _ = skin.foot(out[:, 0])
    tone = rng.normal(0, .32, (len(out), 1))
    book.add('Brows', out, SCALP, tone, one=True, most=12, least=12, anchor=(tri, w), thick=g/100e-6, dye=(.0225, .0165, .0145))
    shade_under(book, skin, out, g, 'Rooted shade', strength=1.3)


def shade_under(book, skin, p, thick, name, pieces=3, strength=1., where=None):
    """The small soft shadow every hair throws on the skin right under it: a line on the skin, wider and fainter the higher the hair."""
    q = resample(p, pieces+1, np.broadcast_to(np.linspace(.03, .92, pieces+1), (len(p), pieces+1)))[0]
    tri, w, foot, nrm = skin.foot(q.reshape(-1, 3))
    h = np.maximum(((q.reshape(-1, 3)-foot)*nrm).sum(1), 0).reshape(q.shape[:2])
    f = (foot+nrm*.00010).reshape(q.shape)
    mid = .5*(h[:, 1:]+h[:, :-1])
    wide = .00010+.55*mid
    dark = strength*np.median(thick, 1)[:, None]/(2*wide)
    ok = (dark > .004) & (mid < .009)
    if where is not None:
        ok &= where((.5*(q[:, 1:]+q[:, :-1])).reshape(-1, 3)).reshape(ok.shape)
    a, b = f[:, :-1][ok], f[:, 1:][ok]
    tri, w, _, _ = skin.foot(.5*(a+b))
    book.raw(name, np.stack((a, b), 1), (1e-3, 1e-3), np.repeat(np.log2(np.minimum(dark[ok], .5))[:, None], 2, 1), wide[ok]/1e-3, tri, w)


def thicker_down(skin, c, p, thick, nrm, rng, times=3):
    """Epic's down stands at 40 to 70 hairs on a square centimetre of the face; skin carries several hundred follicles there, about half with a growing
    hair (Blume 1991: 439). Three moved copies of Epic's hairs on face, jaw, ears and nape; none where the hair covers the skin."""
    r = p[:, 0]-c
    az = np.degrees(np.arctan2(np.abs(r[:, 0]), r[:, 2]))
    seen = np.flatnonzero((r[:, 1] < .062-.0010*np.maximum(az-20, 0)) & (r[:, 1] > -.16))
    i = np.repeat(seen, times)
    t = np.cross(nrm[i], unit(rng.normal(size=(len(i), 3))))
    q = p[i]+unit(t)[:, None]*np.abs(rng.normal(0, .0016, (len(i), 1, 1)))
    a = rng.normal(0, .28, len(i))[:, None, None]
    root = q[:, :1]; v = (q-root)*rng.uniform(.6, 1.15, (len(i), 1, 1)); k = nrm[i][:, None]
    q = root+v*np.cos(a)+np.cross(np.broadcast_to(k, v.shape), v)*np.sin(a)+k*(v*k).sum(-1, keepdims=True)*(1-np.cos(a))
    p, thick = np.concatenate((p, q)), np.concatenate((thick, thick[i]*rng.uniform(.6, 1.05, (len(i), 1))))
    tri, w, foot, n = skin.foot(p[:, 0])
    p = p+(foot-n*.0001-p[:, 0])[:, None]
    print('  down: %d hairs of Epic, %d with their copies' % (len(p)-len(i), len(p)))
    return p, thick, (tri, w)


def across_ear(skin, p, allowed=2):
    """Hairs that run over the ear, where her painted ears are free."""
    ear = skin.shell.head[skin.shell.pinna > .45]
    flat = p.reshape(-1, 3)
    far = np.abs(flat[:, 0]) > np.abs(ear[:, 0]).min()-.004
    hit = np.zeros(len(flat), bool)
    dist, i = cKDTree(ear[:, 1:]).query(flat[far][:, 1:], distance_upper_bound=.0025)
    near = np.isfinite(dist)
    near[near] = np.abs(flat[far][near, 0]) > np.abs(ear[i[near], 0])-.002
    hit[far] = near
    return hit.reshape(p.shape[:2]).sum(1) > allowed


def parted(c, p, rng, half=.0015):
    """Along the front of the parting a line of scalp stays free: hairs beside it stand aside, most of those that lie across are left out.
    Returns the hairs and which of them stay."""
    side = np.sign(p[:, M//3, 0])[:, None]
    x = side*p[..., 0]
    front = smooth((p[..., 2]-c[2]-.050)/.014)*smooth((p[..., 1]-c[1]-.035)/.015)*(np.abs(p[..., 0]) < .02)
    free = half*(1+.45*np.sin(p[..., 2]*340)+.2*np.sin(p[..., 2]*910))
    want = np.where(x < 3*free, free+np.maximum(x, 0)*.67, x)
    move = (want-x)*front
    across = move.max(1) > .0021
    p = p.copy()
    p[..., 0] += side*np.minimum(move, .0021)
    touched = np.flatnonzero((move.max(1) > .0002) & ~across)
    p[touched] = d.eased(p[touched], .008)
    return p, ~across | (rng.random(len(p)) < .05)


def through_ear(skin, p):
    """Hairs that run into the skin of an ear."""
    ear = skin.shell.head[skin.shell.pinna > .15]
    flat = p.reshape(-1, 3)
    near = np.flatnonzero(cKDTree(ear).query(flat, distance_upper_bound=.004, workers=2)[0] < .004)
    tri, _, foot, n = skin.foot(flat[near])
    bad = np.zeros(len(flat), bool)
    bad[near] = (((flat[near]-foot)*n).sum(1) < -.0002) & (skin.shell.pinna[tri].max(1) > .15)
    return bad.reshape(p.shape[:2]).any(1)


def main():
    rng = np.random.default_rng(71)
    look = LOOK['sophia']
    skin, book = Skin('sophia'), Book(rng, look)
    c = skin.shell.c
    face = d.before_face(c)
    line, shade, outer, _ = d.refined('sophia', skin, rng)
    middle = float(np.median(shade[MASS]))
    tones = lambda n, base, spread: (base+rng.normal(0, spread, (n, 1)))*np.ones((1, M))

    p, g, _ = load('hair-Hair_S_UpdoBuns')
    g = g/100e-6
    long = bends(p)[1]
    p, anchor, _, _ = seated(skin, p, .12)
    root = p[:, 0]-c
    az = np.degrees(np.arctan2(np.abs(root[:, 0]), root[:, 2]))
    falls = (az > 110) & (p[:, -1, 1] < p[:, 0, 1]-.008) & (p[:, -1, 1] < 1.50)        # what hangs at the nape ends hair by hair, not like a brush
    share = np.where(falls, rng.uniform(.35, 1, len(p))**.8, 1.)
    p, a, f = resample(p, M, np.linspace(0, 1, M)[None]*share[:, None])
    g = d.carry(g, a, f)*(1-.6*falls[:, None]*smooth((np.linspace(0, 1, M)[None]-.6)/.4))
    long, tip = long*share, p[:, -1]
    low = p[..., 1].min(1)
    over = across_ear(skin, p) | through_ear(skin, p)

    # --- the mass: the painted sweep, but at the nape and behind the ears Epic's growth from the skin
    whole = line[MASS]
    mass, free_line = parted(c, whole, rng)
    mass[~free_line | (np.abs(mass-whole).max((1, 2)) == 0)] = whole[~free_line | (np.abs(mass-whole).max((1, 2)) == 0)]
    line[MASS] = mass
    edge_line, stays = parted(c, line[FINE], rng)
    line[FINE], shade[FINE] = edge_line[stays], shade[FINE][stays]
    print('  hairs that lay across the parting, left out:', int((~free_line).sum()), int((~stays).sum()))
    behind = np.degrees(np.arctan2(np.abs(mass[..., 0]-c[0]), mass[..., 2]-c[2])) > 96
    hooks = (behind & (mass[..., 1] < 1.523)).any(1)
    print('  captured hairs that turn round under the nape, left out:', int(hooks.sum()))
    under = d.buried(mass, c)
    into = through_ear(skin, mass)
    print('  captured hairs that ran through an ear, left out:', int((into & ~hooks).sum()))
    keep = ~hooks & ~into & free_line
    nape = (az > 100) & (root[:, 1] < -.050) & (tip[:, 1] > 1.505) & (tip[:, 1] < 1.60) & ~over & (long < .13)
    nape = np.flatnonzero(nape)
    print('  hairs of the nape from Epic:', len(nape))
    q = p[nape]
    # their far ends go up into the knot's foot, where the painted hair goes
    u = np.linspace(0, 1, M)[None]
    goal = np.stack((q[:, -1, 0]*.7, 1.545+.35*(q[:, -1, 1]-1.505), np.maximum(q[:, -1, 2], -.085)), 1)
    q = q+(goal-q[:, -1])[:, None]*smooth((u-.25)/.75)[..., None]
    book.add('Waves', np.concatenate((mass[keep], q)), SCALP, np.concatenate((shade[MASS][keep], tones(len(q), middle-.1, .4))), thin=False,
             tolerance=np.concatenate((70e-6+500e-6*smooth((under[keep]-.0015)/.006), np.full(len(q), 90e-6))), most=36,
             width=np.concatenate((.077*10*thickness(rng, int(keep.sum())), np.ones(len(q)))),
             kind='inner', mixed=(np.arange(int(keep.sum())+len(q)) >= keep.sum(), g[nape]))
    q, w = knot(p, g, rng)
    book.add('Loops', q, SCALP, tones(len(q), middle+.15, .45), thin=False, tolerance=60e-6, most=40, thick=w)

    # --- loose: what stands off the head
    body = cKDTree(np.concatenate((mass[keep][:, ::4], q[:, ::4])).reshape(-1, 3))
    old = (np.median(line[LOOSE][..., 2], 1) < -.088) | through_ear(skin, line[LOOSE])             # those of the knot she had before
    loose, lit = d.tame(line[LOOSE][~old], body, rng), shade[LOOSE][~old]
    host = rng.choice(len(q), 1100)
    t = np.linspace(0, 1, M)[None]
    middle_of = np.array([-.030, 1.612, -.088])
    r = np.stack([np.convolve(np.pad(a, 9, mode='edge'), np.ones(19)/19, 'valid') for k in range(3) for a in q[host][..., k]]).reshape(3, 1100, M).transpose(1, 2, 0)-middle_of
    grow = np.minimum(rng.gamma(1.5, .10, (1100, 1)), .34)*np.where(rng.random((1100, 1)) < .55, np.sin(np.pi*t), smooth(t/.9))
    r = middle_of+r*(1+grow)[..., None]+d.meander(rng, 1100, M, .003*rng.gamma(1.4, .7, 1100))
    r = d.tame(r, body, rng)
    loose, lit = np.concatenate((loose, r)), np.concatenate((lit, tones(1100, middle+.3, .4)))
    stubs = d.broken(rng, skin, c, np.concatenate((mass[outer & keep], mass[outer & keep], q[::2])), 3800, face)
    wisp = np.flatnonzero((long > .05) & (tip[:, 1] < 1.535) & (np.abs(tip[:, 0]) > .02) & (tip[:, 2] > -.10) & ~over)
    print('  wisps of Epic at ears and neck:', len(wisp))
    # The same wisps once more on the other side, and single hairs that slipped out of the knot: painted, a thin cloud stands beside the neck.
    again = wisp[rng.random(len(wisp)) < .45]
    twin = p[again]*[-1, 1, 1]+rng.normal(0, .0025, (len(again), 1, 3))*np.linspace(.2, 1.6, M)[None, :, None]
    twin = twin[~across_ear(skin, twin)]; again = again[:len(twin)]
    slipped = d.escaped(rng, skin, c, mass[keep], 330)
    slipped = slipped[~across_ear(skin, slipped, 0)]
    wisps = np.concatenate((p[wisp], twin, slipped))
    thick = np.concatenate((g[wisp], g[again], .62*thickness(rng, len(slipped))[:, None]*np.linspace(1.05, .45, M)[None]))
    free = np.concatenate((loose, stubs, wisps))
    m, cum = points_for(free, 40e-6)
    one = min(40, int(np.percentile(m, 90)))
    at = at_shares(cum, one)
    n1, n2, n3 = len(loose), len(stubs), len(wisps)
    girth = np.concatenate((.77*thickness(rng, n1)[:, None]*.9*d.girth_of(rng, n1, at[:n1], 'long'), .77*thickness(rng, n2)[:, None]*.7*d.girth_of(rng, n2, at[n1:n1+n2], 'young'),
                            np.stack([np.interp(a, np.linspace(0, 1, M), b) for a, b in zip(at[n1+n2:], thick)])))
    o = rng.permutation(len(free))
    book.add('Flyaways', free[o], SCALP, np.concatenate((lit, tones(n2, middle+.2, .45), tones(n3, middle+.1, .35)))[o], one=True, most=one, girth=girth[o])

    # --- the edge: Epic's hairline at temples, ears and nape, thinned at the forehead, where her hair falls forward
    edge = np.flatnonzero((long < .052) & ~over & (rng.random(len(p)) < np.where(az < 40, .07, np.where(az < 62, .3, np.where(az < 98, .5, 1.)))) & ~((az > 100) & (low < 1.452)))
    hers = cKDTree(np.concatenate((line[FINE][:, 0], mass[keep][:, 0], line[FRINGE][:, 0])))
    near = hers.query(p[edge][:, 0])[0]
    edge = edge[(near < .0025) | (az[edge] > 70)]
    print('  hairline of Epic:', len(edge))
    fine = line[FINE]
    fa = np.degrees(np.arctan2(np.abs(fine[:, 0, 0]-c[0]), fine[:, 0, 2]-c[2]))
    stay = fa < 60
    q = np.concatenate((fine[stay], p[edge]))
    n1 = int(stay.sum())
    book.add('Fine hair', q, SCALP, np.concatenate((shade[FINE][stay], tones(len(edge), middle+.15, .35))), one=True, most=15,
             mixed=(np.arange(len(q)) >= n1, g[edge]), width=np.concatenate((.52*thickness(rng, n1, .1), np.ones(len(edge)))), kind='young')

    # --- the fringe as painted, every hair for itself, finer single ones between
    fringe, painted = line[FRINGE], shade[FRINGE]
    fr = np.degrees(np.arctan2(np.abs(fringe[..., 0]-c[0]), fringe[..., 2]-c[2]))
    ok = np.median(fr, 1) < 88                                   # behind the ear Epic's wisps hang
    print('  captured hairs behind the ear left out:', int((~ok).sum()))
    fringe, painted = fringe[ok], painted[ok]
    front = fr[ok].mean(1) < 47
    fringe_, painted_ = fringe[front], painted[front]
    beside = resample(fringe_, M, np.linspace(0, 1, M)[None]*rng.uniform(.72, 1, (len(fringe_), 1)))[0]      # as many again close beside the painted ones: a painted line is a few hairs
    beside = beside+rng.normal(0, .00016, (len(beside), 1, 3))+d.meander(rng, len(beside), M, .0005*rng.gamma(1.4, .7, len(beside)))
    fringe, painted = np.concatenate((fringe, beside)), np.concatenate((painted, painted_+rng.normal(0, .25, (len(beside), 1))))
    more = rng.choice(len(fringe), 900)
    extra = resample(fringe[more], M, np.linspace(0, 1, M)[None]*rng.uniform(.55, 1, (900, 1)))[0]+d.meander(rng, 900, M, .0030*rng.gamma(1.6, .6, 900))
    every = np.concatenate((fringe+d.meander(rng, len(fringe), M, .0009*rng.gamma(1.4, .7, len(fringe))), extra))
    foot = skin.foot(every[:, 6:].reshape(-1, 3))
    h = ((every[:, 6:].reshape(-1, 3)-foot[2])*foot[3]).sum(1).reshape(len(every), -1)
    every[:, 6:] += foot[3].reshape(len(every), -1, 3)*(np.maximum(.0007-h, 0)*(h > -.01))[..., None]
    book.add('Fringe', every, SCALP, np.concatenate((painted, painted[more]+rng.normal(.1, .3, (900, 1)))), one=True, most=44, share=98,
             width=np.concatenate((.77*thickness(rng, len(fringe))*.92, .77*rng.uniform(.5, .85, 900))))

    # --- the soft shadow of the fringe on forehead, temple and cheek
    shade_under(book, skin, every, np.full((len(every), M), .07e-3), 'Rooted shade', pieces=7, strength=np.where(np.degrees(np.arctan2(np.abs(every[:, M//2, 0]-c[0]), every[:, M//2, 2]-c[2]))[:, None] < 48, .20, .10), where=lambda q: (np.degrees(np.arctan2(np.abs(q[:, 0]-c[0]), q[:, 2]-c[2])) < 80) & (q[:, 1] > 1.505))

    # --- the fine hairs of the neck, which move with its skin
    i = np.flatnonzero((long < .045) & (az > 100) & (low < 1.475) & ~over)
    print('  short hairs of the neck from Epic:', len(i))
    book.add('Nape', p[i], SCALP, tones(len(i), middle+.3, .35), one=True, most=14, anchor=(anchor[0][i], anchor[1][i]), thick=g[i]*.8)

    brows(book, skin, rng)
    fuzz, thick, _ = load('peachfuzz-Peachfuzz_M_Thin')
    fuzz, seat, _, nrm = seated(skin, fuzz, 0)
    out = skin.shell.pinna[seat[0]].max(1) < .3                 # the light finds no shadow in the hollow of an ear: down there glows, so none grows there
    fuzz, thick, nrm = fuzz[out], thick[out], nrm[out]
    fuzz, thick, seat = thicker_down(skin, c, fuzz, thick, nrm, rng)
    book.add('Vellus', fuzz, SCALP, 0., one=True, most=4, least=4, anchor=seat, thick=thick/100e-6)

    sphere, faces = icosphere(3)
    solid = [((-.024, 1.6480, -.0790), (.026, .013, .010)), ((-.024, 1.5970, -.0850), (.034, .028, .013))]
    book.solids = np.concatenate([np.array(a)+sphere*b for a, b in solid]), np.concatenate([faces+i*len(sphere) for i in range(len(solid))])
    book.save(STORE/(sys.argv[1] if len(sys.argv) > 1 else 'sophia-detail.npz'))


if __name__ == '__main__':
    main()

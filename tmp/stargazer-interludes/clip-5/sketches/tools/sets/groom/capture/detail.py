"""Round 7: real detail for a captured head of hair. Shape, flow and colour stay those of `grow.py`; this adds what a macro picture asks for.

  run.sh detail.py sophia        # reads film/assets/groom/<key>-strands.npz, writes <key>-detail.npz (all locks, ready for salon/pack.py)

1. `straighten`: a hair cannot turn a corner. Every strand becomes the smoothest line near the captured one whose tightest bend is
   not tighter than hair of that kind bends, and gets as many points as its bends need, more of them where it bends more.
2. Every strand is one hair: its own thickness (77 +- 12 micrometres, Korean women, caliper: Park 2023), its own taper (`girth`, per point).
3. `tame`: loose hairs that make a wide arc end where they leave the head. `broken`: short hairs that stand off along the outline.
   `babies`: fine short hairs before the hairline. `neck` and `escaped`: the nape, in long single arcs instead of tufts.
4. `brows`: hair by hair, with root, belly and tip, in the directions they grow. `down`: the fine hair of the face.
Space: the player's (x to her left, y up, z out of the face), metres. Measures and sources: film/crew-check/notes/hair-4.md, round 7.
"""
import json
import sys
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

HERE = Path(__file__).resolve().parent
sys.path.append(str(HERE.parent/'salon'))
from captured import LOOK, tone_of                                  # noqa: E402
from facehairs import Skin                                          # noqa: E402
from surface import smooth, unit                                    # noqa: E402
from views import CLIP                                              # noqa: E402

STORE = CLIP/'film/assets/groom'
M = 64
MASS, LOOSE, FINE, FRINGE, KNOT, NECK = range(6)


# ---------------------------------------------------------------- lines

def resample(p, m, at=None):
    """Points at equal steps of length (or at the shares AT, n x m, of the length)."""
    d = np.linalg.norm(np.diff(p, axis=1), axis=-1)
    s = np.concatenate((np.zeros((len(p), 1)), np.cumsum(np.maximum(d, 1e-7), 1)), 1)
    s /= s[:, -1:]
    at = np.broadcast_to(np.linspace(0, 1, m), (len(p), m)) if at is None else at
    i = np.stack([np.searchsorted(a, b, side='right') for a, b in zip(s, at)])-1
    i = np.clip(i, 0, p.shape[1]-2)
    r = np.arange(len(p))[:, None]
    f = ((at-s[r, i])/np.maximum(s[r, i+1]-s[r, i], 1e-12))[..., None]
    return (p[r, i]*(1-f)+p[r, i+1]*f), i, f[..., 0]


def carry(values, i, f):
    r = np.arange(len(values))[:, None]
    return values[r, i]*(1-f)+values[r, i+1]*f


def bends(p):
    """Curvature (1/m) at every point, and the length of the hair."""
    d = np.diff(p, axis=1)
    size = np.maximum(np.linalg.norm(d, axis=-1), 1e-9)
    t = d/size[..., None]
    k = np.linalg.norm(np.diff(t, axis=1), axis=-1)/(.5*(size[:, 1:]+size[:, :-1]))
    return np.concatenate((k[:, :1], k, k[:, -1:]), 1), size.sum(1)


def straighten(p, least, cap):
    """The least smoothing that leaves no bend tighter than LEAST metres in radius; no point moves farther than CAP."""
    q0 = resample(p, M)[0]
    D = np.diff(np.eye(M), 2, axis=0)
    W = np.ones(M); W[0] = 1e5; W[-1] = 6
    out, todo = q0.copy(), np.arange(len(p))
    for stage in range(9):
        A = np.linalg.solve(np.diag(W)+1.5*3.2**stage*D.T@D, np.diag(W))
        q = np.einsum('ab,nbk->nak', A, q0[todo])
        far = np.linalg.norm(q-q0[todo], axis=-1).max(1)
        ok = far < cap
        out[todo[ok]] = q[ok]
        k = np.percentile(bends(q)[0], 98, axis=1)
        go = ok & (k > 1/least)
        if stage == 0:
            go = k > 1/least
            out[todo] = q
        todo = todo[go]
        if not len(todo):
            break
    return out


def points_for(p, tolerance, least=5, most=44, step=4):
    """How many points a hair needs so that no piece stands farther than TOLERANCE off its curve, and where they lie."""
    k, long = bends(p)
    root = np.sqrt(k)
    ds = long[:, None]/(M-1)
    need = (root*ds).sum(1)/np.sqrt(8*np.asarray(tolerance))
    m = np.clip(np.ceil(need/step)*step, least, most).astype(int)
    rho = root+.45*root.mean(1, keepdims=True)+1e-3
    c = np.concatenate((np.zeros((len(p), 1)), np.cumsum(.5*(rho[:, 1:]+rho[:, :-1]), 1)), 1)
    return m, c/c[:, -1:]


def at_shares(c, m):
    """Shares of the length that divide the cumulative weight C evenly into M points."""
    grid, want = np.linspace(0, 1, c.shape[1]), np.linspace(0, 1, m)
    return np.stack([np.interp(want, a, grid) for a in c])


def girth_of(rng, n, at, kind):
    """Thickness along the hair, 1 = its own. AT: shares of the length, n x m."""
    if kind == 'long':                   # cut some time ago: even, a little worn, the last centimetre thinner; every fifth end is blunt
        last = rng.uniform(.05, .22, (n, 1)); end = np.where(rng.random((n, 1)) < .2, .8, rng.uniform(.18, .5, (n, 1)))
        return (1-.12*at)*(1-(1-end)*smooth((at-1+last)/last))
    if kind == 'inner':                  # the captured mass: its first piece only leads through the layers to the scalp and must not be seen
        return girth_of(rng, n, at, 'long')*(.14+.86*smooth(at/.10))
    if kind == 'young':                  # never cut: thin at the tip, thicker towards the root
        power = rng.uniform(.45, .9, (n, 1))
        return np.maximum((1-at)**power, .07)*(.86+.14*smooth(at/.12))
    if kind == 'brow':                   # a spindle: thickest at a third of its length
        belly = rng.uniform(.25, .42, (n, 1))
        g = np.where(at < belly, .74+.26*smooth(at/belly), 1-.93*np.clip((at-belly)/(1-belly), 0, 1)**rng.uniform(1.15, 1.8, (n, 1)))
        return np.maximum(g, .06)
    raise ValueError(kind)


def walk(skin, start, heading, length, turn, down, floor=.0006, curl=None, m=M):
    """Follow a free hair from its root: its own slow bend TURN (a vector: axis times 1/radius), its weight DOWN (1/m); it slides over skin."""
    n = len(start)
    p = np.empty((n, m, 3)); p[:, 0] = start
    d = unit(heading)
    ds = (length/(m-1))[:, None]
    for j in range(1, m):
        s = (j/(m-1))
        k = turn if curl is None else turn*(1-s)+curl*s
        d = d+np.cross(k, d)*ds
        d = unit(d+np.array([0, -1., 0])*(down[:, None]*ds))
        q = p[:, j-1]+d*ds
        _, _, foot, nrm = skin.foot(q)
        h = ((q-foot)*nrm).sum(1)
        low = h < floor*min(1, j/6)
        if low.any():
            q[low] += nrm[low]*(floor*min(1, j/6)-h[low])[:, None]
            into = (d*nrm).sum(1)
            fix = low & (into < 0)
            d[fix] = unit(d[fix]-nrm[fix]*into[fix, None])
        p[:, j] = q
    return p


def eased(p, least=.010):
    """A hair that was pushed off the skin while it was followed has a corner there: rounded."""
    return straighten(p, least, .004)


def meander(rng, n, m, size):
    """The small way of its own every hair has: SIZE metres at the tip."""
    u = np.linspace(0, 1, m)[None, :, None]
    ph, amp = rng.uniform(0, 6.283, (3, n, 1, 3)), rng.normal(0, 1, (3, n, 1, 3))
    return (amp[0]*np.sin(3.1*u+ph[0])+.35*amp[1]*np.sin(7.3*u+ph[1])+.12*amp[2]*np.sin(15*u+ph[2]))*(size[:, None, None]*u)


# ---------------------------------------------------------------- locks

class Book:
    """The locks as the packer takes them."""

    def __init__(self, rng, look):
        self.rng, self.look, self.locks, self.solids = rng, look, [], None

    def add(self, name, p, radius, tone, kind='long', tolerance=40e-6, most=44, least=6, thin=True, width=None, anchor=None, dye=None, one=False, tint=.05, girth=None, thick=None, mixed=None, share=88):
        """P: n x M points at equal steps; TONE: stops, per hair or per point; THICK: girth given at the same n x M points;
        MIXED: (which hairs, their girth at M points) for hairs that bring their own among others that get one. ONE: a single lock (see-through hairs are drawn lock by lock)."""
        n = len(p)
        if not n:
            return
        rng = self.rng
        tone = np.asarray(tone, 'f4')
        tone = tone if tone.ndim == 0 else tone.reshape(n, -1)
        tone = np.broadcast_to(tone, (n, M))
        m, c = points_for(p, tolerance, least, most)
        if one:
            m[:] = min(most, int(np.percentile(m, share)))
        width = np.ones(n) if width is None else width
        for size in np.unique(m):
            i = np.flatnonzero(m == size)
            at = at_shares(c[i], size)
            q, a, f = resample(p[i], size, at)
            g = carry(thick[i], a, f) if thick is not None else girth_of(rng, len(i), at, kind) if girth is None else girth[i]
            if mixed is not None:
                own = mixed[0][i]
                number = np.cumsum(mixed[0])-1
                g[own] = carry(mixed[1][number[i[own]]], a[own], f[own])
            lock = dict(name=name, points=q.astype('f4'), radius=radius, tone=carry(tone[i], a, f).astype('f4'), width=width[i].astype('f4'), girth=g.astype('f4'),
                        tint=np.clip(rng.normal(0, tint, (len(i), 1))*[1, -1.2]+rng.normal(0, .02, (len(i), 2)), -.3, .3).astype('f4'),
                        thin=thin, dye=dye or self.look['dye'])
            if anchor is not None:
                lock['tri'], lock['w'] = anchor[0][i], anchor[1][i]
            self.locks.append(lock)
        k = [l['points'].shape[:2] for l in self.locks if l['name'] == name]
        print(f'  {name}: {n} hairs, {sum(a*b for a, b in k)} points in {len(k)} locks', flush=True)

    def raw(self, name, points, radius, tone, width, tri, w, dye=(1., 1., 1.)):
        self.locks.append(dict(name=name, points=points.astype('f4'), radius=radius, tone=tone.astype('f4'), width=width.astype('f4'), tri=tri, w=w, thin=True, dye=dye))
        print(f'  {name}: {len(points)} pieces', flush=True)

    def save(self, path):
        arrays, about = {}, []
        for i, lock in enumerate(self.locks):
            about.append({k: v for k, v in lock.items() if not isinstance(v, np.ndarray)})
            arrays.update({f'{i}.{k}': v for k, v in lock.items() if isinstance(v, np.ndarray)})
        if self.solids:
            arrays.update(knot=self.solids[0].astype('f4'), knot_faces=self.solids[1])
        np.savez(path, about=np.array(json.dumps(about, default=float)), **arrays)
        print(path, sum(l['points'].shape[0]*l['points'].shape[1] for l in self.locks), 'points', len(self.locks), 'locks')


def thickness(rng, n, spread=.0):
    """From hair to hair 16 % (77 +- 12 micrometres), and every eighth is a much finer one; SPREAD: more than that."""
    return np.where(rng.random(n) < .12, rng.uniform(.55, .8, n), 1)*np.clip(rng.normal(1, .16+spread, n), .5, 1.5)


# ---------------------------------------------------------------- scalp hair

def buried(p, c):
    """How deep under the outside of the mass a hair stays even where it comes nearest to it (metres)."""
    q = p-c
    r = np.linalg.norm(q, axis=-1)
    cell = np.round(q/r[..., None]*22).astype(int)
    code = np.unique(cell.reshape(-1, 3), axis=0, return_inverse=True)[1].ravel()
    order = np.lexsort((r.ravel(), code))
    ends = np.r_[np.flatnonzero(np.diff(code[order])), len(order)-1]
    count = np.diff(np.r_[-1, ends])
    top = r.ravel()[order][ends-(.06*count).astype(int)]
    return np.percentile(top[code].reshape(r.shape)-r, 6, axis=1)


def tame(p, mass, rng):
    """Loose hairs that make a wide arc through the air: most end where they leave the head, a few may stand off as painted."""
    far = mass.query(p.reshape(-1, 3), workers=2)[0].reshape(p.shape[:2])
    limit = np.where(rng.random(len(p)) < .2, rng.uniform(.012, .019, len(p)), rng.uniform(.005, .012, len(p)))
    over = far > limit[:, None]
    hit = over.any(1)
    at = np.where(hit, over.argmax(1), M-1)
    share = np.clip((at+rng.uniform(0, 5, len(p)))/(M-1), .12, 1)
    out = resample(p, M, np.linspace(0, 1, M)[None]*share[:, None])[0]
    print('  wide arcs ended:', int(hit.sum()), 'of', len(p))
    return out


def broken(rng, skin, c, hosts, count, face):
    """Hairs broken off or grown back short: they leave the mass along the lie of the hair beside them and stand off a little."""
    pick = rng.choice(len(hosts), count*2)
    at = rng.integers(int(.10*M), int(.86*M), count*2)
    p0, t = hosts[pick, at], unit(hosts[pick, np.minimum(at+3, M-1)]-hosts[pick, np.maximum(at-3, 0)])
    out = unit(p0-c)
    keep = np.flatnonzero(~face(p0))[:count]
    p0, t, out = p0[keep], t[keep], out[keep]
    n = len(p0)
    side = unit(np.cross(t, out))
    a = np.radians(np.clip(rng.gamma(2.2, 9, n), 3, 62))[:, None]
    d = unit(t*np.cos(a)+out*np.sin(a)+side*rng.normal(0, .22, (n, 1)))
    long = np.clip(rng.lognormal(np.log(.019), .5, n), .005, .046)
    bend = lambda s: (side*rng.normal(-.25, 1, (n, 1))+out*rng.normal(0, .8, (n, 1))+t*rng.normal(0, .3, (n, 1)))*s
    p = walk(skin, p0, d, long, bend(1/.024), rng.uniform(0, 5, n), curl=bend(1/.017))
    return eased(p[~face(p.reshape(-1, 3)).reshape(n, M).any(1)])


def roots_on(skin, near, rng, spread):
    q = near+rng.normal(0, spread, near.shape)
    tri, w, foot, nrm = skin.foot(q)
    return foot, nrm, (tri, w)


def babies(rng, skin, c, line, flow, count):
    """Fine new hairs before the hairline: they leave the skin almost flat, the way the hair behind them lies, each with a bend of its own."""
    tree = cKDTree(line)
    dense = tree.query_ball_point(line, .005, return_length=True)
    front = (line[:, 2] > c[2]-.005)
    chance = np.where(front, np.exp(-dense/np.percentile(dense[front], 30)), 0)
    i = rng.choice(len(line), count, p=chance/chance.sum())
    root, nrm, anchor = roots_on(skin, line[i], rng, .0016)
    t = flow[i]+rng.normal(0, .42, (count, 3))
    t = unit(t-nrm*(t*nrm).sum(1, keepdims=True))
    a = np.radians(rng.uniform(5, 20, count))[:, None]
    long = np.clip(rng.lognormal(np.log(.0105), .5, count), .003, .030)
    bend = lambda r: (nrm*rng.normal(0, 1, (count, 1))+np.cross(nrm, t)*rng.normal(.25, .35, (count, 1)))/r
    p = walk(skin, root-nrm*.0003, t*np.cos(a)+nrm*np.sin(a), long, bend(.022), np.full(count, 2.), floor=.00025, curl=bend(.014))
    return p, anchor


def neck(rng, skin, roots, count):
    """The short hairs that grow on the neck under the hairline: thin, flat on the skin, falling towards the middle, in small arcs."""
    i = rng.integers(0, len(roots), count)
    root, nrm, anchor = roots_on(skin, roots[i], rng, .0012)
    mid = -np.sign(root[:, 0])*np.minimum(np.abs(root[:, 0])/.03, 1)
    t = np.stack((.45*mid, -np.ones(count), np.zeros(count)), 1)+rng.normal(0, .45, (count, 3))
    t = unit(t-nrm*(t*nrm).sum(1, keepdims=True))
    a = np.radians(rng.uniform(6, 24, count))[:, None]
    long = np.clip(rng.lognormal(np.log(.0125), .55, count), .003, .042)
    bend = lambda r: (nrm*rng.normal(0, 1, (count, 1))+np.cross(nrm, t)*rng.normal(.1, .5, (count, 1)))/r
    p = walk(skin, root-nrm*.0003, t*np.cos(a)+nrm*np.sin(a), long, bend(.030), np.full(count, 6.), floor=.0003, curl=bend(.018))
    return p, anchor


def escaped(rng, skin, c, hosts, count):
    """Hairs too short for the knot, or slipped out of it: each hangs by itself from the under side of the mass in one long arc."""
    q = hosts-c
    az, el = np.degrees(np.arctan2(np.abs(q[..., 0]), q[..., 2])), np.degrees(np.arcsin(q[..., 1]/np.linalg.norm(q, axis=-1)))
    want = (az > 100) & (el < -4) & (el > -40)
    i, j = np.nonzero(want[:, 4:-4]); j = j+4
    # evenly over the under side, not where most strands happen to run
    cell = np.unique(np.floor(hosts[i, j]/.004).astype(int), axis=0, return_inverse=True)[1].ravel()
    share = 1/np.bincount(cell)[cell]
    k = rng.choice(len(i), count, p=share/share.sum(), replace=True)
    i, j = i[k], j[k]
    p0 = hosts[i, j]
    t = unit(hosts[i, np.minimum(j+3, M-1)]-hosts[i, np.maximum(j-3, 0)])
    t = t*np.where(rng.random((count, 1)) < .5, 1, -1)
    out = unit((p0-c)*[1, .3, 1])
    away = rng.uniform(.05, .55, (count, 1))
    d = unit(t*rng.uniform(.1, .9, (count, 1))+out*away+np.array([0, -1., 0])*rng.uniform(.1, 1.1, (count, 1))+rng.normal(0, .18, (count, 3)))
    long = np.clip(rng.lognormal(np.log(.036), .5, count), .010, .095)
    side = unit(np.cross(d, out)+1e-6)
    radius = np.exp(rng.normal(np.log(.025), .40, (count, 1)))
    bend = lambda: (side*rng.normal(0, 1, (count, 1))+out*rng.normal(0, .7, (count, 1)))/radius
    return eased(walk(skin, p0, d, long, bend(), rng.uniform(6, 26, count), floor=.0012, curl=bend()))


def refined(key, skin, rng):
    """The captured strands as smooth single lines, by kind, with their painted tone. The tufts of the nape are left out."""
    s = dict(np.load(STORE/f'{key}-strands.npz'))
    c, look = skin.shell.c, LOOK[key]
    kind, tone, p = s['kind'], tone_of(s, look), s['points'].astype(float)
    tuft = np.zeros(len(p), bool)                               # `hanging` of grow.py
    tuft[np.flatnonzero(kind == KNOT).max()+1:] = True
    lines, shade = {}, {}
    for k, least, cap in ((MASS, .007, .004), (LOOSE, .012, .006), (FINE, .006, .003), (FRINGE, .014, .003), (KNOT, .009, .003)):
        i = np.flatnonzero((kind == k) & ~tuft)
        q = np.concatenate([straighten(p[a], least, cap) for a in np.array_split(i, max(1, len(i)//8000))])
        if k in (MASS, KNOT):
            q = q+meander(rng, len(i), M, .00055*rng.gamma(1.5, .7, len(i)))
        _, a, f = resample(p[i], M)
        lines[k], shade[k] = q, carry(tone[i], a, f)
        print('  kind', k, 'tightest bend, mm radius (1, 10, 50 %):', np.percentile(1e3/np.maximum(bends(q)[0].max(1), 1e-3), [1, 10, 50]).round(1), flush=True)
    outer = (s['top'] & s['first'])[kind == MASS]
    return lines, shade, outer, p[kind == NECK][:, 0]


def before_face(c):
    def face(q):                                                # before the forehead, the temples and the cheeks
        d = q-c
        az = np.degrees(np.arctan2(np.abs(d[:, 0]), d[:, 2]))
        return (az < 82) & (d[:, 1] < .078-.0006*az) & (d[:, 2] > 0)
    return face

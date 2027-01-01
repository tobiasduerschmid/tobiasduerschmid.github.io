"""The hairdresser's hands: comb hair along the scalp, let it hang, curl it, gather it into locks.

Everything works on whole sets of strands at once. A strand is a row of points from root to tip.
"""
from dataclasses import dataclass

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree


def unit(v):
    return v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def smooth(x):
    x = np.clip(x, 0., 1.)
    return x*x*(3-2*x)


@dataclass
class Lock:
    name: str
    points: np.ndarray               # n × m × 3
    radius: tuple = (46e-6, 20e-6)   # root and tip radius of one hair, metres
    width: np.ndarray | None = None  # per strand, 1 = usual
    live: float = .3                 # share of the strands the live packet keeps
    live_points: int = 20
    master_points: int = 0           # 0 = all of them
    taper: float = .25               # last part of the length over which the hair thins to its tip
    grey: np.ndarray | None = None   # per strand 0..1, the Captain's silver
    anchor: tuple | None = None      # (triangle corners n×3, weights n×3) for hair that rides on the face
    tone: np.ndarray | None = None   # per strand, brightness of its pigment against the usual (1)
    gear: str | None = None          # 'on': only drawn with headset or ear piece, 'off': only without
    drawn: tuple | None = None       # (master, live): factor on the radius, instead of the player's table by name
    dye: tuple | None = None         # captured hair: the colour of tone 1; tone is then per point, in stops, 32 steps a stop
    free: bool = False               # `Contact shade`: the points are the hair, the player lays the shadow on the skin below
    girth: np.ndarray | None = None  # per point, 1 = the hair's own thickness: root, belly and tip of each hair (then the player thins nothing by itself)
    tint: np.ndarray | None = None   # per strand, red and blue of its pigment against the lock's (0 = the same, .1 = a tenth more)
    thin: bool = False               # lone hairs: drawn as blended lines (fringe, tendrils, loose hairs)


class Surface:
    """The skin under the hair: nearest point, its normal, and the height of anything above it."""

    def __init__(self, head, extra=None):
        v, n = head.v, head.normal
        t = head.tri
        self.p = np.vstack((v, v[t].mean(1)))
        self.n = np.vstack((n, unit(n[t].sum(1))))
        if extra is not None:
            self.p = np.vstack((self.p, extra[0]))
            self.n = np.vstack((self.n, extra[1]))
        self.tree = cKDTree(self.p)

    def foot(self, p, k=4):
        """Smoothly blended nearest skin: point, normal, height."""
        d, i = self.tree.query(p, k=k)
        w = 1/(d+2e-4)**2
        w /= w.sum(-1, keepdims=True)
        f = np.einsum('...k,...kj->...j', w, self.p[i])
        n = unit(np.einsum('...k,...kj->...j', w, self.n[i]))
        return f, n, np.einsum('...j,...j->...', p-f, n)

    def keep_out(self, points, least=.0004, rounds=2):
        """Push whatever sank under the skin back out, in place."""
        for _ in range(rounds):
            flat = points.reshape(-1, 3)
            f, n, h = self.foot(flat)
            low = h < least
            flat[low] += n[low]*(least-h[low])[:, None]
        return points


def comb(surface, roots, steer, height, reach, ds=.004, stop=None):
    """Lay hair along the head. steer(p, s, n) gives the wanted direction, height(p, s) the
    wanted height over the skin, reach the length of each strand along the head.
    Returns the rows of points and how many of them each strand has used."""
    n = len(roots)
    steps = int(np.ceil(reach.max()/ds))
    path = np.empty((n, steps+1, 3))
    path[:, 0] = p = roots.copy()
    used = np.ones(n, int)
    alive = np.ones(n, bool)
    s = np.zeros(n)
    for k in range(1, steps+1):
        f, nrm, h = surface.foot(p)
        d = steer(p, s, nrm)
        d = unit(d-nrm*np.einsum('ij,ij->i', d, nrm)[:, None])
        q = p+d*ds
        f, nrm, h = surface.foot(q)
        q = q+nrm*(height(q, s+ds)-h)[:, None]
        s = s+ds
        alive &= s <= reach
        if stop is not None:
            alive &= ~stop(q, s)
        p = np.where(alive[:, None], q, p)
        path[:, k] = p
        used += alive
    return path, used


def hang(surface, start, heading, length, ds=.003, gravity=.5, stiff=.82, least=.0012, bend=None):
    """Free hair from a starting point and direction: it keeps its direction, gives way to
    its weight and lies on whatever skin it meets. bend(p, s, d) may add a pull of its own."""
    n = len(start)
    steps = int(np.ceil(length.max()/ds))
    path = np.empty((n, steps+1, 3))
    path[:, 0] = p = start.copy()
    d = unit(heading)
    least = np.broadcast_to(least, (n,))
    used = np.ones(n, int)
    s = np.zeros(n)
    down = np.array([0, 0, -1.])
    for k in range(1, steps+1):
        pull = down*gravity*(1-stiff)
        if bend is not None:
            pull = pull+bend(p, s, d)*(1-stiff)
        d = unit(d*stiff+pull)
        q = p+d*ds
        f, nrm, h = surface.foot(q)
        low = h < least
        q[low] += (nrm*(least-h)[:, None])[low]
        inward = np.einsum('ij,ij->i', d, nrm)
        fix = low & (inward < 0)
        d[fix] = unit(d[fix]-nrm[fix]*inward[fix, None])
        s = s+ds
        alive = s <= length
        p = np.where(alive[:, None], q, p)
        path[:, k] = p
        used += alive
    return path, used


def resample(path, used, m, soften=0.):
    """Every strand gets m points, evenly spaced along its own length."""
    n, k = path.shape[:2]
    seg = np.linalg.norm(np.diff(path, axis=1), axis=2)
    seg[np.arange(k-1)[None, :] >= (np.asarray(used)-1)[:, None]] = 0
    acc = np.concatenate((np.zeros((n, 1)), np.cumsum(seg, 1)), 1)
    total = acc[:, -1:]
    want = np.linspace(0, 1, m)[None, :]*total
    out = np.empty((n, m, 3))
    for lo in range(0, n, 4000):
        sl = slice(lo, lo+4000)
        idx = np.clip((acc[sl, :, None] <= want[sl, None, :]).sum(1)-1, 0, k-2)
        rows = np.arange(len(idx))[:, None]
        a0, a1 = acc[sl][rows, idx], acc[sl][rows, idx+1]
        t = np.where(a1 > a0, (want[sl]-a0)/np.maximum(a1-a0, 1e-12), 0.)[..., None]
        out[sl] = path[sl][rows, idx]*(1-t)+path[sl][rows, idx+1]*t
    if soften:
        root = out[:, 0].copy()
        out = gaussian_filter1d(out, soften, axis=1, mode='nearest')
        out += (root-out[:, 0])[:, None]*(1-smooth(np.linspace(0, 1, m)*m/(4*soften)))[None, :, None]
    return out, total[:, 0]


def frames(points):
    """A tangent and two steady cross directions at every point (no sudden turns)."""
    t = unit(np.gradient(points, axis=1))
    ref = np.zeros_like(t[:, 0])
    ref[:, 0] = 1.
    ref[np.abs(t[:, 0, 0]) > .9] = (0, 1., 0)
    a = np.empty_like(t)
    u = unit(np.cross(t[:, 0], ref))
    for j in range(t.shape[1]):
        u = unit(u-t[:, j]*np.einsum('ij,ij->i', u, t[:, j])[:, None])
        a[:, j] = u
    return t, a, np.cross(t, a)


def curl(points, radius, turns, phase, grow=.15):
    """Wind each strand around its own line: radius in metres, whole turns over the length.
    The curl opens gradually after the first `grow` of the length (roots stay where they are)."""
    n, m = points.shape[:2]
    t, a, b = frames(points)
    u = np.linspace(0, 1, m)[None, :]
    ang = 2*np.pi*np.asarray(turns)[:, None]*u+np.asarray(phase)[:, None]
    r = np.asarray(radius)[:, None]*smooth(u/grow) if np.ndim(radius) < 2 else radius
    return points+(a*np.cos(ang)[..., None]+b*np.sin(ang)[..., None])*r[..., None]


def gather(points, owner, guides, strength, tight=None):
    """Draw strands towards the guide strand they belong to, leaving the roots where they grow.
    strength: m values from root to tip (0 keeps the strand, 1 puts it on the guide)."""
    k = np.asarray(strength)[None, :, None]
    if tight is not None:
        k = k*np.asarray(tight)[:, None, None]
    return points+(guides[owner]-points)*k


def owners(roots, guide_roots, groups=None, guide_groups=None):
    """The nearest guide for every root, never across a parting (groups)."""
    if groups is None:
        return cKDTree(guide_roots).query(roots)[1]
    out = np.zeros(len(roots), int)
    for g in np.unique(groups):
        mine = np.flatnonzero(guide_groups == g)
        sel = groups == g
        if len(mine):
            out[sel] = mine[cKDTree(guide_roots[mine]).query(roots[sel])[1]]
    return out


def sway(points, group, rng, amount, waves=1.2, root_free=.15, centre=None, lift=1.):
    # centre, lift: seen from `centre` (the middle of the skull) only the share `lift` of the
    # movement goes in or out; the rest lies along the head, so the outline stays calm.
    """Whole locks leave the combed direction a little, each its own way: hair that was drawn
    back by hand, not with a comb and gel. Locks then cross and part, and dark gaps open."""
    g, m = int(group.max())+1, points.shape[1]
    u = np.linspace(0, 1, m)[None, :, None]
    out = np.zeros_like(points)
    for f in (1., 2.1):
        ph = rng.uniform(0, 2*np.pi, (g, 1, 3))[group]
        amp = rng.normal(0, 1, (g, 1, 3))[group]/f
        out += amp*np.sin(2*np.pi*waves*f*u+ph)
    amount = np.asarray(amount)
    amount = amount[:, None, None] if amount.ndim == 1 else amount
    if centre is not None:
        r = unit(points-centre)
        out -= r*np.einsum('nmk,nmk->nm', out, r)[..., None]*(1-lift)
    return points+out*amount*smooth(u/root_free)


def trim(points, share, m=None):
    """Cut every strand back to a share of its length (same number of points)."""
    n, k = points.shape[:2]
    used = np.clip(np.ceil(np.asarray(share)*(k-1)).astype(int)+1, 3, k)
    return resample(points, used, m or k)[0]


def wander(points, rng, amount, waves=2.5, root_free=.12):
    """Each hair leaves its lock a little: a slow, smooth sideways drift, none at the root."""
    n, m = points.shape[:2]
    u = np.linspace(0, 1, m)[None, :, None]
    out = np.zeros_like(points)
    for f in (1., 2.3):
        ph = rng.uniform(0, 2*np.pi, (n, 1, 3))
        amp = rng.normal(0, 1, (n, 1, 3))/f
        out += amp*np.sin(2*np.pi*waves*f*u+ph)
    amount = np.asarray(amount)
    amount = amount[:, None, None] if amount.ndim == 1 else amount
    return points+out*amount*smooth(u/root_free)

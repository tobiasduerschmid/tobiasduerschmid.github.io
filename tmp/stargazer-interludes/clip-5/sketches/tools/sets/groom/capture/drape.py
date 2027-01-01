"""Hair with a form of its own, which neither the outer surface nor a traced line gives (round 6):

  bun       a knot twisted out of thick strands: a round body of its own with gaps between the strands
  bridge    the see-through curtain between the hairs traced in the front painting and those traced in the side paintings
  hang      what hangs from the head hangs: it leaves the cheek or the jaw and falls free of the neck

All return the same fields as the other builders of `grow.py`.
"""
import numpy as np
from scipy.ndimage import gaussian_filter1d

from surface import smooth, unit


def pack(points, own, first, kind, tone, broad, length, detail=None):
    k, m = points.shape[:2]
    zero = np.zeros((k, m), 'f4')
    return dict(points=points, level=np.ones(k), top=np.ones(k, bool), length=length, grain=tone, wisp=own, kind=np.full(k, kind, 'u1'), up=zero+1, first=first,
                some=zero, detail=zero if detail is None else detail.astype('f4'), broad=zero+np.float32(broad), lamp=zero, warm=zero)


def middle_tone(cap):
    return float(np.median(cap.atlas.spare['broad'][cap.inside > 0]))


def bun(cap, m=30):
    """Every strand is a flat rope of a few hundred hairs that runs a good half turn round the body of the knot and dives into it at both ends."""
    w, rng = cap.who.bun, np.random.default_rng((cap.who.bun or {}).get('seed', 5))
    if not w:
        return None
    mid, axes = np.array(w['middle']), np.array(w['radii'])
    n, k = w['ropes'], w['hairs']
    u = np.linspace(0, 1, m)[None]
    # The planes of the turns: around the knot's own axis (backwards and up), tilted this way and that.
    axis = unit(np.array(w['axis']))
    e1 = unit(np.cross([1., 0, 0], axis)); e2 = np.cross(axis, e1)
    out = []
    for i in range(n):
        layer = i/(n-1)
        tilt = np.radians(rng.uniform(24, 62))*(1 if i % 2 else -1)
        about = 6.283*(i*.382)+rng.normal(0, .25)
        lean = e1*np.cos(about)+e2*np.sin(about)
        pole = unit(axis*np.cos(tilt)+lean*np.sin(tilt))
        a = unit(np.cross(pole, lean)); b = np.cross(pole, a)
        start = rng.uniform(0, 6.283); span = rng.uniform(3.3, 5.2)
        ph = start+span*(u[0]-.5)*(1 if rng.random() < .5 else -1)
        lift = rng.uniform(.10, .34)*np.sin(1.3*ph+rng.uniform(0, 6))          # not a great circle: it wanders
        d = unit(a*np.cos(ph)[:, None]+b*np.sin(ph)[:, None]+pole*lift[:, None])
        dive = 1-.42*(1-smooth(u[0]/.2))-.42*(1-smooth((1-u[0])/.2))
        high = (.76+.25*layer+rng.normal(0, .03)+(rng.uniform(.06, .17)*np.sin(np.pi*u[0]) if rng.random() < w['loops'] else 0))*dive
        line = mid+d*axes*high[:, None]
        line = gaussian_filter1d(line, 1.2, axis=0, mode='nearest')
        t = unit(np.gradient(line, axis=0))
        up = unit(d/axes); up = unit(up-t*(up*t).sum(1, keepdims=True)); side = np.cross(t, up)
        wide, thick = rng.uniform(*w['wide']), rng.uniform(*w['thick'])
        r, q = np.sqrt(rng.random(k)), rng.uniform(0, 6.283, k)
        x, y = r*np.cos(q), r*np.sin(q)
        turn = rng.uniform(-1.2, 1.2)*(u-.5)                                         # the rope is twisted
        co, si = np.cos(turn), np.sin(turn)
        hold = .62+.38*np.sin(np.pi*np.clip(u, .03, .97))
        X = (x[:, None]*co-y[:, None]*si)*wide*hold
        Y = (x[:, None]*si+y[:, None]*co)*thick*hold
        arch = thick*.9*(1-(X/(wide*1.02))**2)                       # round on its outer side, not a ribbon
        p = line[None]+side[None]*X[..., None]+up[None]*(Y*.5+arch)[..., None]
        p = p+cap.meander(k, u, rng.gamma(1.5, .7, k)*w['stray'])
        p = cap.cut(p, np.where(rng.random(k) < .3, rng.uniform(.6, 1, k), 1))
        light = .55*(1-(X/wide)**2)-.75*np.abs(X/wide)**3+.35*(Y/thick)          # light on its back, dark where it meets the next
        streak = rng.normal(0, .5, k)+.35*np.sin(3*np.arctan2(y, x)+i)
        out.append((p, light, streak+rng.normal(0, .22)))
    # Hairs that have come out of it: long arcs that leave the knot and mostly come back.
    f = w['flying']
    src = rng.choice(n, f); hair = rng.integers(0, k, f)
    q = np.stack([out[i][0][j] for i, j in zip(src, hair)])
    q = gaussian_filter1d(q, 4, axis=1, mode='nearest')-mid
    grow_ = 1+np.minimum(rng.gamma(1.5, .13, (f, 1)), .6)*np.where(rng.random((f, 1)) < .6, np.sin(np.pi*u), smooth(u/.9))
    lone = pack(mid+q*grow_[..., None]+cap.meander(f, u, .002*rng.gamma(1.4, .7, f)), np.arange(f)+n, np.ones(f, bool), 1, rng.normal(.3, .4, f), middle_tone(cap), np.full(f, .1))
    p = np.concatenate([o[0] for o in out])
    own = np.repeat(np.arange(n), k)
    print('  knot of %d strands, %d hairs' % (n, len(p)), flush=True)
    body = pack(p, own, np.r_[True, own[1:] != own[:-1]], 4, np.concatenate([o[2] for o in out])*.8+w['tone'], middle_tone(cap), np.full(len(p), .1),
                np.concatenate([o[1] for o in out]))
    return {name: np.concatenate((body[name], lone[name].astype(body[name].dtype))) for name in body}


def bridge(cap, s, m=30):
    """Hairs between a hair traced from the front (outer forehead) and one traced from the side (temple), on the same side of the face."""
    w, rng, a, c = cap.who.bridge, cap.rng, cap.atlas, cap.shell.c
    if not w or s is None:
        return s
    p = s['points']
    q = p-c
    az = np.degrees(np.arctan2(q[..., 0], q[..., 2]))
    mid = az[:, m//2]
    print('  fringe hairs by side angle', np.histogram(mid[s['first']], np.arange(-120, 121, 20))[0], flush=True)
    ok = s['first'] & (q[:, 0, 1] > w['above'])                                     # they come from above the forehead
    zero = np.linspace(0, 1, m)[None]
    rows, own, tones = [], [], []
    k = 0
    for side in (-1, 1):
        inner = np.flatnonzero(ok & (mid*side > w['inner'][0]) & (mid*side < w['inner'][1]))
        outer = np.flatnonzero(ok & (mid*side > w['outer'][0]) & (mid*side < w['outer'][1]))
        if not len(inner) or not len(outer):
            print('  no bridge on side', side, len(inner), len(outer)); continue
        for j in range(w['wisps']):
            A, B = q[rng.choice(inner)], q[rng.choice(outer)]
            f = rng.beta(*w['where'])
            r = A*(1-f)+B*f
            n = int(rng.integers(*w['hairs']))
            spread = rng.normal(0, w['wide'], (n, 1, 3))*(1.15-.75*smooth(zero/.7))[..., None]
            h = r[None]+spread+cap.meander(n, zero, .0012*rng.gamma(1.4, .7, n))
            h = cap.cut(h, rng.uniform(w['short'], 1, n)*(.5+.5*f)*rng.uniform(.8, 1))
            rows.append(h); own.append(np.full(n, k)); k += 1
    if not rows:
        return s
    rel, own = np.concatenate(rows), np.concatenate(own)
    far = np.linalg.norm(rel, axis=-1)
    off = rng.uniform(*w['off'], (own.max()+1, 1))[own]+rng.uniform(0, .001, (len(rel), 1))
    floor = a.at(a.base, (c+rel).reshape(-1, 3)).reshape(far.shape)+off*np.sin(np.pi*np.clip(zero*.9+.08, 0, 1))+.0006
    want = floor+(np.maximum(far, floor)-floor)*.5
    rel = rel*(np.where(zero > .05, want, np.minimum(far, floor-.002))/far)[..., None]
    rel = np.concatenate((rel[:, :1], gaussian_filter1d(rel, 1.3, axis=1, mode='nearest')[:, 1:]), 1)
    first = np.r_[True, own[1:] != own[:-1]]
    new = pack(c+rel, own+s['wisp'].max()+1, first, 3, rng.normal(.1, .4, len(rel)), middle_tone(cap), np.linalg.norm(np.diff(rel, axis=1), axis=-1).sum(1))
    print('  %d hairs between front and side' % len(rel), flush=True)
    return {name: np.concatenate((s[name], new[name].astype(s[name].dtype))) for name in s}


def hang(z, p2, scale, slack=(.10, .9)):
    """Distances from the lens along a hanging hair (root to tip): under its lowest hold it falls straight down, it does not
    follow the skin that draws back under it (jaw to neck, brow to eye). p2: its pixels, scale: pixels per metre."""
    z = z.copy()
    d = np.abs(np.diff(p2, axis=0))/scale
    for i in range(1, len(z)):
        z[i] = min(z[i], z[i-1]+slack[0]*d[i-1, 1]+slack[1]*d[i-1, 0])
    return z

"""Build one person's hair and store it as the two packets the player reads.

  blend.sh light sketches/tools/sets/groom/salon/pack.py sophia [--out folder] [--count 60000]

Hair on the scalp is made new by the person's style module. Whatever the style does not make
(gear, jewellery, and facial hair as long as a style has none of its own) is taken unchanged
from the packets kept in groom/before-salon-2026-12-29/.
"""
import argparse
import importlib
import json
from pathlib import Path
from types import SimpleNamespace

import numpy as np

from base import ASSETS, STEP, Stored, head
from craft import smooth, unit

EACH = ('width', 'grey', 'tone', 'girth', 'tint')      # what a lock holds per strand besides its points
KEPT = ASSETS/'before-salon-2026-12-29'
FIELDS = {  # name: (type, values per strand as a function of n, m)
    'grey': ('u1', lambda n, m: n*m), 'exposure': ('u1', lambda n, m: n), 'width': ('u1', lambda n, m: n),
    'tone': ('u1', lambda n, m: n*m), 'tint': ('u1', lambda n, m: n*2), 'window': ('<u2', lambda n, m: n*m),
    'surface': ('<u2', lambda n, m: n*3), 'weights': ('<u2', lambda n, m: n*2), 'xyz': ('<u2', lambda n, m: n*m*3),
}


class Writer:
    def __init__(self, key, live, old):
        self.bin = bytearray()
        self.old = old
        self.meta = dict(key=key, keyColor=old.meta['keyColor'], live=live, origin=old.meta['origin'],
                         step=STEP, locks=[], hardware=[], finishes=old.meta['finishes'])
        self.origin = np.array(old.meta['origin'])

    def array(self, values, fmt):
        at = len(self.bin)
        self.bin.extend(np.ascontiguousarray(values, dtype=fmt).tobytes())
        self.bin.extend(bytes((-len(self.bin)) % 4))
        return at

    def points(self, p):
        q = np.round((p-self.origin)/STEP)
        if not np.isfinite(q).all() or q.min() < 0 or q.max() > 65535:
            raise ValueError('Hair reaches outside the space of the packet')
        return self.array(q, '<u2')

    def copy(self, rec, lock):
        new = dict(rec)
        n, m = rec['n'], rec.get('m', 1)
        for name, (fmt, size) in FIELDS.items():
            if name in rec:
                new[name] = self.array(np.frombuffer(self.old.bin, fmt, size(n, m), rec[name]), fmt)
        if 'index' in rec:
            new['index'] = self.array(np.frombuffer(self.old.bin, '<u2', rec['count'], rec['index']), '<u2')
        (self.meta['locks'] if lock else self.meta['hardware']).append(new)

    def mesh(self, name, finish, vertices, faces):
        self.meta['hardware'].append(dict(name=name, finish=finish, smooth=True, xyz=self.points(vertices),
                                          n=len(vertices), index=self.array(faces, '<u2'), count=int(faces.size)))

    def lock(self, lock, window, live):
        p = lock.points
        n, m = p.shape[:2]
        if live:
            n = max(1, int(round(n*lock.live)))
            ix = np.linspace(0, m-1, min(m, lock.live_points)).round().astype(int)
        else:
            ix = np.linspace(0, m-1, min(m, lock.master_points or m)).round().astype(int)
        u = ix/(m-1)
        r0, r1 = lock.radius
        radius = r1+(r0-r1)*(1-smooth((u-(1-lock.taper))/lock.taper))
        rec = dict(name=lock.name, n=n, m=len(ix), radius=radius.tolist(), xyz=self.points(p[:n][:, ix]), share=1)
        if lock.width is not None:
            rec['width'] = self.array(np.clip(np.round(128*lock.width[:n]), 1, 255), 'u1')
        if lock.girth is not None:
            rec['girth'] = self.array(np.clip(np.round(128*lock.girth[:n][:, ix]), 1, 255), 'u1')
        if lock.tint is not None:
            rec['tint'] = self.array(np.clip(np.round(128+392*lock.tint[:n]), 0, 255), 'u1')
        if lock.grey is not None:
            rec['grey'] = self.array(np.round(255*np.repeat(lock.grey[:n, None], len(ix), 1)), 'u1')
        if window is not None:
            rec['window'] = self.array(window[:n][:, ix], '<u2')
        if lock.dye is not None:
            rec['dye'] = list(lock.dye)
            rec['tone'] = self.array(np.clip(np.round(128+32*lock.tone[:n][:, ix]), 0, 255), 'u1')
        elif lock.tone is not None:
            rec['tone'] = self.array(np.repeat(np.clip(np.round(128+122*np.log2(lock.tone[:n, None])), 1, 255), len(ix), 1), 'u1')
        if lock.drawn is not None:
            rec['ink'] = lock.drawn[1 if live else 0]
        if lock.gear:
            rec['gear'] = lock.gear
        if lock.thin:
            rec['thin'] = True
        if lock.free:
            rec['free'] = True
        if lock.anchor is not None:
            rec['surface'] = self.array(lock.anchor[0][:n], '<u2')
            rec['weights'] = self.array(np.round(65535*lock.anchor[1][:n, :2]), '<u2')
        self.meta['locks'].append(rec)

    def write(self, folder):
        folder.mkdir(parents=True, exist_ok=True)
        stem = self.meta['key']+('-live' if self.meta['live'] else '')
        (folder/(stem+'.bin')).write_bytes(self.bin)
        (folder/(stem+'.json')).write_text(json.dumps(self.meta, indent=1, allow_nan=False)+'\n')
        print(folder/stem, sum(l['n'] for l in self.meta['locks']), 'strands,',
              sum(l['n']*l['m'] for l in self.meta['locks']), 'points,', len(self.bin), 'bytes', flush=True)


def undercoat(style):
    """A closed dark layer under the hair, so that thinned-out live hair never shows bright scalp.
    It lies below the lowest strands and sinks under the skin before the hairline."""
    h, sc = style.head, style.scalp
    inside = sc.inside
    tri = h.tri[(inside[h.tri] > .001).all(1)]
    ids, back = np.unique(tri.ravel(), return_inverse=True)
    p = h.v[ids]
    lift = style.under(p, inside[ids])
    edges = tri[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2)
    rim, count = np.unique(np.sort(edges, 1), axis=0, return_counts=True)
    border = np.isin(ids, np.unique(rim[count == 1]))
    lift[border] = -.003
    v, f = p+h.normal[ids]*lift[:, None], back.reshape(-1, 3)
    for sv, sf in style.solids():
        f = np.vstack((f, sf+len(v)))
        v = np.vstack((v, sv))
    return v, f


JEWELLERY = ('Nose stud', 'Rosette')


def lock_tone(locks, coarse=.008, fine=.0028):
    """Hair that grows together is a little lighter or darker together (sun, age of the hair,
    how the lock turns to the light). At the size of a group shot single hairs are far below
    a pixel; this difference from lock to lock is what still reads as hair there."""
    def cells(roots, size, seed, lo, hi):
        key = np.floor(roots/size+np.random.default_rng(seed).uniform(0, 1, 3)).astype('i8')
        code = key[:, 0]*73856093 ^ key[:, 1]*19349663 ^ key[:, 2]*83492791
        _, group = np.unique(code, return_inverse=True)
        return np.random.default_rng(seed+1).uniform(lo, hi, group.max()+1)[group]
    for lock in locks:
        if lock.anchor is None and lock.tone is None:
            roots = lock.points[:, 0]
            lock.tone = cells(roots, coarse, 3, .7, 1.3)*cells(roots, fine, 7, .88, 1.12)


def around_gear(locks, old):
    """Hair must sit right with the headset or ear piece on and without it. The style is built
    without gear. Strands that would pass through a piece are split off: as they are (`off`,
    drawn without gear) and pressed round the piece (`on`); what stays buried under it is left out."""
    from dataclasses import replace
    from scipy.ndimage import gaussian_filter1d
    from scipy.spatial import cKDTree
    parts = [old.points(p) for p in old.meta['hardware']
             if p['name'] != 'Undercoat' and not p['name'].startswith(JEWELLERY)]
    if not parts:
        return locks
    cloud = np.concatenate(parts)
    tree, mid = cKDTree(cloud), cloud.mean(0)
    out = []
    for lock in locks:
        if lock.anchor is not None:
            out.append(lock)
            continue
        p = lock.points
        hit = (tree.query(p.reshape(-1, 3), distance_upper_bound=.0035)[0] < .0035).reshape(p.shape[:2]).any(1)
        if not hit.any():
            out.append(lock)
            continue
        take = lambda sel, **more: replace(lock, points=p[sel], **{k: getattr(lock, k)[sel] for k in EACH if getattr(lock, k) is not None}, **more)
        out.append(take(~hit))
        out.append(take(hit, gear='off'))
        q = p[hit].copy()
        for _ in range(8):
            flat = q.reshape(-1, 3)
            d = tree.query(flat, distance_upper_bound=.005)[0]
            close = d < .005
            away = flat[close]-mid
            away[:, 0] *= .15                       # round the rim, not out over the face of the piece
            flat[close] += unit(away)*(.0052-d[close])[:, None]
            root = q[:, 0].copy()
            q = gaussian_filter1d(q, 1., axis=1, mode='nearest')
            q[:, 0] = root
        clear = (tree.query(q[:, 2:].reshape(-1, 3))[0] > .0015).reshape(len(q), -1).all(1)
        pressed = take(hit, gear='on')
        pressed.points = q
        for k in EACH:
            if getattr(pressed, k) is not None:
                setattr(pressed, k, getattr(pressed, k)[clear])
        pressed.points = q[clear]
        if clear.any():
            out.append(pressed)
        print(' ', lock.name, int(hit.sum()), 'strands meet the gear,', int(clear.sum()), 'pressed round it')
    return out


def build(key, folder, count, seed=11, captured=True):
    from shelter import shelter
    h = head(key)
    module = importlib.import_module(key)
    if captured:
        from captured import captured_style
        style = captured_style(module.Style, key)(h, count, seed)
    else:
        style = module.Style(h, count, seed)
    locks = style.locks()
    lock_tone(locks)
    locks = around_gear(locks, Stored(key, KEPT))
    rng = np.random.default_rng(5)
    for lock in locks:      # a thinned packet keeps an even sample of every lock
        order = rng.permutation(len(lock.points))
        lock.points = lock.points[order]
        for name in EACH:
            if getattr(lock, name) is not None:
                setattr(lock, name, getattr(lock, name)[order])
        if lock.anchor is not None:
            lock.anchor = tuple(a[order] for a in lock.anchor)
    made = {lock.name for lock in locks}
    shade = [SimpleNamespace(name=str(i), points=l.points, width=l.width,
                             radius=np.linspace(l.radius[0], l.radius[1], l.points.shape[1]))
             for i, l in enumerate(locks) if l.anchor is None and l.gear != 'on']
    windows = shelter(key, shade, ())
    coat = undercoat(style)
    for live in (True, False):
        old = Stored(key+('-live' if live else ''), KEPT)
        out = Writer(key, live, old)
        out.meta['keyColor'] = list(getattr(style, 'colour', old.meta['keyColor']))
        out.mesh('Undercoat', 'Hair', *coat)
        for part in old.meta['hardware']:
            if part['name'] != 'Undercoat':
                out.copy(part, False)
        for i, lock in enumerate(locks):
            out.lock(lock, windows.get(str(i)), live)
        for rec in old.meta['locks']:
            if 'surface' in rec and rec['name'] not in made and rec['name'] not in style.drops:
                out.copy(rec, True)
        total = sum(l['n']*l['m'] for l in out.meta['locks'])
        if total > 3.7e6:       # a page with more has lost the graphics card
            raise ValueError('%d points are too many for the player' % total)
        out.write(folder)
    from conform import performance
    np.save(folder/(key+'-neutral.npy'), np.asarray(performance(key)[1], 'f4'))   # for cycles.py
    return style, locks


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('keys', nargs='+')
    ap.add_argument('--out', type=Path, default=ASSETS.parent/'groom-salon')
    ap.add_argument('--count', type=int, default=0)
    ap.add_argument('--look', type=Path)
    ap.add_argument('--scripted', action='store_true', help='the described hair of rounds 1 to 3 instead of the captured hair')
    args = ap.parse_args()
    for key in args.keys:
        style, locks = build(key, args.out, args.count or None, captured=not args.scripted)
        if args.look:
            import look
            look.all_round(style.head, [(l.points, .8) for l in locks]).save(args.look/(key+'.jpg'), quality=90)

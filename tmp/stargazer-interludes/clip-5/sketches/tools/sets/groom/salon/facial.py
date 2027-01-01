"""Hair that grows on the face and rides on it: brows, moustache, beard, stubble.

Where each grows is taken from the roots of the facial locks in the kept old packets (they were
placed from the paintings); everything else is grown new: an even sowing by skin area that
thins out at the edge, a growth direction per region, lengths and lift per hair, and for the
Captain the grey of the nearest old hair pushed apart into clearly white and clearly dark hairs,
as the paintings show them. Every hair is bound to the skin triangle it stands on.
"""
import numpy as np
from scipy.spatial import cKDTree

from base import ASSETS, CLIP, Stored
from craft import Lock, unit, smooth

KEPT = ASSETS/'before-salon-2026-12-29'
EPIC = ASSETS.parents[3]/'film/metahuman/export'      # Epic's grooms fitted to each head by the metahuman builder


class Face:
    def __init__(self, head, rng):
        self.head, self.rng = head, rng
        self.old = Stored(head.key, KEPT)
        h = head
        self.mid = h.v[h.tri].mean(1)

    def old_roots(self, names):
        roots, grey = [], []
        for rec in self.old.meta['locks']:
            if rec['name'] in names and 'surface' in rec:
                roots.append(self.old.points(rec)[:, 0])
                n, m = rec['n'], rec['m']
                g = np.frombuffer(self.old.bin, 'u1', n*m, rec['grey']).reshape(n, m).mean(1)/255 if 'grey' in rec else np.zeros(n)
                grey.append(g)
        return np.concatenate(roots), np.concatenate(grey)

    def sow(self, names, per_cm2, reach=.004):
        """Roots at an even density over the skin the old locks `names` covered."""
        h, rng = self.head, self.rng
        old, grey = self.old_roots(names)
        tree = cKDTree(old)
        near = tree.query(self.mid)[0] < reach*1.5
        tri = h.tri[near]
        area = h.area[near]
        count = int(area.sum()*1e4*per_cm2*1.3)
        pick = rng.choice(len(tri), count, p=area/area.sum())
        u, v = rng.random((2, count))
        flip = u+v > 1
        u[flip], v[flip] = 1-u[flip], 1-v[flip]
        w = np.stack((1-u-v, u, v), 1)
        p = np.einsum('ij,ijk->ik', w, h.v[tri[pick]])
        n = unit(np.einsum('ij,ijk->ik', w, h.normal[tri[pick]]))
        dist, who = tree.query(p)
        keep = rng.random(count) < smooth((reach-dist)/(reach*.6))
        return p[keep], n[keep], (tri[pick][keep], w[keep]), grey[who[keep]]

    def painted(self, anchor, dark=False):
        """The paintings at the roots (`capture/face.py`): how much hair stands there (0..1), what share of it is
        white, and the way it lies."""
        z = np.load(CLIP/'film/assets/groom'/(self.head.key+'-face.npz'))
        tri, w = anchor
        read = lambda f: np.einsum('ij,ij...->i...', w, np.where((z['seen'] > 1e-4).reshape((-1,)+(1,)*(f.ndim-1)), f, np.nanmedian(f, 0))[tri])
        warm, light = read(z['grey']), read(z['light'])
        hair = smooth((1.3-warm)/.36)
        if dark:                                # dark hair on lit skin also shows as dark; not under the jaw, where skin is dark
            hair = np.maximum(hair, smooth((-3.5-light)/.9))
        white = smooth((light+4.4)/1.5)*smooth((1.3-warm)/.25)         # light and not skin
        along = read(z['along'])
        return hair, white, unit(np.stack((along[:, 0], -along[:, 2], along[:, 1]), 1))

    def hairs(self, p, n, along, length, lift, m=7, curve=.5, spread=.25, bend=.18):
        """Short hairs: out of the skin at an angle `lift` (radians) towards `along`, bending
        back towards the skin, each a little off the common direction and curved sideways."""
        rng = self.rng
        k = len(p)
        along = np.broadcast_to(along, p.shape)+rng.normal(0, spread, p.shape)
        t = unit(along-n*np.einsum('ij,ij->i', along, n)[:, None])
        side = np.cross(n, t)
        u = np.linspace(0, 1, m)[None, :, None]
        L, a = np.asarray(length)[:, None, None], np.asarray(lift)[:, None, None]
        bow = rng.normal(0, bend, (k, 1, 1))
        out = (p-n*.0003)[:, None]+L*u*(t[:, None]*np.cos(a)+n[:, None]*np.sin(a))
        out = out-n[:, None]*L*np.sin(a)*curve*u*u+side[:, None]*L*bow*u*u
        return out

    def contrast(self, grey, share=None):
        """Grey hair is white hairs among dark ones, not grey hairs."""
        rng = self.rng
        white = rng.random(len(grey)) < np.clip(grey*1.6-.05, 0, 1) if share is None else rng.random(len(grey)) < share
        return np.where(white, rng.uniform(.75, 1., len(grey)), rng.uniform(0, .12, len(grey)))

    def epic_brows(self, name, radius=(32e-6, 5e-6), grey=False, m=7, within=.0035):
        """Brows from a professionally made MetaHuman groom (every hair placed and combed by a
        groomer), cut to the shape of this person's painted brows and seated on this face."""
        from scipy.spatial import cKDTree
        h = self.head
        # Several grooms may be laid over each other for a dense brow: `name` 'A+B'.
        counts, raw = [], []
        for one in name.split('+'):
            z = np.load(EPIC/h.key/'groom'/('eyebrows-'+one+'.npz'))
            counts.append(z['counts'])
            raw.append(z['points'][:, [0, 2, 1]]*[1., -1., 1.])            # theirs: y up, z forward
        counts, raw = np.concatenate(counts), np.concatenate(raw)
        start = np.concatenate(([0], np.cumsum(counts)[:-1]))
        u = np.linspace(0, 1, m)
        pts = np.empty((len(counts), m, 3))
        for i, (a, c) in enumerate(zip(start, counts)):
            seg = raw[a:a+c]
            t = np.concatenate(([0], np.cumsum(np.linalg.norm(np.diff(seg, axis=0), axis=1))))
            for k in range(3):
                pts[i, :, k] = np.interp(u*t[-1], t, seg[:, k])
        old, old_grey = self.old_roots(('Brows',))
        dist, who = cKDTree(old).query(pts[:, 0])
        keep = dist < within
        # As dense as painted at each root: full in the dark body of the brow, single hairs at its edge.
        z = np.load(CLIP/'film/assets/groom'/(h.key+'-face.npz'))
        seen = z['seen'] > 1e-4
        near = cKDTree(h.v[seen]).query(pts[:, 0])[1]
        light = z['light'][seen]
        darker = np.median(light[cKDTree(h.v[seen]).query_ball_point(old.mean(0), .05)])-light[near]
        keep &= self.rng.random(len(pts)) < np.clip(smooth((darker-.35)/1.1), .04, .95)
        pts, who = pts[keep], who[keep]
        # Seat every root on this face: nearest triangle, the place in it, and the hair moved with its root.
        tri = h.tri[cKDTree(self.mid).query(pts[:, 0])[1]]
        a, b, c = np.moveaxis(h.v[tri], 1, 0)
        ab, ac, aq = b-a, c-a, pts[:, 0]-a
        nrm = np.cross(ab, ac)
        den = np.maximum((nrm*nrm).sum(1), 1e-21)
        s = (np.cross(aq, ac)*nrm).sum(1)/den
        t = (np.cross(ab, aq)*nrm).sum(1)/den
        w = np.clip(np.stack((1-s-t, s, t), 1), 0, 1)
        w /= w.sum(1, keepdims=True)
        foot = np.einsum('ij,ijk->ik', w, h.v[tri])
        pts += (foot-unit(nrm)*.0003-pts[:, 0])[:, None]
        return Lock('Brows', pts, radius, live=.9, live_points=5, taper=.5, anchor=(tri, w),
                    grey=self.contrast(old_grey[who], share=.07) if grey else None, thin=True)

    def brows(self, per_brow, length, radius=(32e-6, 5e-6), grey=False, lift=(.08, .22)):
        rng = self.rng
        old, _ = self.old_roots(('Brows',))
        area = sum(self.head.area[cKDTree(old).query(self.mid)[0] < .003])*1e4
        p, n, anchor, g = self.sow(('Brows',), 2*per_brow/max(area, 1e-6), reach=.0022)
        along = np.zeros_like(p)
        for s in (-1, 1):
            sel = p[:, 0]*s > 0
            q = p[sel]
            c = q.mean(0)
            axis = np.linalg.svd(q-c, full_matrices=False)[2][0]
            axis *= np.sign(axis[0]*s)                    # from the nose outwards
            t = (q-c)@axis
            t = (t-t.min())/(t.max()-t.min())
            up = unit(np.array([0, 0, 1.])-axis*axis[2])
            v = (q-c)@up
            v = v/np.abs(v).max()
            # At the nose the hairs stand up; along the arch they lie outwards, the upper ones
            # leaning down and the lower ones up, so that they meet in a ridge.
            along[sel] = axis*(.25+.75*smooth(t/.3))[:, None]+up*((1-smooth(t/.25))*1.1-.5*v*smooth(t/.2)-.25*smooth((t-.7)/.3))[:, None]
        k = len(p)
        pts = self.hairs(p, n, along, rng.uniform(*length, k), rng.uniform(*lift, k), m=7, curve=.8, spread=.12)
        return Lock('Brows', pts, radius, live=1., live_points=5, taper=.6, anchor=anchor,
                    grey=self.contrast(g) if grey else None)

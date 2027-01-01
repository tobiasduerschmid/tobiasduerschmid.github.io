"""The outer surface of a head of hair, fitted to the painted outlines of all four views at once.

The surface is a distance from the middle of the skull for every direction (an icosphere of
10,242 directions, 2 degrees apart). Unknown is the thickness of the hair over the bald head. Every pixel of a
painted outline that stands before the background gives one ray that has to touch the surface
without entering it. The thickness is the smoothest one (bending energy) that does this.
"""
import json
import sys

import numpy as np
import scipy.sparse as sp
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
import cv2

from views import CLIP, N, View, form, views

SKIN = 24049
CENTRE = {'captain': (0, 1.7082, .0011), 'sophia': (0, 1.5924, -.0089), 'mara': (0, 1.6473, -.0036), 'malik': (0, 1.7947, -.0082)}
# How thick the hair is where no outline says anything (metres), how strongly each painting counts.
USUAL = {'captain': .018, 'sophia': .018, 'mara': .02, 'malik': .012}
COUNTS = {'front': 1., 'turn': .8, 'left': .55, 'right': .55}
ONLY = {'sophia': {'front': 2.5, 'turn': .35}, 'mara': {'front': 2., 'turn': .35, 'left': 1., 'right': 1.}, 'malik': {'front': 2., 'turn': .3}}
# Rows above which an outline counts less: a pile at the back of the head stands behind the front view's outline and in the side views.
ABOVE = {'mara': {'front': (250, 0), 'turn': (300, 0), 'left': (17, .08), 'right': (17, .08)}}      # the side paintings' frame cuts the pile
# A knot or a pile of hair: its middle on the head's middle plane (read off the two side paintings), how far it stands off, how wide (degrees).
KNOT = {'sophia': ((0, 1.6155, -.0850), .040, 25), 'mara': ((0, 1.7017, -.0760), .050, 30)}
# Mara's pile is as good as round in all four paintings: a ball (middle, radius), measured in the side views.
BALL = {'mara': ((-.008, 1.7230, -.0610), .071)}
BROAD = {'mara': 1.5}        # and wider than deep: the front painting


def unit(v):
    return v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def smooth(x):
    x = np.clip(x, 0., 1.)
    return x*x*(3-2*x)


def icosphere(level):
    g = (1+5**.5)/2
    v = unit(np.array([[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g],
                       [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]], float))
    f = np.array([[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
                  [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]])
    for _ in range(level):
        e = np.sort(f[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), 1)
        u, back = np.unique(e, axis=0, return_inverse=True)
        mid = back.reshape(-1, 3)+len(v)
        v = np.vstack((v, unit(v[u].sum(1))))
        a, b, c = f.T
        x, y, z = mid.T
        f = np.vstack((np.stack((a, x, z), 1), np.stack((x, b, y), 1), np.stack((z, y, c), 1), np.stack((x, y, z), 1)))
    return v, f


class Shell:
    even = .6             # how strongly both sides of the back are held to the same thickness

    def __init__(self, key, level=5):
        self.key = key
        self.c = np.array(CENTRE[key])
        self.d, self.f = icosphere(level)
        self.tree = cKDTree(self.d)
        n = len(self.d)
        e = np.unique(np.sort(self.f[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), 1), axis=0)
        A = sp.coo_matrix((np.ones(2*len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr()
        self.adj = sp.diags(1/np.asarray(A.sum(1)).ravel())@A
        self.lap = sp.eye(n)-self.adj
        self.head = form.corrected(key)[:SKIN]
        self.tri = form.head(key)['parts'][0]
        self.tri = self.tri[(self.tri < SKIN).all(1)]
        self.pinna = form.head(key)['pinna'][:SKIN]
        self.base = self.bald()
        self.t = np.zeros(n)

    def bald(self):
        """Distance to the bald head without its ears."""
        a, b, c = np.moveaxis(self.head[self.tri], 1, 0)
        nrm = np.cross(b-a, c-a)
        vn = np.zeros_like(self.head)
        for k in range(3):
            np.add.at(vn, self.tri[:, k], nrm)
        self.normal = unit(vn)
        q = self.head-self.c
        r = np.linalg.norm(q, axis=1)
        good = (self.pinna < .04) & ((self.normal*q).sum(1)/r > .15)
        tree = cKDTree(q[good]/r[good, None])
        dist, i = tree.query(self.d, k=6)
        w = 1/(dist+.003)**2
        out = (r[good][i]*w).sum(1)/w.sum(1)
        for _ in range(4):
            out = self.adj@out
        return out

    def weights(self, p):
        """Neighbours of a direction and their shares."""
        d = unit(p)
        dist, i = self.tree.query(d, k=4)
        w = 1/(dist+.004)**2
        return i, w/w.sum(-1, keepdims=True)

    def read(self, field, p, *, relative=True):
        i, w = self.weights(p if relative else p-self.c)
        return np.einsum('...k,...k->...', field[i], w) if field.ndim == 1 else np.einsum('...kj,...k->...j', field[i], w)

    @property
    def points(self):
        return self.c+self.d*(self.base+self.t)[:, None]

    def head_mask(self, view, grow=9):
        px, _ = view.project(self.head)
        m = np.zeros((N, N), 'u1')
        for q in np.round(np.clip(px[self.tri], -4000, 6000)).astype('i4'):
            cv2.fillConvexPoly(m, q, 1)
        return cv2.dilate(m, np.ones((grow, grow), 'u1')).astype(bool)

    def rays(self, view, floor):
        """Outline pixels before the background, as rays from the lens."""
        cs, _ = cv2.findContours(view.mask.astype('u1'), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        ring = max(cs, key=len)[:, 0].astype(float)
        k = 15
        s = np.stack([np.convolve(np.r_[ring[-k:, j], ring[:, j], ring[:k, j]], np.ones(2*k+1)/(2*k+1), 'valid') for j in (0, 1)], 1)
        t = unit(np.roll(s, -3, 0)-np.roll(s, 3, 0))
        n = np.stack((t[:, 1], -t[:, 0]), 1)
        inside = lambda q: view.mask[np.clip(q[:, 1], 0, N-1).astype(int), np.clip(q[:, 0], 0, N-1).astype(int)]
        if inside(s+6*n).mean() > .5:
            n = -n
        out = np.round(s+10*n).astype(int)
        # Hair that just reaches the upper border still has its outline there; the turned paintings cut the head off.
        top = 16 if view.name == 'turn' else 3
        ok = (s[:, 0] > 4) & (s[:, 0] < N-5) & (s[:, 1] > top) & (out[:, 0] > 0) & (out[:, 0] < N) & (s[:, 1] < floor)
        solid = self.head_mask(view)
        o = np.clip(out, 0, N-1)
        ok &= ~solid[o[:, 1], o[:, 0]]
        s, n = s[ok][::3], n[ok][::3]
        lens = view.camera['lens']
        d = np.stack(((s[:, 0]/N-.5)/lens, -(s[:, 1]/N-.5)/lens, -np.ones(len(s))), 1)
        q = np.asarray(view.camera['rotation'], float)*[-1, -1, -1, 1]
        return view.eye, unit(form.turned(q, d)), s

    def touch(self, eye, rays, pile=None):
        """Where each ray comes closest to the surface or enters it deepest, and by how much."""
        o = eye-self.c
        near = -(rays@o)
        s = near[:, None]+np.linspace(-.13, .13, 105)[None]
        x = o+rays[:, None]*s[..., None]
        r = np.linalg.norm(x, axis=-1)
        rad = self.read(self.base+self.t, x)
        gap = rad-r
        if pile is not None and self.key in KNOT:      # outline of the pile: it is the pile that touches, not the brow before it
            near = unit(x)@unit(np.array(KNOT[self.key][0])-self.c) > np.cos(np.radians(33))
            gap = np.where(near | ~pile[:, None], gap, gap-.2)
        k = gap.argmax(1)
        rows = np.arange(len(k))
        return x[rows, k], r[rows, k], gap[rows, k]

    def fit(self, pictures, floors, rounds=8, stiff=60., hold=.03, report=True):
        n = len(self.d)
        usual = np.full(n, USUAL[self.key])
        if self.key in KNOT:
            middle, high, wide = KNOT[self.key]
            turn = np.degrees(np.arccos(np.clip(self.d@unit(np.array(middle)-self.c), -1, 1)))
            usual += high*np.exp(-.5*(turn/wide)**2)
        if self.key in BALL:
            middle, radius = BALL[self.key]
            usual = np.full(n, USUAL[self.key])
            b = np.array(middle)-self.c
            squeeze = np.array([1/BROAD.get(self.key, 1.), 1, 1])
            q, b = self.d*squeeze, b*squeeze
            along, size = q@b, (q*q).sum(1)
            inside = along**2-size*(b@b-radius**2)
            ball = np.where((inside > 0) & (along > 0), (along+np.sqrt(np.maximum(inside, 0)))/size, 0)
            usual = np.maximum(usual, ball-self.base)
            for _ in range(3):
                usual = .4*usual+.6*(self.adj@usual)
        counts = {**COUNTS, **ONLY.get(self.key, {})}
        L2 = self.lap@self.lap
        # The back of the head: each side is known from one painting only, and they differ by some millimetres. It is even.
        other = self.tree.query(self.d*[-1, 1, 1])[1]
        w = np.sqrt({"captain": 0.}.get(self.key, self.even))*smooth((.1-self.d[:, 2])/.5)
        even = sp.diags(w)@(sp.eye(n)-sp.coo_matrix((np.ones(n), (np.arange(n), other)), (n, n)))
        E2 = even.T@even
        hold = {'mara': .3}.get(self.key, hold)      # the frame cuts her pile: there the usual round form decides
        all_rays = {name: self.rays(v, floors.get(name, N)) for name, v in pictures.items()}
        self.t = usual.copy()
        for step in range(rounds):
            rows, cols, vals, rhs = [], [], [], []
            count = 0
            for name, (eye, rays, at) in all_rays.items():
                row, less = ABOVE.get(self.key, {}).get(name, (0, 1))
                x, r, gap = self.touch(eye, rays, at[:, 1] < row if name in ('front', 'turn') and row else None)
                gap = np.where(gap < -.15, gap+.2, gap)
                i, w = self.weights(x)
                k = counts[name]*(1/(1+(gap/.008)**2))**.5
                k = k*np.where(at[:, 1] < row, less, 1)
                m = len(r)
                rows.append(np.repeat(np.arange(m)+count, 4)); cols.append(i.ravel()); vals.append((w*k[:, None]).ravel())
                want = r-(self.base[i]*w).sum(1)
                rhs.append(want*k)
                count += m
            A = sp.coo_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), (count, n)).tocsr()
            b = np.concatenate(rhs)
            H = A.T@A+E2+stiff*(L2.T@L2)+hold*hold*sp.eye(n)
            t = spsolve(H.tocsc(), A.T@b+hold*hold*usual)
            self.t = np.maximum(self.t*.3+t*.7, .001)
            if self.key in BALL:                       # beside the pile nothing stands higher than the usual round form
                self.t = np.minimum(self.t, usual*1.15+.003)
        if report:
            for name, (eye, rays, _) in all_rays.items():
                gap = self.touch(eye, rays)[2]
                print(self.key, name, len(rays), 'rays; miss in mm, median %.1f, worst tenth %.1f' % (1000*np.median(abs(gap)), 1000*np.percentile(abs(gap), 90)), flush=True)

    def depth_map(self, view, points=None, faces=None):
        """Distance of the drawn surface at every pixel (a z buffer)."""
        from raster import depth
        p = self.points if points is None else points
        px, z = view.project(p)
        return depth(px, z, self.f if faces is None else faces, N)


FLOORS = {'captain': {'front': 750, 'turn': 800, 'left': 800, 'right': 800},
          'sophia': {'front': 470, 'turn': 760, 'left': 730, 'right': 730},
          'malik': {'front': 430, 'turn': 440, 'left': 640, 'right': 640},
          'mara': {'front': 500, 'turn': 800, 'left': 800, 'right': 800}}

if __name__ == '__main__':
    key = sys.argv[1]
    pics = views(key)
    shell = Shell(key)
    shell.fit(pics, FLOORS.get(key, {}))
    np.save(CLIP/f'film/crew-check/rounds/hair-4/work/{key}-shell.npy', shell.t)
    from PIL import Image
    from views import outline_picture
    cells = []
    for name, v in pics.items():
        z = shell.depth_map(v)
        cells.append(outline_picture(v, z < 1e8))
    Image.fromarray(np.vstack((np.hstack(cells[:2]), np.hstack(cells[2:])))).resize((1900, 1900)).save(CLIP/f'film/crew-check/rounds/hair-4/work/{key}-shell.jpg')
    print('thickness mm', np.round(1000*np.percentile(shell.t, [0, 5, 25, 50, 75, 95, 100]), 1))

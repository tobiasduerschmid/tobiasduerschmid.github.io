"""Mara: dense, dark, curly hair gathered up loosely to the top of the back of the head, where
it ends in a pile of curls. The hair on the scalp keeps its waves on the way up. Defined
ringlets hang beside the face and at the nape. The headset on her right ear sits in the hair:
hair goes round its cup.
"""
import numpy as np

from base import Stored, ASSETS
from craft import Lock, Surface, comb, hang, resample, gather, owners, wander, curl, unit, smooth, frames
from facial import Face
from style import Base

R = .09
TIE_AT = (180, 52)
TIE_R = .03


class Style(Base):
    colour = (.012, .008, .0062)     # nearly black, with the brown the paintings show where the light lies on it

    def __init__(self, head, count=None, seed=11):
        super().__init__(head, count or 56000, seed)
        self.tie_skin = self.skin_point(*TIE_AT)
        self.axis = unit(self.tie_skin-self.scalp.centre)
        self.tie = self.tie_skin+self.axis*.02

    def to_tie(self, p):
        d = unit(p-self.scalp.centre)
        return R*np.arccos(np.clip(d@self.axis, -1, 1))

    def thickness(self, q):
        return .019+.016*smooth((.24-self.to_tie(q))/.1)

    def body(self, count, band=None):
        rng, sc = self.rng, self.scalp
        roots, normals, inside = sc.roots(count, rng, band=band)
        n = len(roots)
        big = rng.choice(n, max(8, n//90), replace=False)
        own = owners(roots, roots[big])
        fine = rng.choice(n, max(8, n//12), replace=False)
        own_fine = owners(roots, roots[fine], own, own[fine])
        per = lambda lo, hi: rng.uniform(lo, hi, len(big))[own]
        start = self.to_tie(roots)
        level = per(.45, 1.)*rng.uniform(.85, 1., n)
        lift = .004*rng.uniform(.6, 1.2, n)

        def steer(p, s, nrm):
            return self.round_ears(p, unit(self.tie_skin-p), .35, .035, .02)

        def height(q, s):
            near = self.to_tie(q)
            rank = np.clip((start-near)/np.maximum(start+inside*.8+.012-near, 1e-4), 0, 1)
            return np.maximum(self.thickness(q)*rank*level, lift*smooth(s/.012))+.0003

        path, used = comb(self.surface, roots, steer, height, np.full(n, .36), ds=.004,
                          stop=lambda q, s: self.to_tie(q) < TIE_R)
        end = path[np.arange(n), used-1]
        arrived = self.to_tie(end) < TIE_R+.012
        m = 36
        pts, total = resample(path, used, m, soften=1.)
        # Curly hair pulled up keeps a wave: neighbouring locks swing together.
        t, a, b = frames(pts)
        f, nrm, h = self.surface.foot(pts.reshape(-1, 3))
        lateral = unit(np.cross(t.reshape(-1, 3), nrm)).reshape(pts.shape)
        s = np.linspace(0, 1, m)[None, :]*total[:, None]
        phase = per(0, 6.3)
        # Loose natural curls drawn up: every lock keeps its own slow wave (no two alike in length),
        # sideways and in height, so the surface is soft and uneven, not crimped.
        # The waves lie as rings round the tie, so neighbouring locks rise and fall nearly together.
        turn = 2*np.pi*self.to_tie(pts.reshape(-1, 3)).reshape(pts.shape[:2])/.043+(phase*.35-1.1)[:, None]+1.3*np.sin(roots[:, 0]*37+roots[:, 2]*23)[:, None]
        calm = smooth(s/.015)*smooth((total[:, None]-s)/.02)
        pts = pts+lateral*(np.sin(turn)*calm*(.0058*per(.5, 1.4))[:, None])[..., None]
        pts = pts+nrm.reshape(pts.shape)*(np.cos(turn)*calm*(.0042*per(.6, 1.3))[:, None])[..., None]
        u = np.linspace(0, 1, m)
        pts = gather(pts, fine[own_fine], pts, .6*smooth(u/.12), rng.uniform(.5, 1., n))
        pts = gather(pts, big[own], pts, .68*smooth(u/.2), rng.uniform(.5, 1., n))
        stray = rng.random(n) < .05
        pts = wander(pts, rng, np.where(stray, .003, .0009)*rng.uniform(.5, 1.5, n), waves=2.5)
        self.surface.keep_out(pts[:, 1:], .0005)
        keep = arrived | (total < .07)
        # The pile: every lock that arrives goes on as a curl of its own, up, out and over.
        g = len(big)
        e1 = unit(np.cross(self.axis, [1., 0, 0]))
        e2 = np.cross(self.axis, e1)
        ang, tilt = rng.uniform(0, 2*np.pi, g), rng.uniform(.05, 1.25, g)
        out = (np.cos(tilt)[:, None]*self.axis+np.sin(tilt)[:, None]*(np.cos(ang)[:, None]*e1+np.sin(ang)[:, None]*e2))[own]
        sel = np.flatnonzero(arrived)
        length = (rng.uniform(.075, .135, g)[own]*rng.uniform(.85, 1.1, n))[sel]
        begin = self.tie+(end[sel]-self.tie)*.6
        path2, used2 = hang(self.surface, begin, out[sel]+rng.normal(0, .08, (len(sel), 3)), length,
                            ds=.003, gravity=.45, stiff=.9, least=.004)
        pile, _ = resample(path2, used2, 34, soften=.8)
        pile = curl(pile, (rng.uniform(.008, .0135, g)[own]*rng.uniform(.8, 1.15, n))[sel],
                    (rng.uniform(2., 3.4, g)[own])[sel], (rng.uniform(0, 6.3, g)[own]+rng.normal(0, .25, n))[sel], grow=.12)
        first = np.full(g, -1)
        first[own[sel][::-1]] = np.arange(len(sel))[::-1]
        u2 = np.linspace(0, 1, 34)
        pile = gather(pile, first[own[sel]], pile, .78*smooth(u2/.25), rng.uniform(.7, 1., len(sel)))
        pile = wander(pile, rng, .0008*rng.uniform(.5, 2., len(sel)), waves=3)
        return roots[keep], inside[keep], pts[keep], pile

    def under(self, p, inside):
        return .4*self.thickness(p)*smooth((inside-.018)/.025)-.0015

    def solids(self):
        """The middle of the pile: a dark dome the curls stand on."""
        e1 = unit(np.cross(self.axis, [1., 0, 0]))
        e2 = np.cross(self.axis, e1)
        a, b = np.meshgrid(np.linspace(0, 2*np.pi, 20, endpoint=False), np.linspace(0, .5*np.pi, 7), indexing='ij')
        v = self.tie-self.axis*.012+.046*np.cos(b)[..., None]*(np.cos(a)[..., None]*e1+np.sin(a)[..., None]*e2)+(.045*np.sin(b))[..., None]*self.axis
        i, j = np.meshgrid(np.arange(20), np.arange(6), indexing='ij')
        q = lambda x, y: ((x % 20)*7+y).ravel()
        f = np.concatenate((np.stack((q(i, j), q(i+1, j), q(i+1, j+1)), 1), np.stack((q(i, j), q(i+1, j+1), q(i, j+1)), 1)))
        return [(v.reshape(-1, 3), f)]

    def locks(self):
        rng, sc = self.rng, self.scalp
        roots, inside, pts, pile = self.body(self.count)
        edge = inside < .012
        more = self.body(self.count//5, band=.022)
        self.edge = sc.roots(self.count//2, rng, edge=.004)
        down = np.array([0, 0, -1.])
        # Ringlets beside the face and at the nape: each a thin, defined spiral of a few dozen
        # hairs, with single hairs that leave it.
        ring, ring_w = self.wisps(lambda r, d: (d < .014) & (sc.angles(r)[0] > 34) & (sc.angles(r)[0] < 62) & (sc.angles(r)[1] > -26),
                                  clumps=13, per_clump=26, m=48, cores=(5, 8), ragged=.3, tight=(.6, .95), core_hold=(.72, .95),
                                  length=lambda az, side: rng.uniform(.06, .135),
                                  heading=lambda az, side, n: n*.5+np.array([side*.18, -.3, -.8]),
                                  gravity=.9, stiff=.82, off=(.0018, .005), wave=(.005, 3.6), outward=.03, swing=.2)
        nape, nape_w = self.wisps(lambda r, d: (d < .010) & (sc.angles(r)[0] > 100),
                                  clumps=18, per_clump=18, m=48, cores=(3, 6), ragged=.4, tight=(.6, .95), core_hold=(.72, .95),
                                  length=lambda az, side: rng.uniform(.035, .09),
                                  heading=lambda az, side, n: n*.5+down,
                                  gravity=.9, stiff=.8, off=(.002, .006), wave=(.0048, 2.6), swing=.2)
        ring, ring_w = np.concatenate((ring, nape)), np.concatenate((ring_w, nape_w))

        def lean(r, n):
            return unit(unit(self.tie_skin-r)+n*rng.uniform(.1, .7, (len(r), 1))+rng.normal(0, .35, r.shape))
        baby = self.fine(lean, length=(.008, .03), share=.7)
        f = Face(self.head, rng)
        return [f.epic_brows('Eyebrows_M_SlightArch+Eyebrows_M_Thick', (42e-6, 10e-6)),
                Lock('Sweep', pts[~edge], live=.4, live_points=20),
                Lock('Hairline', np.concatenate((pts[edge], more[2])), live=.5, live_points=20),
                Lock('Loops', pile[::2], (44e-6, 14e-6), live=.4, live_points=22),
                Lock('Curls', ring, (60e-6, 12e-6), ring_w, live=1., live_points=34, taper=.25, thin=True),
                Lock('Fine hair', baby, (28e-6, 4e-6), live=.8, live_points=6, taper=.7, thin=True)]

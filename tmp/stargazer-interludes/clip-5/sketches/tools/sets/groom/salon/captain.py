"""The Captain: thick silver hair of medium length, swept up and back from the forehead in
large waves, parted low on his right. It lies over the tops of the ears and ends, layered
and uneven, at the nape.
"""
import numpy as np

from craft import Lock, comb, resample, gather, owners, wander, unit, smooth, frames
from style import Base
from facial import Face

R = .1
PART_X = -.034       # the parting, on his right


class Style(Base):
    drops = ('Jaw', 'Chin', 'Lower beard')

    def __init__(self, head, count=None, seed=11):
        super().__init__(head, count or 60000, seed, over_ear=True)
        self.nape = head.origin+[0, .07, -.32]     # far below: the hair at the back runs down side by side
        self.crown = self.skin_point(180, 40)

    def thickness(self, q):
        """How high the top of the hair stands over the skin: most over the forehead, least at the nape."""
        az, el, _ = self.scalp.angles(q)
        top = smooth((el-5)/45)
        front = smooth((70-az)/60)*top
        back = smooth((az-95)/40)*smooth((el+45)/30)
        return .010+.009*top+.004*front+.012*back

    def body(self, count, band=None):
        rng, sc = self.rng, self.scalp
        roots, normals, inside = sc.roots(count, rng, band=band)
        n = len(roots)
        o = self.head.origin
        side = np.where(roots[:, 0] > PART_X+.004*np.sin(roots[:, 1]*140)+rng.normal(0, .0025, n), 1, -1)
        parted = smooth((.03-(roots[:, 1]-o[1]))/.05)
        big = rng.choice(n, max(8, n//150), replace=False)
        own = owners(roots, roots[big], side, side[big])
        fine = rng.choice(n, max(8, n//16), replace=False)
        own_fine = owners(roots, roots[fine], own, own[fine])
        per = lambda lo, hi: rng.uniform(lo, hi, len(big))[own]
        az, el, _ = sc.angles(roots)
        top = smooth((el-5)/45)
        front = smooth((60-az)/40)*smooth((el-8)/15)
        level = per(.75, 1.)*rng.uniform(.9, 1., n)
        over_ear = self.drapes(roots, az)
        # Longest on top, shorter down the sides and at the nape; no two locks end alike.
        length = (.105+.055*top+.01*front)*per(.88, 1.12)*rng.uniform(.93, 1.04, n)
        length *= .5+.5*smooth((el+60)/30)
        down = np.array([0, 0, -1.])

        def steer(p, s, nrm):
            # Back over the top, and down where the head itself faces back.
            faces_back = smooth(nrm[:, 1]/.75)[:, None]
            back = np.array([0, 1., -.12])*(1-faces_back)+np.array([0, .15, -1.])*faces_back
            # On top the hair goes across to his left as it goes back; right of the parting it falls to the right.
            sweep = np.stack((np.where(side > 0, 1.3, -.9), np.full(n, .0), np.zeros(n)), 1)
            d = back+sweep*(top*parted*(1-.6*smooth(s/.09)))[:, None]
            # Over the forehead it first stands up and forward, then turns back: the crest of the wave.
            d = d-back*(.6*front*(1-smooth(s/.012)))[:, None]
            # At the sides it runs back level before it drops behind the ear.
            flat = (smooth((az-45)/25)*smooth((-el+10)/25)*(1-smooth(s/.05)))[:, None]
            d = d+flat*np.array([0, 1., .25])
            return self.drape(p, d, over_ear)

        def height(q, s):
            rise = smooth(s/(.022+.014*front))
            sink = 1-.55*smooth((s/length-.72)/.28)     # the ends tuck under the hair that lies over them      # the ends turn out a little
            return self.thickness(q)*self.close_at_ears(q, .15)*level*rise*sink*(1+.3*front*(1-smooth(s/.07)))+.0004

        # The cut: nothing hangs lower than a soft, uneven line above the collar.
        cut = o[2]-.08+per(-.014, .012)+rng.normal(0, .004, n)
        path, used = comb(self.surface, roots, steer, height, length, ds=.004, stop=lambda q, s: q[:, 2] < cut)
        m = 40
        pts, total = resample(path, used, m, soften=1.)
        # Waves: neighbouring locks swing together, so the phase follows the place on the head.
        t, a, b = frames(pts)
        f, nrm, h = self.surface.foot(pts.reshape(-1, 3))
        lateral = unit(np.cross(t.reshape(-1, 3), nrm)).reshape(pts.shape)
        s = np.linspace(0, 1, m)[None, :]*total[:, None]
        phase = roots[:, 0]*22+roots[:, 2]*14+per(-.15, .15)
        swing = np.sin(2*np.pi*s/.085+phase[:, None])*smooth(s/.02)
        amp = (.008+.004*top)*per(.8, 1.25)
        pts = pts+lateral*(swing*amp[:, None])[..., None]
        pts = pts+nrm.reshape(pts.shape)*(np.cos(2*np.pi*s/.085+phase[:, None])*smooth(s/.03)*.0045*level[:, None])[..., None]
        u = np.linspace(0, 1, m)
        pts = gather(pts, fine[own_fine], pts, .6*smooth(u/.15), rng.uniform(.5, 1., n))
        pts = gather(pts, big[own], pts, .52*smooth(u/.25), rng.uniform(.5, 1., n))
        stray = rng.random(n) < .035
        self.stray = stray
        pts = wander(pts, rng, np.where(stray, .0045, .0008)*rng.uniform(.5, 1.5, n), waves=1.6)
        self.surface.keep_out(pts[:, 1:], .0006)
        # Silver: most of it grey, whiter at the temples, with locks of darker hair left in it.
        temple = smooth((az-25)/30)*smooth((95-az)/20)
        low = smooth((-el-25)/30)             # under the back and at the nape more of the dark is left
        silver = per(0, 1) < .68+.25*temple-.4*low
        grey = np.clip(np.where(silver, per(.55, 1.), per(.0, .22))+rng.normal(0, .1, n), 0, 1)
        return roots, normals, inside, pts, grey

    def under(self, p, inside):
        return .42*self.thickness(p)*smooth((inside-.02)/.03)-.0015

    def locks(self):
        rng, sc = self.rng, self.scalp
        roots, normals, inside, pts, grey = self.body(self.count)
        loose_ones = self.stray
        edge = (inside < .012) & ~loose_ones
        more = self.body(self.count//5, band=.022)
        self.edge = sc.roots(self.count//2, rng, edge=.004)
        down = np.array([0, 0, -1.])

        def lean(r, n):
            back = np.array([0, 1., -.3])
            out = unit(back+n*rng.uniform(.1, .6, (len(r), 1))+rng.normal(0, .25, r.shape))
            return out
        baby = self.fine(lean, length=(.006, .03))
        hair = [Lock('Waves', pts[~edge & ~loose_ones], (50e-6, 17e-6), grey=grey[~edge & ~loose_ones], live=.4, live_points=22),
                Lock('Flyaways', pts[loose_ones], (36e-6, 10e-6), grey=grey[loose_ones], live=1., live_points=18),
                Lock('Hairline', np.concatenate((pts[edge], more[3])), (46e-6, 12e-6),
                     grey=np.concatenate((grey[edge], more[4])), live=.5, live_points=20),
                Lock('Fine hair', baby, (26e-6, 4e-6), grey=rng.uniform(.2, 1., len(baby)), live=.8, live_points=6, taper=.7)]
        return hair+self.face()

    def face(self):
        """Short full beard, white on chin and jaw; a darker moustache; stubble up the cheeks."""
        rng = self.rng
        f = Face(self.head, rng)
        out = [f.epic_brows('Eyebrows_M_Unruly', (42e-6, 9e-6), grey=True)]
        p, n, anchor, g = f.sow(('Moustache',), 170)
        x = p[:, 0]
        along = np.stack((np.sign(x)*(.25+np.abs(x)*38), np.full(len(p), -.1), np.full(len(p), -1.)), 1)
        out.append(Lock('Moustache', f.hairs(p, n, along, rng.uniform(.006, .011, len(p)), rng.uniform(.15, .4, len(p)), m=8, spread=.15),
                        (44e-6, 8e-6), live=.75, live_points=5, taper=.5, anchor=anchor, grey=f.contrast(g*.8)))
        p, n, anchor, g = f.sow(('Under lip',), 130)
        out.append(Lock('Under lip', f.hairs(p, n, [0, -.2, -1.], rng.uniform(.004, .008, len(p)), rng.uniform(.2, .5, len(p))),
                        (46e-6, 10e-6), live=.8, live_points=5, taper=.5, anchor=anchor, grey=f.contrast(g*.8)))
        p, n, anchor, g = f.sow(('Chin', 'Beard', 'Lower beard', 'Jaw'), 80)
        chin = smooth(1-np.abs(p[:, 0])/.035)
        thin = rng.random(len(p)) < .4+.6*smooth(1-np.abs(p[:, 0])/.05)       # full on the chin, sparser up the jaw
        p, n, g, chin, anchor = p[thin], n[thin], g[thin], chin[thin], (anchor[0][thin], anchor[1][thin])
        along = np.stack((np.sign(p[:, 0])*.12, np.full(len(p), -.3), np.full(len(p), -1.)), 1)
        out.append(Lock('Beard', f.hairs(p, n, along, (.0045+.0045*chin)*rng.uniform(.7, 1.3, len(p)), rng.uniform(.25, .65, len(p)), m=8, spread=.3),
                        (47e-6, 9e-6), live=.6, live_points=5, taper=.5, anchor=anchor, grey=f.contrast(g*1.3+.15+.3*chin)))
        p, n, anchor, g = f.sow(('Sideburns',), 22)
        out.append(Lock('Sideburns', f.hairs(p, n, [0, .2, -1.], rng.uniform(.0015, .0035, len(p)), rng.uniform(.3, .8, len(p)), m=5, spread=.35),
                        (46e-6, 14e-6), live=.6, live_points=4, taper=.5, anchor=anchor, grey=f.contrast(g+.2)))
        return out

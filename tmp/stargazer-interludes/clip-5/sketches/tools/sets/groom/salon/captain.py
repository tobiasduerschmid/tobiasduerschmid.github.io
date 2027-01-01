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
WAVE = .058          # from one ridge of a wave to the next


class Style(Base):
    colour = (.013, .011, .010)      # the hairs of beard and brows that are still dark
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
        level = per(.6, 1.)*rng.uniform(.9, 1., n)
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
        cut = o[2]-.066+per(-.012, .012)+rng.normal(0, .004, n)
        path, used = comb(self.surface, roots, steer, height, length, ds=.004, stop=lambda q, s: q[:, 2] < cut)
        m = 40
        pts, total = resample(path, used, m, soften=1.)
        # Waves: long S-waves that run back over the whole head. Their ridges lie at fixed places
        # on the head (rings round the forehead, WAVE apart), so neighbouring locks rise and fall
        # together: a ridge catches the light, the trough behind it is dark. In the trough the
        # locks also swing sideways, which is the S seen from above.
        f, nrm, h = self.surface.foot(pts.reshape(-1, 3))
        nrm = nrm.reshape(pts.shape)
        lateral = unit(np.cross(unit(np.gradient(pts, axis=1)), nrm))
        s = np.linspace(0, 1, m)[None, :]*total[:, None]
        ray = unit(pts-sc.centre)
        ring = R*np.arccos(np.clip(ray@unit(np.array([0, -1., .35])), -1, 1))
        phase = 2*np.pi*ring/WAVE+per(-.8, .8)[:, None]+1.6*np.sin(roots[:, 0]*31+roots[:, 2]*17)[:, None]
        pts = pts+nrm*(np.cos(phase)*smooth(s/.03)*(.0048*level[:, None]))[..., None]
        pts = pts+lateral*(np.sin(phase)*smooth(s/.02)*((.008+.003*top)*per(.7, 1.3))[:, None])[..., None]
        u = np.linspace(0, 1, m)
        pts = gather(pts, fine[own_fine], pts, .6*smooth(u/.15), rng.uniform(.5, 1., n))
        pts = gather(pts, big[own], pts, .7*smooth(u/.25), rng.uniform(.5, 1., n))
        stray = rng.random(n) < .035
        self.stray = stray
        pts = wander(pts, rng, .0008*rng.uniform(.5, 1.5, n), waves=1.6)
        # Loose hairs leave the waves in long smooth arcs.
        pts[stray] = wander(pts[stray], rng, (.005*rng.uniform(.4, 1.5, n)*np.clip(total/.12, 0, 1))[stray], waves=.7)
        self.surface.keep_out(pts[:, 1:], .0006)
        # Silver: most of it grey, whiter at the temples, with locks of darker hair left in it.
        temple = smooth((az-25)/30)*smooth((95-az)/20)
        low = smooth((-el-25)/30)             # under the back and at the nape more of the dark is left
        # Salt and pepper: every hair is either white or still dark. A lock differs from the next
        # in how many of its hairs are white, so silver locks lie beside dark ones without spots.
        kind = per(0, 1)
        share = np.where(kind < .45, per(.08, .3), np.where(kind < .7, per(.35, .6), per(.72, .95)))
        share = np.clip(share+.3*temple+.12*front-.3*low, .04, .96)
        grey = np.where(rng.random(n) < share, rng.uniform(.8, 1., n), rng.uniform(0, .12, n))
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
        baby = self.fine(lean, length=(.005, .02), share=.35)
        hair = [Lock('Waves', pts[~edge & ~loose_ones], (50e-6, 17e-6), grey=grey[~edge & ~loose_ones], live=.4, live_points=22),
                Lock('Flyaways', pts[loose_ones], (36e-6, 10e-6), grey=grey[loose_ones], live=.6, live_points=30, thin=True),
                Lock('Hairline', np.concatenate((pts[edge], more[3])), (46e-6, 12e-6),
                     grey=np.concatenate((grey[edge], more[4])), live=.5, live_points=20),
                Lock('Fine hair', baby, (26e-6, 4e-6), grey=rng.uniform(.2, 1., len(baby)), live=.8, live_points=6, taper=.7, thin=True)]
        return hair+self.face()

    def face(self):
        """Short full beard, white on chin and jaw; a darker moustache; stubble up the cheeks."""
        rng = self.rng
        f = Face(self.head, rng)
        out = [f.epic_brows('Eyebrows_M_Unruly', (32e-6, 6e-6), grey=True)]
        # Beard and moustache stand where they are painted, as dense, as white and lying the way they are painted.
        def grown(name, regions, per_cm2, length, radius, down, lift, sparse=.0, dark=False, only=None, most=1., **more):
            p, n, anchor, _ = f.sow(regions, per_cm2)
            hair, white, along = f.painted(anchor, dark)
            white = np.minimum(white, most)
            if only is not None:
                hair = hair*only(p)
            keep = rng.random(len(p)) < np.clip(hair, sparse, 1)
            p, n, anchor, white, along, hair = p[keep], n[keep], (anchor[0][keep], anchor[1][keep]), white[keep], along[keep], hair[keep]
            down = down(p)
            along = unit(along*np.sign((along*down).sum(1)+1e-9)[:, None]*.6+unit(down))
            k = len(p)
            out.append(Lock(name, f.hairs(p, n, along, length(p, hair)*rng.uniform(.7, 1.25, k), rng.uniform(*lift, k), **more), radius,
                            live=.8, live_points=6, taper=.5, anchor=anchor, grey=f.contrast(white, share=white), thin=True))
        chin = lambda p: smooth(1-np.abs(p[:, 0])/.034)
        grown('Moustache', ('Moustache',), 230, lambda p, h: .0038+.0028*h, (52e-6, 9e-6),
              lambda p: np.stack((np.sign(p[:, 0])*(.25+np.abs(p[:, 0])*38), np.full(len(p), -.1), np.full(len(p), -1.)), 1), (.1, .3), dark=True, most=.3, m=8, spread=.2, bend=.25)
        grown('Under lip', ('Under lip',), 300, lambda p, h: .0032+.0018*h, (52e-6, 9e-6), lambda p: np.tile([0, -.2, -1.], (len(p), 1)), (.15, .4), dark=True, most=.25, sparse=.8, bend=.25)
        grown('Beard', ('Chin', 'Beard', 'Lower beard', 'Jaw'), 185, lambda p, h: .0018+(.0014+.0022*chin(p))*h, (58e-6, 9e-6),
              lambda p: np.stack((np.sign(p[:, 0])*.12, np.full(len(p), -.3), np.full(len(p), -1.)), 1), (.2, .5), sparse=.09, only=lambda p: .5+.5*smooth((.047-np.abs(p[:, 0]))/.016), m=8, spread=.35, bend=.35)
        grown('Sideburns', ('Sideburns',), 120, lambda p, h: .002+.0015*h, (36e-6, 8e-6), lambda p: np.tile([0, .2, -1.], (len(p), 1)), (.2, .6), sparse=.05, m=5, spread=.35)
        return out

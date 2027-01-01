"""Sophia: dark, straight hair parted in the middle and drawn back, loosely, to a knot high at
the back of the head. A thin fringe of separate strands falls from the parting to the brows
and curves away to both sides; a few long fine strands hang in front of the ears and at the nape.
"""
import numpy as np

from craft import Lock, Surface, comb, hang, resample, gather, owners, wander, sway, curl, unit, smooth
from facial import Face
from style import Base, direction

R = .09             # the radius distances along the scalp are measured on
KNOT_AT = (180, 25) # az, el of the middle of the knot (laid over the side paintings: 10 cm behind and 6 cm above the middle of the skull)
KNOT_R = .029       # radius of the knot's ring
KNOT_TUBE = .023    # half thickness of the twisted rope the knot is wound from


class Style(Base):
    # What a deep mass of her hair returns: a very dark brown, as the paintings show it where
    # the key light lies on it (measured there: about .045, .021, .014 on the lit crown).
    colour = (.011, .0072, .0058)

    def __init__(self, head, count=None, seed=11):
        super().__init__(head, count or 64000, seed, over_ear=True)
        c = self.scalp.centre
        kd = direction(*KNOT_AT)
        skin = head.v[self.scalp.inside > 0]
        self.knot_skin = skin[np.argmax((skin-c)@kd-3*np.linalg.norm(np.cross(skin-c, kd), axis=1))]
        self.axis = unit(self.knot_skin-c)
        self.knot = self.knot_skin+self.axis*KNOT_TUBE*.4
        e1 = unit(np.cross(self.axis, [0, 0, 1.]))
        self.e = e1, np.cross(self.axis, e1)

    def to_knot(self, p):
        d = unit(p-self.scalp.centre)
        return R*np.arccos(np.clip(d@unit(self.knot_skin-self.scalp.centre), -1, 1))

    def thickness(self, q):
        """How thick the layer of hair lies at a place: it grows towards the knot, where all of it meets."""
        return .021+.010*smooth((.17-self.to_knot(q))/.09)

    def body(self, count, band=None):
        rng, sc = self.rng, self.scalp
        roots, normals, inside = sc.roots(count, rng, band=band)
        n = len(roots)
        side = np.where(roots[:, 0]+.0015*np.sin(roots[:, 1]*90) > 0, 1, -1)
        # Locks: hair that grows together goes together. Two sizes, as fingers and a comb leave them.
        big = rng.choice(n, max(8, n//110), replace=False)
        halves = np.where(smooth((75-sc.angles(roots)[0])/30)*smooth((.05-inside)/.03) > .15, side, 0)   # locks never reach across the parting
        own = owners(roots, roots[big], halves, halves[big])
        fine = rng.choice(n, max(8, n//14), replace=False)
        own_fine = owners(roots, roots[fine], own, own[fine])
        per = lambda lo, hi: rng.uniform(lo, hi, len(big))[own]
        start = self.to_knot(roots)
        level = per(.55, 1.)*rng.uniform(.85, 1., n)
        az, el, _ = sc.angles(roots)
        # In front of the knot the hair leaves the parting sideways before it turns back.
        # The parting is only a few centimetres long. Behind it the hair goes straight back and covers the middle.
        parted = smooth((75-az)/30)*smooth((el-15)/20)*smooth((.05-inside)/.03)
        over_ear = self.drapes(roots, az)
        lift = (.0025+.004*parted*per(.8, 1.2))*rng.uniform(.8, 1.1, n)
        # Hair drawn back loosely keeps its own spring on top of the head: it rises from the
        # parting before it turns back, more in one lock than in the next.
        spring = .0*per(.6, 1.2)

        def steer(p, s, nrm):
            d = unit(self.knot_skin-p)
            away = np.stack((side*1., np.full(n, .3), np.full(n, -.35)), 1)
            w = (.65*parted*(1-smooth(s/.05)))[:, None]
            d = d*(1-w)+unit(away)*w
            return self.drape(p, d, over_ear)

        def height(q, s):
            near = self.to_knot(q)
            rank = np.clip((start-near)/np.maximum(start+inside*.8+.012-near, 1e-4), 0, 1)
            top = smooth((sc.angles(q)[1]-28)/30)*smooth(s/.02)
            return np.maximum(self.thickness(q)*rank*level*self.close_at_ears(q, .15)+spring*top, lift*smooth(s/.008))+.0003

        reach = np.full(n, .40)
        path, used = comb(self.surface, roots, steer, height, reach, ds=.004,
                          stop=lambda q, s: self.to_knot(q) < KNOT_R+.012)
        arrived = self.to_knot(path[np.arange(n), used-1]) < KNOT_R+.02
        # The knot: the gathered hair is twisted into a rope and wound into a ring.
        e1, e2 = self.e
        last = path[np.arange(n), used-1]-self.knot
        theta0 = np.arctan2(last@e2, last@e1)
        turns = per(.9, 1.5)*rng.uniform(.95, 1.05, n)
        ring = KNOT_R*per(.92, 1.1)
        loose = (rng.random(len(big)) < .16)[own]
        ring = np.where(loose, ring*per(1.15, 1.5)*rng.uniform(.95, 1.05, n), ring)
        # Three thick strands twisted round each other, as a knot is made: each lock belongs to one.
        rope = 2*np.pi*rng.integers(0, 3, len(big))[own]/3
        sub, sub_at = KNOT_TUBE*.42*np.sqrt(rng.random(n)), per(0, 6.3)+rng.normal(0, .5, n)
        tilt = per(-.5, .5)
        steps = int(1.8*2*np.pi*KNOT_R*1.2/.004)
        phi = np.arange(1, steps+1)[None, :]*.004/ring[:, None]
        used_knot = np.minimum(steps, (turns*2*np.pi*ring/.004).astype(int))*arrived
        theta = theta0[:, None]+phi
        psi = rope[:, None]+1.25*phi
        cx = KNOT_TUBE*.56*np.cos(psi)+(sub*np.cos(sub_at))[:, None]
        cy = KNOT_TUBE*.56*np.sin(psi)+(sub*np.sin(sub_at))[:, None]
        # Start where the hair arrives (outside, close to the head), then wind in.
        grow = smooth(phi/1.2)
        rad = ring[:, None]+cx*grow+(1-grow)*(np.linalg.norm(last, axis=1)[:, None]-ring[:, None])
        up = cy*.8*grow+(1-grow)*(last@self.axis)[:, None]+tilt[:, None]*ring[:, None]*np.sin(theta)*grow
        coil = self.knot+rad[..., None]*(np.cos(theta)[..., None]*e1+np.sin(theta)[..., None]*e2)+up[..., None]*self.axis
        both = np.concatenate((path, coil), 1)
        col = np.arange(both.shape[1])[None, :]
        src = np.where(col < used[:, None], col, path.shape[1]+col-used[:, None])
        src = np.clip(src, 0, both.shape[1]-1)
        both = both[np.arange(n)[:, None], src]
        m = 56
        pts, length = resample(both, used+used_knot, m, soften=1.1)
        # Locks hold together from a little after the root.
        u = np.linspace(0, 1, m)
        pts = gather(pts, fine[own_fine], pts, .55*smooth(u/.12), rng.uniform(.5, 1., n))
        pts = gather(pts, big[own], pts, .5*smooth(u/.2)+.25*smooth((u-.55)/.2), rng.uniform(.4, 1., n))
        # Drawn back by hand: whole locks wander a little and cross, single hairs a little more.
        long = np.clip(length/.16, 0, 1)**1.5          # a short hair cannot swing as far as a long one
        pts = sway(pts, own, rng, .0034*per(.4, 1.5)*long, waves=1.5, centre=sc.centre, lift=.3)
        # One small lock in twelve was not caught by the hand at all and lies loosely over the rest.
        free = (rng.random(len(fine)) < .085)[own_fine]
        pts = sway(pts, own_fine, rng, np.where(free, .0055, .0012)*long, waves=1.7)
        # The knot is twisted and pinned by hand: its locks loop and cross, and ends stand out of it.
        in_knot = smooth((u[None, :]-(used/np.maximum(used+used_knot, 1))[:, None])/.08)[..., None]*arrived[:, None, None]
        pts = pts+(sway(pts, own, rng, .008, waves=1.7, root_free=.01, centre=sc.centre, lift=.5)-pts)*in_knot
        pts = pts+(sway(pts, own_fine, rng, .003, waves=2.6, root_free=.01)-pts)*in_knot
        stray = rng.random(n) < .03
        pts = wander(pts, rng, .0007*rng.uniform(.5, 1.5, n), waves=1.6)
        # Loose hairs stand off in long smooth arcs (no crinkle: her hair is straight).
        pts[stray] = wander(pts[stray], rng, (.0055*rng.uniform(.4, 1.5, n)*long)[stray], waves=.7)
        pts[stray] += (wander(pts[stray], rng, .012, waves=1.1, root_free=.01)-pts[stray])*in_knot[stray]
        self.surface.keep_out(pts[:, 1:], .0005)
        keep = arrived | (length < .07)
        self.stray = stray[keep]
        return roots[keep], normals[keep], inside[keep], pts[keep]

    def under(self, p, inside):
        lift = .4*self.thickness(p)*smooth((inside-.018)/.025)-.0015
        az, el, _ = self.scalp.angles(p)
        # Along the middle of the head the hair starts at the skin on both sides: nothing may stand there.
        lift = np.where((az < 100) & (el > 10), np.minimum(lift, -.001+.5*np.maximum(np.abs(p[:, 0])-.003, 0)), lift)
        return lift

    def solids(self):
        """The inside of the knot: a dark ring that the wound hair covers."""
        e1, e2 = self.e
        a, b = np.meshgrid(np.linspace(0, 2*np.pi, 28, endpoint=False), np.linspace(0, 2*np.pi, 12, endpoint=False), indexing='ij')
        r = KNOT_R+KNOT_TUBE*.55*np.cos(b)
        v = self.knot+r[..., None]*(np.cos(a)[..., None]*e1+np.sin(a)[..., None]*e2)+(KNOT_TUBE*.6*np.sin(b))[..., None]*self.axis
        i, j = np.meshgrid(np.arange(28), np.arange(12), indexing='ij')
        q = lambda x, y: ((x % 28)*12+(y % 12)).ravel()
        f = np.concatenate((np.stack((q(i, j), q(i+1, j), q(i+1, j+1)), 1), np.stack((q(i, j), q(i+1, j+1), q(i, j+1)), 1)))
        return [(v.reshape(-1, 3), f)]

    def locks(self):
        rng, sc = self.rng, self.scalp
        roots, normals, inside, pts = self.body(self.count)
        loose_ones = self.stray
        edge = (inside < .012) & ~loose_ones
        # Twice the hair in the first two centimetres: a hairline is seen against bare skin.
        more = self.body(self.count//5, band=.022)[3]
        self.edge = sc.roots(self.count//2, rng, edge=.004)
        down = np.array([0, 0, -1.])
        # The fringe: thin separate locks from the front of the parting. In the middle they fall
        # nearly straight to the brows and leave the forehead open between them; towards the
        # temples they are longer and sweep outwards.
        fringe, fringe_w = self.wisps(lambda r, d: (d < .014) & (sc.angles(r)[0] < 30) & (sc.angles(r)[1] > 5),
                                      clumps=90, per_clump=11, ragged=.5, cores=(0, 1), core_width=1.6, single_width=.7, tight=(.15, .9),
                                      length=lambda az, side: .058+.0009*az,
                                      heading=lambda az, side, n: n*.7+np.array([side*(.02+az/50), -.3, -.6]),
                                      gravity=.8, stiff=.8, off=(.002, .007), outward=.55, bend_at=.025, wave=(.0022, .9), swing=.3, back=.25)
        # The curtains: the hair before the temples is too short for the knot. It falls in
        # front of the ear, close along the cheek, and thins out into single long strands.
        frame, frame_w = self.wisps(lambda r, d: (d < .016) & (sc.angles(r)[0] > 26) & (sc.angles(r)[0] < 58) & (sc.angles(r)[1] > -24),
                                    clumps=34, per_clump=13, ragged=.65, cores=(1, 2), m=36, core_width=1.6, single_width=.7, tight=(.2, .9),
                                    length=lambda az, side: rng.uniform(.05, .09)+.05*(rng.random() < .2),
                                    heading=lambda az, side, n: n*.5+np.array([side*.3, -.3, -.8]),
                                    gravity=.8, stiff=.84, off=(.002, .006), wave=(.004, 1.4), outward=.05, swing=.25, back=.45)
        # Before the ear the short hair of the temple hangs close to the skin and hides the hairline.
        temple, temple_w = self.wisps(lambda r, d: (d < .02) & (sc.angles(r)[0] > 34) & (sc.angles(r)[0] < 64) & (sc.angles(r)[1] > -30),
                                      clumps=110, per_clump=13, ragged=.6, cores=(0, 2), core_width=1.6, single_width=.7, tight=(.15, .9),
                                      length=lambda az, side: rng.uniform(.03, .075),
                                      heading=lambda az, side, n: n*.25+np.array([side*.05, -.12, -.95]),
                                      gravity=.8, stiff=.8, off=(.0008, .003), wave=(.002, .9), swing=.15, back=.5)
        nape, nape_w = self.wisps(lambda r, d: (d < .009) & (sc.angles(r)[0] > 100),
                                  clumps=14, per_clump=6, ragged=.5,
                                  length=lambda az, side: rng.uniform(.03, .08),
                                  heading=lambda az, side, n: n*.25+down,
                                  gravity=.9, stiff=.8, off=(.001, .004), wave=(.002, .8))
        def lean(r2, n2):
            az = sc.angles(r2)[0]
            out = unit(unit(self.knot_skin-r2)+n2*rng.uniform(.0, .35, (len(r2), 1))+rng.normal(0, .22, r2.shape))
            low = az > 95
            out[low] = unit(down*rng.uniform(.3, 1., (low.sum(), 1))+n2[low]*.3+rng.normal(0, .3, (low.sum(), 3)))
            return out
        baby = self.fine(lean, length=(.004, .016), share=.3)
        f = Face(self.head, rng)
        wisp = (60e-6, 12e-6)
        return [f.epic_brows('Eyebrows_M_Thin+Eyebrows_S_FlatThin', (34e-6, 8e-6)),
                Lock('Sweep', pts[~edge & ~loose_ones], live=.4, live_points=24),
                Lock('Flyaways', pts[loose_ones], (34e-6, 10e-6), live=.6, live_points=34, thin=True),
                Lock('Hairline', np.concatenate((pts[edge], more)), live=.5, live_points=24),
                Lock('Fringe', fringe, wisp, fringe_w, live=1., live_points=18, taper=.3, thin=True),
                Lock('Face tendrils', frame, wisp, frame_w, live=1., live_points=22, taper=.3, thin=True),
                Lock('Temple hair', temple, wisp, temple_w, live=1., live_points=14, taper=.3, thin=True),
                Lock('Tendrils', nape, wisp, nape_w, live=.8, live_points=14, taper=.3, thin=True),
                Lock('Fine hair', baby, (28e-6, 4e-6), live=.8, live_points=6, taper=.7, thin=True)]

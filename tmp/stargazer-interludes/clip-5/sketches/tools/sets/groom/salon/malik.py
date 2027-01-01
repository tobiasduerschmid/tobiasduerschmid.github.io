"""Malik: tight coils, short, standing as small defined twists on top of the head; the sides
and the nape cut down to a fade that ends in skin; the front hairline cut to a clean line.
"""
import numpy as np

from craft import Lock, owners, unit, smooth
from style import Base
from facial import Face


COIL = .0065     # depth of the layer of coils that is drawn


class Style(Base):
    drops = ('Fine stubble',)

    def __init__(self, head, count=None, seed=11):
        super().__init__(head, count or 60000, seed)

    def topness(self, p):
        """1 on top where the coils stand, 0 where the clippers went."""
        az, el, _ = self.scalp.angles(p)
        return smooth((el-(-14-26*smooth((az-100)/45)))/(9+7*smooth((az-40)/20)))

    def mass(self, p, inside):
        """Height of the top of the hair over the skin: a rounded mass, highest above the forehead."""
        az, el, _ = self.scalp.angles(p)
        front = smooth((70-az)/50)*smooth((el-5)/25)
        return (.012+.010*smooth(el/40)+.006*front)*self.topness(p)*smooth(inside/.03)

    def under(self, p, inside):
        """Solid under the outer coils; only the outer centimetre of the mass is drawn as hair."""
        return np.maximum(self.mass(p, inside)-COIL, -.0012)-.0003*0

    def locks(self):
        rng, sc = self.rng, self.scalp
        roots, normals, inside = sc.roots(self.count, rng, edge=.0015, ragged=.25)     # the line is cut
        top = self.topness(roots)
        # --- the coils ---
        sel = np.flatnonzero(top > .35)
        r, nrm, t = roots[sel], normals[sel], top[sel]
        mids = rng.choice(len(sel), len(sel)//12, replace=False)
        own = owners(r, r[mids])
        g = len(mids)
        axis = unit(nrm[mids]*.55+rng.normal(0, .55, (g, 3)))[own]     # the small coils lie every way
        total = self.mass(r, inside[sel])
        high = np.minimum(total, COIL*rng.uniform(.9, 1.25, g)[own])*rng.uniform(.9, 1.08, len(sel))
        root = r.copy()
        sunk = np.maximum(total-high, 0)        # the coil starts inside the mass, on the solid under it
        base = (r[mids]+nrm[mids]*np.maximum(total[mids]-COIL, 0)[:, None])[own]
        r = r+nrm*sunk[:, None]
        ref = np.cross(axis, [0, 0, 1.])
        ref[np.linalg.norm(ref, axis=1) < .1] = (1., 0, 0)
        a = unit(ref)
        b = np.cross(axis, a)
        m = 20
        u = np.linspace(0, 1, m)[None, :]
        turns = rng.uniform(1.5, 2.4, g)[own][:, None]
        hand = np.where(rng.random(g) < .5, 1, -1)[own][:, None]
        phase = rng.uniform(0, 2*np.pi, (len(sel), 1))
        wide = (rng.uniform(.0016, .0023, g)[own]*rng.uniform(.6, 1.1, len(sel)))[:, None]
        rad = wide*(1-.15*u)*smooth(u/.22)
        ang = hand*2*np.pi*turns*u+phase
        centre = base[:, None]+axis[:, None]*(high[:, None]*u)[..., None]
        coil = centre+(a[:, None]*np.cos(ang)[..., None]+b[:, None]*np.sin(ang)[..., None])*rad[..., None]
        coil = coil+(r-base)[:, None]*(1-smooth(u/.3))[..., None]
        coil += rng.normal(0, .00018, coil.shape)*smooth(u/.2)[..., None]
        coil[:, 0] = r
        self.surface.keep_out(coil, .0002)
        # --- the fade ---
        extra = sc.roots(self.count//2, rng, edge=.0015, ragged=.25)
        r, nrm, d = (np.concatenate((x, y)) for x, y in zip((roots, normals, inside), extra))
        t = self.topness(r)
        low = t <= .5
        r, nrm, d, t = r[low], nrm[low], d[low], t[low]
        length = (.0012+.0055*smooth(t/.5)+.002*smooth(d/.03))*rng.uniform(.75, 1.2, len(r))
        lean = unit(nrm*.75+np.array([0, .15, -.6])+rng.normal(0, .3, r.shape))
        v = np.linspace(0, 1, 6)[None, :, None]
        side = unit(np.cross(lean, nrm)+1e-9)
        bend = rng.uniform(-.5, .5, (len(r), 1, 1))
        fade = r[:, None]+lean[:, None]*length[:, None, None]*v+side[:, None]*length[:, None, None]*bend*v*v
        self.surface.keep_out(fade[:, 1:], .0002)
        f = Face(self.head, rng)
        p, n, anchor, _ = f.sow(('Stubble', 'Fine stubble'), 140)
        stubble = Lock('Stubble', f.hairs(p, n, [0, -.1, -1.], rng.uniform(.0011, .0026, len(p)), rng.uniform(.4, .9, len(p)), m=4, spread=.4),
                       (46e-6, 16e-6), live=.6, live_points=3, taper=.5, anchor=anchor, thin=True)
        return [f.epic_brows('Eyebrows_M_Thick+Eyebrows_M_Swept', (30e-6, 6e-6)), stubble,
                Lock('Coils', coil, (45e-6, 28e-6), live=.45, live_points=14, taper=.15),
                Lock('Fade', fade, (40e-6, 22e-6), live=.3, live_points=4, taper=.4)]

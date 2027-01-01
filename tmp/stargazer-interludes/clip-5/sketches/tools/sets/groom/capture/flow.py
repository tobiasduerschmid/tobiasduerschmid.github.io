"""What the paintings say about every place of the hair's outer surface: is there hair, which way it
runs, how light it is. Measured in 2D per painting, lifted to 3D through the cameras, joined.
"""
import json

import cv2
import numpy as np
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

from surface import SKIN, Shell, icosphere, smooth, unit
from views import CLIP, N, form, light

MARKS = json.loads((CLIP/'sketches/tools/sets/likeness/side_marks.json').read_text())
MILLI = {'front': .29, 'turn': .29, 'left': .30, 'right': .29}
PULL = {'front': 1.25, 'turn': 1., 'left': 1., 'right': 1.}


def masked(image, mask, sigma):
    """A mean over the hair only, so that ground and skin do not bleed in."""
    w = gaussian_filter(mask.astype('f4'), sigma)
    return gaussian_filter(np.where(mask, image, 0).astype('f4'), sigma)/np.maximum(w, 1e-3)


class Measured:
    """One painting: hair mask, direction tensor, lightness in stops against its surroundings."""

    def __init__(self, view, shell, fine=1.1, wide=3.2, broad=52):
        self.view, self.shell = view, shell
        linear = np.clip(view.rgb/255, 0, 1)**2.2
        lum = linear@np.array([.25, .62, .13], 'f4')
        self.stops = np.log2(lum+.0025)
        m = view.mask
        from people import PEOPLE
        if PEOPLE[view.key].ceiling is not None:
            self.stops = np.minimum(self.stops, PEOPLE[view.key].ceiling)
        self.inside = distance_transform_edt(m)-distance_transform_edt(~m)          # pixels, positive in the hair
        core = m & (self.inside > 2)
        self.ground = gaussian_filter((~m & ~shell.head_mask(view)).astype('f4'), 2)
        self.broad = masked(self.stops, core, broad)
        self.detail = np.where(core, self.stops-self.broad, 0)
        # Saturated blue or orange rims are lamps, not pigment.
        hi, lo = view.rgb.max(-1), view.rgb.min(-1)
        chroma = (hi-lo)/(hi+12)
        blue = (view.rgb[..., 2] > view.rgb[..., 0]*1.15)
        self.lamp = gaussian_filter((blue*smooth((chroma-.3)/.3)).astype('f4'), 6)
        red = view.rgb[..., 0]/np.maximum(view.rgb[..., 1], 1)
        self.warm = gaussian_filter(np.where(core, red, 1).astype('f4'), 5)
        # Direction: structure tensor of the detail, fine gradients gathered over a few pixels.
        filled = np.where(core, self.detail, 0)
        gx = gaussian_filter(filled, fine, order=(0, 1))
        gy = gaussian_filter(filled, fine, order=(1, 0))
        ok = (self.inside > 5).astype('f4')
        size = np.sqrt(gx*gx+gy*gy)+1e-6
        soft = ok*size**-.7          # strong edges must not outvote the many fine hairs
        xx, xy, yy = (gaussian_filter(soft*a, wide) for a in (gx*gx, gx*gy, gy*gy))
        root = np.sqrt((xx-yy)**2+4*xy*xy)
        self.sure = root/(xx+yy+1e-6)
        angle = .5*np.arctan2(2*xy, xx-yy)+np.pi/2          # along the hair: across the gradient
        self.along = np.stack((np.cos(angle), np.sin(angle)), -1).astype('f4')
        self.warp()
        self.z = np.minimum(shell.depth_map(view), 1e8)
        self.skin_z = shell.depth_map(view, shell.head, shell.tri)

    def warp(self):
        """The side paintings have the ear about a centimetre higher than the head: near the ear they are read higher up."""
        self.shift = None
        mark = MARKS.get(self.view.key, {}).get(self.view.name)
        if not mark or 'ear' not in mark:
            return
        s = 1 if self.view.name == 'left' else -1
        pts = self.shell.head[(self.shell.pinna > .5) & (self.shell.head[:, 0]*s > 0)]
        px, _ = self.view.project(pts)
        top, low = np.percentile(px[:, 1], [1, 99])
        want_top, want_low = mark['ear']['top'][1], mark['ear']['lobe'][1]
        self.shift = dict(mid=np.array([px[:, 0].mean(), .5*(top+low)]), top=top, low=low, a=want_top, b=want_low, reach=(low-top)*.62)
        print('  ', self.view.name, 'ear drawn %d..%d, painted %d..%d' % (top, low, want_top, want_low))

    def places(self, p):
        px, z = self.view.project(p)
        if self.shift:
            k = self.shift
            u = (px[..., 1]-k['top'])/(k['low']-k['top'])
            u = np.clip(u, -.1, 1.1)
            move = (k['a']-k['top'])*(1-u)+(k['b']-k['low'])*u
            d2 = ((px-k['mid'])**2).sum(-1)/k['reach']**2
            px = px.copy()
            px[..., 1] += move*np.exp(-.5*np.maximum(d2-.6, 0))
        return px, z

    def sample(self, image, px, order=1):
        c = [px[..., 1], px[..., 0]]
        if image.ndim == 2:
            return map_coordinates(image, c, order=order, mode='nearest')
        return np.stack([map_coordinates(image[..., k], c, order=order, mode='nearest') for k in range(image.shape[-1])], -1)

    def seen(self, p, n, slack=.006, skin=False):
        """How well this camera sees places p with normals n: 0..1, and their pixels."""
        px, z = self.places(p)
        raw, _ = self.view.project(p)
        to = unit(self.view.eye-p)
        face = (to*n).sum(-1)
        w = smooth((face-.12)/.75)
        frame = ((px > 3) & (px < N-4)).all(-1)
        depth = self.skin_z if skin else self.z
        near = map_coordinates(depth, [raw[..., 1], raw[..., 0]], order=0, mode='nearest')
        w = w*frame*(z < near+slack)
        return w*PULL[self.view.name], px


class Atlas:
    """The joined measurements on a fine sphere of directions."""

    def __init__(self, key, shell, pictures, template, level=7, sharp=5., taper=None):
        self.key, self.shell = key, shell
        self.c = shell.c
        self.d, self.f = icosphere(level)
        self.tree = cKDTree(self.d)
        self.m = {n: Measured(v, shell) for n, v in pictures.items()}
        self.base = shell.read(shell.base, self.d)
        self.t = shell.read(shell.t, self.d)
        self.skin = self.c+self.d*self.base[:, None]
        self.p = self.c+self.d*(self.base+self.t)[:, None]
        self.n = self.normals(self.p)
        # On the shell and on the skin under it: is there hair?
        self.cover = self.hair(self.p, self.n)
        self.skin_cover = self.hair(self.skin, self.normals(self.skin), skin=True)
        self.template = template
        self.directions(sharp)
        self.rest_of_paint()

    def rest_of_paint(self):
        """Lightness for places no painting shows well: carried over from around them."""
        got, some = self.paint(self.p, fallback=False)
        known = smooth((some**(1/7.)-.08)/.12)
        self.spare = {k: self.relax(v, known, 300) for k, v in got.items()}

    def normals(self, p):
        a, b, c = np.moveaxis(p[self.f], 1, 0)
        nrm = np.cross(b-a, c-a)
        out = np.zeros_like(p)
        for k in range(3):
            np.add.at(out, self.f[:, k], nrm)
        out = unit(out)
        return out*np.sign((out*(p-self.c)).sum(-1, keepdims=True))

    def relax(self, field, known, rounds=600):
        """Fill places nobody has seen from their surroundings."""
        # Coarse first: far gaps are filled on few directions, the rest smooths over the joints.
        k = known if field.ndim == 1 else known[:, None]
        out = field*k
        for step, turns in ((64, 60), (16, 40), (4, 30), (1, 12)):
            some = np.arange(0, len(self.d), step) if step == 1 else self.levels(step)
            tree = cKDTree(self.d[some])
            i = tree.query(self.d[some], k=7)[1][:, 1:]
            f, w = out[some], k[some]
            if step == 64:
                f = np.where(w > .5, f, (f*w).sum(0)/max(w.sum(), 1e-6))
            for _ in range(turns):
                f = w*field[some]+(1-w)*f[i].mean(1)
            if step == 1:
                return f
            dist, j = tree.query(self.d, k=4)
            q = 1/(dist+1e-3)**2
            q /= q.sum(1, keepdims=True)
            wide = np.einsum('nk,nk...->n...', q, f[j])
            out = k*field+(1-k)*wide

    def levels(self, step):
        # The first points of an icosphere are the coarser icosphere's points.
        return np.arange(10*4**int(round(np.log(len(self.d)/10/step)/np.log(4)))+2)

    def hair(self, p, n, skin=False):
        total, some = np.zeros(len(p)), np.zeros(len(p))
        for m in self.m.values():
            w, px = m.seen(p, n, skin=skin, slack=.02 if skin else .006)
            # A place that lies outside the painted outline, before the ground, says nothing about hair there:
            # the paintings' outlines differ by some millimetres and the surface is their mean.
            w = w**2*(1-m.sample(m.ground, px))
            total += w*smooth(.5+m.sample(m.inside, px)/6)
            some += w
        known = smooth(some/.08)
        return self.relax(total/np.maximum(some, 1e-6), known)

    def lift(self, m, p, n, px):
        """A direction in the painting as a direction on the surface."""
        ref = np.where(np.abs(n[:, 1:2]) > .9, [[1., 0, 0]], [[0, 1., 0]])
        a = unit(np.cross(ref, n))
        b = np.cross(n, a)
        h = 5e-4
        base, _ = m.view.project(p)
        ja, jb = (m.view.project(p+a*h)[0]-base)/h, (m.view.project(p+b*h)[0]-base)/h
        q = m.sample(m.along, px, order=0)
        det = ja[:, 0]*jb[:, 1]-ja[:, 1]*jb[:, 0]
        det = np.where(np.abs(det) < 1e3, np.copysign(1e3, det), det)
        x = (q[:, 0]*jb[:, 1]-q[:, 1]*jb[:, 0])/det
        y = (ja[:, 0]*q[:, 1]-ja[:, 1]*q[:, 0])/det
        return unit(a*x[:, None]+b*y[:, None])

    def fold(self, p):
        """The middle of the back is seen by nobody: read it from the side of the same height, mirrored."""
        q = p-self.c
        az = np.degrees(np.arctan2(np.abs(q[:, 0]), q[:, 2]))
        limit = 148
        over = np.maximum(az-limit, 0)
        new = np.radians(np.where(over > 0, limit-over, az))
        r = np.hypot(q[:, 0], q[:, 2])
        s = np.where(q[:, 0] >= 0, 1., -1.)
        out = np.stack((s*r*np.sin(new), q[:, 1], r*np.cos(new)), 1)+self.c
        return out, over > 0

    def reflect(self, v, p, folded):
        """Carry a direction read at the folded place back to the real one (level part mirrored)."""
        def frame(q):
            r = q-self.c
            e = unit(np.stack((r[:, 2], np.zeros(len(r)), -r[:, 0]), 1))
            return e
        q, _ = self.fold(p)
        e0, e1 = frame(q), frame(p)
        # The level part is not mirrored (the two flows would meet head on at the fold): it dies away to the middle.
        x = p-self.c
        az = np.degrees(np.arctan2(np.abs(x[:, 0]), x[:, 2]))
        w = smooth((az-148)/28)
        s0, s1 = np.sign(q[:, 0]-self.c[0]+1e-9), np.sign(x[:, 0]+1e-9)
        level, up = (v*e0).sum(1)*s0*s1, v[:, 1]
        flip = np.where(up > 0, -1., 1.)            # a line has no sign; let it point down
        level, up = level*flip, up*flip
        back = unit(e1*(level*(1-w))[:, None]+np.array([0, 1., 0])*(up*(1-w)-w)[:, None])
        return np.where(folded[:, None], back, v)

    def directions(self, sharp):
        p, n = self.p, self.n
        q, folded = self.fold(p)
        # the folded places lie on the shell of their own direction
        dq = unit(q-self.c)
        q = np.where(folded[:, None], self.c+dq*(self.shell.read(self.shell.base+self.shell.t, dq))[:, None], q)
        nq = np.where(folded[:, None], self.n[self.tree.query(dq)[1]], n)
        guide = self.template(p, n)
        T = np.zeros((len(p), 3, 3))
        some = np.zeros(len(p))
        for m in self.m.values():
            w, px = m.seen(q, nq)
            w = w*smooth(m.sample(m.inside, px)/6)*np.where(folded, .5, 1.)
            v = self.lift(m, q, nq, px)
            v = self.reflect(v, p, folded)
            k = w**sharp*(.05+m.sample(m.sure, px))
            T += k[:, None, None]*v[:, :, None]*v[:, None, :]
            some += k
        # Where no painting shows the hair the direction goes on from its surroundings (never straight to the
        # rough guess: hair would run together along the border); down the middle of the back it falls.
        T = T/np.maximum(np.trace(T, axis1=1, axis2=2), 1e-12)[:, None, None]
        T = self.relax(T.reshape(-1, 9), smooth((some**(1/sharp)-.2)/.25)).reshape(-1, 3, 3)
        from people import PEOPLE
        x = p-self.c
        fall = smooth((np.degrees(np.arctan2(np.abs(x[:, 0]), x[:, 2]))-PEOPLE[self.key].falls[0])/PEOPLE[self.key].falls[1])
        # Hair that falls there falls in the same waves as beside it.
        swing = PEOPLE[self.key].back_waves
        if swing:
            sideways = np.cross(n, guide)
            turn = np.radians(swing[0])*np.sin(6.283*x[:, 1]/swing[1]+2.6*np.sin(x[:, 0]*55+1)+x[:, 0]*30)
            guide = guide*np.cos(turn)[:, None]+sideways*np.sin(turn)[:, None]
        crown = PEOPLE[self.key].trust*smooth((x[:, 1]/np.linalg.norm(x, axis=1)-.5)/.25)
        T += (.03+1.6*fall+crown)[:, None, None]*guide[:, :, None]*guide[:, None, :]
        nb = self.tree.query(self.d, k=7)[1]
        for _ in range(3):
            T = T[nb].mean(1)
        self.seen = some
        T = T/np.maximum(np.trace(T, axis1=1, axis2=2), 1e-9)[:, None, None]
        val, vec = np.linalg.eigh(T)
        v = vec[:, :, 2]
        v = unit(v-n*(v*n).sum(1, keepdims=True))
        # Root to tip: like the template, then like the neighbours.
        s = np.sign((v*guide).sum(1)+1e-9)
        v = v*s[:, None]
        for _ in range(12):
            mean = (v[nb]).sum(1)+1.5*guide
            v = v*np.sign((v*mean).sum(1)+1e-9)[:, None]
        self.v = v
        self.certain = val[:, 2]

    def at(self, field, p):
        from raster import cube_directions, look_up
        if not hasattr(self, 'cube'):
            self.cube = self.tree.query(cube_directions(400))[1].astype('i4')
            self.near = self.tree.query(self.d, k=7)[1].astype('i4')
        f = np.asarray(field, 'f8')
        out = look_up(unit(p-self.c), self.cube, self.near, self.d, f.reshape(len(f), -1), 1.5e-5)
        return out[:, 0] if f.ndim == 1 else out

    def paint(self, p, what=('detail', 'broad', 'lamp', 'warm'), sharp=7., fallback=True):
        """The painted lightness at places p of the surface: joined values and the weight behind them."""
        q, folded = self.fold(p)
        n = self.at(self.n, q)
        out = {k: np.zeros(len(p)) for k in what}
        some = np.zeros(len(p))
        for m in self.m.values():
            w, px = m.seen(q, n, slack=.02)
            inside = m.sample(m.inside, px)
            w = (w*smooth(inside/5))**sharp*(1-.75*np.clip(m.sample(m.lamp, px), 0, 1))
            for k in what:
                out[k] += w*m.sample(getattr(m, k), px)
            some += w
        for k in what:
            out[k] /= np.maximum(some, 1e-9)
        if fallback:
            known = smooth((some**(1/sharp)-.08)/.12)
            for k in what:
                out[k] = known*out[k]+(1-known)*self.at(self.spare[k], p)
        return out, some

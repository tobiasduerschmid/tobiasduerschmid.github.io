"""Strands along the measured flow: laid on the captured surface, rooted in the scalp, coloured from the paintings.

  run.sh grow.py captain        # writes film/assets/groom/<key>.npz and pictures of the check in rounds/hair-4/work

A strand is found where it is seen: a seed on the surface is followed back along the painted
direction to where the hair begins, and forward to its tip. Its first piece then dives through
the layers under it to the scalp. Deeper layers follow the same flow, so nothing shines through.
"""
import sys
import time

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree

import drape
from flow import Atlas, light
from people import PEOPLE
from surface import FLOORS, SKIN, Shell, icosphere, smooth, unit
from views import CLIP, N, views

WORK = CLIP/'film/crew-check/rounds/hair-4/work'
STORE = CLIP/'film/assets/groom'


def signed(atlas, inside):
    """Metres to the edge of a region of directions: positive inside."""
    e = np.concatenate((atlas.f[:, :2], atlas.f[:, 1:]))
    e = e[inside[e[:, 0]] != inside[e[:, 1]]]
    edge = atlas.d[np.unique(e)]
    return cKDTree(edge).query(atlas.d)[0]*np.where(inside, 1, -1)*atlas.base


class Capture:
    def __init__(self, key, refit=False):
        t0 = time.time()
        self.key, self.who = key, PEOPLE[key]
        self.rng = np.random.default_rng(self.who.seed)
        self.pictures = views(key)
        self.shell = Shell(key)
        stored = WORK/f'{key}-shell.npy'
        if stored.exists() and not refit:
            self.shell.t = np.load(stored)
        else:
            self.shell.fit(self.pictures, FLOORS.get(key, {}))
            np.save(stored, self.shell.t)
        if self.who.same_sides:                 # the back, where the two sides are known from one painting each
            other = self.shell.tree.query(self.shell.d*[-1, 1, 1])[1]
            back = smooth((np.degrees(np.arctan2(np.abs(self.shell.d[:, 0]), self.shell.d[:, 2]))-112)/34)*self.who.same_sides
            self.shell.t = self.shell.t*(1-back)+back*np.minimum(np.minimum(self.shell.t, self.shell.t[other])+.0035, .5*(self.shell.t+self.shell.t[other]))
        for _ in range(self.who.rounder):
            self.shell.t = .4*self.shell.t+.6*(self.shell.adj@self.shell.t)
        if self.who.sink:
            lobe = self.who.lobes(self.shell)
            self.shell.t = self.shell.t*(1-self.who.sink*lobe/np.max(lobe))
        # First look with the full shell only to learn where hair is; then the shell is closed at the hairline.
        full = self.shell.t.copy()
        first = Atlas(key, self.shell, self.pictures, self.who.template, level=5)
        cover = np.maximum(first.cover, first.skin_cover) > .5
        cover |= self.back_of_head(first)
        cover = self.no_notch(first, cover)
        edge = signed(first, cover)
        t = full*self.who.closing(first, edge)
        for _ in range(8):                      # no steps between a high crest and the flat temple beside it
            t = .5*t+.5*(self.shell.adj@t)
        self.shell.t = t*smooth((edge+.006)/.008)
        self.atlas = Atlas(key, self.shell, self.pictures, self.who.template)
        a = self.atlas
        if self.who.notch:
            for name in ('cover', 'skin_cover'):
                field = getattr(a, name)
                setattr(a, name, np.where(self.no_notch(a, field > .5), np.maximum(field, 1), field))
        self.inside = signed(a, (a.cover > .5) | self.back_of_head(a))            # metres inside the visible hair
        self.rooted = signed(a, self.who.grows(a))       # metres inside the scalp that grows hair
        # Which way the edge of the hair lies from every place (a tangent), for hairs that stray over it.
        i = a.tree.query(a.d, k=19)[1]
        g = ((self.inside[i]-self.inside[:, None])[..., None]*(a.d[i]-a.d[:, None])).sum(1)
        self.outward = -unit(g-a.d*(g*a.d).sum(1, keepdims=True))
        self.skin = signed(a, a.skin_cover > .5)                        # metres behind the hairline as it lies on the skin
        rel, some = a.paint(a.p, ('detail',))
        i = a.tree.query(a.d, k=19)[1]
        near = rel['detail'][i[:, :7]].mean(1)
        self.relief = near-near[i].mean(1)
        # Towards the back the relief comes from grazing pictures: half of it, or ridges stand along the border.
        az = np.degrees(np.arctan2(np.abs(a.d[:, 0]), a.d[:, 2]))
        self.relief = self.relief*(1-.6*smooth((az-120)/22))
        # The lobes of a knot: wide lights and shades there are form, not pigment.
        lobes = near
        for _ in range(2):
            lobes = lobes[i].mean(1)
        wide = lobes
        for _ in range(12):
            wide = wide[i].mean(1)
        self.relief = self.relief+(lobes-wide)*self.who.lobes(a)
        print('  measured in %.0f s' % (time.time()-t0), flush=True)

    def no_notch(self, atlas, cover):
        """Where the hair of the forehead meets the temple the four paintings disagree by a centimetre, and their mean cuts a bare notch
        into the hairline that none of them shows. Close it (dilate and erode by `notch` metres), there only."""
        w = self.who.notch
        if not w:
            return cover
        az, el = np.degrees(np.arctan2(np.abs(atlas.d[:, 0]), atlas.d[:, 2])), np.degrees(np.arcsin(np.clip(atlas.d[:, 1], -1, 1)))
        wide = signed(atlas, cover) > -w
        return cover | (signed(atlas, wide) > w) & (az < 80) & (az > 14) & (el > 14)

    def back_of_head(self, atlas):
        """Places no painting shows, or shows only at a grazing angle, are not bald spots: hair grows on the whole back."""
        az, el = np.degrees(np.arctan2(np.abs(atlas.d[:, 0]), atlas.d[:, 2])), np.degrees(np.arcsin(np.clip(atlas.d[:, 1], -1, 1)))
        return (el > 8) & (az > 105) | (el > 72)

    def radius(self, d, level):
        """Distance from the skull's middle for directions d at a height level (0 skin .. 1 surface)."""
        a = self.atlas
        base, t = a.at(a.base, d+self.shell.c), a.at(a.t, d+self.shell.c)
        return base+.0008+level*np.maximum(t-.0008, 0)

    def follow(self, start, level, steps, way, ds, edge):
        """Walk along the flow on a level surface until the hair ends. Directions, and how many are good."""
        a, c = self.atlas, self.shell.c
        n = len(start)
        d = start.copy()
        out = np.repeat(start[:, None], steps+1, 1)
        used = np.ones(n, int)
        alive = np.ones(n, bool)
        last = None
        for k in range(1, steps+1):
            i = np.flatnonzero(alive)
            if not len(i):
                break
            r = self.radius(d[i], level[i])
            v = a.at(a.v, c+d[i])*way
            if last is not None:
                same = np.sign((v*last[i]).sum(1)+1e-9)
                v = unit(v*same[:, None]*.6+last[i]*.4) if way else v
            else:
                last = np.zeros_like(d)
            last[i] = v
            q = unit(d[i]*r[:, None]+v*ds)
            ok = a.at(self.inside, c+q) > edge[i]
            j = i[ok]
            d[j] = q[ok]
            out[j, k] = q[ok]
            used[j] += 1
            alive[i[~ok]] = False
        return out, used

    def strands(self, count, m=30, ds=.003):
        """Strands on the surface and under it: points n × m × 3, their level, and what the paintings say along them."""
        a, rng, who = self.atlas, self.rng, self.who
        c = self.shell.c
        good = np.flatnonzero(self.inside > 0)
        area = a.p[a.f]
        size = np.linalg.norm(np.cross(area[:, 1]-area[:, 0], area[:, 2]-area[:, 0]), axis=1)
        ok = (self.inside[a.f] > 0).all(1)
        tri, size = a.f[ok], size[ok]
        # Twice as many near the hairline: the hair is thin there and every gap shows the scalp.
        size = size*(1+who.thick_edge*smooth(1-np.abs(self.skin[tri]).mean(1)/.016))
        pick = rng.choice(len(tri), count, p=size/size.sum())
        u, v = rng.random((2, count))
        flip = u+v > 1
        u[flip], v[flip] = 1-u[flip], 1-v[flip]
        seed = unit(np.einsum('nk,nkj->nj', np.stack((1-u-v, u, v), 1), a.d[tri[pick]]))
        top = rng.random(count) < who.top
        level = np.where(top, 1.02-rng.beta(1.2, 4, count)*who.uneven, rng.uniform(.12, .8, count))
        if who.ringlets:                              # the curls lie over this hair
            pile = who.lobes(a)/np.max(who.lobes(a))
            level = level*(1-.45*a.at(pile, c+seed))
        before = who.before(a, seed, rng)            # wanted length towards the root and towards the tip
        after = who.after(a, seed, rng)
        ds = min(ds, float(np.median(before+after))/12)
        steps = int(np.ceil(max(before.max(), after.max())/ds))
        back, nb = self.follow(seed, level, steps, -1., ds, who.first_hairs(a, seed, rng))
        fore, nf = self.follow(seed, level, steps, 1., ds, -np.abs(rng.normal(0, who.ragged, count)))
        nb = np.minimum(nb, np.maximum(2, (before/ds).astype(int)))
        nf = np.minimum(nf, np.maximum(2, (after/ds).astype(int)))
        total = nb+nf-1
        # One row per strand from the root end to the tip.
        width = total.max()
        path = np.zeros((count, width, 3))
        # What lies on the bare skin before the hairline is not hair: such a wisp begins where it crosses the line.
        flat = back.reshape(-1, 3)
        bare = (a.at(self.skin, c+flat).reshape(back.shape[:2]) < -.0025) & (np.arange(back.shape[1])[None] < nb[:, None])
        some = bare.any(1) & (a.at(self.skin, c+seed) > 0)
        nb = np.where(some, np.maximum(bare.argmax(1), 2), nb)
        total = nb+nf-1
        width = total.max()
        path = np.zeros((count, width, 3))
        rows = np.arange(count)[:, None]
        k = np.arange(width)[None]
        b = nb[:, None]-1
        idx_back, idx_fore = np.clip(b-k, 0, steps), np.clip(k-b, 0, steps)
        path = np.where((k < b)[..., None], back[rows, idx_back], fore[rows, np.minimum(idx_fore, nf[:, None]-1)])
        length = (total-1)*ds
        keep = length > who.shortest
        # Hair that hangs over bare skin (a curtain beside the forehead) thins out towards its edge into single wisps.
        over = np.array([a.at(self.skin, c+path[:, j]) for j in range(0, width, max(1, width//10))]).min(0)
        keep &= rng.random(count) > who.thin_out*smooth((-over-.001)/who.curtain)
        seen = path.reshape(-1, 3)
        ahead = np.degrees(np.arctan2(np.abs(seen[:, 0]), seen[:, 2])).reshape(path.shape[:2]).min(1)
        keep &= ~((ahead < 46) & (over < -.0022) & (rng.random(count) < who.front_line))
        if who.soft_edge:
            deep = np.array([a.at(self.inside, c+path[:, j]) for j in range(0, width, max(1, width//10))])
            deep = np.where(np.arange(0, width, max(1, width//10))[:, None] < total[None], deep, 1).min(0)
            low = unit(seen).reshape(path.shape)[:, 0, 1] < .0
            keep &= ~(((ahead < 74) & ~low) & (rng.random(count) > .22+.78*smooth(deep/who.soft_edge)))
            keep &= ~(low & (rng.random(count) > .5+.5*smooth(deep/(.5*who.soft_edge))))
        if who.pile_share < 1:
            pile = who.lobes(a)/np.max(who.lobes(a))
            keep &= rng.random(count) < 1-(1-who.pile_share)*a.at(pile, c+path[np.arange(count), total//2])
        path, total, length, level, top = path[keep], total[keep], length[keep], level[keep], top[keep]
        # even points along the strand
        want = np.linspace(0, 1, m)[None]*(total[:, None]-1)
        lo = np.clip(want.astype(int), 0, width-2)
        f = (want-lo)[..., None]
        r = np.arange(len(path))[:, None]
        d = unit(path[r, lo]*(1-f)+path[r, np.minimum(lo+1, total[:, None]-1)]*f)
        d = unit(gaussian_filter1d(d, 1.1, axis=1, mode='nearest'))
        s = np.linspace(0, 1, m)[None]*length[:, None]
        return self.settle(d, s, length, level, top)

    def settle(self, d, s, length, level, top):
        """From directions to places. Every row of d is a wisp: a few hairs that stay together, as one sees them
        painted (a third to half a millimetre wide). The wisp gets its place in the layer, the dive to its root and the
        relief of the painted locks; then its hairs are drawn beside each other, each with its own end."""
        a, rng, who = self.atlas, self.rng, self.who
        c = self.shell.c
        n, m = d.shape[:2]
        # The mass overhangs the hairline: a wisp seen low over the forehead still grows behind the line.
        d, moved, gone = self.replant(d, s)
        if who.replanted < 1:                         # a root that has to move far crosses all the hair beside it: a net on the skin
            stay = (gone < .004) | (rng.random(n) < who.replanted)
            d, moved, s, length, level, top = d[stay], moved[stay], s[stay], length[stay], level[stay], top[stay]
            n = len(d)
        # A combed edge is not a cut one: wisps beside it stray over it, a few of them far.
        c_ = c+d.reshape(-1, 3)
        near = smooth(1-a.at(self.inside, c_).reshape(n, m)/.009)
        astray = np.abs(rng.normal(0, 1, n))*who.over_edge*(rng.random(n) < .6)
        w = near*astray[:, None]*smooth((s-.012)/.03)/.1
        w = gaussian_filter1d(w, who.calm, axis=1, mode='nearest')
        d = unit(d+a.at(self.outward, c_).reshape(n, m, 3)*w[..., None])
        flat = d.reshape(-1, 3)
        base, t = a.at(a.base, c+flat).reshape(n, m), a.at(a.t, c+flat).reshape(n, m)
        rise = np.clip(who.rise*rng.uniform(.7, 1.4, n)*np.maximum(t[:, m//3]/.018, .25), .003, .45*length)[:, None]*np.where(moved, .45, 1)[:, None]
        up = np.clip(s/rise, 0, 1)
        up = np.sqrt(np.clip(1-(1-up)**2, 0, 1))*.6+.4*smooth(up)              # out of the scalp steeply, then along
        relief = a.at(self.relief, c+flat).reshape(n, m)
        relief = gaussian_filter1d(relief, 1., axis=1, mode='nearest')
        bump = np.clip(relief, -.9, .7)*who.relief*np.minimum(t/.012, 1)*level[:, None]
        u = np.linspace(0, 1, m)[None]
        # Tips do not lie flat: most sink a little, some stand off.
        tip = np.where(rng.random(n) < .4, rng.uniform(0, who.tips, n), -rng.uniform(0, .3, n)*t[:, -1])[:, None]*smooth((u-.6)/.4)
        r = base+up*np.maximum(level[:, None]*t+bump+tip, .0006)
        p = c+d*r[..., None]
        loosely = np.where(rng.random(n) < who.untidy, rng.uniform(2, 5, n), 1)     # some lie across the others
        if who.curl is not None:
            p = self.curls(p, d, s)
        p = p+self.meander(n, u, who.stray*rng.gamma(1.4, .7, n)*loosely*np.clip(length/who.long, .1, 1))
        if who.even:                                  # hair drawn back by hand runs in long clean curves
            p = p+(gaussian_filter1d(p, who.even, axis=1, mode='nearest')-p)*smooth(u/.12)[..., None]
        # What is painted there. The outer layer is read where it lies, the deeper one on the surface above it.
        surf = c+d*(base+t)[..., None]
        place = np.where((top[:, None] & (up > .9))[..., None], p, surf)
        got, some = a.paint(place.reshape(-1, 3))
        got = {k: v.reshape(n, m) for k, v in got.items()}
        # Behind the head no painting shows the locks: there each wisp keeps the tone it has where it is seen.
        q = place-c
        away = smooth((np.degrees(np.arctan2(np.abs(q[..., 0]), q[..., 2]))-146)/8)
        w = 1-away+1e-3
        whole = ((got['detail']*w).sum(1)/w.sum(1))[:, None]
        lost = away.mean(1, keepdims=True)
        got['detail'] = got['detail']*(1-away)+away*(whole*(1-lost)+lost*rng.normal(0, .55, (n, 1)))
        # Hairs of the wisp.
        each = rng.integers(who.hairs[0], who.hairs[1]+1, n)
        own = np.repeat(np.arange(n), each)
        k = len(own)
        first = np.r_[True, own[1:] != own[:-1]]
        tangent_ = unit(np.gradient(p, axis=1))
        side = unit(np.cross(tangent_, unit(p-c)))
        offs = rng.normal(0, 1, (k, 2))*np.where(first, 0, 1)[:, None]
        # Every hair has a follicle of its own: at the scalp a wisp's hairs stand a millimetre apart, a little
        # further on they lie together, and closer still towards the tip.
        hold = 1-.55*smooth((u-.2)/.8)+who.fan*(1-smooth(s/.011))[own]
        wide = who.wisp*(offs[:, :1]*hold)[..., None]
        deep = who.wisp*.8*(offs[:, 1:]*hold)[..., None]
        pts = p[own]+side[own]*wide+unit(p-c)[own]*deep
        pts = pts+self.meander(k, u, who.wisp*.5*np.where(first, 0, 1))
        share = np.where(first, 1, rng.uniform(.72, 1, k))
        pts = self.cut(pts, share)
        q = pts-c
        dist = np.linalg.norm(q, axis=-1)
        floor = a.at(a.base, pts.reshape(-1, 3)).reshape(k, m)+.0004
        pts += q/dist[..., None]*np.maximum(floor-dist, 0)[..., None]*(u > .04)[..., None]
        pts[:, 0] -= unit(q[:, 0])*(np.linalg.norm(pts[:, 0]-c, axis=-1)-floor[:, 0]+.001)[:, None]
        grain = self.salt(n)[own]+rng.normal(0, who.grain*who.each, k)
        got = {name: v[own].astype('f4') for name, v in got.items()}
        level = 1-(1-level)*np.clip(t.mean(1)/.015, 0, 1)            # where the hair is thin nothing lies deep
        return dict(points=pts, level=level[own], top=top[own], length=length[own], grain=grain, wisp=own,
                    kind=np.zeros(k, 'u1'), up=up[own], first=first, **got)

    def edge(self, count, m=30, ds=.002):
        """The hairline: single fine hairs, each leaving the skin at its own place and angle. A few stand before the
        line, most behind it; they rise flat out of the skin and join the hair that starts behind them."""
        a, rng, who, c = self.atlas, self.rng, self.who, self.shell.c
        skin = self.skin
        want = np.clip(1-np.abs(skin-who.line[1])/who.line[0], 0, None)*(who.lined(a))
        pick = rng.choice(len(a.d), count, p=want/want.sum())
        d = unit(a.d[pick]+rng.normal(0, .0045, (count, 3)))
        length = who.fine_length[0]+(who.fine_length[1]-who.fine_length[0])*rng.beta(1.4, 2.2, count)
        length *= .45+.55*smooth((a.at(skin, c+d)+.002)/.006)
        steps = int(np.ceil(length.max()/ds))
        level = rng.uniform(.25, .95, count)
        path, used = self.follow(d, level*.3, steps, 1., ds, np.full(count, -.02))
        total = np.minimum(used, np.maximum(4, (length/ds).astype(int)))
        want = np.linspace(0, 1, m)[None]*(total[:, None]-1)
        lo = np.clip(want.astype(int), 0, steps-1)
        f, r = (want-lo)[..., None], np.arange(count)[:, None]
        d = unit(path[r, lo]*(1-f)+path[r, lo+1]*f)
        s = np.linspace(0, 1, m)[None]*(total*ds)[:, None]
        flat = c+d.reshape(-1, 3)
        base, t = a.at(a.base, flat).reshape(count, m), a.at(a.t, flat).reshape(count, m)
        steep, reach = np.tan(np.radians(rng.uniform(12, 38, count)))[:, None], rng.uniform(.0015, .004, count)[:, None]
        r = base-.0005+reach*(1-np.exp(-(s+.0008)*steep/reach))+level[:, None]*t*smooth(s/.032)
        u = np.linspace(0, 1, m)[None]
        p = c+d*r[..., None]+self.meander(count, u, who.fine_stray*rng.gamma(1.5, .7, count)*np.clip(total*ds/.03, .2, 1))
        got, _ = a.paint((c+d*(base+t)[..., None]).reshape(-1, 3))
        got = {k: v.reshape(count, m).astype('f4') for k, v in got.items()}
        if who.keeps_in:                    # combed away from the face: no hair of the line falls over the forehead
            depth = a.at(skin, flat).reshape(count, m)
            fore = np.degrees(np.arctan2(np.abs(d[:, 0, 0]), d[:, 0, 2])) < 80
            stay = ~fore | (depth.min(1) > np.minimum(depth[:, 0], .002)-.0012)
            got = {k: v[stay] for k, v in got.items()}
            p, total, count = p[stay], total[stay], int(stay.sum())
        return dict(points=p, level=np.ones(count), top=np.ones(count, bool), length=total*ds, grain=rng.normal(0, who.grain, count),
                    wisp=np.arange(count), kind=np.full(count, 2, 'u1'), up=np.ones((count, m)), first=np.ones(count, bool), **got)

    def curls(self, p, d, s):
        """Locks of about a centimetre that wind together: every wisp circles the line it would run along."""
        a, rng, who, c = self.atlas, self.rng, self.who, self.shell.c
        n, m = s.shape
        mids = p[rng.choice(n, who.curl_locks, replace=False), m//2]
        lock = cKDTree(mids).query(p[:, m//2])[1]
        turn, first = rng.uniform(.75, 1.3, len(mids))[lock], rng.uniform(0, 6.283, len(mids))[lock]
        hand = np.where(rng.random(len(mids)) < .5, 1, -1)[lock]
        near = self.who.lobes(a)/max(np.max(self.who.lobes(a)), 1e-6)                      # 1 in the pile, 0 elsewhere
        pile = a.at(near*np.ones(len(a.d)), c+d.reshape(-1, 3)).reshape(n, m)
        size = who.curl[0]+(who.curl[1]-who.curl[0])*pile
        phase = first[:, None]+hand[:, None]*6.283*s/(who.curl[2]*turn[:, None])+rng.normal(0, .35, (n, 1))
        t = unit(np.gradient(p, axis=1))
        out = unit(p-c)
        side = unit(np.cross(t, out))
        size = size*smooth(s/np.minimum(.03, .35*s[:, -1:]))*np.clip(s[:, -1:]/.02, 0, 1)      # short hair cannot wind wide
        if who.clump:                                 # the hairs of a curl hold together from a little above the scalp
            total, many = np.zeros((len(mids), m, 3)), np.bincount(lock, minlength=len(mids))
            np.add.at(total, lock, p)
            mean = total/np.maximum(many, 1)[:, None, None]
            p = p+(mean[lock]-p)*(who.clump*smooth(np.linspace(0, 1, m)/.45))[None, :, None]
        return p+side*(np.cos(phase)*size)[..., None]+out*((np.sin(phase)-.3)*size)[..., None]

    def salt(self, n):
        """Stops by which wisps lying side by side differ: some stay dark, most are a little lighter than the mean."""
        rng, who = self.rng, self.who
        dark = rng.random(n) < who.pepper
        return np.where(dark, -rng.uniform(.8, 2.2, n), rng.normal(.25, .5, n))*who.grain

    def ringlets(self, m=34, ds=.002):
        """Curls a finger's breadth wide, as they are painted in a pile of curly hair: a flat band of some dozen
        hairs that winds round the line the hair runs along, thinner at both ends."""
        a, rng, who, c = self.atlas, self.rng, self.who, self.shell.c
        if not who.ringlets:
            return None
        near = who.lobes(a)/np.max(who.lobes(a))
        want = (near+who.beside*smooth((self.inside-.02)/.03))*(self.inside > .012)
        # spread evenly: of many tries keep those that stand clear of each other
        tries = rng.choice(len(a.d), 14000, p=want/want.sum())
        keep, gap = [], who.apart
        for i in tries:
            if all(np.linalg.norm(a.p[i]-a.p[j]) > gap for j in keep):
                keep.append(i)
            if len(keep) == who.ringlets:
                break
        d0 = a.d[keep]
        n = len(d0)
        pile = near[keep]
        shape = who.ringlet_shape
        length = rng.uniform(shape[5], shape[6], n)
        steps = int(np.ceil(length.max()/ds))
        level = rng.uniform(.88, 1.02, n)+rng.uniform(0, .16, n)*pile
        out_of_it = (rng.random(n) < who.free_curls)*(pile > .4)             # thin curls that stand out of the pile
        level = level+out_of_it*rng.uniform(.10, .34, n)
        path, used = self.follow(d0, level, steps, 1., ds, np.full(n, -.004))
        gap = who.apart
        total = np.minimum(used, np.maximum(8, (length/ds).astype(int)))
        x = np.linspace(0, 1, m)[None]*(total[:, None]-1)
        lo = np.clip(x.astype(int), 0, steps-1)
        r_ = np.arange(n)[:, None]
        d = unit(path[r_, lo]*(1-(x-lo)[..., None])+path[r_, lo+1]*(x-lo)[..., None])
        d = unit(gaussian_filter1d(d, 2.5, axis=1, mode='nearest'))
        s = np.linspace(0, 1, m)[None]*(total*ds)[:, None]
        flat = c+d.reshape(-1, 3)
        base, t = a.at(a.base, flat).reshape(n, m), a.at(a.t, flat).reshape(n, m)
        wide = np.minimum(rng.uniform(shape[0], shape[1], n)*(.5+.5*pile), .45*t.mean(1)+.001)[:, None]
        axis = c+d*(base+np.maximum(level[:, None]*t-wide*.75, .002))[..., None]
        tang = unit(np.gradient(axis, axis=1))
        out = unit(axis-c)
        side = unit(np.cross(tang, out))
        out = np.cross(side, tang)
        turn = (rng.uniform(shape[2], shape[3], n)*(1+.35*pile))[:, None]
        ph = rng.uniform(0, 6.283, n)[:, None]+np.where(rng.random(n) < .5, 1, -1)[:, None]*6.283*s/turn
        radial = side*np.cos(ph)[..., None]+out*np.sin(ph)[..., None]
        line = axis+radial*wide[..., None]
        # the band: broad along the axis, thin across
        k = who.ringlet_hairs
        own = np.repeat(np.arange(n), np.where(out_of_it, k//5, k))
        across, thick = rng.normal(0, 1, (len(own), 1)), rng.normal(0, 1, (len(own), 1))
        u = np.linspace(0, 1, m)[None]
        hold = .25+.75*np.sin(np.pi*np.clip(u*.92+.06, 0, 1))**.6
        p = line[own]+tang[own]*(across*shape[4]*hold)[..., None]+radial[own]*(thick*.0007*(shape[4]/.0024)*hold)[..., None]
        p = p+self.meander(len(own), u, who.curl_stray*rng.gamma(1.4, .7, len(own)))
        p = self.cut(p, rng.uniform(.7, 1, len(own)))
        q = p-c
        dist = np.linalg.norm(q, axis=-1)
        p += q/dist[..., None]*np.maximum(a.at(a.base, p.reshape(-1, 3)).reshape(dist.shape)+.0008-dist, 0)[..., None]
        got, _ = a.paint((c+d*(base+t)[..., None]).reshape(-1, 3))
        got = {key: v.reshape(n, m)[own].astype('f4') for key, v in got.items()}
        # Light where the band turns outward, dark where it dives: painted curls are read by exactly that.
        got['detail'] = (.45*got['detail']+who.band*np.sin(ph)[own]).astype('f4')
        tone = rng.normal(.1, .25, n)[own]+self.salt(len(own))*.55
        return dict(points=p, level=np.ones(len(own)), top=np.ones(len(own), bool), length=(total*ds)[own], grain=tone, wisp=own,
                    kind=np.full(len(own), 4, 'u1'), up=np.ones((len(own), m), 'f4'), first=np.r_[True, own[1:] != own[:-1]], some=np.zeros((len(own), m), 'f4'), **got)

    def balls(self, m=30):
        """Tight coils as they are painted: beads of about five millimetres side by side on the outer surface, each wound
        from some twenty hairs, so that each takes the light like a small ball. Smaller towards the clipped sides."""
        a, rng, who, c = self.atlas, self.rng, self.who, self.shell.c
        if not who.balls:
            return None
        w = who.balls
        ok = np.flatnonzero((a.t > w['least']) & (self.inside > w.get('inside', .0036)))
        tries = rng.choice(ok, 40000)
        d = unit(a.d[tries]+rng.normal(0, .012, (len(tries), 3)))
        t = a.at(a.t, c+d)
        size = w['size']*rng.uniform(.8, 1.2, len(d))*(.42+.58*smooth((t-w['least'])/.006))*(.5+.5*smooth((a.at(self.inside, c+d)-.002)/.007))
        p = c+d*(a.at(a.base, c+d)+np.maximum(t-size*.75+rng.normal(0, .0009, len(d))*smooth(t/.008), .0006))[:, None]
        keep = []
        cell = {}
        g = 2.6*w['size']
        for i in np.argsort(rng.random(len(p))):
            key = tuple(np.floor(p[i]/g).astype(int))
            near = [j for x in (-1, 0, 1) for y in (-1, 0, 1) for z in (-1, 0, 1) for j in cell.get((key[0]+x, key[1]+y, key[2]+z), ())]
            if all(np.linalg.norm(p[i]-p[j]) > w['apart']*(size[i]+size[j]) for j in near):
                keep.append(i); cell.setdefault(key, []).append(i)
        keep = np.array(keep)
        d, p, size = d[keep], p[keep], size[keep]
        n, k = len(keep), w['hairs']
        # each bead winds about its own axis, mostly leaning out of the head
        axis = unit(d*rng.uniform(.3, 1., (n, 1))+rng.normal(0, .6, (n, 3)))
        ref = unit(np.cross(axis, unit(rng.normal(0, 1, (n, 3)))))
        third = np.cross(axis, ref)
        own = np.repeat(np.arange(n), k)
        q = len(own)
        u = np.linspace(0, 1, m)[None]
        hand = np.where(rng.random(n) < .5, 1, -1)[own][:, None]
        turns = rng.uniform(1.0, 1.9, (q, 1))
        ph = rng.uniform(0, 6.283, n)[own][:, None]+rng.normal(0, .9, (q, 1))+hand*6.283*turns*u
        start = rng.uniform(.62, .95, (q, 1))*np.pi                    # from below the middle of the bead up to its crown
        polar = start+(rng.uniform(.06, .35, (q, 1))*np.pi-start)*u
        r = size[own][:, None]*np.where(rng.random((q, 1)) < .65, rng.uniform(.9, 1.06, (q, 1)), rng.uniform(.5, .9, (q, 1)))
        around = ref[own][:, None]*np.cos(ph)[..., None]+third[own][:, None]*np.sin(ph)[..., None]
        out = around*np.sin(polar)[..., None]+axis[own][:, None]*np.cos(polar)[..., None]
        pts = p[own][:, None]+out*r[..., None]+self.meander(q, u, size[own]*w.get('rough', .10))
        rel = pts-c
        dist = np.linalg.norm(rel, axis=-1)
        pts += rel/dist[..., None]*np.maximum(a.at(a.base, pts.reshape(-1, 3)).reshape(dist.shape)+.0004-dist, 0)[..., None]
        got, _ = a.paint(p)
        got = {name: np.repeat(v[own][:, None], m, 1).astype('f4') for name, v in got.items()}
        # the crown of a bead is light, the gap between beads dark
        outward = (out*d[own][:, None]).sum(-1)*np.minimum(r/size[own][:, None], 1)
        got['detail'] = (.35*got['detail']+w['relief']*(outward-.35)).astype('f4')
        print('  %d coils' % n, flush=True)
        return dict(points=pts, level=np.ones(q), top=np.ones(q, bool), length=size[own]*8, grain=rng.normal(0, .25, n)[own]+rng.normal(0, .35, q), wisp=own,
                    kind=np.full(q, 4, 'u1'), up=np.ones((q, m), 'f4'), first=np.r_[True, own[1:] != own[:-1]], some=np.zeros((q, m), 'f4'), **got)

    def veil(self, s, m):
        """Between the curtain and the bare forehead a painting shows a veil: many single hairs that lie like the painted ones
        beside them. Each is a traced hair turned a few degrees round the head."""
        w, rng, a, c = self.who.veil, self.rng, self.atlas, self.shell.c
        if not w or s is None:
            return s
        p = s['points']
        q = p[:, m//2]-c
        pool = np.flatnonzero(s['first'] & (np.degrees(np.arctan2(np.abs(q[:, 0]), q[:, 2])) < 50) & (q[:, 1] > 0))
        side = np.abs(q[pool, 0])
        pick = rng.choice(pool, w['count'], p=(.18+smooth((side-.012)/.03))/(.18+smooth((side-.012)/.03)).sum())
        rel = p[pick]-c
        turn = rng.normal(0, w['spread'], len(pick))+np.sign(rel[:, m//2, 0])*w['towards_side']*rng.random(len(pick))
        x = np.linspace(0, 1, m)[None]
        ang = np.radians(turn)[:, None]*(.25+.75*smooth(x/.5))
        co, si = np.cos(ang), np.sin(ang)
        rel = np.stack((rel[..., 0]*co+rel[..., 2]*si, rel[..., 1], rel[..., 2]*co-rel[..., 0]*si), -1)
        far = np.linalg.norm(rel, axis=-1)
        floor = a.at(a.base, (c+rel).reshape(-1, 3)).reshape(far.shape)+rng.uniform(.0012, .0045, (len(pick), 1))
        rel = rel*(np.where(x > .06, np.maximum(far, floor), far)/far)[..., None]
        new = {k: v[pick].copy() for k, v in s.items()}
        new['points'] = self.cut(c+rel, rng.uniform(w['short'], 1.02, len(pick)).clip(0, 1))+self.meander(len(pick), x, .0012*rng.gamma(1.4, .7, len(pick)))
        new['wisp'] = s['wisp'].max()+1+np.arange(len(pick))
        new['first'][:] = True
        new['grain'] = rng.normal(.15, .4, len(pick)).astype(new['grain'].dtype)
        return {k: np.concatenate((s[k], new[k])) for k in s}

    def parted(self, s):
        """A line of bare scalp along the parting: nothing is rooted on it and the hair of each side leaves it at once."""
        w = self.who.bare_parting
        if not w:
            return
        p, c = s['points'], self.shell.c
        q = p-c
        front = smooth((q[..., 2]-w['from'])/.012)*smooth(q[..., 1]/.03)*(np.abs(p[..., 0]) < .02)
        side = np.sign(p[:, p.shape[1]//3, 0]-w['x'])[:, None]
        off = (p[..., 0]-w['x'])*side
        half = w['half']*(1+.5*np.sin(p[..., 2]*310))
        sel = (s['kind'] == 0) | (s['kind'] == 2)
        want = np.where(off < 3*half, half+np.maximum(off, 0)*.67, off)
        p[sel, :, 0] = (p[..., 0]+side*(want-off)*front)[sel]

    def prune(self, s):
        """No wires: a hair of the mass that runs for a tenth of its way with nothing near it is taken out, a loose hair if
        it does so for half its way. Tendrils and hairs of the neck hang free on purpose."""
        p, kind = s['points'], s['kind']
        t = cKDTree(p[:, ::4].reshape(-1, 3))
        near = p[:, ::3]
        few = t.query_ball_point(near.reshape(-1, 3), .0045, return_length=True).reshape(near.shape[:2]) < 8
        high = near[..., 1].max(1) > self.shell.c[1]-.01
        out = high & (((kind == 0) | (kind == 4)) & (few.mean(1) > .1) | (kind == 1) & (few.mean(1) > .42))
        print('  %d wires taken out' % out.sum(), flush=True)
        return {k: v[~out] for k, v in s.items()}

    def beside_ears(self, s):
        """Hair drawn back passes over and behind the ear, never across it."""
        ear = self.shell.head[self.shell.pinna > .45]
        p, kind = s['points'], s['kind']
        far = np.abs(p[..., 0]) > np.abs(ear[:, 0]).min()-.004
        flat = p[far]
        dist, i = cKDTree(ear[:, 1:]).query(flat[:, 1:], distance_upper_bound=.0022)
        near = np.isfinite(dist)
        near[near] = np.abs(flat[near, 0]) > np.abs(ear[i[near], 0])-.0015
        hit = np.zeros(p.shape[:2], bool)
        hit[far] = near
        out = (hit.sum(1) > self.who.ear_points+3*(kind == 3)) & (kind < 4)
        print('  %d hairs across an ear taken out' % out.sum(), flush=True)
        return {k: v[~out] for k, v in s.items()}

    def hanging(self, m=30):
        """Hair that has come out of the knot and hangs behind the ears and at the nape: thin wisps, curled or not."""
        rng, who, a, c = self.rng, self.who, self.atlas, self.shell.c
        if who.hanging is None:
            return None
        n, k, length, wide, turn = who.hanging
        az, el = np.degrees(np.arctan2(np.abs(a.d[:, 0]), a.d[:, 2])), np.degrees(np.arcsin(a.d[:, 1]))
        ok = np.flatnonzero((self.rooted > .002) & (self.rooted < .022) & (az > 98) & (el < -12))
        i = rng.choice(ok, n)
        root = c+a.d[i]*(a.base[i]-.0006)[:, None]
        out = unit(a.d[i]*[1, 0, 1])
        L = rng.uniform(*length, n)[:, None]
        u = np.linspace(0, 1, m)[None]
        s = u*L
        line = root[:, None]+out[:, None]*(rng.uniform(*who.stand_off, (n, 1))*smooth(s/.02)+.10*s*rng.uniform(0, 1.2, (n, 1)))[..., None]
        line = line+np.array([0, -1., 0])*(s-.004*smooth(s/.015))[..., None]
        side = unit(np.cross(out, [0, 1., 0]))
        ph = rng.uniform(0, 6.283, (n, 1))+np.where(rng.random((n, 1)) < .5, 1, -1)*6.283*s/rng.uniform(*turn, (n, 1))
        size = rng.uniform(*wide, (n, 1))*smooth((s-.008)/.03)
        line = line+side[:, None]*(np.cos(ph)*size)[..., None]+out[:, None]*(np.sin(ph)*size)[..., None]
        line = line+self.meander(n, u, np.full(n, .004))
        each = rng.integers(k[0], k[1]+1, n)
        own = np.repeat(np.arange(n), each)
        q = len(own)
        p = line[own]+rng.normal(0, .0006, (q, 1, 3))*(1.6-smooth(u/.3)*.9)[..., None]+self.meander(q, u, .0011*rng.gamma(1.3, .8, q))
        p = self.cut(p, rng.uniform(.5, 1, q))
        r = p-c
        dist = np.linalg.norm(r, axis=-1)
        floor = a.at(a.base, p.reshape(-1, 3)).reshape(dist.shape)+.0015
        p[:, 1:] += (r/dist[..., None]*np.maximum(floor-dist, 0)[..., None])[:, 1:]
        zero = np.zeros((q, m), 'f4')
        got = {name: zero for name in ('detail', 'broad', 'lamp', 'warm')}
        got['broad'] = zero+np.median(a.spare['broad'][self.inside > 0]).astype('f4')
        return dict(points=p, level=np.ones(q), top=np.ones(q, bool), length=L[own, 0], grain=rng.normal(who.hanging_tone, .4, q), wisp=own,
                    kind=np.full(q, 3, 'u1'), up=zero+1, first=np.r_[True, own[1:] != own[:-1]], some=zero, **got)

    def babies(self, m=30):
        """Short curled hairs that stand before the hairline of the forehead and the temples, each by itself."""
        rng, who, a, c = self.rng, self.who, self.atlas, self.shell.c
        w = who.baby
        if not w:
            return None
        az, el = np.degrees(np.arctan2(np.abs(a.d[:, 0]), a.d[:, 2])), np.degrees(np.arcsin(a.d[:, 1]))
        want = np.exp(-.5*((self.skin-.001)/.0022)**2)*(az < 78)*(el > -5)
        n = w['count']
        d = unit(a.d[rng.choice(len(a.d), n, p=want/want.sum())]+rng.normal(0, .003, (n, 3)))
        # Away from the hair, drooping a little, to any side.
        out = a.at(self.outward, c+d)
        down = np.array([0, -1., 0])-d*(d@np.array([0, -1., 0]))[:, None]
        side = np.cross(d, out)
        t = unit(out*rng.uniform(-.25, .8, (n, 1))+side*rng.normal(0, .9, (n, 1))+down*.25)
        side = unit(np.cross(d, t))
        L = rng.uniform(*w['length'], (n, 1)); x = np.linspace(0, 1, m)[None]; s = x*L
        ph = rng.uniform(0, 6.283, (n, 1))+np.where(rng.random((n, 1)) < .5, 1, -1)*6.283*s/rng.uniform(*w['turn'], (n, 1))
        r = rng.uniform(*w['curl'], (n, 1))*smooth(s/.006)
        base = a.at(a.base, c+d)[:, None]
        p = c+d[:, None]*base[..., None]+t[:, None]*s[..., None]+side[:, None]*((np.cos(ph)-np.cos(ph[:, :1]))*r)[..., None]
        q = p-c
        far = np.linalg.norm(q, axis=-1)
        high = a.at(a.base, p.reshape(-1, 3)).reshape(n, m)-.0004+(.0012+.0007*np.sin(ph))*smooth(s/.004)
        p = c+q/far[..., None]*high[..., None]
        zero = np.zeros((n, m), 'f4')
        got = {k: zero for k in ('detail', 'broad', 'lamp', 'warm')}
        got['broad'] = zero+np.float32(np.median(a.spare['broad'][self.inside > 0]))
        return dict(points=p, level=np.ones(n), top=np.ones(n, bool), length=L[:, 0], grain=rng.normal(w['tone'], .3, n), wisp=np.arange(n),
                    kind=np.full(n, 2, 'u1'), up=zero+1, first=np.ones(n, bool), some=zero, **got)

    def nape(self, m=30):
        """The fine hairs that grow on the neck below the mass and behind the ears: each leaves the skin by itself, fewer
        and shorter the farther below the line. No painted hair stays on the neck, so all that is seen there is here."""
        rng, who, a, c = self.rng, self.who, self.atlas, self.shell.c
        w = who.nape
        if not w:
            return None
        h, tri, normal = self.shell.head, self.shell.tri, self.shell.normal
        mid = h[tri].mean(1)
        d = unit(mid-c)
        az, el = np.degrees(np.arctan2(np.abs(d[:, 0]), d[:, 2])), np.degrees(np.arcsin(np.clip(d[:, 1], -1, 1)))
        line = np.maximum(a.at(self.inside, c+d), a.at(self.skin, c+d))                       # metres above the lower edge of the hair
        size = .5*np.linalg.norm(np.cross(h[tri[:, 1]]-h[tri[:, 0]], h[tri[:, 2]]-h[tri[:, 0]]), axis=1)
        here = smooth((az-w['from'])/14)*smooth((-6-el)/10)*(self.shell.pinna[tri].max(1) < .02)*(np.abs(line) < .06)*(np.abs(mid[:, 0]) < .085)*(np.linalg.norm(mid-c, axis=1) < .165)
        want = size*here*np.where(line > 0, smooth((w['above']-line)/w['above']*1.5), np.exp(line/w['below'])*smooth((line+3.2*w['below'])/w['below']))
        n = w['count']
        i = rng.choice(len(tri), n, p=want/want.sum())
        u, v = rng.random((2, n))
        flip = u+v > 1
        u[flip], v[flip] = 1-u[flip], 1-v[flip]
        bary = np.stack((1-u-v, u, v), 1)
        root = np.einsum('nk,nkj->nj', bary, h[tri[i]])
        nrm = unit(np.einsum('nk,nkj->nj', bary, normal[tri[i]]))
        down = np.array([0, -1., 0])+w['back']*np.stack((-np.sign(root[:, 0])*np.minimum(np.abs(root[:, 0])/.04, 1)*.6, np.zeros(n), -np.ones(n)), 1)
        t = unit(down-nrm*(down*nrm).sum(1, keepdims=True))
        side = np.cross(nrm, t)
        t = unit(t+side*rng.normal(0, w['spread'], (n, 1)))
        side = np.cross(nrm, t)
        long = np.clip(rng.lognormal(np.log(w['length']), .45, n), .25*w['length'], 2.3*w['length'])*np.clip(np.exp(np.minimum(line[i], 0)/(2.5*w['below'])), .35, 1)
        x = np.linspace(0, 1, m)[None]
        s = x*long[:, None]
        rise = np.tan(np.radians(rng.uniform(*w['angle'], n)))[:, None]
        bow = rng.normal(0, w['bow'], (n, 1))
        p = root[:, None]-nrm[:, None]*.0004+t[:, None]*s[..., None]+nrm[:, None]*(rise*s*(1-.35*x))[..., None]+side[:, None]*(bow*s*x)[..., None]
        if w['curl']:
            ph = rng.uniform(0, 6.283, (n, 1))+np.where(rng.random((n, 1)) < .5, 1, -1)*6.283*s/rng.uniform(*w['turn'], (n, 1))
            r = (rng.uniform(.3, 1, (n, 1))*w['curl'])*smooth(s/.012)
            p = p+side[:, None]*(np.cos(ph)*r)[..., None]+nrm[:, None]*((np.sin(ph)+.6)*r)[..., None]
        p = p+self.meander(n, x, .04*long*rng.gamma(1.4, .7, n))
        got, _ = a.paint((c+unit(p-c)*self.radius(unit(p-c).reshape(-1, 3), np.ones(n*m)).reshape(n, m)[..., None]).reshape(-1, 3))
        got = {k: np.broadcast_to(v.reshape(n, m)[:, :1]*0+(np.median(a.spare['broad'][self.inside > 0]) if k == 'broad' else 0), (n, m)).astype('f4') for k, v in got.items()}
        print('  %d hairs on the neck' % n, flush=True)
        return dict(points=p, level=np.ones(n), top=np.ones(n, bool), length=long, grain=rng.normal(w['tone'], .8 if self.key == 'captain' else .35, n), wisp=np.arange(n),
                    kind=np.full(n, 5, 'u1'), up=np.ones((n, m), 'f4'), first=np.ones(n, bool), some=np.zeros((n, m), 'f4'), **got)

    def traced(self, m=30):
        """The hairs painted one by one before the skin (`trace.py`), each a few hairs lying together."""
        import trace_hairs as trace
        if self.key not in trace.WHERE:
            return None
        rng, c, who = self.rng, self.shell.c, self.who
        rows, own, wide, dark, length = [], [], [], [], []
        for name, where in trace.WHERE[self.key].items():
            v = self.pictures[name]
            n = 0
            for line, depth, size in trace.lines(v, where, **who.lines):
                off = who.off_front if name == 'front' else who.off_side
                if name == 'front' and who.front_ends:
                    line = trace.trimmed(line, who.front_ends)
                    if line is None:
                        continue
                into = trace.view_inside(v, line[0]) > 6                     # begins in the mass, or before bare skin
                third = np.abs(line[len(line)//3]-line[0])
                if (name != 'front' and not into or name == 'front' and who.clear_brow) and third[0] > 1.1*third[1]:
                    continue
                p, long = trace.lay(v, self.shell, line, m, off=(off[0]*rng.uniform(.6, 1.4), off[1]*rng.uniform(.6, 1.4)), lead=who.lead if into else .016, free=who.hangs, calm=who.trace_calm if name == 'front' else who.trace_calm/2.5)
                q = p[m//3:].mean(0)-c
                az = np.degrees(np.arctan2(abs(q[0]), q[2]))
                if (name == 'front') != (az < 42):               # every place from the painting that sees it best
                    continue
                k = int(np.clip(rng.normal(3+who.dense*depth*size, 1.5), 2, who.most))
                rows.append(np.repeat(p[None], k, 0)); own.append(np.full(k, len(length))); wide.append(np.full(k, size)); dark.append(np.full(k, depth))
                length.append(long)
                n += 1
            print('  %s: %d painted hairs and wisps traced' % (name, n), flush=True)
        p, own, wide = np.concatenate(rows), np.concatenate(own), np.concatenate(wide)
        k = len(p)
        u = np.linspace(0, 1, m)[None]
        out = unit(p-c)
        side = unit(np.cross(np.gradient(p, axis=1), out))
        first = np.r_[True, own[1:] != own[:-1]]
        free = np.where(first, 0, 1)[:, None]
        size = (wide[:, None]*.00013)*(1.9*(1-smooth(u/.4))+1)*(1-.6*smooth((u-.4)/.6))
        p = p+side*(rng.normal(0, 1, (k, 1))*size*free)[..., None]+out*(rng.normal(0, .7, (k, 1))*size*free)[..., None]
        p = p+self.meander(k, u, .0006*free[:, 0]*rng.gamma(1.4, .7, k))
        p = self.cut(p, np.where(first, 1, rng.uniform(.55, 1, k)))
        zero = np.zeros((k, m), 'f4')
        length = np.array(length)[own]
        got = {name: zero for name in ('detail', 'broad', 'lamp', 'warm')}
        got['broad'] = zero+np.median(self.atlas.spare['broad'][self.inside > 0]).astype('f4')
        return dict(points=p, level=np.ones(k), top=np.ones(k, bool), length=length, grain=rng.normal(-.2, .3, k), wisp=own,
                    kind=np.full(k, 3, 'u1'), up=zero+1, first=first, some=zero, **got)

    def replant(self, d, s):
        a, rng = self.atlas, self.rng
        here = np.minimum(a.at(self.skin, self.shell.c+d[:, 0]), a.at(self.rooted, self.shell.c+d[:, 0]))
        want = self.who.first_hairs(a, d[:, 0], rng)
        out = d.copy()
        moved, far = np.zeros(len(d), bool), np.zeros(len(d))
        field = np.minimum(self.skin, self.rooted)
        bins = np.clip(((want+.002)/.001).astype(int), 0, 9)
        for b in range(10):
            i = np.flatnonzero((bins == b) & (here < want))
            if not len(i):
                continue
            ok = np.flatnonzero(field > b*.001-.002)
            near = a.d[ok[cKDTree(a.d[ok]).query(d[i, 0])[1]]]
            near = unit(near+rng.normal(0, .0035, near.shape))
            gone = np.linalg.norm(near-d[i, 0], axis=1)*.1
            # Out of the skin first, then forward: otherwise the piece near the root lies on the forehead.
            reach = np.clip(gone*2.2, .012, .035)[:, None]
            out[i] = unit(d[i]+(near-d[i, 0])[:, None]*(1-smooth(s[i]/reach-.3))[..., None])
            moved[i], far[i] = gone > .002, gone
        return out, moved, far

    def meander(self, n, u, size):
        """The small way of its own that every hair has: none at the root, more towards the tip."""
        rng = self.rng
        ph = rng.uniform(0, 6.283, (2, n, 1, 3))
        amp = rng.normal(0, 1, (2, n, 1, 3))*size[None, :, None, None]
        u = u[..., None]
        return (amp[0]*np.sin(4.5*u+ph[0])+.2*amp[1]*np.sin(9*u+ph[1]))*smooth(u/.2)

    def cut(self, p, share):
        n, m = p.shape[:2]
        x = np.linspace(0, 1, m)[None]*share[:, None]*(m-1)
        lo = np.clip(x.astype(int), 0, m-2)
        f = (x-lo)[..., None]
        r = np.arange(n)[:, None]
        return p[r, lo]*(1-f)+p[r, lo+1]*f

    def loose(self, s, count):
        """Single hairs that have left the mass: they start in it and end a few millimetres off, in one long arc."""
        rng, c, who = self.rng, self.shell.c, self.who
        pick = rng.choice(np.flatnonzero(s['top'] & s['first'] & (s['length'] > min(.05, float(np.median(s['length']))))), count)
        p = s['points'][pick].astype(float)
        p[:, 1:] = gaussian_filter1d(p, who.loose_smooth, axis=1, mode='nearest')[:, 1:]      # a hair by itself bends in long curves
        n, m = p.shape[:2]
        u = np.linspace(0, 1, m)[None, :, None]
        out = unit(p-c)
        side = unit(np.cross(np.gradient(p, axis=1), out))
        lift = np.minimum(rng.gamma(1.6, who.loose_lift, n), 3.2*who.loose_lift)[:, None, None]
        begin = rng.uniform(.1, .6, n)[:, None, None]
        v = np.clip((u-begin)/(1-begin), 0, 1)
        arc = np.where(rng.random(n)[:, None, None] < .5, np.sin(np.pi*v*.95), smooth(v))      # some come back, some stand off
        p = p+out*lift*arc+side*rng.normal(0, who.loose_lift*1.1, n)[:, None, None]*v**1.5
        # No wires: a lone hair that turns a corner or stands far out reads as bent metal.
        t = unit(np.diff(p[:, 3:], axis=1))
        bend = np.degrees(np.arccos(np.clip((t[:, 1:]*t[:, :-1]).sum(-1), -1, 1)))
        fine = (bend.max(1) < 16) & (bend.sum(1) < 170)
        far = np.linalg.norm(p-c, axis=-1)
        far = far-self.radius(unit(p-c).reshape(-1, 3), np.ones(n*m)).reshape(n, m)
        if who.clear_brow:                          # drawn back: a loose hair may leave the line, not lie across the forehead
            over = self.atlas.at(self.skin, p.reshape(-1, 3)).reshape(n, m)
            fine &= ~((np.degrees(np.arctan2(np.abs(p[..., 0]-c[0]), p[..., 2]-c[2])) < 70) & (over < -.003)).any(1)
        fine &= far.max(1) < who.farthest                   # an arc that leaves the head altogether is a wire
        p, pick = p[fine], pick[fine]
        new = {k: v[pick].copy() for k, v in s.items()}
        new['points'] = p
        new['kind'][:] = 1
        return {k: np.concatenate((s[k], new[k])) for k in s}


def draw(view, strands, tone, width=.00012, backs=None):
    """The strands from a painting's camera, nearest first, coloured by their tone: a check without the player."""
    from draw import lines
    px, z = view.project(strands)
    img = np.zeros((N, N), 'f4')
    zb = np.full((N, N), 1e9) if backs is None else backs.astype('f8').copy()
    lines(px.astype('f8'), z.astype('f8'), tone.astype('f8'), zb, img)
    return img


if __name__ == '__main__':
    key = sys.argv[1]
    cap = Capture(key, '--refit' in sys.argv)
    t0 = time.time()
    s = cap.strands(int(sys.argv[2]) if len(sys.argv) > 2 and sys.argv[2].isdigit() else cap.who.count)
    s = cap.loose(s, cap.who.flyaways)
    line = cap.edge(cap.who.fine_hairs)
    if cap.who.balls:                   # the beads are the outer layer, this hair fills the gaps between them
        high = cap.atlas.at(cap.atlas.t, s['points'][:, 0]) > cap.who.balls['least']
        stays = ~high | (cap.atlas.at(cap.inside, s['points'][:, 0]) < cap.who.balls.get('inside', 0)+.002) | (cap.rng.random(len(high)) < cap.who.balls['under'])
        s = {k: v[stays] for k, v in s.items()}
    more = [line, cap.balls(m=s['points'].shape[1]), cap.veil(drape.bridge(cap, cap.traced(m=s['points'].shape[1]), s['points'].shape[1]), s['points'].shape[1]), cap.ringlets(m=s['points'].shape[1]), drape.bun(cap, s['points'].shape[1]), cap.hanging(m=s['points'].shape[1]), cap.babies(m=s['points'].shape[1]), cap.nape(m=s['points'].shape[1])]
    s = {k: np.concatenate([s[k]]+[x[k] for x in more if x is not None]) for k in s}
    s = cap.prune(s)
    if cap.who.ear_points is not None:
        s = cap.beside_ears(s)
    cap.parted(s)
    print(len(s['points']), 'strands in %.0f s; length mm' % (time.time()-t0), np.round(1000*np.percentile(s['length'], [5, 25, 50, 75, 95])), flush=True)
    STORE.mkdir(exist_ok=True)
    np.savez(STORE/f'{key}-strands.npz', **{k: v.astype('f4') if v.dtype.kind == 'f' else v for k, v in s.items()})
    h, a = cap.shell.head, cap.atlas            # what the packer needs to lay the dark coat under the strands
    cover = a.at(cap.rooted, h)
    more = {}
    if cap.who.bun:
        d, f = icosphere(3)
        more = dict(knot=np.array(cap.who.bun['middle'])+d*np.array(cap.who.bun['radii'])*.64, knot_faces=f)
    np.savez(STORE/f'{key}-under.npz', **more, lift=(np.where(cover > 0, cap.who.coat*a.at(a.t, h)*smooth((cover-.012)/.03), 0)-.0015).astype('f4'), inside=cover.astype('f4'))
    from score import judge
    judge(cap, s, WORK/f'{key}-drawn.jpg')

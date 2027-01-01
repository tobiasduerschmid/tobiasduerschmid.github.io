"""What every hairstyle here shares: the scalp, the skin to lie on, and hair that hangs free."""
import numpy as np

from craft import Surface, hang, resample, gather, wander, curl, trim, unit, smooth
from scalp import Scalp


def direction(az, el):
    a, e = np.radians(az), np.radians(el)
    return np.array([np.sin(a)*np.cos(e), -np.cos(a)*np.cos(e), np.sin(e)])


class Base:
    drops = ()      # names of stored facial locks this style replaces or leaves out

    def __init__(self, head, count, seed=11, over_ear=False):
        self.head, self.count = head, count
        self.rng = np.random.default_rng(seed)
        self.scalp = Scalp(head)
        self.surface = Surface(head)
        ears = head.v[self.scalp.pinna > .5]
        self.ears = [ears[ears[:, 0] < 0].mean(0), ears[ears[:, 0] > 0].mean(0)]
        self.ear_reach = [1., 1.]      # larger for an ear that carries a headset
        # Where loosely drawn-back hair lies on the ear: on its upper third, a little behind the middle.
        self.rests = []
        for s in (-1, 1):
            pin = ears[ears[:, 0]*s > 0]
            want = np.array([0, pin[:, 1].mean()+.004, pin[:, 2].max()-.012])
            near = pin[np.linalg.norm((pin-want)[:, 1:], axis=1) < .007]
            self.rests.append(near[np.argmax(near[:, 0]*s)])

        if over_ear:
            self.surface = Surface(head, self.ear_slopes(ears))

    def ear_slopes(self, ears, rise=.028, cover=.014):
        """The ear stands off the skull. Hair that lies over its upper edge does not follow the
        skin into the fold behind it: it runs from the scalp above the ear straight out to the
        ear's rim. These slopes are that surface, for the combing to lie on."""
        skin = self.head.v[self.scalp.pinna < .05]
        points, normals = [], []
        for s in (-1, 1):
            pin = ears[ears[:, 0]*s > 0]
            top = pin[:, 2].max()
            upper = pin[pin[:, 2] > top-cover]
            for y in np.arange(upper[:, 1].min(), upper[:, 1].max(), .003):
                strip = upper[(upper[:, 1] >= y) & (upper[:, 1] < y+.003)]
                above = skin[(np.abs(skin[:, 1]-y-.0015) < .004) & (np.abs(skin[:, 2]-top-rise) < .006) & (skin[:, 0]*s > 0)]
                if not len(strip) or not len(above):
                    continue
                rim, start = strip[np.argmax(strip[:, 0]*s)], above[np.argmax(above[:, 0]*s)]
                t = np.linspace(0, 1, 12)[:, None]
                out = unit(np.cross(rim-start, [0, 1., 0]))
                points.append(start*(1-t)+rim*t)
                normals.append(np.tile(out*np.sign(out[0]*s), (12, 1)))
        return np.concatenate(points), np.concatenate(normals)

    def skin_point(self, az, el):
        """The point of the scalp in a direction seen from the middle of the skull."""
        c, d = self.scalp.centre, direction(az, el)
        skin = self.head.v[self.scalp.inside > -.01]
        return skin[np.argmax((skin-c)@d-3*np.linalg.norm(np.cross(skin-c, d), axis=1))]

    def round_ears(self, p, d, strength=1.6, reach=.05, up=.012):
        """Hair combed past an ear goes over and behind it, not through it."""
        for ear, wide in zip(self.ears, self.ear_reach):
            e = p-ear
            push = smooth(1-np.linalg.norm(e, axis=1)/(reach*wide))[:, None]
            d = d+push*strength*unit(e+[0, 0, up])
        return d

    def over_ears(self, p, d, amount=.7, reach=.055):
        """Loosely drawn-back hair sags as it passes the ear and lies over its upper edge."""
        for ear in self.ears:
            e = p-ear
            near = smooth(1-np.linalg.norm(e, axis=1)/reach)*smooth((e[:, 2]-.004)/.02)*smooth((.012-e[:, 1])/.03)
            d = d+near[:, None]*amount*np.array([0, 0, -1.])
        return d

    def drape(self, p, d, weight):
        """Steer hair from the temple over the upper edge of the ear before it goes on.
        weight: per strand, how much it belongs to the hair that does this."""
        for rest in self.rests:
            # Each hair comes down to the level of the ear's upper third on its own way back,
            # so the hair crosses the ear as a sheet, not as one rope through one point.
            mine = (p[:, 0]*rest[0] > 0)*weight*smooth((rest[1]+.012-p[:, 1])/.012)*smooth((p[:, 2]-rest[2])/.008)
            d = unit(d)+mine[:, None]*1.6*np.array([0, .25, -1.])
        return d

    def close_at_ears(self, q, keep=.3, reach=.042):
        """Over the ear the hair lies close: it rests on the ear, it does not stand off it."""
        near = np.zeros(len(q))
        for rest in self.rests:
            near = np.maximum(near, smooth(1-np.linalg.norm(q-rest, axis=1)/reach))
        return 1-(1-keep)*near

    def drapes(self, roots, az):
        """Which roots: between temple and ear, up to a few centimetres above the ear."""
        top = max(r[2] for r in self.rests)+.012
        return smooth((az-36)/10)*smooth((98-az)/8)*smooth((.05-(roots[:, 2]-top))/.03)

    def solids(self):
        return []

    def loose(self, name, pick, clumps, per_clump, length, heading, m=28, spread=.004, gravity=.5,
              stiff=.84, off=(.0015, .004), wave=(0., 0.), outward=0., tight=.85, bend_at=.0, ragged=.2):
        """Separate strands that hang free of the combed hair: a few thin pointed locks.
        pick: roots to choose the middles of the locks from. length, heading: functions of the
        middle's (az, side) giving metres and a direction."""
        rng, sc = self.rng, self.scalp
        roots, normals, inside = self.edge
        idx = np.flatnonzero(pick(roots, inside))
        mid = idx[rng.choice(len(idx), clumps, replace=False)]
        tree_n = per_clump
        start, head_dir, lengths, group, least = [], [], [], [], []
        for g, c in enumerate(mid):
            az = float(sc.angles(roots[c][None])[0][0])
            side = 1. if roots[c, 0] > 0 else -1.
            near = idx[np.argsort(np.linalg.norm(roots[idx]-roots[c], axis=1))[:max(3, int(tree_n*rng.uniform(.5, 1.5)))]]
            near = near[np.linalg.norm(roots[near]-roots[c], axis=1) < spread*2.5]
            k = len(near)
            L = length(az, side)*rng.uniform(.9, 1.1)
            d = unit(np.asarray(heading(az, side, normals[c]), float))
            start.append(roots[near])
            head_dir.append(unit(d+rng.normal(0, .06, (k, 3))))
            lengths.append(L*rng.uniform(1-ragged, 1.05, k))
            group.append(np.full(k, g))
            least.append(np.full(k, rng.uniform(*off)))
        start, head_dir, lengths, group, least = map(np.concatenate, (start, head_dir, lengths, group, least))
        side = np.sign(start[:, 0])[:, None]

        def bend(p, s, d):
            pull = np.zeros_like(p)
            pull[:, 0] = side[:, 0]*outward*smooth((s-bend_at)/.03)
            return pull
        path, used = hang(self.surface, start, head_dir, lengths, gravity=gravity, stiff=stiff,
                          least=least, bend=bend)
        pts, _ = resample(path, used, m, soften=.8)
        first = np.array([np.flatnonzero(group == g)[0] for g in range(group.max()+1)])
        u = np.linspace(0, 1, m)
        if wave[0]:
            turns = rng.uniform(wave[1]*.7, wave[1]*1.2, group.max()+1)[group]
            phase = rng.uniform(0, 6.3, group.max()+1)[group]
            pts = curl(pts, np.full(len(pts), wave[0]), turns, phase, grow=.3)
        pts = gather(pts, first[group], pts, tight*smooth(u/.5)**.8, rng.uniform(.75, 1., len(pts)))
        pts = wander(pts, rng, .0005*rng.uniform(.4, 1.6, len(pts)), waves=2)
        self.surface.keep_out(pts[:, 2:], .0008)
        return pts


    def wisps(self, pick, clumps, per_clump, length, heading, m=30, spread=.004, gravity=.8, stiff=.82,
              off=(.002, .006), wave=(0., 0.), outward=0., bend_at=.015, cores=(1, 2), ragged=.4,
              tight=(.5, .95), core_width=1.9, single_width=.55, swing=0., back=0., core_hold=(.93, 1.)):
        """Thin locks that hang free, as a photograph shows them: each is one or two tight
        strands of a dozen hairs (a dark, sharp line: `cores`, stored wide) with single hairs
        around it that leave it, end earlier and are barely seen. Skin shows between the locks.
        Returns the points and the width of every strand against the lock's usual radius."""
        rng, sc = self.rng, self.scalp
        roots, normals, inside = self.edge
        idx = np.flatnonzero(pick(roots, inside))
        mid = idx[rng.choice(len(idx), min(clumps, len(idx)), replace=False)]
        start, head_dir, lengths, group, least, share, width, hold = [], [], [], [], [], [], [], []
        for g, c in enumerate(mid):
            az = float(sc.angles(roots[c][None])[0][0])
            side = 1. if roots[c, 0] > 0 else -1.
            near = idx[np.argsort(np.linalg.norm(roots[idx]-roots[c], axis=1))[:max(3, int(per_clump*rng.uniform(.5, 1.5)))]]
            near = near[np.linalg.norm(roots[near]-roots[c], axis=1) < spread*2.5]
            k = len(near)
            core = np.arange(k) < rng.integers(cores[0], cores[1]+1)
            L = length(az, side)*rng.uniform(.9, 1.1)
            d = unit(np.asarray(heading(az, side, normals[c]), float))
            start.append(roots[near])
            head_dir.append(unit(d+rng.normal(0, .05, (k, 3))))
            lengths.append(np.full(k, L))
            group.append(np.full(k, g))
            least.append(np.full(k, rng.uniform(*off)))
            share.append(np.where(core, rng.uniform(.88, 1., k), rng.uniform(1-ragged, 1., k)))
            width.append(np.where(core, core_width*rng.uniform(.75, 1.1, k), single_width*rng.uniform(.8, 1.3, k)))
            hold.append(np.where(core, rng.uniform(*core_hold, k), rng.uniform(*tight, k)))
        start, head_dir, lengths, group, least, share, width, hold = map(
            np.concatenate, (start, head_dir, lengths, group, least, share, width, hold))
        side = np.sign(start[:, 0])[:, None]
        own_way = rng.normal(0, swing, group.max()+1)[group]      # every lock falls a little its own way

        def bend(p, s, d):
            pull = np.zeros_like(p)
            pull[:, 0] = (side[:, 0]*outward+own_way)*smooth((s-bend_at)/.03)
            pull[:, 1] = back*smooth((s-bend_at-.01)/.04)      # then back along the side of the head
            return pull
        path, used = hang(self.surface, start, head_dir, lengths, gravity=gravity, stiff=stiff, least=least, bend=bend)
        pts, _ = resample(path, used, m, soften=.8)
        first = np.array([np.flatnonzero(group == g)[0] for g in range(group.max()+1)])
        u = np.linspace(0, 1, m)
        if wave[0]:
            turns = rng.uniform(wave[1]*.7, wave[1]*1.2, group.max()+1)[group]
            phase = rng.uniform(0, 6.3, group.max()+1)[group]
            pts = curl(pts, np.full(len(pts), wave[0]), turns, phase, grow=.3)
        pts = gather(pts, first[group], pts, smooth(u/.35)**.8, hold)
        pts = wander(pts, rng, np.where(hold > .93, .0002, .0009)*rng.uniform(.4, 1.6, len(pts)), waves=1.4)
        pts = trim(pts, share)
        self.surface.keep_out(pts[:, 2:], .0008)
        return pts, width

    def fine(self, lean, pick=None, length=(.006, .026), share=.5, lie=(.0004, .0018), band=.009):
        """The short, fine hairs every hairline has. lean(roots, normals) gives their direction."""
        rng = self.rng
        r, n, d = self.scalp.roots(len(self.edge[0]), rng, edge=.004, shift=.003)     # some stand before the line
        d = d-.003
        sel = (d < band) & (rng.random(len(d)) < share)
        if pick is not None:
            sel &= pick(r, d)
        r, n = r[sel], n[sel]
        path, used = hang(self.surface, r, lean(r, n), rng.uniform(*length, len(r)), ds=.002, gravity=.25,
                          stiff=.9, least=rng.uniform(*lie, len(r)))
        out, _ = resample(path, used, 10)
        return wander(out, rng, .0006, waves=1.2)

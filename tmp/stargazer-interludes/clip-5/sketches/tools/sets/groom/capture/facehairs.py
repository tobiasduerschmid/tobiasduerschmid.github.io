"""Hair on the face, hair by hair from the paintings: brows, moustache, beard, stubble.

  run.sh facehairs.py captain [--look]     # writes film/assets/groom/<key>-facehairs.npz

1. A painted hair is a thin ridge, dark or light. Every ridge inside the regions below is followed both ways
   (`trace_hairs.arm`), turned so that it starts at its root, and laid on the skin through the painting's camera.
2. Where two paintings show the same skin, the one that looks at it more squarely gives the hairs.
3. A painting shows the top layer only. The hairs under it are copies of traced neighbours, moved a little over the skin and
   turned a little: their direction, length and curl are the painted ones. `FILL` says how many per traced hair.
Every hair is bound to the skin triangle its root stands on (`facial.py` packs them).
"""
import sys

import cv2
import numpy as np
from scipy.ndimage import distance_transform_edt, gaussian_filter, gaussian_filter1d, map_coordinates
from scipy.spatial import cKDTree

from surface import SKIN, Shell, smooth, unit
from trace_hairs import arm
from views import CLIP, N, form, views

STORE = CLIP/'film/assets/groom'
# Regions in the paintings (1254 px), read off by eye. (lock, which hairs: d dark, l light, corner points)
WHERE = {
    'captain': {
        'front': [
            ('Brows', 'dl', [(440, 402), (452, 380), (480, 352), (505, 344), (560, 352), (600, 364), (622, 372), (622, 400), (590, 398), (540, 396), (500, 396), (470, 400), (450, 408)]),
            ('Brows', 'dl', [(680, 372), (700, 366), (740, 356), (780, 342), (806, 346), (830, 364), (846, 402), (832, 402), (812, 392), (780, 392), (730, 396), (690, 400), (678, 392)]),
            ('Moustache', 'dl', [(522, 690), (522, 655), (545, 625), (600, 606), (622, 590), (645, 594), (660, 600), (675, 590), (695, 592), (730, 612), (770, 632), (786, 660), (790, 700), (776, 720),
                                 (764, 705), (752, 680), (742, 655), (715, 640), (690, 636), (660, 638), (640, 636), (600, 652), (575, 670), (560, 690), (548, 705), (530, 730), (505, 745), (500, 735), (525, 705)]),
            ('Under lip', 'dl', [(595, 700), (620, 702), (700, 702), (722, 705), (715, 725), (690, 735), (676, 750), (640, 748), (630, 735), (610, 725)]),
            ('Beard', 'ld', [(480, 740), (520, 720), (550, 722), (560, 748), (590, 765), (630, 750), (645, 742), (690, 742), (710, 765), (740, 752), (750, 725), (775, 712), (795, 740), (805, 770),
                             (790, 810), (740, 845), (690, 856), (600, 852), (540, 830), (480, 800)]),
            ('Sideburns', 'l', [(436, 660), (460, 665), (500, 690), (530, 700), (520, 720), (480, 740), (480, 800), (440, 740), (426, 690)]),
            ('Sideburns', 'ld', [(795, 740), (820, 700), (840, 690), (840, 740), (805, 790), (805, 770)])],
        'left': [
            ('Beard', 'l', [(196, 800), (206, 740), (240, 728), (270, 750), (305, 740), (315, 728), (340, 730), (360, 760), (375, 800), (372, 830), (330, 846), (260, 850), (215, 838)]),
            ('Sideburns', 'l', [(355, 745), (400, 735), (440, 690), (480, 650), (500, 600), (505, 560), (590, 560), (600, 640), (622, 680), (605, 760), (560, 785), (480, 800), (400, 825), (365, 830)])],
        'right': [
            ('Beard', 'l', [(845, 745), (880, 722), (915, 706), (940, 715), (945, 735), (985, 740), (1002, 722), (1030, 735), (1046, 770), (1044, 800), (1020, 835), (975, 850), (900, 846), (870, 830), (850, 790)]),
            ('Sideburns', 'l', [(612, 560), (690, 560), (700, 610), (740, 620), (790, 660), (850, 680), (895, 690), (880, 712), (845, 745), (855, 800), (860, 835), (800, 815), (720, 800), (650, 785), (618, 750), (610, 660)])]},
    'malik': {
        'front': [
            ('Brows', 'd', [(462, 398), (470, 382), (490, 364), (520, 357), (580, 360), (612, 372), (614, 400), (560, 400), (520, 392), (490, 396)]),
            ('Brows', 'd', [(682, 372), (690, 358), (710, 360), (760, 355), (800, 352), (832, 375), (838, 404), (800, 404), (760, 396), (710, 402), (688, 400)]),
            ('Stubble', 'd', [(530, 660), (535, 630), (560, 606), (600, 588), (620, 576), (645, 578), (660, 592), (675, 576), (700, 578), (720, 596), (760, 606), (782, 630), (784, 668), (766, 670), (755, 640),
                              (735, 618), (700, 606), (660, 606), (640, 602), (605, 610), (575, 630), (556, 660)]),
            ('Stubble', 'd', [(620, 692), (700, 692), (690, 722), (640, 722)]),
            ('Stubble', 'd', [(446, 560), (450, 690), (480, 738), (540, 785), (590, 812), (660, 820), (720, 810), (780, 770), (822, 715), (838, 640), (838, 560), (800, 590), (790, 680), (755, 700),
                              (750, 735), (700, 742), (620, 742), (560, 735), (530, 700), (505, 640), (490, 590)])],
        'left': [
            ('Stubble', 'd', [(276, 575), (285, 548), (320, 556), (352, 578), (366, 600), (368, 660), (345, 660), (344, 625), (325, 605), (300, 585)]),
            ('Stubble', 'd', [(262, 720), (290, 712), (340, 700), (350, 670), (370, 660), (400, 620), (440, 560), (560, 545), (640, 545), (645, 640), (625, 700), (560, 738), (470, 765), (400, 800), (300, 805), (270, 780)])],
        'right': [
            ('Stubble', 'd', [(895, 640), (900, 590), (915, 565), (950, 560), (975, 540), (985, 560), (950, 580), (925, 600), (918, 640)]),
            ('Stubble', 'd', [(625, 545), (720, 545), (800, 560), (850, 620), (890, 650), (915, 690), (960, 695), (1000, 700), (1004, 745), (985, 780), (940, 800), (880, 790), (800, 745), (700, 735), (650, 715), (625, 650)])]},
    'sophia': {'front': [
        ('Brows', 'd', [(478, 440), (485, 421), (502, 413), (540, 410), (580, 412), (606, 417), (628, 423), (630, 441), (606, 442), (580, 440), (540, 437), (505, 438)]),
        ('Brows', 'd', [(702, 443), (707, 428), (730, 417), (760, 411), (800, 410), (830, 419), (850, 434), (853, 443), (824, 437), (800, 437), (770, 439), (740, 441), (715, 445)])]},
    'mara': {'front': [
        ('Brows', 'd', [(470, 486), (490, 460), (520, 440), (560, 440), (600, 448), (632, 462), (636, 486), (610, 486), (570, 476), (530, 466), (500, 472), (476, 492)]),
        ('Brows', 'd', [(682, 480), (688, 458), (720, 448), (780, 436), (800, 438), (830, 460), (842, 482), (835, 482), (805, 464), (770, 470), (730, 478), (700, 492)])]}}
LIPS = {'captain': [(545, 676), (600, 652), (640, 636), (660, 641), (690, 636), (722, 646), (762, 678), (715, 692), (660, 700), (600, 692)],
        'malik': [(556, 655), (600, 622), (640, 606), (662, 612), (690, 606), (730, 625), (762, 655), (715, 680), (662, 692), (610, 680)]}
STRAIGHT = {'Brows': .93, 'Moustache': .86, 'Under lip': .86, 'Beard': .84, 'Sideburns': .91, 'Stubble': .8}      # chord over length: more bent lines are two hairs
MIDDLE = 656            # the column between the brows in the front paintings
# least darkness or lightness of a ridge (stops), shortest and longest traced hair (pixels), lift of the tip as a share of the length
RULES = {'Brows': dict(least=.05, short=6, long=24, lift=.10), 'Moustache': dict(least=.07, short=7, long=24, lift=.16),
         'Under lip': dict(least=.07, short=6, long=20, lift=.16), 'Beard': dict(least=.06, short=7, long=28, lift=.24),
         'Sideburns': dict(least=.10, short=7, long=32, lift=.20), 'Stubble': dict(least=.10, short=2.2, long=7, lift=.55)}
# copies per traced hair: (dark, light), how far they stray (metres)
FILL = {'captain': {'Brows': (17., 0.), 'Moustache': (10., .3), 'Under lip': (6., 1.), 'Beard': (.6, 3.6), 'Sideburns': (2.2, 3.2)},
        'malik': {'Brows': (17., 0.), 'Stubble': (.9, 0.)}, 'sophia': {'Brows': (34., 0.)}, 'mara': {'Brows': (20., 0.)}}
STRAY = {'Brows': .0007, 'Moustache': .0009, 'Under lip': .0009, 'Beard': .0014, 'Sideburns': .0028, 'Stubble': .0016}
# share of the traced lines that are hairs: between white hairs the dark lines are mostly gaps, on dark hair the light ones mostly gleams
REAL = {('Beard', 'd'): .16, ('Brows', 'l'): .18, ('Moustache', 'l'): .45,  ('Under lip', 'l'): .9}
PULL = {'front': 1.25, 'turn': 1., 'left': 1., 'right': 1.}
M = 9


def fill(ring):
    m = np.zeros((N, N), 'u1')
    cv2.fillPoly(m, [np.array(ring, 'i4')], 1)
    return m


def ridge(lum, scales=(.8, 1.1, 1.5)):
    """Strength and direction of thin bright lines."""
    best, angle = np.zeros((N, N)), np.zeros((N, N))
    for s in scales:
        xx, yy, xy = (gaussian_filter(lum, s, order=o)*s**1.6 for o in ((0, 2), (2, 0), (1, 1)))
        half = np.sqrt((.5*(xx-yy))**2+xy*xy)
        top = .5*(xx+yy)+half
        a = .5*np.arctan2(2*xy, xx-yy)+np.pi/2
        b = top > best
        best, angle = np.where(b, top, best), np.where(b, a, angle)
    return best, angle


def grows(name, view, p):
    """Rough direction from root to tip in the picture: only its sign along the painted line counts."""
    if name == 'Brows':
        side = -1. if p[0] < MIDDLE else 1.
        near = smooth((75-abs(p[0]-MIDDLE))/45)           # beside the nose they stand up
        return np.array([side*(1-.6*near), -.25-.9*near])
    if view == 'front':
        return np.array([np.clip((p[0]-658)/110, -.8, .8), 1.])
    return np.array([(.35 if name == 'Moustache' else .15)*(1 if view == 'left' else -1), 1.])


def traced(view, name, kinds, ring):
    rule = RULES[name]
    rgb = view.rgb/255
    lum = np.log2(np.clip(rgb, 0, 1)**2.2@np.array([.25, .62, .13])+.006)
    inside = fill(ring)
    walk = cv2.dilate(inside, np.ones((9, 9), 'u1')).astype(bool)
    edge = np.zeros((N, N))
    out = []
    for kind in kinds:
        strong, angle = ridge(lum if kind == 'd' else -lum)
        cos, sin = np.cos(2*angle), np.sin(2*angle)
        free = np.ones((N, N), 'u1')
        order = np.argsort(-np.where(inside > 0, strong, 0).ravel())
        for k in order[:int(inside.sum())]:
            y, x = divmod(int(k), N)
            if strong[y, x] < rule['least']:
                break
            if not free[y, x]:
                continue
            a = [arm(float(x), float(y), w, strong, cos, sin, walk, edge, rule['least'], .75, int(rule['long']/1.5)) for w in (1., -1.)]
            line = np.vstack((a[1][::-1], a[0][1:]))
            ij = np.clip(np.round(line).astype(int), 0, N-1)
            size = (len(line)-1)*.75
            wide = 1 if name in ('Brows', 'Stubble') else 1
            if size < rule['short'] or (free[ij[:, 1], ij[:, 0]] == 0).mean() > .5:
                cv2.circle(free, (x, y), wide, 0, -1)
                continue
            d, want = line[-1]-line[0], grows(name, view.name, line.mean(0))
            c = d@want/(np.linalg.norm(d)*np.linalg.norm(want)+1e-6)
            for q in ij:
                free[q[1], q[0]] = 0; free[min(q[1]+1, N-1), q[0]] = 0; free[q[1], min(q[0]+1, N-1)] = 0
            if name == 'Brows' and view.key == 'sophia' and 40 < abs(line.mean(0)[0]-MIDDLE) and abs(d[1]) > .8*abs(d[0]):
                continue
            if name == 'Brows' and abs(c) < .45:                    # a strand of the fringe that crosses the brow, a crease
                continue
            if c < 0:
                line = line[::-1]
            line = gaussian_filter1d(line, min(5., len(line)/6), axis=0, mode='nearest')
            if np.linalg.norm(line[-1]-line[0]) < STRAIGHT[name]*np.linalg.norm(np.diff(line, axis=0), axis=1).sum():
                continue
            t = np.linspace(0, len(line)-1, M)
            line = np.stack([np.interp(t, np.arange(len(line)), line[:, j]) for j in (0, 1)], 1)
            tone = float(map_coordinates(strong, [line[:, 1], line[:, 0]], order=1).mean())
            out.append((line, kind, tone))
    return out


class Skin:
    def __init__(self, key):
        self.shell = Shell(key)
        self.p, self.n, self.tri = self.shell.head, self.shell.normal, self.shell.tri
        self.mid = self.p[self.tri].mean(1)
        self.tree = cKDTree(self.mid)

    def foot(self, q):
        """Nearest skin: triangle corners, weights, point, normal."""
        near = self.tree.query(q, k=6)[1]
        best = None
        for j in range(near.shape[1]):
            tri = self.tri[near[:, j]]
            a, b, c = np.moveaxis(self.p[tri], 1, 0)
            nrm = np.cross(b-a, c-a)
            den = np.maximum((nrm*nrm).sum(1), 1e-24)
            r = q-a
            s = (np.cross(r, c-a)*nrm).sum(1)/den
            t = (np.cross(b-a, r)*nrm).sum(1)/den
            w = np.clip(np.stack((1-s-t, s, t), 1), 0, 1)
            w /= w.sum(1, keepdims=True)
            f = np.einsum('ij,ijk->ik', w, self.p[tri])
            d = np.linalg.norm(f-q, axis=1)
            if best is None:
                best = [d, tri, w, f]
            else:
                m = d < best[0]
                for k, v in enumerate((d, tri, w, f)):
                    best[k] = np.where(m if v.ndim == 1 else m[:, None], v, best[k])
        _, tri, w, f = best
        return tri, w, f, unit(np.einsum('ij,ijk->ik', w, self.n[tri]))


def lift(view, skin, lines):
    """Painted lines as points on the skin they are painted on."""
    z = skin.shell.depth_map(view, skin.p, skin.tri)
    bad = z > 1e7
    z = z[tuple(distance_transform_edt(bad, return_distances=False, return_indices=True))]
    p = np.array(lines)
    d = map_coordinates(z, [p[..., 1], p[..., 0]], order=1, mode='nearest')
    d = np.minimum(d, d.min(1, keepdims=True)+.012)
    f = view.camera['lens']
    seen = np.stack(((p[..., 0]/N-.5)*d/f, -(p[..., 1]/N-.5)*d/f, -d), -1)
    q = np.asarray(view.camera['rotation'], float)*[-1, -1, -1, 1]
    flat = form.turned(q, seen.reshape(-1, 3)-np.asarray(view.camera['shift'], float))+np.asarray(view.camera['center'], float)
    return flat.reshape(p.shape[:2]+(3,))


def main(key, look=False):
    pics, skin = views(key), Skin(key)
    rng = np.random.default_rng(23)
    got = []
    for name, regions in WHERE[key].items():
        for lock, kinds, ring in regions:
            lines = traced(pics[name], lock, kinds, ring)
            if lines:
                got.append((name, lock, ring, lines))
            print(name, lock, {k: sum(l[1] == k for l in lines) for k in kinds}, flush=True)
    where = [(n, r) for n, rs in WHERE[key].items() for (_, _, r) in rs]
    masks = {n: cv2.dilate(np.maximum.reduce([fill(r) for m, r in where if m == n]), np.ones((7, 7), 'u1')) for n in WHERE[key]}
    out = {k: [] for k in ('points', 'tri', 'w', 'lock', 'light', 'tone', 'normal')}
    for name, lock, ring, lines in got:
        v = pics[name]
        pts = lift(v, skin, [l[0] for l in lines])
        tri, w, foot, nrm = skin.foot(pts[:, 0])
        # The painting that looks at this skin most squarely gives its hairs.
        def rank(n):
            u = pics[n]
            px, _ = u.project(foot)
            i = np.clip(np.round(px).astype(int), 0, N-1)
            return (unit(u.eye-foot)*nrm).sum(1)*PULL[n]*masks[n][i[:, 1], i[:, 0]]
        mine = rank(name)
        keep = np.ones(len(pts), bool)
        if lock != 'Brows':
            for n in WHERE[key]:
                if n != name:
                    keep &= mine >= rank(n)-rng.uniform(0, .06, len(pts))
        strong = np.array([l[2] for l in lines])
        for kind in kinds:              # the clearest ones stay
            m = np.array([l[1] == kind for l in lines])
            if m.any():
                keep &= ~m | (strong >= np.quantile(strong[m], 1-REAL.get((lock, kind), 1.))-rng.uniform(0, .03, len(m)))
        keep &= (unit(v.eye-foot)*nrm).sum(1) > np.where([l[1] == 'd' for l in lines], .42, .2)      # beyond that a line runs round the edge of the face
        print(name, lock, 'kept', int(keep.sum()), 'of', len(keep), flush=True)
        names = np.array(['Brows', 'Moustache', 'Under lip', 'Beard', 'Sideburns', 'Stubble'])
        if lock == 'Stubble':                  # no border: the dots get rarer over the last centimetre of the region
            px = np.clip(np.round(v.project(foot)[0]).astype(int), 0, N-1)
            keep &= rng.random(len(pts)) < .12+.88*np.clip(distance_transform_edt(fill(ring))[px[:, 1], px[:, 0]]/30, 0, 1)
        out['points'].append(pts[keep]); out['tri'].append(tri[keep]); out['w'].append(w[keep]); out['normal'].append(nrm[keep])
        out['lock'].append(np.full(int(keep.sum()), int(np.flatnonzero(names == lock)[0])))
        out['light'].append(np.array([l[1] == 'l' for l in lines])[keep]); out['tone'].append(np.array([l[2] for l in lines])[keep])
    s = {k: np.concatenate(v) for k, v in out.items()}
    if key == 'captain':
        s = thin_upwards(skin, s, rng)
    s['copy'] = np.zeros(len(s['tri']), bool)
    s['full'] = np.ones(len(s['tri']))
    s = under(key, pics, skin, s, rng)
    comb(s, names_of('Stubble'), .6)
    comb(s, names_of('Brows'), .8, .0032, .75)
    if key == 'sophia':                 # painted straight: their inner ends stand as high as the middle
        off = np.abs(s['points'][..., 0])
        s['points'][..., 1] += (.0010*smooth((.026-off)/.010)-.0004*smooth((off-.026)/.006)*smooth((.046-off)/.006))*(s['lock'] == names_of('Brows'))[:, None]
    if key == 'sophia':                 # and their inner ends are a few soft hairs
        stay = rng.random(len(s['tri'])) < .25+.75*smooth((np.abs(s['points'][:, 0, 0])-.012)/.014)
        s = {k: v[stay] for k, v in s.items()}
    s = settle(skin, s, rng)
    if key == 'captain':                # a pixel just under the chin's edge lies on the throat, a hand's breadth behind the beard
        throat = (s['lock'] == names_of('Beard')) & (s['points'][:, 0, 2] < .088)
        s = {k: v[~throat] for k, v in s.items()}
    if key in LIPS:                     # hair hangs a little over the lip, it does not lie on it
        q, _ = pics['front'].project(s['points'].reshape(-1, 3))
        q = np.clip(np.round(q).astype(int), 0, N-1)
        on = (fill(LIPS[key])[q[:, 1], q[:, 0]] > 0).reshape(s['points'].shape[:2]).mean(1)
        s = {k: v[on < .3] for k, v in s.items()}
    np.savez_compressed(STORE/f'{key}-facehairs.npz', **s)
    for i, n in enumerate(('Brows', 'Moustache', 'Under lip', 'Beard', 'Sideburns', 'Stubble')):
        m = s['lock'] == i
        if m.any():
            size = np.linalg.norm(np.diff(s['points'][m], axis=1), axis=-1).sum(1)*1000
            print(f"{n}: {int((m & ~s['copy']).sum())} traced, {int(m.sum())} in all, {s['light'][m].mean():.2f} light, length {np.percentile(size, [10, 50, 90]).round(1)} mm")
    if look:
        picture(key, pics, s)


def names_of(name):
    return ('Brows', 'Moustache', 'Under lip', 'Beard', 'Sideburns', 'Stubble').index(name)


def comb(s, lock, share, near=.006, curve=.6):
    """Clipped hairs are painted as dots: the way one lies is unsure, the way its neighbourhood lies is not."""
    m = np.flatnonzero(s['lock'] == lock)
    if not len(m):
        return
    p = s['points'][m]
    d = unit(p[:, -1]-p[:, 0])
    mean = np.array([d[i].sum(0) for i in cKDTree(p[:, 0]).query_ball_point(p[:, 0], near)])
    size = np.linalg.norm(p[:, -1]-p[:, 0], axis=1)[:, None]
    t = np.linspace(0, 1, p.shape[1])[None, :, None]
    straight = p[:, :1]+(unit(unit(mean)*share+d*(1-share))*size)[:, None]*t
    bend = p-(p[:, :1]+(p[:, -1:]-p[:, :1])*t)
    s['points'][m] = straight+bend*curve


def thin_upwards(skin, s, rng):
    """On the cheek only every third painted line stays, fewer and darker the higher it stands: at the jaw edge the
    paintings show hair beside hair, a finger's breadth above it single ones and then bare skin, with no border."""
    side = np.flatnonzero(s['lock'] == names_of('Sideburns'))
    root = s['points'][side, 0]
    lower = s['points'][side].min(1)
    # height above the lowest hairs at the same depth along the jaw
    def lowest(x, z):
        near = np.abs(lower[:, 2]-z)+.5*np.abs(np.sign(lower[:, 0])-np.sign(x)) < .006
        return np.percentile(lower[near, 1], 8) if near.any() else lower[:, 1].min()
    low = np.array([lowest(x, z) for x, z in root[:, [0, 2]]])
    up = np.clip((root[:, 1]-low-.012)/.040, 0, 1)
    before_ear = smooth((root[:, 2].min()+.034-root[:, 2])/.016)      # the strip under the temple hair stays longer
    stay = np.clip(1-1.1*up*(1-.75*before_ear), .08, 1)
    keep = np.ones(len(s['tri']), bool)
    keep[side] = rng.random(len(side)) < stay
    s['light'][side] &= rng.random(len(side)) > .12+.3*up
    return {k: v[keep] for k, v in s.items()}


def cover(view, lock, light, ring):
    """How much of a region this kind of hair covers in the painting, 0..1 per pixel."""
    rgb = view.rgb/255
    lum = np.log2(np.clip(rgb, 0, 1)**2.2@np.array([.25, .62, .13])+.006)
    m = fill(ring)
    if lock == 'Stubble':               # dots on skin: as dense as the dots are, whatever shade the skin lies in
        dots = gaussian_filter(np.minimum(np.maximum(ridge(lum)[0], 0), .5), 7)
        soft = np.clip(distance_transform_edt(m)/34, 0, 1)
        return smooth((dots/np.percentile(dots[m > 0], 92)-.3)/.7)*soft*(m > 0)
    if light:
        warm = np.log2((view.rgb[..., 0]+8)/(view.rgb[..., 2]+8))
        w = smooth((1.25-gaussian_filter(warm, 1.6))/.5)
    else:
        round_it = (cv2.dilate(m, np.ones((25, 25), 'u1')) > 0) & (m == 0)
        skin_tone = np.percentile(gaussian_filter(lum, 2)[round_it], 60)
        w = smooth((skin_tone-gaussian_filter(lum, 1.3)-.45)/1.3)
    return w*(m > 0)


def under(key, pics, skin, s, rng):
    """The layer below the painted one, laid where the painting is covered with hair: at a painted place lies a copy of a
    traced neighbour, so that the copies fill the painted shape and nothing beside it."""
    names = ('Brows', 'Moustache', 'Under lip', 'Beard', 'Sideburns', 'Stubble')
    add = []
    m = s['points'].shape[1]
    for i, name in enumerate(names):
        for light in (False, True):
            share = FILL[key].get(name, (0, 0))[int(light)]
            every = np.flatnonzero(s['lock'] == i)
            pool = np.flatnonzero((s['lock'] == i) & (s['light'] == light))
            if share <= 0 or not len(every):
                continue
            pool = pool if len(pool) > 30 else every
            count = int(round(share*len(pool)))
            if name == 'Sideburns':
                pick, body = rng.choice(pool, count), np.ones(count)
                spot, at = s['points'][pick, 0]+rng.normal(0, STRAY[name], (count, 3)), np.zeros(count, int)
            else:
                spots, weights, full = [], [], []
                for v, regions in WHERE[key].items():
                    for lock, _, ring in regions:
                        if lock != name:
                            continue
                        w = cover(pics[v], lock, light, ring)
                        y, x = np.nonzero(w > .03)
                        n = min(len(x), 6000)
                        j = rng.choice(len(x), n, p=w[y, x]/w[y, x].sum())
                        px = np.stack((x[j], y[j]), 1)+rng.uniform(-.5, .5, (n, 2))
                        q = lift(pics[v], skin, np.repeat(px[:, None], 2, 1))[:, 0]
                        _, _, foot, nrm = skin.foot(q)
                        mine = (unit(pics[v].eye-foot)*nrm).sum(1)*PULL[v]
                        best = mine > (.2 if light else .42)*PULL[v]
                        for u in WHERE[key]:
                            if u != v and name not in ('Brows', 'Moustache', 'Under lip'):
                                k = np.clip(np.round(pics[u].project(foot)[0]).astype(int), 0, N-1)
                                there = np.maximum.reduce([fill(r) for l, _, r in WHERE[key][u] if l == name] or [np.zeros((N, N), 'u1')])
                                best &= mine >= (unit(pics[u].eye-foot)*nrm).sum(1)*PULL[u]*there[k[:, 1], k[:, 0]]
                        full.append(w[y, x][j][best]); spots.append(foot[best]); weights.append(np.full(int(best.sum()), w.sum()/n*(np.median(np.linalg.norm(q-pics[v].eye, axis=1)))**2))
                spots, weights, full = np.concatenate(spots), np.concatenate(weights), np.concatenate(full)
                j = rng.choice(len(spots), count, p=weights/weights.sum())
                body, spot, at = full[j], spots[j], rng.integers(1, m-1, count)
                mid = s['points'][every, m//2]
                pick = every[cKDTree(mid).query(spot, k=7)[1][np.arange(count), rng.integers(0, 7, count)]]
            rel = s['points'][pick]-s['points'][pick, at][:, None]
            _, _, _, nrm = skin.foot(spot)
            a = rng.normal(0, .07 if name == 'Brows' else .2, count)[:, None, None]
            k = nrm[:, None]
            rel = rel*np.cos(a)+np.cross(np.broadcast_to(k, rel.shape), rel)*np.sin(a)+k*(rel*k).sum(-1, keepdims=True)*(1-np.cos(a))
            rel = rel*rng.uniform(.65, 1.1, count)[:, None, None]
            pts = spot[:, None]+rel
            tri, w, foot, nrm = skin.foot(pts[:, 0])
            add.append(dict(points=pts, tri=tri, w=w, normal=nrm, lock=np.full(count, i), light=np.full(count, light),
                            tone=s['tone'][pick]*rng.uniform(.6, 1., count), copy=np.ones(count, bool), full=body))
    return {k: np.concatenate([s[k]]+[a[k] for a in add]) for k in s} if add else s


def settle(skin, s, rng):
    """Every hair starts in the skin, leaves it at a small angle, and lies over it nowhere deeper than its root."""
    p = s['points']
    m = p.shape[1]
    _, _, foot, nrm = skin.foot(p.reshape(-1, 3))
    foot, nrm = foot.reshape(p.shape), nrm.reshape(p.shape)
    size = np.linalg.norm(np.diff(p, axis=1), axis=-1).sum(1)
    names = ('Brows', 'Moustache', 'Under lip', 'Beard', 'Sideburns', 'Stubble')
    rise = np.array([RULES[n]['lift'] for n in names])[s['lock']]*np.where(s['copy'], rng.uniform(.35, .9, len(p)), rng.uniform(.8, 1.25, len(p)))
    u = np.linspace(0, 1, m)[None, :]
    h = rise[:, None]*size[:, None]*(1.6*u-.6*u*u)+.00006
    # a tip beyond the edge of the face stays where it is painted
    away = np.maximum(((p-foot)*nrm).sum(-1), 0)
    out = p-nrm*((p-foot)*nrm).sum(-1, keepdims=True)+nrm*np.maximum(h, np.minimum(away, .004))[..., None]
    out[:, 0] = foot[:, 0]-nrm[:, 0]*.0002
    s['points'] = out
    tri, w, _, n0 = skin.foot(foot[:, 0])
    s['tri'], s['w'], s['normal'] = tri, w, n0
    return s


def picture(key, pics, s):
    from PIL import Image
    folder = CLIP/'film/crew-check/rounds/hair-5/work'
    for name in WHERE[key]:
        v = pics[name]
        k = 3
        base = cv2.resize(v.rgb.astype('u1'), None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC)
        p = (base*.55+np.array([150, 105, 80])*.45).astype('u1') if False else np.full_like(base, (150, 105, 80))
        facing = (unit(v.eye-s['points'][:, 0])*s['normal']).sum(1) > .05
        q, _ = v.project(s['points'].reshape(-1, 3))
        q = q.reshape(s['points'].shape[:2]+(2,))*k
        for i in np.argsort(~s['copy']):
            if facing[i]:
                cv2.polylines(p, [np.round(q[i]*8).astype('i4')], False, (225, 215, 205) if s['light'][i] else (25, 20, 18), 1, cv2.LINE_AA, 3)
        ring = np.concatenate([np.array(r) for _, _, r in WHERE[key][name]])*k
        lo, hi = np.maximum(ring.min(0)-20, 0), ring.max(0)+20
        Image.fromarray(np.vstack([a[lo[1]:hi[1], lo[0]:hi[0]] for a in (base, p)])).save(folder/f'{key}-{name}-facehairs.jpg', quality=90)


if __name__ == '__main__':
    main(sys.argv[1], '--look' in sys.argv)

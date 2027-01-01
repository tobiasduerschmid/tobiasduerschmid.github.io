"""Finds each head's correction of depth from the painted side views, and writes it as a layer for the player.

    uv run --with scipy --with numpy --with pillow --with scikit-image python fit_form.py captain [malik …] [--pictures folder] [--dry]

The front painting fixed everything it can see; what it cannot see is how far along its own line of sight each
point lies. So the correction is one number per point: metres along the ray from the front camera through the point.
The frontal picture cannot change. That number is a smooth, left-right symmetric function of the place in space
(sums of round bumps of three sizes), so skin, teeth, tongue, lids and anything bound to the face move together.
It is found together with the cameras of the two side paintings, in turns:
  cameras  nod, distance and place of each side camera, from the marks (ear, eye corner, mouth corner) and the outline
  shape    the function that brings the head's outline onto the painted outline and the marked places onto their marks,
           while moving as little and as smoothly as it can
Writes sketches/assets/clip5/faces/<key>-form.bin + .json and film/assets/faces/sources/side/views.json.
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy.optimize import least_squares
from scipy.spatial import cKDTree
from scipy import sparse as sp
from scipy.sparse.linalg import spsolve

import form, outline

HERE = Path(__file__).resolve().parent
MARKS = json.loads((HERE/'side_marks.json').read_text())
CACHE = HERE/'work'
PX = 1254
# How much each kind of evidence counts (1 / the millimetres it is trusted to).
TRUST = dict(outline=1/.5, hair=1/3., ear=1/1.5, canthus=1/2., mouth=1/2.5, mouth_height=1/6., ear_height=1/6.)
STIFF = dict(bend=2500., stretch=.001, rest=2e-4)                       # how much the correction resists bending, stretching, moving at all


def front_eye(head):
    """Where the front painting's camera stands, in the head's own space."""
    view = head['meta']['samples']['front']; q = np.asarray(view['rotation'], float)
    return np.asarray(view['center'], float) + form.turned(q*[-1, -1, -1, 1], -np.asarray(view['shift'], float))


def rays(points, eye):
    out = points - eye
    return out/np.linalg.norm(out, axis=1)[:, None]


class Sheet:
    """The skin as an elastic sheet: what it costs to bend or stretch a correction given on its points (millimetres)."""
    def __init__(self, head):
        P = head['points'][:form.SKIN]*1000; T = head['parts'][0]; T = T[(T < form.SKIN).all(1)]; n = form.SKIN
        edges = np.unique(np.sort(np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), axis=1), axis=0)
        area = np.zeros(n); tri = .5*np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1)
        for k in range(3): np.add.at(area, T[:, k], tri/3)
        area = np.maximum(area, .05); self.share = area/area.mean()
        i, j = edges.T; ones = np.ones(len(edges))
        self.slope = sp.coo_matrix((np.r_[ones, -ones], (np.r_[np.arange(len(edges))]*1 if False else np.r_[np.arange(len(edges)), np.arange(len(edges))], np.r_[i, j])), shape=(len(edges), n)).tocsr()
        lap = self.slope.T@self.slope                                  # for every point: the sum of its differences to its neighbours
        self.curve = sp.diags(1/np.sqrt(area))@lap
        # Free where the paintings speak, held where they are silent: the back of the skull and the base of the neck.
        ear = P[head['pinna'][:form.SKIN] > .9]
        held = np.clip((ear[:, 2].min() - 20 - P[:, 2])/15, 0, 1) + np.clip((ear[:, 1].min() - 95 - P[:, 1])/15, 0, 1)
        self.held = np.clip(held + np.clip((head['pinna'][:form.SKIN] - .2)/.5, 0, 1), 0, 1)     # and the ears, which front and turned painting agree on
        mirrored = P*[-1, 1, 1]
        self.mirror = cKDTree(P).query(mirrored)[1]

    def cost(self):
        return (STIFF['bend']*self.curve.T@self.curve + STIFF['stretch']*self.slope.T@self.slope
                + sp.diags(STIFF['rest']*self.share + 30*self.held)).tocsr()


def marked(head, side):
    """The points of the head that the marks of a side painting name."""
    P = head['points']; sign = 1 if side == 'left' else -1          # the facing-left painting shows the head's +x side
    ear = np.where((head['pinna'] > .9) & (P[:, 0]*sign > 0))[0]
    rings = [np.asarray(r) for r in head['meta']['rings']]
    lid = rings[0] if P[rings[0], 0].mean()*sign > 0 else rings[1]
    return dict(top=ear[P[ear, 1].argmax()], lobe=ear[P[ear, 1].argmin()], rear=ear[P[ear, 2].argmin()],
                canthus=lid[np.abs(P[lid, 0]).argmax()], mouth=rings[2][(P[rings[2], 0]*sign).argmax()])


def painted_front(key, side):
    """The traced front outline of a side painting between its span rows: points, outward normals, millimetres of hair."""
    marks = MARKS[key][side]; CACHE.mkdir(exist_ok=True); store = CACHE/f'{key}-{side}.npz'
    path = form.SIDE/marks['painting']
    if not store.exists() or store.stat().st_mtime < path.stat().st_mtime:
        edge, out, strength = outline.painted(path, side); np.savez(store, edge=edge, out=out, strength=strength)
    with np.load(store) as kept: edge, out, strength = kept['edge'], kept['out'], kept['strength']
    facing = -1 if side == 'left' else 1; top, bottom = marks['span']
    keep = np.where((edge[:, 1] > top) & (edge[:, 1] < bottom) & (strength > 4) & (out[:, 0]*facing > -.7))[0]
    rows = np.round(edge[keep, 1]/2).astype(int); ahead = edge[keep, 0]*facing
    limit = np.array([ahead[rows == r].max() for r in rows])
    keep = keep[ahead > limit - 25][::2]
    hair = np.zeros(len(keep))
    for first, last, mm in marks['hair']: hair[(edge[keep, 1] >= first) & (edge[keep, 1] <= last)] = mm
    return edge[keep], out[keep], hair


def side_camera(head, side, x):
    return form.side_view(head['meta']['samples']['front']['center'], -1 if side == 'left' else 1, *x[:4], yaw=x[4])


class Fit:
    def __init__(self, key):
        self.key = key; self.head = head = form.head(key)
        self.rest = head['points']; self.eye = front_eye(head); self.ray = rays(self.rest, self.eye)
        self.sheet = Sheet(head); self.s = np.zeros(form.SKIN)        # millimetres along the ray, + = away from the front camera
        P = self.rest[:form.SKIN]; ear = P[head['pinna'][:form.SKIN] > .9]
        self.front = np.where((P[:, 2] > ear[:, 2].min() + .01) & (P[:, 1] > ear[:, 1].min() - .15))[0]
        self.sides = {}
        for side in ('left', 'right'):
            edge, out, hair = painted_front(key, side); names = marked(head, side); marks = MARKS[key][side]
            self.sides[side] = dict(edge=edge, out=out, hair=hair, names=names, marks=marks, x=np.array([-5., 1.3, 0., .03, 0.]))
        for side in self.sides: self.aim(side, outline_too=False)

    def shape(self):
        points = self.rest.copy(); points[:form.SKIN] += self.s[:, None]*.001*self.ray[:form.SKIN]
        return points, self.s

    def scale(self, side):
        """Pixels a millimetre near the middle of the face."""
        return PX*form.side_view([0, 0, 0], 1, *self.sides[side]['x'][:4])['lens']/self.sides[side]['x'][1]/1000

    def mark_rows(self, side, points, x):
        """Differences in pixels between marked points of the head and their marks, each with its trust."""
        S = self.sides[side]; view = side_camera(self.head, side, x); names, marks = S['names'], S['marks']
        ids = [names[n] for n in ('top', 'lobe', 'canthus', 'mouth')]; uv = form.project(points[ids], view)*PX
        # The painted ears differ in size from the heads' ears (which the front painting fixed), so the ear counts
        # as one place: the middle between the top of the helix and the lowest point of the lobe.
        got = [(uv[0] + uv[1])/2, uv[2], uv[3]]; ids = [ids[:2], ids[2:3], ids[3:4]]
        want = [(np.array(marks['ear']['top']) + marks['ear']['lobe'])/2, marks['canthus'], marks['mouth']]
        trust = [TRUST['ear'], TRUST['canthus'], TRUST['mouth']]
        rows = []
        for who, g, aim, t in zip(ids, got, want, trust):
            for axis in (0, 1):
                # Heights: the corner of the eye is sharp. The mouth's corner is hidden by a moustache or drawn down, and the painted
                # ears sit higher or lower against the face than the front painting allows, so those two heights count little.
                rows.append((who, axis, g[axis] - aim[axis], t if not axis or t == TRUST['canthus'] else TRUST['mouth_height'] if t == TRUST['mouth'] else TRUST['ear_height']))
        return rows

    def outline_rows(self, side, points, x):
        """For every traced point of the painting the head's point that is outermost there, and its distance (pixels, + = head outside)."""
        S = self.sides[side]; view = side_camera(self.head, side, x); uv = form.project(points[self.front], view)*PX
        tree = cKDTree(uv); px = self.scale(side); rows = []
        for q, n, hair in zip(S['edge'], S['out'], S['hair']):
            q = q - n*hair*px                                   # the skin lies under the hair
            for reach in (3., 6., 12.):
                near = np.array(tree.query_ball_point(q, 45*px))
                if not len(near): continue
                off = uv[near] - q; along = off@n; across = np.abs(off@[-n[1], n[0]])
                ok = (across < reach) & (along > -40*px) & (along < 12*px)
                if ok.any(): break
            else: continue
            best = np.argmax(np.where(ok, along, -1e9))
            rows.append((self.front[near[best]], n, along[best], TRUST['hair'] if hair else TRUST['outline']))
        return rows

    def aim(self, side, outline_too=True):
        """The camera of a side painting for the shape as it is now."""
        S = self.sides[side]; points, _ = self.shape()
        fixed = self.outline_rows(side, points, S['x']) if outline_too else []
        ids = np.array([r[0] for r in fixed], int); normals = np.array([r[1] for r in fixed]).reshape(-1, 2)
        hair = np.array([S['hair'][k] for k in range(0)])  # hair is already in the rows' distances
        base = [(S['edge'], S['out'])]
        def miss(x):
            px = PX*85/24/x[1]/1000
            out = [x[4]/self.yaw_doubt] + [self.camera_marks*r[2]*r[3]/px for r in self.mark_rows(side, points, x)]   # the marks place the camera, the outline's level stretches set its height
            if len(ids):
                uv = form.project(points[ids], side_camera(self.head, side, x))*PX
                out += list(((uv - self.targets[side])*normals).sum(1)*self.weights[side]/px/np.sqrt(len(ids)/12.))
            return np.array(out)
        if len(ids):
            uv = form.project(points[ids], side_camera(self.head, side, S['x']))*PX
            self.targets[side] = uv - np.array([r[2] for r in fixed])[:, None]*normals
            self.weights[side] = np.array([r[3] for r in fixed])
        first = S.setdefault('first', None)
        if first is None: S['x'] = S['first'] = least_squares(miss, S['x'], x_scale=[1., .01, .003, .003, 1.]).x
        # Misses are in trusted millimetres; beyond about two of them a traced point is probably not this stretch of skin.
        else: S['x'] = least_squares(miss, S['x'], x_scale=[1., .01, .003, .003, 1.], loss='soft_l1', f_scale=1.5,
                                     bounds=(first - [9, self.size_doubt*first[1], .05, .05, 12], first + [9, self.size_doubt*first[1], .05, .05, 12])).x

    targets, weights = {}, {}

    def mould(self):
        """The correction that serves both side paintings best for the cameras as they are now."""
        points, s = self.shape(); rows, cols, vals, b = [], [], [], []
        def add(ids, gains, wanted):
            for i, g in zip(np.atleast_1d(ids), np.atleast_1d(gains)): rows.append(len(b)); cols.append(i); vals.append(g)
            b.append(wanted)
        for side, S in self.sides.items():
            px = self.scale(side); view = side_camera(self.head, side, S['x'])
            def per_mm(ids):                                 # pixels a point moves for a millimetre along its ray
                ids = np.asarray(ids)
                return (form.project(points[ids] + 1e-4*self.ray[ids], view) - form.project(points[ids], view))*PX/.1
            for who, axis, miss, trust in self.mark_rows(side, points, S['x']):
                g = per_mm(who)[:, axis]/len(who); w = trust/px*self.mark_weight
                add(who, w*g, w*(g@s[who] - miss))
            found = self.outline_rows(side, points, S['x'])
            if found:
                ids = np.array([r[0] for r in found]); along = per_mm(ids); g = (along*np.array([r[1] for r in found])).sum(1)
                # Depth moves a point along the picture's horizontal. Where the outline runs that way too (under the nose,
                # under the chin) depth cannot bring the point onto it, so those places count less, and not at all when flat.
                able = np.abs(g)/np.linalg.norm(along, axis=1)
                miss = np.array([r[2] for r in found])/px
                w = np.array([r[3] for r in found])/px*np.clip((able - .35)/.35, 0, 1)
                # Traced points that are not the skin's outline (a strand, a light in the ground) must not pull: the
                # farther a point stays from the head, the less it counts. The first turn listens to all of them.
                w = w/(1 + (miss/self.doubt)**2)
                for i, gi, wi, r in zip(ids, g, w, found):
                    if wi > 0: add(i, wi*gi, wi*(gi*s[i] - r[2]))
        A = sp.coo_matrix((vals, (rows, cols)), shape=(len(b), form.SKIN)).tocsr(); b = np.array(b)
        s = spsolve((A.T@A + self.sheet.cost()).tocsc(), A.T@b)
        self.s = (s + s[self.sheet.mirror])/2

    mark_weight = 10.       # how many outline points a marked place outweighs when the shape is found
    camera_marks = 1.
    size_doubt = .03        # the marks give the picture's scale; the outline may change it by this share
    yaw_doubt = 6.          # degrees a painted profile may well be off a true side view
    doubt = 30.

    def report(self):
        points, s = self.shape(); said = []
        for side, S in self.sides.items():
            px = self.scale(side); view = side_camera(self.head, side, S['x'])
            line = outline.drawn(points, self.head['parts'][0], view, form.project)
            skin = S['hair'] == 0
            d, i = cKDTree(line).query(S['edge']); signed = ((line[i] - S['edge'])*S['out']).sum(1)/px
            S['line'] = line; S['miss'] = signed
            old = outline.drawn(self.rest, self.head['parts'][0], view, form.project)
            d0, i0 = cKDTree(old).query(S['edge']); before = np.abs(((old[i0] - S['edge'])*S['out']).sum(1)/px)[skin]
            got = self.mark_rows(side, points, S['x']); f = -1 if side == 'left' else 1
            places = ' '.join(f"{name} {got[2*n][2]/px*f:+.1f}/{got[2*n + 1][2]/px:+.1f}" for n, name in enumerate(('ear', 'canthus', 'mouth')))
            said.append(f"{self.key} {side}: nod {S['x'][0]:.1f}°, turned {S['x'][4]:+.1f}° to the camera, {px:.2f} px/mm; outline on skin (mm, + = head outside the painting): median |{np.median(np.abs(signed[skin])):.2f}| "
                        f"90% |{np.percentile(np.abs(signed[skin]), 90):.2f}| (uncorrected head, same camera: |{np.median(before):.2f}| and |{np.percentile(before, 90):.2f}|); marks, mm ahead/down of the painted place: {places}")
        said.append(f"{self.key}: correction along the front rays, mm: largest backwards {s.max():.1f}, largest forwards {-s.min():.1f}")
        return said

    def picture(self, side, zoom=2):
        """The painting with the traced outline (green) and the head's outline (red: with the correction, blue: before)."""
        S = self.sides[side]; view = side_camera(self.head, side, S['x'])
        page = Image.open(form.SIDE/S['marks']['painting']).convert('RGB').resize((PX*zoom, PX*zoom), Image.LANCZOS); pen = ImageDraw.Draw(page)
        before = outline.drawn(self.rest, self.head['parts'][0], view, form.project)
        pen.line([tuple(p*zoom) for p in before], fill=(60, 140, 255), width=2)
        pen.line([tuple(p*zoom) for p in S['line']], fill=(255, 40, 40), width=2)
        for p in S['edge']: pen.ellipse((p[0]*zoom - 1.5, p[1]*zoom - 1.5, p[0]*zoom + 1.5, p[1]*zoom + 1.5), fill=(0, 255, 0))
        points, _ = self.shape(); uv = form.project(points[list(S['names'].values())], view)*PX*zoom
        for p in uv: pen.ellipse((p[0] - 6, p[1] - 6, p[0] + 6, p[1] + 6), outline=(255, 255, 0), width=2)
        m = S['marks']
        for p in (m['ear']['top'], m['ear']['lobe'], m['canthus'], m['mouth']): pen.line([(p[0]*zoom - 7, p[1]*zoom), (p[0]*zoom + 7, p[1]*zoom)], fill=(255, 255, 0)), pen.line([(p[0]*zoom, p[1]*zoom - 7), (p[0]*zoom, p[1]*zoom + 7)], fill=(255, 255, 0))
        return page

    def round(self, size=700):
        """The bare head before (top) and after (below) from five sides, and the correction in colour (red = forwards, blue = back; full colour at 15 mm)."""
        from shaded import shaded
        points, s = self.shape(); tris = self.head['parts'][0]; centre = np.array(self.head['meta']['samples']['front']['center']) - [0, .02, .06]
        tris = tris[(tris < form.SKIN).all(1)]; tone = np.clip(-s[tris].mean(1)/15, -1, 1)
        colour = 215 + np.c_[np.where(tone < 0, 80*tone, 0), -90*np.abs(tone), np.where(tone > 0, -80*tone, 0)]*1.5
        page = Image.new('RGB', (size*5, size*3))
        for column, turn in enumerate((90, 55, 25, 0, -90)):
            h = np.deg2rad(turn)/2; view = dict(rotation=[0, np.sin(h), 0, np.cos(h)], center=list(centre), shift=[0, 0, -1.1], lens=3.4)
            for row, (p, c) in enumerate(((self.rest, None), (points, None), (points, colour))):
                page.paste(shaded(p, tris, view, size, c), (size*column, size*row))
        return page

    def offsets(self):
        """What every one of the head's points moves by, in metres: the skin along its ray, everything else with the skin around it."""
        move = np.zeros_like(self.rest); skin = self.s[:, None]*.001*self.ray[:form.SKIN]; move[:form.SKIN] = skin
        rest = self.rest[:form.SKIN]; move[form.SKIN:] = form.carried(rest, skin, self.rest[form.SKIN:])
        # An eyeball turns in its socket, so it moves as one piece, with the rim of its lids.
        meta = self.head['meta']; eyes = np.array(meta['eyes'], float)
        for slot in (3, 4):
            ball = np.unique(self.head['parts'][slot]); side = np.sign(self.rest[ball, 0].mean())
            ring = next(np.asarray(r) for r in meta['rings'][:2] if np.sign(self.rest[np.asarray(r), 0].mean()) == side)
            step = skin[ring].mean(0); move[ball] = step
            eyes[np.argmin(np.abs(eyes[:, 0] - self.rest[ball, 0].mean()))] += step
        return move, eyes

    def write(self, said):
        """The layer the player adds, and the cameras of the side paintings."""
        move, eyes = self.offsets(); meta = self.head['meta']
        (form.FACES/f'{self.key}-form.bin').write_bytes(move.astype('<f4').tobytes())
        cameras = {side: side_camera(self.head, side, S['x']) for side, S in self.sides.items()}
        for side, S in self.sides.items(): cameras[side]['painting'] = 'side/' + S['marks']['painting']
        about = dict(about='Correction of the rest shape in depth, from the painted side views (tools/sets/likeness/fit_form.py). '
                           'offsets: little-endian float32 x, y, z in metres for each of the 33,845 points, added to `position`. '
                           'eyes replace the eye centres, joints the neck joints, samples adds or replaces view cameras.',
                     offsets=f'{self.key}-form.bin', points=len(move), eyes=eyes.tolist(), joints=meta['joints'],
                     samples=cameras, largest_mm=float(np.linalg.norm(move, axis=1).max()*1000), fit=said)
        (form.FACES/f'{self.key}-form.json').write_text(json.dumps(about, indent=1))
        place = form.SIDE/'views.json'; views = json.loads(place.read_text()) if place.exists() else {}
        views['about'] = ('Cameras of the painted side views, in the form of `samples` in sketches/assets/clip5/faces/<key>.json: the head is turned by '
                          '`rotation` (quaternion x, y, z, w) about `center`, moved by `shift` (metres; the camera stands at the origin and looks down -z) '
                          'and seen through `lens` (focal length in picture heights). They fit the corrected rest shape: tools/sets/likeness/form.py.')
        views[self.key] = cameras; place.write_text(json.dumps(views, indent=1))
        # The traced outlines, for laying over pictures (film/crew-check/check.py profiles): pixels of the 1254 px painting.
        place = form.SIDE/'outlines.json'; traced = json.loads(place.read_text()) if place.exists() else {}
        traced[self.key] = {side: np.round(S['edge'], 2).tolist() for side, S in self.sides.items()}
        place.write_text(json.dumps(traced))

    def run(self, turns=8, say=print):
        # First the cameras, for the head as it was: the old shape agrees with the front and the turned painting, so the
        # side cameras are those that see it most like the side paintings. Only then the shape, for cameras that stay:
        # the least change that brings the outline onto the painted one. Doing both in turns lets them drift together.
        for turn in range(6):
            for side in self.sides: self.aim(side)
        for turn in range(4):
            self.doubt = (30., 12., 6., 3.)[turn]
            self.mould()
        self.said = self.report()
        for line in self.said: say(line)


if __name__ == '__main__':
    # Round 2 (film/crew-check/form2/sculpt.py) builds on this fit and has replaced the layer it writes.
    if '--dry' not in sys.argv and '--over-round-2' not in sys.argv and any('lids' in json.loads(f.read_text()) for f in form.FACES.glob('*-form.json')):
        sys.exit('The installed layer is round 2 (form2/sculpt.py); this would overwrite it. Use --dry, or --over-round-2 and then sculpt again from form2/base.')
    names = [a for a in sys.argv[1:] if a in form.CAST]
    folder = Path(sys.argv[sys.argv.index('--pictures') + 1]) if '--pictures' in sys.argv else None
    for key in names:
        fit = Fit(key); fit.run()
        if '--dry' not in sys.argv: fit.write(fit.said)
        if folder:
            folder.mkdir(parents=True, exist_ok=True)
            pages = [fit.picture(side).crop((0, 300, PX*2, 2008)) for side in ('left', 'right')]
            sheet = Image.new('RGB', (PX*4, 1708)); sheet.paste(pages[0], (0, 0)); sheet.paste(pages[1], (PX*2, 0))
            sheet.save(folder/f'fit-{key}.jpg', quality=88); print(folder/f'fit-{key}.jpg')
            fit.round().save(folder/f'round-{key}.jpg', quality=88); print(folder/f'round-{key}.jpg')

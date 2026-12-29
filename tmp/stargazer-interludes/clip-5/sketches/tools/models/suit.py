"""The space suit of the builders: a clear skin full of water round the whole body, and what is fastened to it.

It is laid round the builder of assets/models/builder.bin in its resting pose, and carries the same bones, so that both move alike.
Run it again whenever the builder has changed: tools/models/blend.sh light tools/models/suit.py
Everything here is in the builder's own frame: y up, -z forward, half a wing span is 1."""
import json
from pathlib import Path

import bpy
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from skimage import measure

from pack import MODELS, pack

chance = np.random.default_rng(12)
soft = lambda a, b, x: (lambda t: t*t*(3 - 2*t))(np.clip((x - a)/(b - a), 0, 1))
unit = lambda v: v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


# ---- The builder ------------------------------------------------------------------------------------------------------------
def builder():
    about, data = json.loads((MODELS/'builder.json').read_text()), (MODELS/'builder.bin').read_bytes()
    mesh = about['meshes'][0]
    def read(part, type_, size): return np.frombuffer(data, type_, part['count']*size, part['offset']).reshape(-1, size)
    parts = mesh['attributes']
    return about['bones'], read(parts['position'], np.float32, 3).astype(float), read(parts['bones'], np.uint8, 4).astype(int), read(parts['held'], np.uint8, 4)/255, read(mesh['index'], np.dtype(mesh['index']['type']), 1).reshape(-1, 3).astype(int)


def strewn(points, triangles, bones, held, spacing):
    """Points on the skin, close together, each with the weights of the nearest corner."""
    a, b, c = (points[triangles[:, k]] for k in range(3)); area = np.linalg.norm(np.cross(b - a, c - a), axis=1)/2
    which = chance.choice(len(area), int(area.sum()/spacing**2), p=area/area.sum()); u, v = chance.random((2, len(which))); over = u + v > 1; u[over], v[over] = 1 - u[over], 1 - v[over]
    at = a[which] + u[:, None]*(b - a)[which] + v[:, None]*(c - a)[which]; corner = triangles[which, np.argmax(np.stack([1 - u - v, u, v]), 0)]
    return at, bones[corner], held[corner]


# ---- The skin of the suit ---------------------------------------------------------------------------------------------------
def laid_round(samples, distance, step, room):
    """The surface that lies DISTANCE (one number for each sample) outside of the SAMPLES."""
    low, high = samples.min(0) - room, samples.max(0) + room; axes = [np.arange(l, h + step, step) for l, h in zip(low, high)]; shape = [len(a) for a in axes]
    grid = np.stack(np.meshgrid(*axes, indexing='ij'), -1).reshape(-1, 3); far, near = cKDTree(samples).query(grid, k=6, workers=4, distance_upper_bound=room*1.5)
    known = np.isfinite(far); near[~known] = 0; far = np.where(known, far, 9); weight = np.exp(-(far - far[:, :1])/(.35*step + .10*far[:, :1])); field = far[:, 0] - (distance[near]*weight).sum(1)/weight.sum(1)
    field = gaussian_filter(np.minimum(field, room).reshape(shape), .8)
    places, faces, _, _ = measure.marching_cubes(field, 0, spacing=(step,)*3); places += low
    return places, faces


def outermost(places, faces):
    """Leaves out what marching cubes has found inside the body."""
    import scipy.sparse as sparse
    from scipy.sparse.csgraph import connected_components
    many, part = connected_components(sparse.coo_matrix((np.ones(len(faces)*2), (np.r_[faces[:, 0], faces[:, 1]], np.r_[faces[:, 1], faces[:, 2]])), shape=(len(places),)*2), directed=False)
    wide = [np.ptp(places[part == k], axis=0).prod() if (part == k).sum() > 50 else 0 for k in range(many)]; keep = part == int(np.argmax(wide)); order = np.cumsum(keep) - 1
    return places[keep], order[faces[keep[faces[:, 0]]]]


def even(places, faces, rounds):
    """Takes the steps of the grid out of a surface without letting it shrink."""
    edges = np.unique(np.sort(np.r_[faces[:, :2], faces[:, 1:], faces[:, ::2]], 1), axis=0); count = np.bincount(edges.ravel(), minlength=len(places))[:, None]
    for k in range(2*rounds):
        mean = np.zeros_like(places); np.add.at(mean, edges[:, 0], places[edges[:, 1]]); np.add.at(mean, edges[:, 1], places[edges[:, 0]]); places = places + (.5 if k % 2 == 0 else -.53)*(mean/count - places)
    return places


# ---- Blender ----------------------------------------------------------------------------------------------------------------
def solid(name, places, faces, smooth=True):
    """A Blender object from places in the builder's frame."""
    mesh = bpy.data.meshes.new(name); mesh.from_pydata(np.stack([places[:, 0], -places[:, 2], places[:, 1]], 1).tolist(), [], [list(map(int, f)) for f in faces]); mesh.update()
    ob = bpy.data.objects.new(name, mesh); bpy.context.scene.collection.objects.link(ob); mesh.shade_smooth() if smooth else mesh.shade_flat(); return ob


def changed(ob, kind, **settings):
    bpy.context.view_layer.objects.active = ob; modifier = ob.modifiers.new(kind, kind)
    for key, value in settings.items(): setattr(modifier, key, value)
    bpy.ops.object.modifier_apply(modifier=modifier.name); return ob


def places_of(ob):
    out = np.empty(len(ob.data.vertices)*3); ob.data.vertices.foreach_get('co', out); out = out.reshape(-1, 3); return np.stack([out[:, 0], out[:, 2], -out[:, 1]], 1)


def marked(ob, **layers):
    for name, values in layers.items(): ob.data.color_attributes.new(name, 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.asarray(values, float).ravel())
    return ob


def weights(places, samples, bones, held, smooth=24):
    """The weights of the skin below, softened, for the suit slides over it: at most four bones for a corner."""
    far, near = cKDTree(samples).query(places, k=smooth); share = np.exp(-(far/(far[:, :1] + .012))**2); full = np.zeros((len(places), 50))
    for k in range(smooth):
        for j in range(4): np.add.at(full, (np.arange(len(places)), bones[near[:, k], j]), share[:, k]*held[near[:, k], j])
    best = np.argsort(-full, 1)[:, :4]; most = np.take_along_axis(full, best, 1); most /= most.sum(1, keepdims=True); best[most < .004] = 0; most[most < .004] = 0
    most = np.round(most/most.sum(1, keepdims=True)*255); most[:, 0] += 255 - most.sum(1); return best/255, most/255, far[:, 0]


# ---- What is fastened to it -------------------------------------------------------------------------------------------------
class Shape:
    """Collects smooth surfaces. KIND tells the shader what a place is: 0 bronze, 1 a lamp, 3 the window of the pack, and 4 a petal of a valve."""
    def __init__(self): self.places, self.faces, self.kind, self.count = [], [], [], 0

    def add(self, places, faces, kind=0.):
        self.places.append(np.asarray(places, float)); self.faces += [[i + self.count for i in f] for f in faces]; self.kind.append(np.full(len(places), kind) if np.isscalar(kind) else np.asarray(kind, float)); self.count += len(places)

    def sheet(self, rows, kind=0., closed=True, ring=False):
        """ROWS of places, one beside the other. CLOSED: each row is a ring. RING: the last row meets the first."""
        rows = np.asarray(rows, float); n, m = rows.shape[:2]; across = m if closed else m - 1
        faces = [[i*m + j, i*m + (j + 1) % m, (i + 1) % n*m + (j + 1) % m, (i + 1) % n*m + j] for i in range(n if ring else n - 1) for j in range(across)]
        self.add(rows.reshape(-1, 3), faces, kind if np.isscalar(kind) else np.broadcast_to(np.asarray(kind)[None, :], (n, m)).ravel())

    def turned(self, at, up, profile, sides=20, kind=0.):
        """Something round about UP, from a PROFILE of [radius, height]."""
        up = unit(np.asarray(up, float)); one = unit(np.cross(up, [.31, .2, .93])); two = np.cross(up, one); a = np.linspace(0, 2*np.pi, sides, False)
        self.sheet([[np.asarray(at) + r*(np.cos(t)*one + np.sin(t)*two) + h*up for t in a] for r, h in profile], kind)

    def rod(self, path, radius, sides=10, kind=0.):
        path = np.asarray(path, float); along = unit(np.gradient(path, axis=0)); up = np.array([.12, .97, .2]); rows = []; radius = np.broadcast_to(radius, len(path))
        for p, f, r in zip(path, along, radius): x = unit(np.cross(up, f)); y = np.cross(f, x); rows.append([p + r*(np.cos(t)*x + np.sin(t)*y) for t in np.linspace(0, 2*np.pi, sides, False)])
        self.sheet(rows, kind)


# Half the section of a band that lies on the skin: [beside, out], in its own width. A flat bed, a groove, and a rounded back.
band = np.array([[-1, -.35], [-1, .10], [-.92, .30], [-.74, .38], [-.62, .30], [-.52, .52], [-.30, .74], [0, .82], [.30, .74], [.52, .52], [.62, .30], [.74, .38], [.92, .30], [1, .10], [1, -.35]])


def outline(places, faces, axis, value):
    """Where the plane AXIS = VALUE cuts a surface: one closed line, evenly divided."""
    side = places[:, axis] - value; out = []
    for i, j in ((0, 1), (1, 2), (2, 0)):
        a, b = faces[:, i], faces[:, j]; cut = side[a]*side[b] < 0; a, b = a[cut], b[cut]; t = side[a]/(side[a] - side[b]); out.append(places[a] + t[:, None]*(places[b] - places[a]))
    return np.concatenate(out)


def around(line, axes, many, turns=0.):
    """The points of a cut in order round their middle, smoothed, MANY of them at even steps."""
    a, b = axes; middle = (line.max(0) + line.min(0))/2; long = np.ptp(line, axis=0); angle = np.arctan2((line[:, b] - middle[b])/long[b], (line[:, a] - middle[a])/long[a]); fine = np.linspace(-np.pi, np.pi, 720, False)
    near = np.abs((angle[None, :] - fine[:, None] + np.pi) % (2*np.pi) - np.pi); weight = np.exp(-(near/.035)**2) + 1e-9; ring = (weight @ line)/weight.sum(1, keepdims=True); ring = np.fft.irfft(np.fft.rfft(ring, axis=0)[:26], 720, axis=0)*1.0
    steps = np.linalg.norm(np.roll(ring, -1, 0) - ring, axis=1); at = np.r_[0, np.cumsum(steps)]; want = np.linspace(0, at[-1], many, False); closed = np.r_[ring, ring[:1]]
    return np.stack([np.interp(want, at, closed[:, k]) for k in range(3)], 1)


def girdle(shape, ring, across, wide, high, swells=()):
    """A band of bronze along RING. ACROSS is the way of its width. Where it SWELLS [place, how much, how long] others are fastened to it."""
    n = len(ring); along = unit(np.roll(ring, -1, 0) - np.roll(ring, 1, 0)); side = unit(across - (along @ across)[:, None]*along); out = np.cross(side, along); middle = ring.mean(0); out *= np.sign(((ring - middle)*out).sum(1).mean())
    much = np.ones(n)
    for place, more, long in swells: d = np.linalg.norm(ring - np.asarray(place), axis=1); much += more*np.exp(-(d/long)**2)
    # It has grown, so no two places are quite alike.
    grown = 1 + .05*np.sin(np.arange(n)/n*2*np.pi*7 + 1) + .03*np.sin(np.arange(n)/n*2*np.pi*17)
    shape.sheet([[p + s*u*wide*k*g + o*(v*high*k*g) for u, v in band] for p, s, o, k, g in zip(ring, side, out, much, grown)], 0., closed=False, ring=True)
    return side, out


def lamps(shape, ring, out, side, numbers, high):
    for i in numbers:
        p, o = ring[i] + out[i]*high*.55, out[i]; shape.turned(p, o, [[.0125, -.004], [.0125, .004], [.0110, .0075], [.0088, .0085], [.0082, .0068]], 18)
        shape.turned(p, o, [[.0082, .006], [.0074, .0105], [.0050, .0134], [.0022, .0146], [0, .0149]], 16, 1.)


def nozzles(shape, at, ways, size=1.):
    """A little head with short jets."""
    shape.turned(at, ways[0], [[.012*size, -.012*size], [.017*size, -.004*size], [.017*size, .006*size], [.012*size, .012*size], [0, .013*size]], 18)
    for way in ways: shape.turned(np.asarray(at) + unit(np.asarray(way, float))*.009*size, way, np.array([[.0062, 0], [.0052, .008], [.0060, .012], [.0082, .020], [.0098, .027], [.0091, .0272], [.0060, .016], [.0030, .010], [0, .009]])*size, 16)


def back(shape, top):
    """The flat pack: a shield with a rounded edge that follows the back, and in it a long window. TOP(x, z) is the skin of the suit."""
    n, m = 60, 21; middle, half = .13, .335; rows, windows = [], []
    wide = lambda t: .128*(1 - np.abs(t)**4.2*.55)*np.sqrt(np.maximum(0, 1 - np.abs(t)**7))
    for t in np.linspace(-1, 1, n): rows.append([[x, top(x, middle + half*t) - .012 + h*(.35 + .65*np.maximum(0, 1 - np.abs(t)**6)), middle + half*t] for x, h in [(wide(t)*np.sign(s)*np.abs(s)**.62, .072*(1 - np.abs(s)**5.5)**.55) for s in np.linspace(-1, 1, m)]])
    rows = np.array(rows); t = np.linspace(-1, 1, n); u = np.linspace(-1, 1, m); lies = np.exp(-(np.maximum(0, np.abs(t)[:, None] - .52)/.10)**2)*np.exp(-(np.abs(u)/.42)**6)[None, :]; kind = np.where(lies > .15, 3., 0.); rim = np.exp(-((lies - .55)/.22)**2)
    rows[..., 1] += .006*rim - .008*(lies > .75); shape.add(rows.reshape(-1, 3), [[i*m + j, i*m + j + 1, (i + 1)*m + j + 1, (i + 1)*m + j] for i in range(n - 1) for j in range(m - 1)], kind.ravel())
    for s in (-1, 1):
        # From it two pipes run into the skin on each side, one gives fresh water and one takes it back.
        for z, reach in ((-.13, -.10), (.40, .10)): shape.rod([[s*.09, top(.09, z) + .030, z], [s*.115, top(.11, z + reach*.25) + .040, z + reach*.25], [s*.135, top(.13, z + reach*.6) + .024, z + reach*.6], [s*.140, top(.14, z + reach) - .010, z + reach]], [.0085, .0090, .0085, .0110], 14)


def valve(shape, at, up):
    """A valve like a flower: twelve petals in two rows that lie closed over a mouth. The shader opens them."""
    up = unit(np.asarray(up, float)); one = unit(np.cross(up, [.31, .2, .93])); two = np.cross(up, one); at = np.asarray(at) - up*.004
    shape.turned(at, up, [[.034, -.004], [.034, .004], [.030, .008], [.026, .0065], [.024, .010], [.021, .011], [.019, .008]], 36); shape.turned(at, up, [[.019, .0085], [.012, .0060], [.005, .0052], [0, .0051]], 24, 1.)
    for k in range(12):
        row = k % 2; a = 2*np.pi*k/12; way = np.cos(a)*one + np.sin(a)*two; aside = np.cross(up, way); rows = []
        for t in np.linspace(0, 1, 9): r = (.0205 + .001*row)*(1 - t)**.85; h = .009 + .030*np.sin(t*np.pi/2)**.9 - .002*row; wide = .0072*np.sin(np.pi*min(.97, .30 + .70*t))**.7*(1 - .25*t); rows.append([at + way*(r - .0016*np.cos(s*np.pi/2)*0 + .0018*(1 - s*s)) + aside*s*wide + up*h for s in np.linspace(-1, 1, 7)])
        shape.sheet(rows, 4., closed=False)


def rigid(places, slots):
    return np.tile(np.array([slots, 0, 0, 0])/255, (len(places), 1)), np.tile([1., 0, 0, 0], (len(places), 1))


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bones, points, slots, held, triangles = builder(); is_arm = 1 - (held*(slots == 0)).sum(1); arm_face = is_arm[triangles].mean(1) > .5
    # The hull: body, wings and tail in one.
    at, b, h = strewn(points, triangles[~arm_face], slots, held, .0085); x, y, z = at.T; wing = soft(.12, .34, np.abs(x)); tail = soft(.55, 1.15, z)
    # More room round the edge of the wings, where they move most, and little round the tail.
    distance = (.118*(1 - wing) + .100*wing)*(1 - tail) + (.066 - .026*soft(1.2, 2.7, z))*tail + .034*soft(-.45, -.85, z)
    distance += .005*np.sin(9*z + 3*x)*np.sin(7*x + 2)*(1 - tail)
    places, faces = laid_round(at, distance, .0135, .175); places, faces = outermost(places, faces); places = even(places, faces, 14); hull_places, hull_faces = places, faces
    hull = changed(solid('hull', places, faces), 'DECIMATE', ratio=min(1, 26000/len(faces))); hull.data.shade_smooth(); places = places_of(hull)
    w = weights(places, at, b, h); marked(hull, bones=w[0], held=w[1], deep=np.stack([w[2]/.3, np.zeros(len(places)), np.zeros(len(places)), np.ones(len(places))], 1))

    # One sleeve with its glove. The other is its mirror picture.
    right = arm_face & (points[triangles][:, :, 0].mean(1) > 0); at, b, h = strewn(points, triangles[right], slots, held, .0032); arm = np.array([bone['at'] for bone in bones[:3]] + [bones[2]['at']]); hand = np.array(bones[2]['at'])
    def along(p, a, c): d = c - a; return np.clip((p - a) @ d/(d @ d), -.2, 1.2)
    up_, fore = along(at, arm[0], arm[1]), along(at, arm[1], arm[2]); lower = (b*h).sum(1)/np.maximum(h.sum(1), 1e-6) > 2.5; t = np.where(lower, 1 + fore, up_); glove = soft(1.90, 2.06, t)
    folds = .5 + .5*np.sin(2*np.pi*(t*8.2 + .22*np.sin(at @ [31, 17, 23]) + .12*np.sin(at @ [70, -50, 40]))); most = np.exp(-((t - 1)/.22)**2) + .55*np.exp(-((t - 1.86)/.13)**2) + .4*np.exp(-((t - .1)/.2)**2) + .25
    distance = (.032 + .013*folds*np.minimum(most, 1))*(1 - glove) + .0048*glove; distance *= 1 - .45*np.exp(-((t - 1.93)/.035)**2)
    places, faces = laid_round(at, distance, .0052, .060); places, faces = outermost(places, faces); places = even(places, faces, 6)
    sleeve = changed(solid('sleeve', places, faces), 'DECIMATE', ratio=min(1, 17000/len(faces))); sleeve.data.shade_smooth(); places = places_of(sleeve); w = weights(places, at, b, h, 16)
    # How far down the arm each place lies, and how far round it, 0 on its outer side: for the lamellae at the joints and the line of digits.
    dirs = [unit(arm[1] - arm[0]), unit(arm[2] - arm[1])]; long = [np.linalg.norm(arm[1] - arm[0]), np.linalg.norm(arm[2] - arm[1])]; across = (places - arm[1]) @ unit(dirs[0] + dirs[1])/long[0]
    straight = np.where(across < 0, np.minimum(1, (places - arm[0]) @ dirs[0]/long[0]), 1 + np.maximum(0, (places - arm[1]) @ dirs[1]/long[1])); bends = np.exp(-(np.linalg.norm(places - arm[1], axis=1)/.12)**4); lies = straight*(1 - bends) + (1 + across)*bends
    f_ = np.where(across[:, None] < 0, dirs[0], dirs[1]); c_ = np.where(across[:, None] < 0, arm[0], arm[1]); off = places - c_; off -= (off*f_).sum(1)[:, None]*f_; outer = np.array([.75, .55, .35]); outer = unit(outer - (f_ @ outer)[:, None]*f_); round_ = np.arctan2((np.cross(f_, outer)*off).sum(1), (outer*off).sum(1))
    def measured(ob, side):
        # In a layer of its own, because it is kept finer than colours are.
        layer = ob.data.uv_layers.new(name='uv'); corner = np.empty(len(ob.data.loops), np.int32); ob.data.loops.foreach_get('vertex_index', corner); layer.data.foreach_set('uv', np.stack([(lies/2.4).clip(0, 1), .5 + .5*side*round_/np.pi], 1)[corner].astype(np.float32).ravel())
    fit = np.stack([w[2]/.3, np.ones(len(places)), np.zeros(len(places)), np.zeros(len(places))], 1); measured(sleeve, 1)
    marked(sleeve, bones=w[0], held=w[1], deep=fit)
    faces = np.array([p.vertices[:] for p in sleeve.data.polygons]); other = solid('other', places*[-1, 1, 1], faces[:, ::-1]); turned = np.where(w[1] > 0, np.where(w[0] > 0, w[0] + 25/255, 0), 0); marked(other, bones=turned, held=w[1], deep=fit); measured(other, 1)

    # The harness. Its bands lie where a plane cuts the hull.
    works = Shape(); cut = lambda axis, value: outline(hull_places, hull_faces, axis, value)
    for s in (-1, 1):
        ring = around(cut(0, s*.168), (2, 1), 150); front, behind = ring[np.argmin(ring[:, 2])], ring[np.argmax(ring[:, 2])]; side, out = girdle(works, ring, np.array([1., 0, 0]), .0175, .0165, [(front, .5, .05), (behind, .5, .05)])
        lamps(works, ring, out, side, range(6, 150, 13), .0165)
        for end, way in ((front, -1), (behind, 1)): nozzles(works, end + [s*.012, .004, way*.018], [[s*.25, .95, way*.2], [s*.25, -.95, way*.2], [s*.75, 0, way*.66]])
    neck = around(cut(2, -.475), (0, 1), 110); girdle(works, neck, np.array([0, 0, 1.]), .0150, .0150); hip = cut(2, .640); hip = around(hip[np.abs(hip[:, 0]) < .22], (0, 1), 90); girdle(works, hip, np.array([0, 0, 1.]), .0130, .0130)
    upper = hull_places[hull_places[:, 1] > hull_places[:, 1].mean()]; tree = cKDTree(upper[:, [0, 2]]); top = lambda x, z: float(np.average(upper[tree.query([x, z], 12)[1], 1]))
    back(works, top)
    # Two spars carry the pack, from the band round the neck to the one round the hips.
    for s in (-1, 1): z = np.linspace(-.475, .640, 46); x = s*(.060 + .092*np.exp(-((z - .13)/.33)**4)); works.rod([[a, top(a, c) + .0045, c] for a, c in zip(x, z)], .0088 + .0030*np.cos(np.linspace(0, 2*np.pi, 46)), 12)
    # The eye for the tether.
    works.turned([0, top(0, .665) + .010, .665], [0, 1, 0], [[.016, -.012], [.013, .004], [.008, .012], [.006, .018]], 18); a = np.linspace(0, 2*np.pi, 28, False); works.sheet([[[.0125*np.cos(t) + .0036*np.cos(k)*np.cos(t), top(0, .665) + .037 + .0125*np.sin(t) + .0036*np.cos(k)*np.sin(t), .665 + .0036*np.sin(k)] for k in np.linspace(0, 2*np.pi, 10, False)] for t in a], 0., ring=True)
    # Six valves that let spent water out and fresh water in: on the shoulders, at the neck and on the breast.
    lies_ = cKDTree(hull_places); outwards = np.zeros_like(hull_places); corner_ = np.cross(hull_places[hull_faces[:, 1]] - hull_places[hull_faces[:, 0]], hull_places[hull_faces[:, 2]] - hull_places[hull_faces[:, 0]]); [np.add.at(outwards, hull_faces[:, k], corner_) for k in range(3)]; outwards = unit(outwards); valves = []
    for want in ([-.27, .2, -.16], [.27, .2, -.16], [-.20, .02, -.62], [.20, .02, -.62], [-.10, -.3, -.34], [.10, -.3, -.34]): near_ = lies_.query(want, 60)[1]; at_, up_ = hull_places[near_[0]], unit(outwards[near_].mean(0)); valve(works, at_, up_); valves.append([*np.round(at_, 4).tolist(), *np.round(up_, 4).tolist()])
    places = np.concatenate(works.places); kind = np.concatenate(works.kind); gear = solid('gear', places, works.faces); b_, h_ = rigid(places, 0); marked(gear, bones=b_, held=h_, deep=np.stack([kind == 0, kind == 1, kind == 3, kind == 4], 1))
    # The bands at the shoulders and wrists go with the arms.
    cuffs, slot = Shape(), []
    for i, share, radius, number in ((0, .10, .068, 2), (1, .885, .0375, 4)):
        a, c = arm[i], arm[i + 1]; f = unit(c - a); p = a + (c - a)*share; near = at[np.abs((at - p) @ f) < .012]; p = near.mean(0) if len(near) else p; radius = np.percentile(np.linalg.norm(near - p - ((near - p) @ f)[:, None]*f, axis=1), 92) + (.024 if i == 0 else .013); one = unit(np.cross(f, [0, 1, .2])); two = np.cross(f, one)
        ring = np.array([p + radius*(np.cos(v)*one + np.sin(v)*two) for v in np.linspace(0, 2*np.pi, 60, False)]); before = cuffs.count; girdle(cuffs, ring, f, .0125 if i == 0 else .0085, .0105 if i == 0 else .0070); slot += [number]*(cuffs.count - before)
    places = np.concatenate(cuffs.places); slot = np.array(slot); faces = [list(f) for f in cuffs.faces]; both = np.r_[places, places*[-1, 1, 1]]; bands = solid('cuffs', both, faces + [[i + len(places) for i in f[::-1]] for f in faces]); many = len(both)
    marked(bands, bones=np.stack([np.r_[slot, slot + 25]/255, *[np.zeros(many)]*3], 1), held=np.tile([1., 0, 0, 0], (many, 1)), deep=np.tile([1., 0, 0, 0], (many, 1)))
    for ob in (gear, bands): bpy.context.view_layer.objects.active = ob; ob.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); ob.select_set(False)
    # Bubbles hang between the body and the skin: where, and how large.
    normal = np.zeros_like(points); corner = np.cross(points[triangles[:, 1]] - points[triangles[:, 0]], points[triangles[:, 2]] - points[triangles[:, 0]]); [np.add.at(normal, triangles[:, k], corner) for k in range(3)]; normal = unit(normal); skin_ = cKDTree(points[is_arm < .1]); numbers = np.flatnonzero(is_arm < .1); bubbles = []
    for want, size in (([-.03, .05, -1.06], .044), ([.10, .08, -.60], .022), ([.62, .1, -.02], .034), ([-.55, .1, .12], .030)): i = numbers[skin_.query(want)[1]]; bubbles.append([*np.round(points[i] + normal[i]*(size + .024), 4).tolist(), size])
    pack('suit', { 'hull':hull, 'sleeve':sleeve, 'other':other, 'gear':gear, 'cuffs':bands }, { 'bubbles':bubbles, 'valves':valves })


main()

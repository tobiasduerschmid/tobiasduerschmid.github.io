"""The head's rest surface laid out in the MetaHuman's own UV chart.

Everything here is geometry only: which triangle and which place on it every texel of the skin map
shows, where that place is on the rest head, where the two paintings saw it, and whether they saw it at all.
Run from the clip-5 folder. NumPy only.
"""
import json
from pathlib import Path
import numpy as np

CLIP = Path(__file__).resolve().parents[5]
FACES = CLIP/'sketches/assets/clip5/faces'
PACKETS = CLIP/'film/blender/cast/source'
NAMES = {'sophia': 'SophiaKo', 'mara': 'MaraChawla', 'malik': 'MalikWright', 'captain': 'MinhoKo'}
SKIN_POINTS = 24049


class Head:
    """Rest mesh of one person's head skin with the player's per-point data and the chart's corner UVs."""

    def __init__(self, key):
        self.key = key
        meta = json.loads((FACES/f'{key}.json').read_text())
        raw = (FACES/f'{key}.bin').read_bytes()
        f32 = lambda name, width: np.frombuffer(raw, np.float32, meta[name][1], meta[name][0]).reshape(-1, width)
        self.meta = meta
        self.position = f32('position', 3).astype(np.float64)
        self.front_uv = f32('uv', 2).astype(np.float64)
        self.turning = f32('turning', 3).astype(np.float64)
        self.features = f32('tint', 4).astype(np.float64)
        self.base = f32('complexionBase', 3).astype(np.float64)
        self.light_correction = f32('albedoStops', 3).astype(np.float64)
        self.pinna = np.frombuffer(raw, np.float32, meta['pinna'][1], meta['pinna'][0]).astype(np.float64)
        start, count = meta['components']['0']
        self.triangles = np.frombuffer(raw, np.uint16, count, start).reshape(-1, 3).astype(np.int64)
        packet = np.load(PACKETS/f'{NAMES[key]}.npz')
        skin = packet['head_mat'] == 0
        corners, chart = packet['head_tri'][skin].astype(np.int64), packet['head_uv'].reshape(-1, 3, 2)[skin].astype(np.float64)
        if not np.array_equal(corners, self.triangles):
            raise ValueError(f'{key}: the cast packet and the player disagree about the skin triangles')
        self.chart = chart                      # (triangles, 3, 2), v upwards as in the FBX
        self.normal = self._normals()

    def _normals(self): return self.normals_of(self.position)

    def normals_of(self, p):
        """Point normals of the skin for any set of rest points in the head's point order."""
        t = self.triangles
        face = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
        total = np.zeros_like(p)
        for k in range(3): np.add.at(total, t[:, k], face)
        return total/np.maximum(np.linalg.norm(total, axis=1, keepdims=True), 1e-20)

    def pockets(self):
        """True for the triangles of the small islands (mouth and eye pockets); the large island is the visible skin."""
        corner = {}
        parent = list(range(len(self.triangles)))
        def find(i):
            while parent[i] != i:
                parent[i] = parent[parent[i]]; i = parent[i]
            return i
        for n, (points, uv) in enumerate(zip(self.triangles, np.round(self.chart, 6))):
            for point, place in zip(points, uv):
                first = corner.setdefault((point, place[0], place[1]), n)
                if first != n: parent[find(n)] = find(first)
        root = np.array([find(n) for n in range(len(parent))])
        return root != np.bincount(root).argmax()

    def point_uv_sets(self):
        """Two chart positions for every skin point: `a` and `b` agree except on the chart's cuts.

        On a cut a point has one position on each side. `a` takes the large island's left half, `b` its right half
        or the pocket. A triangle is right in whichever set does not stretch it.
        Returns a, b (points, 2) and the number of triangles neither set draws right.
        """
        count = SKIN_POINTS
        seen = [[] for _ in range(count)]
        for point, uv in zip(self.triangles.reshape(-1), np.round(self.chart.reshape(-1, 2), 6)):
            uv = tuple(uv)
            if uv not in seen[point]: seen[point].append(uv)
        island = lambda uv: uv[1] > .86 and (uv[0] < .12 or uv[0] > .88)   # mouth and eye pockets in the upper corners
        key = lambda uv: (island(uv), uv[0] > .5)
        a, b = np.zeros((count, 2)), np.zeros((count, 2))
        for point, options in enumerate(seen):
            if not options: continue
            options = sorted(options, key=key)
            a[point], b[point] = options[0], options[-1]
        wrong = 0
        for corners, uv in zip(self.triangles, self.chart):
            fit = [np.abs(s[corners] - uv).max() < 1e-5 for s in (a, b)]
            wrong += not any(fit)
        return a, b, wrong


def rasterize(chart, size, last=None):
    """Triangle number (-1 outside) and the weights of its first two corners for every texel. Row 0 is v = 1.

    Where triangles lie over each other in the chart the one drawn later owns the texel; triangles marked in `last` are drawn after
    all others (the visible skin, so that a pocket folded under a lid never takes a texel of the lid).
    """
    owner = np.full((size, size), -1, np.int32)
    weight = np.zeros((size, size, 2), np.float32)
    xy = np.stack([chart[..., 0]*size - .5, (1 - chart[..., 1])*size - .5], -1)
    low = np.floor(xy.min(1)).astype(int).clip(0, size - 1); high = np.ceil(xy.max(1)).astype(int).clip(0, size - 1)
    order = np.arange(len(xy)) if last is None else np.argsort(np.asarray(last), kind='stable')
    for n in order:
        corner, (x0, y0), (x1, y1) = xy[n], low[n], high[n]
        a, b, c = corner
        det = (b[0] - a[0])*(c[1] - a[1]) - (b[1] - a[1])*(c[0] - a[0])
        if abs(det) < 1e-12: continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        w1 = ((gx - a[0])*(c[1] - a[1]) - (gy - a[1])*(c[0] - a[0]))/det
        w2 = ((b[0] - a[0])*(gy - a[1]) - (b[1] - a[1])*(gx - a[0]))/det
        w0 = 1 - w1 - w2
        inside = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
        if not inside.any(): continue
        rows, cols = gy[inside], gx[inside]
        owner[rows, cols] = n
        weight[rows, cols, 0], weight[rows, cols, 1] = w0[inside], w1[inside]
    return owner, weight


def interpolate(owner, weight, triangles, values):
    """Per-point values (points, k) carried to every covered texel; zero outside."""
    out = np.zeros(owner.shape + (values.shape[1],), np.float32)
    covered = owner >= 0
    corners = triangles[owner[covered]]
    w0, w1 = weight[covered][:, 0:1], weight[covered][:, 1:2]
    out[covered] = w0*values[corners[:, 0]] + w1*values[corners[:, 1]] + (1 - w0 - w1)*values[corners[:, 2]]
    return out


def camera(position, image_uv, trust):
    """The 3x4 projection that best explains where the painting saw the points (direct linear transform)."""
    use = trust > .5
    X, u = position[use], image_uv[use]
    centre, scale = X.mean(0), X.std()
    Xn = np.c_[(X - centre)/scale, np.ones(len(X))]
    rows = np.zeros((2*len(X), 12))
    rows[0::2, 0:4], rows[0::2, 8:12] = Xn, -u[:, :1]*Xn
    rows[1::2, 4:8], rows[1::2, 8:12] = Xn, -u[:, 1:]*Xn
    P = np.linalg.svd(rows, full_matrices=False)[2][-1].reshape(3, 4)
    norm = np.eye(4); norm[:3, :3] /= scale; norm[:3, 3] = -centre/scale
    P = P@norm
    if (np.c_[position, np.ones(len(position))]@P[2]).mean() < 0: P = -P
    projected = np.c_[position, np.ones(len(position))]@P.T
    error = np.abs(projected[use, :2]/projected[use, 2:] - u).max()
    return P, error


class View:
    """One painting's camera with a depth picture of the head, to ask what the painting really saw."""

    def __init__(self, P, position, triangles, grid=1536):
        self.P, self.grid = P, grid
        image, depth = self.project(position)
        self.low = image.min(0) - .02; self.span = (image.max(0) - image.min(0)).max() + .04
        eye = np.linalg.svd(P)[2][-1]; self.eye = eye[:3]/eye[3]
        pixel = self._pixel(image)
        nearest = np.full((grid, grid), np.inf)
        # Dense samples of every triangle, so no hole lets a far point through.
        t = triangles
        for w in _barycentric_samples(7):
            p = w[0]*pixel[t[:, 0]] + w[1]*pixel[t[:, 1]] + w[2]*pixel[t[:, 2]]
            d = w[0]*depth[t[:, 0]] + w[1]*depth[t[:, 1]] + w[2]*depth[t[:, 2]]
            c, r = np.rint(p[:, 0]).astype(int), np.rint(p[:, 1]).astype(int)
            for dr in (-1, 0, 1):
                for dc in (-1, 0, 1):
                    np.minimum.at(nearest, ((r + dr).clip(0, grid - 1), (c + dc).clip(0, grid - 1)), d)
        self.nearest = nearest

    def project(self, points):
        """Place in the painting (u, v upwards, 0 to 1) and distance along the view in metres."""
        h = np.c_[points, np.ones(len(points))]@self.P.T
        return h[:, :2]/h[:, 2:], h[:, 2]/np.linalg.norm(self.P[2, :3])

    def _pixel(self, image):
        return (image - self.low)/self.span*(self.grid - 1)

    def behind(self, points):
        """Metres by which each point lies behind the nearest skin on its line of sight (about 0 = it is that skin, below 0 = in front of the head)."""
        image, depth = self.project(points)
        pixel = np.rint(self._pixel(image)).astype(int)
        inside = ((pixel >= 0) & (pixel < self.grid)).all(1)
        pixel = pixel.clip(0, self.grid - 1)
        surface = self.nearest[pixel[:, 1], pixel[:, 0]]
        return np.where(inside & np.isfinite(surface), depth - surface, -np.inf)

    def cosine(self, points, normals):
        toward = self.eye - points; toward /= np.linalg.norm(toward, axis=1, keepdims=True)
        return (toward*normals).sum(1)


def _barycentric_samples(n):
    for i in range(n + 1):
        for j in range(n + 1 - i):
            yield i/n, j/n, (n - i - j)/n

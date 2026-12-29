"""Solids for the telescope in the deep and for the one under the ice, as arrays. Metres, y up, as in the film.

A Part collects pieces. Every corner carries a tint (rgb) and a surface (occlusion, wear, metal, roughness), so one material can draw a whole model at once.
js/detector-light.mjs lays the growth lines on from three sides."""
import math

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# tint, how much of it is metal, roughness
BRONZE = ((.125, .070, .034), .95, .33)
BRIGHT = ((.46, .235, .075), .95, .27)
DARK = ((.040, .026, .017), .85, .50)
GOLD = ((.90, .60, .24), 1., .13)
SEAL = ((.012, .012, .012), .0, .62)
LAMP = ((1., .56, .20), .0, .30)
PUPIL = ((.030, .012, .005), .0, .06)
FOAM = ((.016, .014, .012), .0, .80)


def turn(axis, angle):
    x, y, z = np.asarray(axis, float)/np.linalg.norm(axis); c, s = math.cos(angle), math.sin(angle); k = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3)*c + s*k + (1-c)*np.outer((x, y, z), (x, y, z))

def towards(direction, spin=0.):
    """The rotation that takes +y to DIRECTION."""
    d = np.asarray(direction, float); d = d/np.linalg.norm(d); help_ = np.array([0, 0, 1.]) if abs(d[2]) < .9 else np.array([1., 0, 0])
    x = np.cross(d, help_); x /= np.linalg.norm(x); return np.stack([x, d, np.cross(x, d)], 1) @ turn((0, 1, 0), spin)

def grid(points, around=True, along=False):
    """Faces between the rows of POINTS (rows, columns, 3)."""
    rows, columns = points.shape[:2]; at = np.arange(rows*columns).reshape(rows, columns)
    if around: at = np.concatenate([at, at[:, :1]], 1)
    if along: at = np.concatenate([at, at[:1]], 0)
    return np.stack([at[:-1, :-1], at[:-1, 1:], at[1:, 1:], at[1:, :-1]], -1).reshape(-1, 4)

def lathe(profile, sides=48):
    """PROFILE is a list of (radius, height). The outside is to the right of the way it goes when it goes up."""
    p = np.asarray(profile, float); a = np.arange(sides)*2*np.pi/sides
    points = np.stack([p[:, :1]*np.cos(a), np.repeat(p[:, 1:], sides, 1), p[:, :1]*np.sin(a)], -1)
    return points.reshape(-1, 3), grid(points)[:, ::-1]

def section(wide, high, bevel=None):
    """A rectangle with its corners cut."""
    b = min(wide, high)*.18 if bevel is None else bevel; w, h = wide/2, high/2
    return np.array([(w, -h+b), (w, h-b), (w-b, h), (-w+b, h), (-w, h-b), (-w, -h+b), (-w+b, -h), (w-b, -h)])

def pipe(radius, sides=10): a = np.arange(sides)*2*np.pi/sides; return np.c_[np.cos(a), np.sin(a)]*radius

def sweep(way, outline, up=(0, 1, 0), closed=False, scale=None):
    """Draws OUTLINE along WAY. Its second axis stays as near to UP as it can."""
    w = np.asarray(way, float); d = np.roll(w, -1, 0)-np.roll(w, 1, 0) if closed else np.gradient(w, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True); up = np.broadcast_to(np.asarray(up, float), w.shape)
    side = np.cross(d, up); side = np.where(np.linalg.norm(side, axis=1, keepdims=True) < 1e-6, np.cross(d, (1., 0, 0)), side); side /= np.linalg.norm(side, axis=1, keepdims=True); over = np.cross(side, d); s = np.ones(len(w)) if scale is None else np.asarray(scale, float)
    points = w[:, None] + (side[:, None]*outline[None, :, :1] + over[:, None]*outline[None, :, 1:])*s[:, None, None]
    faces = grid(points, True, closed); n = len(outline); points = points.reshape(-1, 3)
    if closed: return points, faces
    ends = len(points); points = np.concatenate([points, w[:1], w[-1:]]); k = np.arange(n); j = (k+1) % n; last = ends-n
    caps = np.concatenate([np.stack([j, k, 0*k+ends, 0*k+ends], 1), np.stack([last+k, last+j, 0*k+ends+1, 0*k+ends+1], 1)])
    return points, np.concatenate([faces, caps])

def ring(radius, outline, sides=64, y=0.):
    a = np.arange(sides)*2*np.pi/sides; way = np.stack([radius*np.cos(a), np.full(sides, y), radius*np.sin(a)], 1); return sweep(way, outline, closed=True)

def bar(a, b, wide, high=None, up=(0, 1, 0), bevel=None): return sweep([a, b], section(wide, high or wide, bevel), up)

def curve(points, many=24):
    """A soft way through POINTS (Catmull and Rom)."""
    p = np.asarray(points, float); p = np.concatenate([2*p[:1]-p[1:2], p, 2*p[-1:]-p[-2:-1]]); out = []
    for i in range(1, len(p)-2):
        t = np.linspace(0, 1, max(2, many//(len(p)-3)), endpoint=False)[:, None]; a, b, c, d = p[i-1:i+3]
        out.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return np.concatenate(out+[p[-2:-1]])

def ball(fine):
    """An icosahedron whose faces are cut into FINE x FINE triangles, on the unit sphere."""
    g = (1+5**.5)/2; v = np.array([(-1, g, 0), (1, g, 0), (-1, -g, 0), (1, -g, 0), (0, -1, g), (0, 1, g), (0, -1, -g), (0, 1, -g), (g, 0, -1), (g, 0, 1), (-g, 0, -1), (-g, 0, 1)])
    f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    points, faces = [], []
    for a, b, c in f:
        at = {}
        for i in range(fine+1):
            for j in range(fine+1-i): at[i, j] = len(points); points.append((v[a]*(fine-i-j)+v[b]*i+v[c]*j)/fine)
        for i in range(fine):
            for j in range(fine-i):
                faces.append((at[i, j], at[i+1, j], at[i, j+1]))
                if i+j < fine-1: faces.append((at[i+1, j], at[i+1, j+1], at[i, j+1]))
    p = np.array(points); p /= np.linalg.norm(p, axis=1, keepdims=True)
    _, first, same = np.unique(np.round(p, 5), axis=0, return_index=True, return_inverse=True); return p[first], same.ravel()[np.array(faces)]


class Part:
    def __init__(self): self.points, self.faces, self.tints, self.kinds, self.many = [], [], [], [], 0

    def add(self, piece, look=BRONZE, at=(0, 0, 0), rotation=None, size=1.):
        points, faces = piece; points = np.asarray(points, float)*size; faces = np.asarray(faces)
        if rotation is not None: points = points @ np.asarray(rotation).T
        if faces.shape[1] == 3: faces = np.concatenate([faces, faces[:, 2:]], 1)
        tint, metal, rough = look; self.points.append(points+np.asarray(at)); self.faces.append(faces+self.many); self.many += len(points)
        self.tints.append(np.tile(tint, (len(points), 1))); self.kinds.append(np.tile((metal, rough), (len(points), 1))); return self

    def around(self, many, make):
        """MAKE(part) builds one copy. All of them stand in a circle round the y axis."""
        one = Part(); make(one); p, f, t, k = one.arrays()
        for i in range(many):
            self.points.append(p @ turn((0, 1, 0), 2*np.pi*i/many).T); self.faces.append(f+self.many); self.many += len(p); self.tints.append(t); self.kinds.append(k)
        return self

    def turned(self, angle):
        other = Part(); other.tints, other.kinds, other.faces, other.many = self.tints, self.kinds, self.faces, self.many; other.points = [p @ turn((0, 1, 0), angle).T for p in self.points]; return other

    def arrays(self): return np.concatenate(self.points), np.concatenate(self.faces), np.concatenate(self.tints), np.concatenate(self.kinds)

    def build(self, name, rays=48, reach=1., sharp=60., others=(), around=1):
        """A Blender object. RAYS of the length REACH feel how open each corner is, among this part and OTHERS. AROUND: the part is one of so many slices, and its neighbours darken it too."""
        p, f, tint, kind = self.arrays(); mesh = bpy.data.meshes.new(name); faces = [tuple(q[:3]) if q[2] == q[3] else tuple(q) for q in f.tolist()]
        mesh.from_pydata(np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1).tolist(), [], faces); mesh.shade_smooth(); mesh.set_sharp_from_angle(angle=math.radians(sharp))
        normal = np.empty(len(p)*3, np.float32); mesh.vertex_normals.foreach_get('vector', normal); n = normal.reshape(-1, 3); n = np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1)
        if around > 1: others = [*others, *(self.turned(2*np.pi*k/around) for k in (-1, 1))]
        open_ = openness(p, n, [self, *others], rays, reach) if rays else np.ones(len(p))
        def paint(title, values):
            layer = mesh.color_attributes.new(title, 'FLOAT_COLOR', 'POINT'); layer.data.foreach_set('color', values.astype(np.float32).ravel())
        paint('tint', np.c_[np.sqrt(tint), np.ones(len(p))]); paint('surface', np.c_[open_, edges(p, n, f), kind])
        ob = bpy.data.objects.new(name, mesh); bpy.context.scene.collection.objects.link(ob); return ob


def openness(p, n, parts, rays, reach):
    trees = []
    for part in parts:
        q, f, _, _ = part.arrays(); trees.append(BVHTree.FromPolygons([Vector(v) for v in q], [tuple(x[:3]) if x[2] == x[3] else tuple(x) for x in f.tolist()]))
    i = np.arange(rays)+.5; z = np.sqrt(1-i/rays); r = np.sqrt(i/rays); a = i*2.39996; local = np.stack([r*np.cos(a), z, r*np.sin(a)], 1); out = np.empty(len(p))
    for k in range(len(p)):
        frame = towards(n[k]) if n[k]@n[k] > .5 else np.eye(3); begin = Vector(p[k]+n[k]*reach*.002); shut = 0.
        for d in local @ frame.T:
            near = min((h[3] for h in (t.ray_cast(begin, Vector(d), reach) for t in trees) if h[3] is not None), default=None)
            if near is not None: shut += 1-(near/reach)**2
        out[k] = 1-shut/rays
    return out

def edges(p, n, f):
    """How much a corner sticks out: there the metal is rubbed bare."""
    total, many = np.zeros(len(p)), np.zeros(len(p))
    for a, b in ((0, 1), (1, 2), (2, 3), (3, 0)):
        d = p[f[:, b]]-p[f[:, a]]; long = np.linalg.norm(d, axis=1); ok = long > 1e-9; d = d[ok]/long[ok, None]
        for i, sign in ((f[ok, a], -1), (f[ok, b], 1)): np.add.at(total, i, sign*(n[i]*d).sum(1)); np.add.at(many, i, 1)
    return np.clip(total/np.maximum(many, 1)*1.6, 0, 1)

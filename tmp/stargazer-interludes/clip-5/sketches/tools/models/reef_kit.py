"""What the models of the reef are made with: noise, shapes from numbers, and light that is counted with rays.

Everything here is in the film's own axes: metres, y up, the city towards +z, the trench towards -z. to_blender() turns it for pack.py."""
import math

import bpy
import numba as nb
import numpy as np

fast = nb.njit(fastmath=True, cache=True)
many = nb.njit(fastmath=True, cache=True, parallel=True)


# ---------------------------------------------------------------- noise
@fast
def chance(x, y, z, seed):
    """A number from 0 to 1 that belongs to a whole-numbered place."""
    n = (x*374761393+y*668265263+z*1274126177+seed*974634777) & 0xffffffff
    n = ((n ^ (n >> 13))*1103515245) & 0xffffffff; n = ((n ^ (n >> 15))*1181783497) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffffff)/16777216.

@fast
def _slope(x, y, z, seed, a, b, c):
    h = int(chance(x, y, z, seed)*12)
    u = a if h < 8 else b; v = b if h < 4 else (a if h in (8, 9) else c)
    return (u if h & 1 else -u)+(v if h & 2 else -v)

@fast
def noise(x, y, z, seed=0):
    """Smooth noise from about -1 to 1, one bump to a metre."""
    i, j, k = math.floor(x), math.floor(y), math.floor(z); a, b, c = x-i, y-j, z-k; i, j, k = int(i), int(j), int(k)
    u, v, w = a*a*a*(a*(a*6-15)+10), b*b*b*(b*(b*6-15)+10), c*c*c*(c*(c*6-15)+10); out = 0.
    for p in range(2):
        for q in range(2):
            for r in range(2):
                part = (u if p else 1-u)*(v if q else 1-v)*(w if r else 1-w)
                out += part*_slope(i+p, j+q, k+r, seed, a-p, b-q, c-r)
    return out

@fast
def fbm(x, y, z, octaves=4, seed=0, rough=.5):
    total, high = 0., 1.
    for o in range(octaves):
        total += high*noise(x, y, z, seed+o); high *= rough; x, y, z = x*2.03+7.1, y*2.03+3.7, z*2.03+1.3
    return total

@many
def fbm_at(p, scale, octaves=4, seed=0, rough=.5):
    out = np.empty(len(p))
    for i in nb.prange(len(p)): out[i] = fbm(p[i, 0]/scale, p[i, 1]/scale, p[i, 2]/scale, octaves, seed, rough)
    return out

def smooth(low, high, x):
    t = np.clip((x-low)/(high-low), 0, 1); return t*t*(3-2*t)


# ---------------------------------------------------------------- shapes
class Shape:
    """Points, triangles, texture coordinates, and four numbers of paint for each point under as many names as one likes."""
    def __init__(self, points, triangles, uv=None, **paint):
        self.p = np.asarray(points, float).reshape(-1, 3); self.t = np.asarray(triangles, np.int64).reshape(-1, 3)
        self.uv = np.zeros((len(self.p), 2)) if uv is None else np.asarray(uv, float); self.paint = {}
        for name, value in paint.items(): self.painted(name, value)
    def painted(self, name, value):
        self.paint[name] = np.broadcast_to(np.asarray(value, float), (len(self.p), 4)).copy(); return self
    def copy(self):
        return Shape(self.p.copy(), self.t.copy(), self.uv.copy(), **self.paint)
    def moved(self, x=0., y=0., z=0.):
        out = self.copy(); out.p += (x, y, z); return out
    def scaled(self, x, y=None, z=None):
        out = self.copy(); out.p *= (x, x if y is None else y, x if z is None else z); return out
    def turned(self, axis, degrees):
        a = math.radians(degrees); c, s = math.cos(a), math.sin(a); i, j = {'x':(1, 2), 'y':(2, 0), 'z':(0, 1)}[axis]
        out = self.copy(); u, v = self.p[:, i].copy(), self.p[:, j].copy(); out.p[:, i], out.p[:, j] = c*u-s*v, s*u+c*v; return out

def joined(shapes):
    shapes = [s for s in shapes if len(s.p)]; starts = np.r_[0, np.cumsum([len(s.p) for s in shapes])]
    names = {name for s in shapes for name in s.paint}; blank = lambda s: np.zeros((len(s.p), 4))
    return Shape(np.concatenate([s.p for s in shapes]), np.concatenate([s.t+first for s, first in zip(shapes, starts)]), np.concatenate([s.uv for s in shapes]),
        **{ name:np.concatenate([s.paint.get(name, blank(s)) for s in shapes]) for name in names })

def sheet(points, uv=None, round_u=False, round_v=False, **paint):
    """A net of (rows, columns, 3) points as a surface. The outside is where rows x columns points."""
    n, m, _ = points.shape; i, j = np.meshgrid(np.arange(n if round_u else n-1), np.arange(m if round_v else m-1), indexing='ij'); at = lambda a, b: (a % n)*m+b % m
    a, b, c, d = at(i, j), at(i, j+1), at(i+1, j+1), at(i+1, j)
    faces = np.concatenate([np.stack([a, d, c], -1).reshape(-1, 3), np.stack([a, c, b], -1).reshape(-1, 3)])
    p = points.reshape(-1, 3); e = p[faces]; area = np.linalg.norm(np.cross(e[:, 1]-e[:, 0], e[:, 2]-e[:, 0]), axis=1); faces = faces[area > 1e-10]
    if uv is None: u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m), indexing='ij'); uv = np.stack([u, v], -1)
    return Shape(p, faces, uv.reshape(-1, 2), **paint)

def lathe(profile, steps=48, sweep=360., start=0., wobble=None, **paint):
    """Turned about y. PROFILE is (radius, height) from below upwards with the material to its left. WOBBLE(angle, k) scales the radius."""
    p = np.asarray(profile, float); whole = sweep >= 360; a = np.radians(start+sweep*np.arange(steps if whole else steps+1)/steps)
    r = p[:, 0][:, None]*(wobble(a[None], np.arange(len(p))[:, None]) if wobble else 1.)
    net = np.stack(np.broadcast_arrays(r*np.sin(a), p[:, 1][:, None], r*np.cos(a)), -1); run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    uv = np.stack(np.broadcast_arrays((a/(2*math.pi))[None], run[:, None]), -1); return sheet(net[:, ::-1], uv[:, ::-1], round_v=whole, **paint)

def way(points, step=.1):
    """A smooth line through POINTS with a point about every STEP metres."""
    p = np.asarray(points, float); p = np.vstack([2*p[0]-p[1], p, 2*p[-1]-p[-2]]); out = []
    for i in range(1, len(p)-2):
        a, b, c, d = p[i-1:i+3]; n = max(2, int(np.linalg.norm(c-b)/step)); t = (np.arange(n)/n)[:, None]
        out.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return np.vstack(out+[p[-2:-1]])

def frames(line):
    """Two directions across a line at each of its points, which do not twist along it."""
    ahead = np.gradient(line, axis=0); ahead /= np.maximum(np.linalg.norm(ahead, axis=1, keepdims=True), 1e-9)
    side = np.cross(ahead[0], (0, 1., 0) if abs(ahead[0, 1]) < .9 else (1., 0, 0)); sides = []
    for d in ahead: side = side-d*(side@d); side = side/np.linalg.norm(side); sides.append(side)
    sides = np.array(sides); return ahead, sides, np.cross(ahead, sides)

def tube(line, radius, sides=8, caps=True, **paint):
    line = np.asarray(line, float); r = np.broadcast_to(np.asarray(radius, float), len(line)).copy(); ahead, side, up = frames(line)
    if caps: line, r, side, up = np.vstack([line[:1], line, line[-1:]]), np.r_[0, r, 0], np.vstack([side[:1], side, side[-1:]]), np.vstack([up[:1], up, up[-1:]])
    a = np.arange(sides)*2*math.pi/sides; ring = np.cos(a)[None, :, None]*side[:, None]+np.sin(a)[None, :, None]*up[:, None]
    return sheet((line[:, None]+ring*r[:, None, None])[:, ::-1], round_v=True, **paint)

def girder(line, wide, deep, edge=.012, out=None, **paint):
    """A bar with a rectangular section and small round edges along a line. OUT is the direction its WIDE side faces, at each point or everywhere."""
    line = np.asarray(line, float); ahead, side, up = frames(line)
    if out is not None:
        up = np.broadcast_to(np.asarray(out, float), line.shape); up = up-ahead*(up*ahead).sum(1, keepdims=True); up = up/np.linalg.norm(up, axis=1, keepdims=True); side = np.cross(up, ahead)
    w = np.broadcast_to(np.asarray(wide, float), len(line))/2; d = np.broadcast_to(np.asarray(deep, float), len(line))/2; e = np.minimum(edge, .45*np.minimum(w, d))
    corner = [(1, -1, 1, 0), (1, -1, 0, 1), (1, 1, 0, 1), (1, 1, 1, 0), (-1, 1, 1, 0), (-1, 1, 0, 1), (-1, -1, 0, 1), (-1, -1, 1, 0)]
    ring = np.stack([side*(sx*(w-e*ix))[:, None]+up*(sy*(d-e*iy))[:, None] for sx, sy, ix, iy in corner], 1); net = line[:, None]+ring
    net = np.concatenate([np.broadcast_to(line[:1, None], net[:1].shape), net, np.broadcast_to(line[-1:, None], net[:1].shape)]); return sheet(net[:, ::-1], round_v=True, **paint)

def ball(radius=1., steps=16, **paint):
    a = np.linspace(-math.pi/2, math.pi/2, steps//2+1); return lathe(np.c_[radius*np.cos(a).clip(1e-6), radius*np.sin(a)], steps, **paint)

def normals(shape):
    """The mean direction of the faces round each point, larger faces counting more."""
    e = shape.p[shape.t]; n = np.cross(e[:, 1]-e[:, 0], e[:, 2]-e[:, 0]); out = np.zeros_like(shape.p)
    for k in range(3): np.add.at(out, shape.t[:, k], n)
    return out/np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)


# ---------------------------------------------------------------- light
def tree(points, triangles, leaf=4):
    """Boxes within boxes round the triangles, so that a ray finds quickly what it meets."""
    corners = points[triangles]; low, high, middle = corners.min(1), corners.max(1), corners.mean(1); order = np.arange(len(triangles)); boxes, links = [], []
    def build(first, last):
        me = len(boxes); part = order[first:last]; a, b = low[part].min(0), high[part].max(0); boxes.append(np.r_[a, b]); links.append((first, last))
        if last-first > leaf:
            axis = int(np.argmax(np.ptp(middle[part], axis=0))); half = (last-first)//2; order[first:last] = part[np.argpartition(middle[part, axis], half)]
            build(first, first+half); right = build(first+half, last); links[me] = (-right, 0)
        return me
    build(0, len(order)); return np.array(boxes), np.array(links, np.int64), corners[order], order

@fast
def meet(boxes, links, corners, ox, oy, oz, dx, dy, dz, reach):
    """The first triangle that a ray meets, and how far away. -1 if there is none within REACH."""
    stack = np.empty(64, np.int64); top = 1; stack[0] = 0; best, hit = reach, -1; ix, iy, iz = 1/(dx or 1e-12), 1/(dy or 1e-12), 1/(dz or 1e-12)
    while top:
        top -= 1; k = stack[top]; b = boxes[k]
        x0, x1 = (b[0]-ox)*ix, (b[3]-ox)*ix; y0, y1 = (b[1]-oy)*iy, (b[4]-oy)*iy; z0, z1 = (b[2]-oz)*iz, (b[5]-oz)*iz
        near = max(min(x0, x1), min(y0, y1), min(z0, z1), 0.); far = min(max(x0, x1), max(y0, y1), max(z0, z1), best)
        if near > far: continue
        first, last = links[k]
        if first < 0: stack[top] = k+1; stack[top+1] = -first; top += 2; continue
        if first == 0 and last == 0: continue
        for i in range(first, last):
            c = corners[i]; ax, ay, az = c[1, 0]-c[0, 0], c[1, 1]-c[0, 1], c[1, 2]-c[0, 2]; bx, by, bz = c[2, 0]-c[0, 0], c[2, 1]-c[0, 1], c[2, 2]-c[0, 2]
            px, py, pz = dy*bz-dz*by, dz*bx-dx*bz, dx*by-dy*bx; det = ax*px+ay*py+az*pz
            if abs(det) < 1e-14: continue
            inv = 1/det; sx, sy, sz = ox-c[0, 0], oy-c[0, 1], oz-c[0, 2]; u = (sx*px+sy*py+sz*pz)*inv
            if u < 0 or u > 1: continue
            qx, qy, qz = sy*az-sz*ay, sz*ax-sx*az, sx*ay-sy*ax; v = (dx*qx+dy*qy+dz*qz)*inv
            if v < 0 or u+v > 1: continue
            t = (bx*qx+by*qy+bz*qz)*inv
            if 1e-4 < t < best: best, hit = t, i
    return hit, best

@many
def _light(p, n, boxes, links, corners, lamp, rays, reach, lift):
    out = np.zeros((len(p), 3)); golden = math.pi*(3-math.sqrt(5))
    for i in nb.prange(len(p)):
        nx, ny, nz = n[i]; s = 1. if nz >= 0 else -1.; a = -1/(s+nz); b = nx*ny*a
        tx, ty, tz = 1+s*nx*nx*a, s*b, -s*nx; ux, uy, uz = b, s+ny*ny*a, -ny; turn = 6.2831853*chance(i, 7, 3, 5); open_, sky, warm, whole = 0., 0., 0., 0.
        for k in range(rays):
            r = math.sqrt((k+.5)/rays); h = math.sqrt(1-r*r); c, d = r*math.cos(k*golden+turn), r*math.sin(k*golden+turn)
            dx, dy, dz = c*tx+d*ux+h*nx, c*ty+d*uy+h*ny, c*tz+d*uz+h*nz; up = max(0., dy)**1.5+.04; whole += up
            hit, far = meet(boxes, links, corners, p[i, 0]+nx*lift, p[i, 1]+ny*lift, p[i, 2]+nz*lift, dx, dy, dz, reach)
            if hit < 0: open_ += 1; sky += up
            else: warm += lamp[hit]; f = min(1., far/reach); open_ += f*f; sky += up*f*f*.5
        out[i, 0] = open_/rays; out[i, 1] = sky/rays; out[i, 2] = warm/rays
    return out

def light(shape, others=None, lamp=None, rays=96, reach=6., lift=.004, at=None):
    """How open each point is, how much of the light from above reaches it (1 is a free face turned upwards), and how much of LAMP, a number for each triangle, falls on it."""
    solid = joined([Shape(s.p, s.t) for s in [shape]+list(others or [])]); boxes, links, corners, order = tree(solid.p, solid.t)
    lamp = np.zeros(len(solid.t)) if lamp is None else np.r_[lamp, np.zeros(len(solid.t)-len(lamp))]; at = at or (shape.p, normals(shape))
    got = _light(np.ascontiguousarray(at[0]), np.ascontiguousarray(at[1]), boxes, links, corners, lamp[order].astype(float), rays, reach, lift); got[:, 1] /= .4378; return got


# ---------------------------------------------------------------- Blender
def to_blender(shape, name, sharp=40., layers=('light',), uv=True):
    """A mesh that pack.py can write. Edges steeper than SHARP degrees stay edges."""
    mesh = bpy.data.meshes.new(name); p = np.c_[shape.p[:, 0], -shape.p[:, 2], shape.p[:, 1]]; count = len(shape.t)
    mesh.vertices.add(len(p)); mesh.vertices.foreach_set('co', p.astype('f4').ravel()); mesh.loops.add(3*count); mesh.loops.foreach_set('vertex_index', shape.t.astype('i4').ravel())
    mesh.polygons.add(count); mesh.polygons.foreach_set('loop_start', np.arange(0, 3*count, 3, 'i4')); mesh.polygons.foreach_set('use_smooth', np.ones(count, bool)); mesh.update(calc_edges=True)
    if uv: mesh.uv_layers.new(name='uv').data.foreach_set('uv', shape.uv[shape.t.ravel()].astype('f4').ravel())
    for layer in layers:
        if layer in shape.paint: mesh.color_attributes.new(layer, 'FLOAT_COLOR', 'POINT').data.foreach_set('color', shape.paint[layer].astype('f4').ravel())
    if sharp < 180: mesh.set_sharp_from_angle(angle=math.radians(sharp))
    ob = bpy.data.objects.new(name, mesh); bpy.context.collection.objects.link(ob); return ob

def thinned(shape, triangles, weight=None, layers=('light',)):
    """The same shape with about so many triangles. WEIGHT is larger where it may lose more."""
    ob = to_blender(shape, 'thin', 180, layers); change = ob.modifiers.new('thin', 'DECIMATE'); change.ratio = min(1., triangles/len(shape.t)); change.use_collapse_triangulate = True
    if weight is not None:
        group = ob.vertex_groups.new(name='keep'); bins = np.round(np.clip(weight, 0, 1)*20).astype(int)
        for k in range(21):
            chosen = np.flatnonzero(bins == k)
            if len(chosen): group.add(chosen.tolist(), k/20, 'REPLACE')
        change.vertex_group = 'keep'; change.vertex_group_factor = 4.
    mesh = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); mesh.calc_loop_triangles()
    p = np.empty(3*len(mesh.vertices), 'f4'); mesh.vertices.foreach_get('co', p); p = p.reshape(-1, 3); t = np.empty(3*len(mesh.loop_triangles), 'i4'); mesh.loop_triangles.foreach_get('vertices', t)
    out = Shape(np.c_[p[:, 0], p[:, 2], -p[:, 1]], t.reshape(-1, 3))
    for layer in layers:
        if layer in shape.paint: c = np.empty(4*len(p), 'f4'); mesh.color_attributes[layer].data.foreach_get('color', c); out.paint[layer] = c.reshape(-1, 4).astype(float)
    bpy.data.objects.remove(ob); return out

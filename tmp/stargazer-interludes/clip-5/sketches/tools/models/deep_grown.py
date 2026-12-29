"""Things that were grown, not built. Metal settles on a frame of wire, layer on layer, so every joint is a soft hollow like that of a bone.
A Growth is a distance field: pieces are joined softly, then the skin is taken off as triangles. Metres, y up."""
import bpy
import numpy as np
from scipy.ndimage import map_coordinates
from skimage.measure import marching_cubes

from deep_shapes import Part, curve


class Growth:
    """GRID holds the places (x, y, z) at which the field is known. SOFT is how wide the hollows of the joints are."""
    def __init__(self, low, high, step):
        self.low, self.step = np.asarray(low, float), step; many = np.ceil((np.asarray(high)-low)/step).astype(int)+1
        self.p = np.stack(np.meshgrid(*[a+step*np.arange(n) for a, n in zip(low, many)], indexing='ij')).astype(np.float32); self.field = np.full(self.p.shape[1:], 9., np.float32); self.turn = None

    def join(self, d, soft):
        if soft <= 0: self.field = np.minimum(self.field, d); return self
        h = np.maximum(soft-np.abs(self.field-d), 0)/soft; self.field = np.minimum(self.field, d)-h*h*h*soft/6; return self

    def limb(self, stops, radii, soft=.05, many=None, flat=None):
        """A limb along a soft curve through STOPS. RADII go with the stops. FLAT = (direction, factor) presses it."""
        stops = np.asarray(stops, float); radii = np.broadcast_to(radii, len(stops)).astype(float); many = many or (1 if len(stops) == 2 else 5*(len(stops)-1))
        way = curve(stops, many) if len(stops) > 2 else stops; thick = np.interp(np.linspace(0, 1, len(way)), np.linspace(0, 1, len(stops)), radii); best = None
        for a, b, r, s in zip(way[:-1], way[1:], thick[:-1], thick[1:]):
            q = [self.p[i]-np.float32(a[i]) for i in range(3)]; d = b-a
            if flat: axis, f = np.asarray(flat[0], float), flat[1]; along = sum(q[i]*axis[i] for i in range(3))*(f-1); q = [q[i]+along*axis[i] for i in range(3)]; d = d+(d@axis)*(f-1)*axis
            t = np.clip(sum(q[i]*np.float32(d[i]) for i in range(3))/max(d@d, 1e-9), 0, 1); e = np.sqrt(sum((q[i]-t*np.float32(d[i]))**2 for i in range(3)))-(r+(s-r)*t); best = e if best is None else np.minimum(best, e)
        return self.join(best.astype(np.float32), soft)

    def hoop(self, radius, y, thick, high=None, soft=.05, flutes=None):
        """A ring round the y axis, THICK outwards and HIGH upwards. FLUTES = (how many, how deep)."""
        high = high or thick; r = np.hypot(self.p[0], self.p[2])-radius
        if flutes: thick = thick+flutes[1]*np.cos(np.arctan2(self.p[2], self.p[0])*flutes[0])
        q = np.hypot(r/thick, (self.p[1]-y)/high); return self.join(((q-1)*np.minimum(thick, high)).astype(np.float32), soft)

    def small_hoop(self, at, axis, radius, thick, soft=.03):
        """A ring anywhere, round AXIS."""
        axis = np.asarray(axis, float)/np.linalg.norm(axis); q = [self.p[i]-np.float32(at[i]) for i in range(3)]; h = sum(q[i]*axis[i] for i in range(3)); r = np.sqrt(np.maximum(sum(c*c for c in q)-h*h, 0))
        return self.join((np.hypot(r-radius, h)-thick).astype(np.float32), soft)

    def bead(self, at, size, soft=.05):
        size = np.broadcast_to(size, 3); q = np.sqrt(sum(((self.p[i]-np.float32(at[i]))/size[i])**2 for i in range(3))); return self.join(((q-1)*size.min()).astype(np.float32), soft)

    def hollow(self, d, soft=.02): self.field = -self.field; self.join(d, soft); self.field = -self.field; return self

    def skin(self, triangles, share=1):
        """The surface as (points, faces), thinned out to about TRIANGLES. Flat parts lose more than bent ones."""
        points, faces, _, _ = marching_cubes(self.field, 0); points = self.place(points); mesh = bpy.data.meshes.new('skin'); mesh.from_pydata(points.tolist(), [], faces.tolist()); ob = bpy.data.objects.new('skin', mesh); bpy.context.scene.collection.objects.link(ob)
        thin = ob.modifiers.new('thin', 'DECIMATE'); thin.ratio = min(1, triangles/len(faces)); done = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); done.calc_loop_triangles()
        p = np.empty(len(done.vertices)*3, np.float32); done.vertices.foreach_get('co', p); f = np.empty(len(done.loop_triangles)*3, np.int32); done.loop_triangles.foreach_get('vertices', f); bpy.data.objects.remove(ob)
        p, f = p.reshape(-1, 3), f.reshape(-1, 3); a, b, c = p[f[:, 0]], p[f[:, 1]], p[f[:, 2]]; inside = (np.cross(b-a, c-a)*self.slope((a+b+c)/3)).sum(1).mean() < 0; return p, f[:, ::-1] if inside else f

    def place(self, index): return self.low+index*self.step
    def slope(self, p):
        i = ((p-self.low)/self.step).T; return np.stack([map_coordinates(self.field, i+np.eye(3)[k][:, None]*.7, order=1, mode='nearest')-map_coordinates(self.field, i-np.eye(3)[k][:, None]*.7, order=1, mode='nearest') for k in range(3)], 1)


class Slice(Growth):
    """One of MANY equal slices of something round, measured in circles, so that the slices close without a seam."""
    def __init__(self, inner, outer, low, high, step, many=12):
        half = np.pi/many; radii = np.arange(inner, outer+step, step); angles = np.linspace(-half, half, int(np.ceil(outer*2*half/step/1.1))|1); y = np.arange(low, high+step, step); r, a, h = np.meshgrid(radii, angles, y, indexing='ij'); self.many, self.axes = many, (radii, angles, y)
        self.p = np.stack([r*np.cos(a), h, r*np.sin(a)]).astype(np.float32); self.field = np.full(r.shape, 9., np.float32)
    def everywhere(self, make):
        """MAKE(angle) grows a piece in this slice and in its two neighbours, whose hollows reach over the border."""
        for k in (-1, 0, 1): make(2*np.pi*k/self.many)
        return self
    def place(self, i): r, a, y = (np.interp(i[:, k], np.arange(len(axis)), axis) for k, axis in enumerate(self.axes)); return np.stack([r*np.cos(a), y, r*np.sin(a)], 1)
    def slope(self, p):
        r, a = np.hypot(p[:, 0], p[:, 2]), np.arctan2(p[:, 2], p[:, 0]); i = np.stack([np.interp(v, axis, np.arange(len(axis))) for v, axis in zip((r, a, p[:, 1]), self.axes)]); d = [map_coordinates(self.field, i+np.eye(3)[k][:, None]*.7, order=1, mode='nearest')-map_coordinates(self.field, i-np.eye(3)[k][:, None]*.7, order=1, mode='nearest') for k in range(3)]
        return np.stack([d[0]*np.cos(a)-d[1]*np.sin(a), d[2], d[0]*np.sin(a)+d[1]*np.cos(a)], 1)


def polar(r, angle, y): return np.array([r*np.cos(angle), y, r*np.sin(angle)])

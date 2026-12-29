"""Slices of something round that was grown along a wall whose radius changes with its height: the hull of the vessel and the cradle it hangs in."""
import numpy as np
from scipy.interpolate import PchipInterpolator

from deep_grown import Growth


class WallSlice(Growth):
    """One of MANY equal slices. WALL(y) is the radius of the wall. The field is known from INNER to OUTER metres off the wall, between LOW and HIGH."""
    def __init__(self, wall, inner, outer, low, high, step, many=12, tall=1.25):
        half = np.pi/many; y = np.arange(low, high+step*tall, step*tall); off = np.arange(inner, outer+step*.8, step*.8)
        a = np.linspace(-half, half, int(np.ceil(max(wall(y))*2*half/step)) | 1); o, a_, h = np.meshgrid(off, a, y, indexing='ij')
        r = np.maximum(wall(h)+o, .002); self.wall, self.many, self.axes = wall, many, (off, a, y)
        self.p = np.stack([r*np.cos(a_), h, r*np.sin(a_)]).astype(np.float32); self.field = np.full(r.shape, 9., np.float32)

    def at(self, angle, y, off=0.):
        """A place on the wall. ANGLE counts in slices, 0 is the middle of this one."""
        a = angle*2*np.pi/self.many; r = np.maximum(self.wall(y)+off, .002); return np.stack(np.broadcast_arrays(r*np.cos(a), y, r*np.sin(a)), -1)

    def way(self, angles, heights, off, radii, soft=.05, step=.7):
        """A limb that follows the wall from stop to stop, close to it all the way. Only the heights it passes are looked at."""
        angles, heights = np.asarray(angles, float), np.asarray(heights, float); radii = np.broadcast_to(radii, len(heights)); long = np.r_[0, np.cumsum(np.hypot(np.diff(angles)*3., np.diff(heights)))]
        t = np.linspace(0, long[-1], max(2, int(long[-1]/step)+1)); path = self.at(np.interp(t, long, angles), np.interp(t, long, heights), off); return self.tube(path, np.interp(t, long, radii), soft)

    def tube(self, path, thick, soft):
        # First the whole limb by itself, then the soft joint: joined piece by piece it would swell at every stop.
        y = self.axes[2]; full_p, full_field = self.p, self.field; thick = np.broadcast_to(thick, len(path)); alone = np.full_like(full_field, 9.)
        for a, b, r, s in zip(path[:-1], path[1:], thick[:-1], thick[1:]):
            low, high = np.searchsorted(y, (min(a[1], b[1])-.7, max(a[1], b[1])+.7))
            if high > low: self.p, self.field = full_p[..., low:high], alone[..., low:high]; self.limb([a, b], [r, s], 0); alone[..., low:high] = self.field
        self.p, self.field = full_p, full_field; return self.join(alone, soft)

    def band(self, y, off, thick, high=None, soft=.06):
        """A ring that runs through all slices at the height Y."""
        rows = self.axes[2]; low, top = np.searchsorted(rows, (y-1., y+1.)); p, field = self.p, self.field; self.p, self.field = p[..., low:top], field[..., low:top]
        self.hoop(float(self.wall(y))+off, y, thick, high, soft); field[..., low:top] = self.field; self.p, self.field = p, field; return self

    def rose(self, angle, y, off, size, thick, soft=.04, spokes=6):
        """A round hub like a rose window, standing on the wall."""
        middle = self.at(angle, y, off); out = self.at(angle, y, off+1)-middle; rows = self.axes[2]; low, top = np.searchsorted(rows, (y-size-.4, y+size+.4)); p, field = self.p, self.field; self.p, self.field = p[..., low:top], field[..., low:top]
        self.small_hoop(middle, out, size, thick, soft); self.small_hoop(middle, out, size*.42, thick*.75, soft); up = np.array([0, 1., 0]); side = np.cross(out, up); side /= np.linalg.norm(side)
        for k in range(spokes):
            w = np.pi*2*(k+.5)/spokes; d = side*np.cos(w)+up*np.sin(w); self.limb([middle+d*size*.42, middle+d*size], [thick*.6, thick*.7], soft)
        field[..., low:top] = self.field; self.p, self.field = p, field; return self

    def place(self, i):
        o, a, y = (np.interp(i[:, k], np.arange(len(axis)), axis) for k, axis in enumerate(self.axes)); r = np.maximum(self.wall(y)+o, .002); return np.stack([r*np.cos(a), y, r*np.sin(a)], 1)

    def slope(self, p):
        """Outwards from the limbs, good enough to tell inside from outside."""
        from scipy.ndimage import map_coordinates
        r, a = np.hypot(p[:, 0], p[:, 2]), np.arctan2(p[:, 2], p[:, 0]); i = np.stack([np.interp(v, axis, np.arange(len(axis))) for v, axis in zip((r-self.wall(p[:, 1]), a, p[:, 1]), self.axes)])
        d = [map_coordinates(self.field, i+np.eye(3)[k][:, None]*.7, order=1, mode='nearest')-map_coordinates(self.field, i-np.eye(3)[k][:, None]*.7, order=1, mode='nearest') for k in range(3)]
        return np.stack([d[0]*np.cos(a)-d[1]*np.sin(a), d[2], d[0]*np.sin(a)+d[1]*np.cos(a)], 1)


def smooth_wall(heights, radii):
    wall = PchipInterpolator(heights, radii, extrapolate=True); return lambda y: wall(np.asarray(y, float))

"""The builders' vessel: 90 m of clear glass on twelve grown ribs, full of water. Middle at the origin, nose up. One slice of twelve, and what stands in the middle."""
import numpy as np

from deep_shapes import *
from launch_grown import WallSlice, smooth_wall
from pack import pack

LOW, HIGH = -45., 45.
wall = smooth_wall([-45, -42, -36, -24, -10, 2, 14, 24, 32, 38, 42, 44.2, 45], [4.3, 4.75, 5.35, 6.45, 7.15, 7.25, 6.75, 5.75, 4.45, 3.1, 1.85, .85, .10])
CREW, RAIL = 12., 4.55         # height of the ring at which the crew holds on, and its radius
BULK, TANKS = -3.2, [(-13.2, 5.9, 8.6), (-29.2, 4.55, 6.3)]  # floor of the cabin; middle, radius and half the height of the tanks for hydrogen and oxygen
ENGINE = (4.05, -42.2)         # radius of the circle of engines, height of their throats
rings = np.array([-41.5, -36.4, -30.6, -24.4, -17.6, -10.4, BULK, 4.6, CREW, 19.2, 25.4, 30.8, 35.4, 39.2, 42.2])


class Wires:
    """Draws the same limbs as WallSlice, as thin pipes with few sides: for small computers, and for shadows."""
    def __init__(self): self.part = Part()
    def at(self, angle, y, off=0.): a = angle*np.pi/6; r = wall(y)+off; return np.stack(np.broadcast_arrays(r*np.cos(a), y, r*np.sin(a)), -1)
    def tube(self, path, thick, soft, every=5):
        keep = np.unique(np.r_[np.arange(0, len(path), every), len(path)-1]); self.part.add(sweep(path[keep], pipe(1., 6), (0, 0, 1), scale=np.broadcast_to(thick, len(path))[keep]), BRONZE)
    def way(self, angles, heights, off, radii, soft, step=.7):
        angles, heights = np.asarray(angles, float), np.asarray(heights, float); t = np.linspace(0, 1, 6); u = np.linspace(0, 1, len(heights)); self.part.add(sweep(self.at(np.interp(t, u, angles), np.interp(t, u, heights), off), pipe(radii, 4), (1, 0, 0)), BRONZE)
    def band(self, y, off, thick, soft): self.part.add(sweep(self.at(np.linspace(-.5, .5, 5), np.full(5, y), off), pipe(thick, 5), (0, 1, 0)), BRONZE)
    def rose(self, angle, y, off, size, thick, soft): middle = self.at(angle, y, off); self.part.add(ring(size, pipe(thick, 4), 14), BRONZE, middle, towards((1, 0, 0)))


def frame(g):
    """One rib in the middle of the slice, rings that bow like arches from rib to rib, and fine threads that cross in triangles, as in a glass sponge."""
    y = np.linspace(LOW+.8, HIGH+.5, 120); size = np.interp(y, [-45, -40, -10, 14, 36, 45.5], [.23, .20, .165, .135, .095, .045])
    g.tube(g.at(0., y, -.05), size, .02); g.tube(g.at(0., y, -.24), size*.62, .10)
    for k, h in enumerate(rings):
        thick = np.interp(h, [-45, 0, 40], [.115, .090, .050]); g.band(h, -.06, thick, soft=.16)
        if k+1 == len(rings): continue
        gap = rings[k+1]-h; fine = max(thick*.42, .070); middle = h+gap/2
        if h < BULK-1 or h > 24:
            for s in (-1, 1): g.way([0, s*.5, s], [h, middle, rings[k+1]], -.06, fine, .14); g.way([s, s*.5, 0], [h, middle, rings[k+1]], -.06, fine, .14)
        else:
            # In front of the cabin only slender arches stand, so that one can look in and out.
            for s in (-1, 1): a = np.linspace(0, 1, 12); g.way(s*.5*(1-np.cos(a*np.pi/2)), h+gap*.36*np.sin(a*np.pi/2), -.06, fine*1.1, .14, .3)
    for h, r in ((BULK, .52), (-24.4, .42), (25.4, .26)): g.rose(0., h, .10, r, r*.15, .05)
    return g


def engine(part):
    """One of twelve bells. The rib runs into its throat, a collar of fine cooling lines runs round it."""
    out, high = ENGINE; at = (out, high, 0); bell = [(.30, .55), (.40, .35), (.30, .12), (.235, 0), (.29, -.22), (.42, -.62), (.60, -1.15), (.77, -1.8), (.90, -2.6), (.935, -2.62), (.945, -2.56)]
    inner = [(.90, -2.6), (.75, -1.8), (.58, -1.15), (.40, -.62), (.265, -.22), (.21, 0), (.0001, .02)]
    part.add(lathe(bell[::-1], 28), BRONZE, at); part.add(lathe(inner, 24), DARK, at)
    for h, r in ((-.42, .40), (-.95, .565), (-1.5, .715), (-2.05, .83)): p, f = ring(r, pipe(.032, 6), 28, h); part.add((p, f), BRIGHT, at)
    neck = curve([(out, high+.5, 0), (out+.05, high+1.5, 0), (wall(-39.5)-.3, -39.4, 0)], 14); part.add(sweep(neck, pipe(.27, 12), (0, 0, 1), scale=np.linspace(1.1, .7, len(neck))), BRONZE)
    for s in (-1, 1): part.add(sweep(curve([(out-.12, high+.25, s*.2), (out-.7, high+1.3, s*.42), (out-1.5, high+2.3, s*.22), (1.7, high+3.3, 0)], 16), pipe(.085, 8), (0, 1, 0)), BRIGHT)


def inside():
    """Floor of the cabin, rails to hold on to, the slender stem that carries the light, and the feet of the tanks."""
    part = Part(); r = float(wall(BULK))-.35; w = np.linspace(0, 1, 60)
    for q, thick in ((r, .16), (r*.68, .10), (r*.36, .09), (.62, .11)): part.add(ring(q, pipe(thick, 8), 72, BULK), BRONZE)
    for k in range(24): a = k*np.pi/12; d = np.array([np.cos(a), 0, np.sin(a)]); part.add(sweep([d*(r*.36 if k % 2 else .62)+(0, BULK, 0), d*r+(0, BULK, 0)], pipe(.055, 8)), BRONZE)
    for k in range(12):
        a = (k+.5)*np.pi/6; d = np.array([np.cos(a), 0, np.sin(a)]); arch = np.linspace(-1, 1, 12); side = np.cross(d, (0, 1, 0))
        part.add(sweep(d*(r*.68+.62*(1-arch[:, None]**2))+side*arch[:, None]*r*.68*np.sin(np.pi/12)+(0, BULK, 0), pipe(.045, 8)), BRONZE)
    for h, q in ((CREW, RAIL), (CREW+7.2, RAIL-.75), (4.6, RAIL+.35)):
        part.add(ring(q, pipe(.052, 8), 84, h), BRIGHT); part.add(ring(.42, pipe(.05, 8), 32, h), BRONZE)
        for k in range(6): a = k*np.pi/3+.26; d = np.array([np.cos(a), 0, np.sin(a)]); part.add(sweep([d*.42+(0, h, 0), d*q*.5+(0, h-.18, 0), d*q+(0, h, 0)], pipe(.035, 8)), BRONZE)
    part.add(sweep([(0, BULK, 0), (0, 4.6, 0), (0, CREW, 0), (0, 34, 0)], pipe(.05, 10), (1, 0, 0), scale=[4., 1.2, 1., .6]), BRONZE)
    for y, q, h in TANKS:
        for s in (-1, 1): part.add(ring(q*.62, pipe(.10, 6), 60, y+s*h*.80), BRONZE)
        for k in range(12):
            a = (k+.5)*np.pi/6; t = np.linspace(-.95, .95, 16)*np.pi/2; part.add(sweep(np.stack([(q+.03)*np.cos(t)*np.cos(a), y+(h+.03)*np.sin(t), (q+.03)*np.cos(t)*np.sin(a)], 1), pipe(.05, 6), (-np.sin(a), 0, np.cos(a))), BRONZE)
    part.add(ring(3.3, pipe(.17, 10), 96, -38.9), BRONZE); part.add(ring(1.7, pipe(.20, 10), 64, -38.6), BRONZE)
    part.add(lathe([(.0001, -41.9), (1.2, -41.6), (2.5, -40.9), (3.4, -40.2), (3.7, -39.6), (3.4, -39.3), (.0001, -39.0)], 48), DARK)
    return part


engines = Part(); engine(engines); light, middle = frame(Wires()).part, inside(); ribs = Part().add(frame(WallSlice(wall, -.55, .34, LOW+.2, HIGH+.9, .052)).skin(33000), BRONZE)
pack('vessel', { 'frame':ribs.build('frame', 24, .8, around=12), 'light':light.build('light', 12, .8, around=12), 'engine':engines.build('engine', 24, 1.), 'inside':middle.build('inside', 16, 1.) },
    about={ 'low':LOW, 'high':HIGH, 'crew':{ 'height':CREW, 'radius':RAIL }, 'bulk':BULK, 'tanks':TANKS, 'engines':{ 'radius':ENGINE[0], 'throat':ENGINE[1], 'mouth':ENGINE[1]-2.6 }, 'wall':[[round(float(h), 2), round(float(wall(h)), 3)] for h in np.arange(-45, 45.1, .5)] })

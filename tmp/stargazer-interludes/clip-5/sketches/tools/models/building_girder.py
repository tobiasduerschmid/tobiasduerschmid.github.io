"""A girder of the shell as it grows, from near: assets/models/building-girder.bin. blend.sh light tools/models/building_girder.py

  wire    one bay of the lattice that comes first, .95 long: four chords, posts and slanted braces, joints that flow into each other like bone
  far     the same bay from afar, with few triangles
  metal   the skin that closes on it, with a window left open in each bay. Its colour "born" says when a place closes: red along the girder, green from the wire inwards
  slim    one bay, .21 long, of a slender upright one
Metres, along y; the girder is .9 wide and its metal 15 bays long, the slim one is .11 wide."""
import bpy
import numpy as np
from scipy.ndimage import gaussian_filter
from skimage import measure

from pack import pack

chance = np.random.default_rng(3); TAU = 2*np.pi


def solid(name, places, faces, **layers):
    mesh = bpy.data.meshes.new(name); mesh.from_pydata(np.stack([places[:, 0], -places[:, 2], places[:, 1]], 1).tolist(), [], faces.tolist()); mesh.update(); mesh.shade_smooth()
    for key, values in layers.items(): mesh.color_attributes.new(key, 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.concatenate([values, np.ones((len(values), 4 - values.shape[1]))], 1).ravel())
    ob = bpy.data.objects.new(name, mesh); bpy.context.scene.collection.objects.link(ob); return ob


def grown(bars, low, high, step, melt):
    """One skin round all BARS [a, b, radius at a, radius at b], melted together where they meet, for a bay that repeats along y."""
    axes = [np.arange(l, h + step*.5, step) for l, h in zip(low, high)]; p = np.stack(np.meshgrid(*axes, indexing='ij'), -1); total = np.zeros(p.shape[:3])
    for a, b, r, s in bars:
        a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; t = np.clip(((p - a) @ d)/(d @ d), 0, 1); far = np.linalg.norm(p - a - t[..., None]*d, axis=-1); thin = r + (s - r)*t; thin = thin*(1 - .22*np.sin(np.pi*t)); total += np.exp(-(far - thin)/melt)
    field = -melt*np.log(total + 1e-30); lines = .0011*np.sin(p[..., 1]*210 + 5*np.sin(p[..., 0]*9 + p[..., 2]*7)); field = field + lines*(step < .008); places, faces, _, _ = measure.marching_cubes(gaussian_filter(field, .6), 0, spacing=(step,)*3); return places + low, faces


def corners(w): return [(-w, -w), (w, -w), (w, w), (-w, w)]


def bay(w, long, chord, brace, deep=1.):
    bars = []; c = [(x, z*deep) for x, z in corners(w)]
    for x, z in c: bars.append(((x, -long, z), (x, long, z), chord, chord))
    for i in range(4):
        (x, z), (u, v) = c[i], c[(i + 1) % 4]
        for y in (-long/2, long/2): bars.append(((x, y, z), (u, y, v), brace*1.25, brace*1.25))
        bars += [((x, -long/2, z), ((x + u)/2, 0, (z + v)/2), brace*1.1, brace*.8), ((u, -long/2, v), ((x + u)/2, 0, (z + v)/2), brace*1.1, brace*.8), ((x, long/2, z), ((x + u)/2, 0, (z + v)/2), brace*1.1, brace*.8), ((u, long/2, v), ((x + u)/2, 0, (z + v)/2), brace*1.1, brace*.8)]
    return bars


def skin(w, long, many, rows=26, across=26):
    """On each side of each bay a sheet with a pointed window in it, a little hollow between the bars."""
    places, faces, born = [], [], []; count = 0; middle = (many - 1)/2
    for k in range(many):
        for side in range(4):
            a = side*np.pi/2; own = chance.uniform(-.25, .25); u = np.linspace(-1, 1, across); v = np.linspace(-1, 1, rows); U, V = np.meshgrid(u, v); edge = np.minimum(1 - np.abs(U), 1 - np.abs(V)); r = np.hypot(U, V*.8); hollow = .030*np.clip(edge*2.2, 0, 1)**.7
            x, z, y = U*w, np.full_like(U, w + .010) - hollow, V*long/2; p = np.stack([x*np.cos(a) + z*np.sin(a), y + (k - middle)*long, -x*np.sin(a) + z*np.cos(a)], -1).reshape(-1, 3)
            grid = [[i*across + j + count, i*across + j + 1 + count, (i + 1)*across + j + 1 + count, (i + 1)*across + j + count] for i in range(rows - 1) for j in range(across - 1)]; places.append(p); faces += grid; count += len(p)
            along = (k + .5 + V*.5)/many; born.append(np.stack([np.clip(along, 0, 1), np.clip(1 - edge, 0, 1), np.full_like(U, .5 + own)], -1).reshape(-1, 3))
    return np.concatenate(places), np.array(faces), np.concatenate(born)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    wire = grown(bay(.42, .95, .034, .017), (-.52, -.475, -.52), (.52, .475, .52), .0125, .016)
    slim = grown(bay(.040, .21, .0078, .0042), (-.056, -.105, -.056), (.056, .105, .056), .0030, .0040)
    def lighter(ob, share):
        bpy.context.view_layer.objects.active = ob; ob.modifiers.new('fewer', 'DECIMATE').ratio = share; bpy.ops.object.modifier_apply(modifier='fewer'); return ob
    metal = skin(.42, .95, 15); pack('building-girder', { 'wire':lighter(solid('wire', *wire), .4), 'far':lighter(solid('far', *wire), .035), 'metal':solid('metal', metal[0], metal[1], born=metal[2]), 'slim':lighter(solid('slim', *slim), .45) })


main()

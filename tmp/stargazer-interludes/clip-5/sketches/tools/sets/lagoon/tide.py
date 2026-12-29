"""Recover the exact Clip 4 ripple field at the day scene's held instant.

The browser runs tide-bed.mjs in the vertex program. These operations lift
the same measurements into the editable sand relief before Cycles sees it.
"""
import json
import zlib
import numpy as np
from scipy.ndimage import map_coordinates
from coordinates import MATERIALS, triangles, layer, paint
from optics import Graph

RIPPLES = MATERIALS.parent/'models'/'tide-ripples'
STONES = [(-2, 1.4, .52), (2.5, .71, .62), (-3.68, -2.1, .97)]


def smooth(a, b, x):
    k = np.clip((x-a)/(b-a), 0, 1)
    return k*k*(3-2*k)


def inverse(field):
    """One inverse lifting step of the CDF 9/7 wavelet used for the tidal bed."""
    lo, hi = np.split(field, 2)
    lo /= 1.149604398
    hi *= 1.149604398
    for even, odd in [(.4435068522, .8829110762), (-.05298011854, -1.586134342)]:
        lo -= even*(hi+np.roll(hi, 1, axis=0))
        hi -= odd*(lo+np.roll(lo, -1, axis=0))
    result = np.empty_like(field)
    result[0::2], result[1::2] = lo, hi
    return result.T


def unpack(payload, spec):
    stack = memoryview(zlib.decompress(payload))
    fine, length = spec['fine'], spec['cells']
    n = length >> len(fine)

    def band(scale):
        nonlocal stack
        values = np.frombuffer(stack, 'u1', 2*n*n).reshape(2, n, n).astype(np.int32)
        stack = stack[2*n*n:]
        code = values[0] | values[1] << 8
        return ((code >> 1) ^ -(code & 1)).astype(np.float32)*scale

    height = band(fine[-1])
    for grain in reversed(fine):
        together = np.block([[height, band(grain)], [band(grain), band(grain)]])
        height = inverse(inverse(together))
        n *= 2
    if stack or n != length:
        raise ValueError("Unexpected tidal wavelet layout")
    return height


def tide(fraction=.94):
    spec = json.loads(RIPPLES.with_suffix('.json').read_text())
    sizes = spec['sizes']
    moment = (len(sizes)-1)*fraction
    i = int(moment)
    t = moment-i
    weights = [-t+2*t*t-t**3, 2-5*t*t+3*t**3, t+4*t*t-3*t**3, t**3-t*t]
    height = np.zeros((spec['cells'], spec['cells']), np.float32)
    with RIPPLES.with_suffix('.bin').open('rb') as archive:
        for j, weight in enumerate(weights, start=i-1):
            frame = min(max(j, 0), len(sizes)-1)
            archive.seek(sum(sizes[:frame]))
            height += unpack(archive.read(sizes[frame]), spec)*(.5*weight)
    return height, spec['metres']


def scoured(x, z):
    digs = np.zeros_like(x)
    for cx, cz, radius in STONES:
        u, v = (x-cx)/radius, (z-cz)/radius
        r = np.hypot(.86*u, v)
        lee = np.exp(-(v/.75)**2)*smooth(1.1, 1.9, abs(u))*np.exp(-np.maximum(abs(u)-1.6, 0)*.75)
        digs += radius*(.22*lee-.24*np.exp(-((r-1.05)/.42)**2))
    return digs


def relief(x, z):
    height, metres = tide()
    d = np.hypot(x, z)
    far = smooth(5, 16, d)
    u = (x+far*(.62*np.sin(.171*z+.6)+.40*np.sin(.293*z+.05*x)))/metres
    v = (z+far*.9*np.sin(.137*x+1.))/metres
    uv = [v*len(height)-.5, u*len(height)-.5]
    ripples = map_coordinates(height, uv, order=3, mode='grid-wrap', prefilter=False)
    swells = .13*np.sin(.31*x+.11*z)+.10*np.sin(.19*z-.23*x+2)+.05*np.sin(.53*x+.37*z+1)
    bed = ripples + swells*smooth(4, 14, d) + 5.6*smooth(25, 110, d)
    bed += scoured(((u+.5)%1-.5)*metres, ((v+.5)%1-.5)*metres)
    return bed, ripples


def net_faces(width, height):
    a = np.arange(width*height, dtype=np.int32).reshape(height, width)[:-1, :-1].ravel()
    return np.stack([a, a+width, a+1, a+1, a+width, a+width+1], axis=1).reshape(-1, 3)


def bed_mesh(stage, desc):
    # The capture net has 1.33 million samples. Retain its broad outside
    # cells and sample the small central bands at one sand-grain cluster.
    mesh = stage.read(desc['position'], 3)
    side = int(np.sqrt(len(mesh)))
    if side*side != len(mesh):
        raise ValueError('The sea floor must be a square net')
    surface = mesh.reshape(side, side, 3)
    rows = np.unique(np.append(np.arange(0, side, 2), side-1))
    x, z = np.meshgrid(surface[0, rows, 0], surface[rows, 0, 2])
    h, ripples = relief(x, z)
    vertices = np.column_stack([x.ravel(), -z.ravel(), h.ravel()])
    faces = net_faces(*x.shape)
    bed = triangles('Sand • Sculpted tidal ridges', vertices, faces)
    layer(bed, 'Grain coordinates', np.column_stack([x.ravel(), -z.ravel()]), faces)
    crest = smooth(-.016, .018, ripples.ravel())
    paint(bed, 'Crest', np.repeat(crest[:, None], 3, axis=1))
    return bed


def sand():
    g = Graph('Quartz • Shell fragments in the troughs', (.73, .66, .48), rough=.68)
    uv = g.uv('Grain coordinates')
    grain = g.texture(MATERIALS/'tide-grains-tone.webp', g.scale(uv, 1/.16), linear=False)
    coarse = g.texture(MATERIALS/'tide-coarse-tone.webp', g.scale(uv, 1/.9), linear=False)
    crest = g.separate(g.attribute('Crest'))[0]
    shell = g.mix(coarse, grain, g.math('ADD', .68, g.math('MULTIPLY', .27, crest)))
    gold = g.mix((.26, .38, .54), (1.18, .97, .65), crest, label='Sunlit crest')
    tone = g.mix(shell, gold, .64, label='Broken quartz')
    g.set('Base Color', tone)
    g.set('Normal', g.bump(grain, .00036, .46, g.bump(coarse, .001, .26)))
    return g.finish()

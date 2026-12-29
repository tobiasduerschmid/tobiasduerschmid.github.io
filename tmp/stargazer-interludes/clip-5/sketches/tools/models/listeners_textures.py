"""Surfaces for the receiver of the Listeners: the web between two rays, its old metal, and the ripples of a calm sea.

listeners-web     u from ray to ray, v from the pin to the lamp. Red: threads and veins. Green: how thick the skin is, 0 in a tear. Blue: stains.
listeners-metal   repeats every metre. Red: height. Green: roughness. Blue: verdigris.
listeners-ripples repeats. Red and green: slope along x and z, in units of four times its usual size. Blue: height."""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

OUT = Path(__file__).resolve().parents[2]/'assets/textures'
rng = np.random.default_rng(7)
LENGTH, STATIONS = 11., [1.5, 3.0, 4.5, 6.0, 7.5, 9.0, 10.2]
step = lambda a, b, x: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a), 0, 1))


def save(name, channels, quality=92):
    im = Image.fromarray((np.dstack(channels).clip(0, 1)*255+.5).astype('u1'), 'RGB'); file = OUT/f'{name}.webp'; im.save(file, quality=quality, method=6); print(name, im.size, file.stat().st_size//1024, 'KB')

def clouds(shape, size, seed):
    """Soft noise that repeats, between 0 and 1 for the most part. SIZE in texels."""
    a = gaussian_filter(np.random.default_rng(seed).standard_normal(shape), size, mode='wrap'); return .5+a/a.std()*.2
def layered(shape, size, seed, many=5): return sum(clouds(shape, max(size/2**k, .5), seed+k)*.5**k for k in range(many))/sum(.5**k for k in range(many))

def cells(x, y, points, period=None):
    """The distance to the nearest point and to the border between it and its neighbour."""
    tree = cKDTree(points, boxsize=period); d, _ = tree.query(np.c_[x.ravel(), y.ravel()], k=2, workers=4); d = d.reshape(*x.shape, 2); return d[..., 0], d[..., 1]-d[..., 0]

def web(w=512, h=4096):
    v, u = np.mgrid[0:h, 0:w]; u = (u+.5)/w; r = (v+.5)/h*LENGTH
    gap = .10+1.02*r/LENGTH                                                             # metres from ray to ray
    x = u*gap; sway = (layered((h, w), 60, 3)-.5)
    # Veins branch away from both rays, as in the fin of a fish. Smaller ones close the net between them.
    big = rng.random((520, 2))*[1.3, LENGTH]; _, edge = cells(x+.10*sway, r*1.0+.10*sway, big*[1, 1]); veins = 1-step(.004, .017, edge)
    small = rng.random((7200, 2))*[1.3, LENGTH]; _, fine = cells(x+.03*sway, r+.03*sway, small); net = 1-step(.0015, .0065, fine)
    threads = np.zeros_like(u)
    for s in STATIONS:
        # A cord hangs from clasp to clasp, bent towards the hub by its pull.
        i = s/LENGTH; g = .10+1.02*i; arc = s-.30*g*4*u*(1-u); threads = np.maximum(threads, 1-step(.010, .019, np.abs(r-arc)))
    for k in range(1, 4):                                                               # cords that run along the rays
        c = k/4+.02*np.sin(r*2.1+k); threads = np.maximum(threads, (1-step(.004, .009, np.abs(u-c)*gap))*step(2.2*k**.0, 3.2, r)*.85)
    edge_at = 10.2-.30*(.10+1.02*10.2/LENGTH)*4*u*(1-u); inside = 1-step(-.012, .004, r-edge_at)
    thick = .50+.42*(layered((h, w), 90, 21)-.5)*2+.30*np.exp(-np.minimum(u, 1-u)*gap/.05)
    # Old skin: some tears, all of them small and most of them near the free edge, their borders drawn together.
    tears = np.ones_like(u)
    for _ in range(13):
        cu, cr = rng.random(), 10.1-6*rng.random()**2.0; a, b = rng.uniform(.02, .06), rng.uniform(.04, .17); t = rng.normal(0, .35); dx, dy = (u-cu)*gap, r-cr
        q = np.hypot((dx*np.cos(t)+dy*np.sin(t))/a, (dy*np.cos(t)-dx*np.sin(t))/b)+.5*(layered((h, w), 26, 31)-.5); tears *= step(.86, 1.0, q); thick += .35*np.exp(-((q-1.12)/.10)**2)
    solid = np.maximum(threads, np.maximum(veins*.85, net*.5))*inside; solid = np.where(tears < .5, np.maximum(threads, .7*net*(clouds((h, w), 14, 77) > .62))*inside, solid)
    stains = layered((h, w), 70, 51)*.7+.5*step(4, 0, r)*clouds((h, w), 20, 61)
    save('listeners-web', [solid, thick.clip(.05, 1)*inside*tears, stains])

def metal(n=1024):
    """Metal that grew out of sea water, layer on layer: fine lines of growth that follow each other, a satin skin, verdigris where the water stands still."""
    y, x = np.mgrid[0:n, 0:n]/n; warp = layered((n, n), 90, 5, 4)-.5; wide = layered((n, n), 160, 6, 3)-.5
    age = y*24+3.2*warp+4*wide; lines = .5+.5*np.sin(2*np.pi*age); lines = lines**1.6*(.55+.45*clouds((n, n), 30, 8)); fine = .5+.5*np.sin(2*np.pi*(y*110+9*warp+13*wide))
    pearls, _ = cells(x, y, rng.random((700, 2)), 1.); size = clouds((n, n), 60, 9); pearl = (1-step(0, .011*size.clip(.1, 1.2), pearls))*step(.55, .75, clouds((n, n), 40, 10))
    crust = step(.56, .72, layered((n, n), 44, 13, 6)); grain = layered((n, n), 5, 15, 4); green = (crust*.8+.30*step(.5, .8, layered((n, n), 16, 17))+.25*(1-lines)*step(.45, .7, layered((n, n), 60, 23))).clip(0, 1)
    height = .40+.17*lines+.06*fine+.22*pearl+.10*crust*grain*1.4+.03*(grain-.5)
    rough = .27+.38*crust+.12*(1-lines)+.16*(grain-.5)+.12*(layered((n, n), 90, 19)-.5)
    save('listeners-metal', [height, rough, green])

def ripples(n=512):
    """A sum of waves of all lengths with directions around one wind, long ones flat and short ones flatter still."""
    k = np.fft.fftfreq(n, 1/n); kx, ky = np.meshgrid(k, k); far = np.hypot(kx, ky); far[0, 0] = 1
    turn = np.arctan2(ky, kx); amplitude = far**-2.25*np.exp(-(1.6/far)**2)*np.exp(-(far/150)**2)*(.30+np.cos(turn-.5)**2); amplitude[0, 0] = 0
    wave = np.fft.fft2(rng.standard_normal((n, n)))*amplitude; height = np.fft.ifft2(wave).real
    sx, sy = np.fft.ifft2(wave*1j*kx).real, np.fft.ifft2(wave*1j*ky).real; one = np.sqrt((sx**2+sy**2).mean()/2)
    im = Image.fromarray((np.dstack([.5+sx/one/8, .5+sy/one/8, .5+height/height.std()/8]).clip(0, 1)*255+.5).astype('u1'), 'RGB'); file = OUT/'listeners-ripples.webp'
    im.save(file, lossless=True, method=6); print('listeners-ripples', im.size, file.stat().st_size//1024, 'KB')

web(); metal(); ripples()

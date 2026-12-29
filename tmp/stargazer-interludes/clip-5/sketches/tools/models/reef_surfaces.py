"""The close-up relief of the reef: assets/textures/reef-rock, reef-growth and reef-sand. Each can be laid side by side without a seam.
Red and green are the slope, blue is the height.

    tools/models/blend.sh light tools/models/reef_surfaces.py"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

SIZE = 1024
FOLDER = Path(__file__).resolve().parents[2]/'assets/textures'
dice = np.random.default_rng(77)
y, x = np.mgrid[0:SIZE, 0:SIZE]/SIZE


def cloud(fall, low=1, high=SIZE):
    """Noise that repeats. FALL says how much smaller the small bumps are than the large ones. LOW and HIGH: how many bumps across."""
    f = np.hypot(*np.meshgrid(np.fft.fftfreq(SIZE, 1/SIZE), np.fft.fftfreq(SIZE, 1/SIZE))); f[0, 0] = 1
    gain = f**-fall*(f >= low)*np.exp(-(f/high)**2); out = np.fft.ifft2(np.fft.fft2(dice.normal(size=(SIZE, SIZE)))*gain).real; return out/out.std()

def cells(count, warp=0., near=2):
    """Distances to the nearest NEAR of COUNT scattered points, in units of their usual spacing, and which point is nearest."""
    seeds = dice.random((count, 2)); p = np.concatenate([seeds+(i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)])
    u, v = x+warp*cloud(1.6, 2, 60)/SIZE, y+warp*cloud(1.6, 2, 60)/SIZE; d, which = cKDTree(p).query(np.stack([u % 1, v % 1], -1), near); return d*np.sqrt(count), which[..., 0] % count

def step(low, high, v): t = np.clip((v-low)/(high-low), 0, 1); return t*t*(3-2*t)

def blurred(h, r): return gaussian_filter(h, r, mode='wrap')

def moved(h, dx, dy): return map_coordinates(h, [(y*SIZE+dy) % SIZE, (x*SIZE+dx) % SIZE], order=1, mode='grid-wrap')

def rock():
    """Old basalt: broken faces at many sizes, cracks, and the holes that gas has left."""
    h = .55*cloud(1.7, 2)
    for count, high in ((14, .9), (60, .5), (260, .25)):                       # faces that lean this way and that
        d, which = cells(count, 14); lean = dice.normal(size=(count, 3)); h += high*(lean[which, 0]*.5+.6*moved(cloud(2.2, 1, 6), 40*lean[which, 1], 40*lean[which, 2]))
    d, _ = cells(26, 30); crack = 1-step(.0, .05, d[..., 1]-d[..., 0]); d, _ = cells(190, 16); fine = 1-step(0, .05, d[..., 1]-d[..., 0])
    h = blurred(h, 1.2)-1.1*crack*step(-.4, .7, cloud(1.8, 2, 12))-.45*fine*step(.1, 1., cloud(1.8, 2, 14))
    for count, wide in ((900, .23), (5200, .27)):
        d, which = cells(count, 5, 1+1); r = wide*(.35+dice.random(count))[which]; h -= .55*np.sqrt(np.clip(1-(d[..., 0]/r)**2, 0, 1))*r/wide*step(.0, .9, cloud(1.8, 2, 9))
    return h+.10*cloud(.8, 60)

def growth():
    """What covers old stone: lumpy crusts with lobed edges that grow over each other, dotted with small mouths, and turf between them."""
    h = .25*cloud(1.6, 3); d, which = cells(46, 34); lift = dice.random(46)[which]; edge = d[..., 1]-d[..., 0]
    h += (.7+.9*lift)*step(0, .30, edge)+.28*np.sin(16*edge+6*lift)*step(.05, .3, edge)*(lift > .45); d2, w2 = cells(700, 6); h += .42*np.sqrt(np.clip(1-(d2[..., 0]/.62)**2, 0, 1))*(lift > .3)
    d3, _ = cells(5200, 3); h += .30*np.sqrt(np.clip(1-(d3[..., 0]/.55)**2, 0, 1))*(1-1.5*(d3[..., 0] < .2))*step(.1, .4, edge); turf = 1-step(.03, .14, edge)
    return h+.35*turf*cloud(.5, 90)+.07*cloud(.6, 80)

def sand():
    """Ripples that the swell has drawn, broken where they meet, with grains and bits of shell."""
    bend = 1.6*cloud(2.2, 1, 7); phase = 2*np.pi*(13*y)+bend; wave = .5+.5*np.sin(phase+.55*np.sin(phase)); h = 1.25*wave**1.5*(.55+.45*step(-1.4, .6, cloud(2., 1, 6)))
    d, which = cells(1500, 0); chip = dice.random(1500)[which]; h += .5*(chip > .8)*np.sqrt(np.clip(1-(d[..., 0]/(.10+.13*chip))**2, 0, 1)); return h+.10*cloud(.35, 120)+.15*cloud(1.4, 6, 90)

def write(name, h, depth):
    """DEPTH: how many points of the picture one unit of height is."""
    h = (h-h.mean())/h.std(); dx, dy = (np.roll(h, -1, 1)-np.roll(h, 1, 1))/2*depth, (np.roll(h, -1, 0)-np.roll(h, 1, 0))/2*depth; long = np.sqrt(1+dx*dx+dy*dy)
    out = np.stack([.5-.5*dx/long, .5-.5*dy/long, np.clip(.5+h/6, 0, 1)], -1); FOLDER.mkdir(exist_ok=True, parents=True)
    Image.fromarray(np.round(out*255).astype(np.uint8)).save(FOLDER/f'{name}.webp', quality=88, method=6); print(name, (FOLDER/f'{name}.webp').stat().st_size//1000, 'KB', flush=True)


if __name__ == '__main__':
    write('reef-rock', rock(), 5.); write('reef-growth', growth(), 5.); write('reef-sand', sand(), 3.2)

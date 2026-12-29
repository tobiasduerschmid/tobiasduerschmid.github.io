"""The net of sunlight under a real sea: light falls through waves that repeat in space (12 m) and in time (8 s) and is counted where it lands.
Writes assets/textures/water-net.webp (64 pictures of 512 x 512, eight in a row, the square root of brightness/8).

    tools/models/blend.sh light tools/models/water-net.py"""
import json
from pathlib import Path

import numpy as np
from numba import njit
from PIL import Image

FOLDER = Path(__file__).resolve().parents[2]/'assets/textures'
TILE, LOOP, PICTURES, SIZE, RAYS = 12., 8., 64, 512, 2048
PACE = .5  # of a real sea: slow and heavy, and calm enough to pass from picture to picture unseen

random = np.random.default_rng(7)
waves = []
while len(waves) < 46:
    m, n = random.integers(-13, 14, 2)
    k = 2*np.pi/TILE*np.hypot(m, n)
    if not 1.0 < k < 7.2 or any((m, n) == wave[:2] for wave in waves): continue
    along = np.cos(np.arctan2(n, m) - .7)
    if random.random() > .25 + .75*max(0, along)**1.5: continue
    turns = max(1, round(PACE*np.sqrt(9.81*k)*LOOP/(2*np.pi)))
    # Short waves are lower. This slope of the spectrum gives long folds with fine threads between them.
    waves.append((int(m), int(n), turns, float(k**-2.05*random.uniform(.5, 1.3)), float(random.uniform(0, 2*np.pi))))


@njit(fastmath=True)
def land(sx, sy, reach, out):
    n, cells = sx.shape[0], out.shape[0]
    out[:] = 0
    for j in range(n):
        for i in range(n):
            x = ((i + .5)/n*cells - reach*sx[j, i]) % cells; y = ((j + .5)/n*cells - reach*sy[j, i]) % cells
            a, b = int(x), int(y); u, v = x - a, y - b; c, d = (a + 1) % cells, (b + 1) % cells; a %= cells; b %= cells
            out[b, a] += (1 - u)*(1 - v); out[b, c] += u*(1 - v); out[d, a] += (1 - u)*v; out[d, c] += u*v
    out *= (cells/n)**2


def slopes(time):
    """By Fourier synthesis on the grid of rays."""
    fx = np.zeros((RAYS, RAYS), complex); fy = fx.copy()
    for m, n, turns, height, phase in waves:
        value = height*np.exp(1j*(phase - 2*np.pi*turns*time/LOOP))*2*np.pi/TILE*1j
        fx[n % RAYS, m % RAYS] += value*m; fy[n % RAYS, m % RAYS] += value*n
    return [(np.fft.ifft2(f).real*RAYS*RAYS).astype(np.float32) for f in (fx, fy)]


sx, sy = slopes(0)
bend = np.gradient(sx, TILE/RAYS, axis=1) + np.gradient(sy, TILE/RAYS, axis=0)
reach = .62/bend.std()  # deep enough for folds that cross each other, not so deep that the net dissolves
atlas = np.zeros((8*SIZE, 8*SIZE), np.uint8); light = np.zeros((SIZE, SIZE))
for i in range(PICTURES):
    land(*slopes(i*LOOP/PICTURES), reach*SIZE/TILE, light)
    y, x = divmod(i, 8)
    atlas[y*SIZE:(y + 1)*SIZE, x*SIZE:(x + 1)*SIZE] = np.round(255*np.sqrt((light/8).clip(0, 1)))
print('mean', light.mean(), 'most', light.max(), 'mean of roots', np.sqrt(light/8).mean()**2*8)
FOLDER.mkdir(exist_ok=True)
Image.fromarray(atlas).save(FOLDER/'water-net.webp', quality=82, method=5)
Image.fromarray(atlas[:SIZE, :2*SIZE]).save('/private/tmp/claude-501/s/779586580073/scratchpad/film/light/net.png')

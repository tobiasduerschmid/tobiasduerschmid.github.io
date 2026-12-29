"""Noise and pictures that repeat without a seam. numpy arrays, rows from top to bottom."""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

TEXTURES = Path(__file__).resolve().parents[2]/'assets/textures'


def clouds(shape, low, high, slope=1.6, seed=0, stretch=(1., 1.)):
    """Noise with waves between LOW and HIGH per picture. Values about -1 to 1. STRETCH makes it finer along an axis."""
    rng = np.random.default_rng(seed); f = np.fft.fft2(rng.standard_normal(shape)); y = np.fft.fftfreq(shape[0])*shape[0]/stretch[0]; x = np.fft.fftfreq(shape[1])*shape[1]/stretch[1]
    r = np.hypot(y[:, None], x[None]); keep = np.where((r >= low) & (r <= high), np.maximum(r, 1e-6)**-slope, 0); v = np.fft.ifft2(f*keep).real; return v/(v.std()*2.2)

def cells(n, many, seed=0, squeeze=(1., 1.)):
    """Distance to the nearest and to the second of MANY points, and which one it is, on a square of N points."""
    rng = np.random.default_rng(seed); p = rng.random((many, 2)); around = np.array([(i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)]); all_ = (p[None]+around[:, None]).reshape(-1, 2)*squeeze
    g = (np.arange(n)+.5)/n; q = np.stack(np.meshgrid(g, g, indexing='ij'), -1).reshape(-1, 2)*squeeze; d, k = cKDTree(all_).query(q, 2); size = 1/np.sqrt(many)
    return d[:, 0].reshape(n, n)/size, d[:, 1].reshape(n, n)/size, (k[:, 0] % many).reshape(n, n)

def ramp(a, b, x): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)

def relief(height, metres):
    """The two slopes of a surface of METRES width, for a normal map: red looks right, green looks up."""
    step = metres/height.shape[0]; dx = (np.roll(height, -1, 1)-np.roll(height, 1, 1))/(2*step); dy = (np.roll(height, 1, 0)-np.roll(height, -1, 0))/(2*step); k = 1/np.sqrt(1+dx*dx+dy*dy); return -dx*k, -dy*k

def hollow(height, *sizes):
    """How deep a point lies among its surroundings: 0 on the ridges, 1 in the corners."""
    s = sum(gaussian_filter(height, size, mode='wrap')-height for size in sizes); return np.clip(.35+s/(s.std()*5), 0, 1)

def save(name, *channels, quality=90):
    a = np.stack([np.clip(c, 0, 1) for c in channels], -1); TEXTURES.mkdir(parents=True, exist_ok=True); path = TEXTURES/f'{name}.webp'; Image.fromarray(np.round(a*255).astype(np.uint8)).save(path, quality=quality, method=6); print(f'{name}: {path.stat().st_size/1e3:.0f} kB', flush=True)

def save_relief(name, height, metres, third, quality=90): x, y = relief(height, metres); save(name, x*.5+.5, y*.5+.5, third, quality=quality)

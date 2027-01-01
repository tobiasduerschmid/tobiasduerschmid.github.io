"""Measurements in the neutral face chart. Linear colour, distances in mm."""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

CLIP = Path(__file__).resolve().parents[3]
FACES = CLIP / "sketches/assets/clip5/faces"
EXPORT = CLIP / "film/metahuman/export/shared/skin"
SIZE = 4096
PER_MM = SIZE * .0048
# In the full chart, measured from the top left of the bitmap.
RECT = (640, 832, 3456, 3072)
WIDTH, HEIGHT = RECT[2]-RECT[0], RECT[3]-RECT[1]
GRID = 1024


def read(path, mode=None):
    with Image.open(path) as image:
        return np.array(image.convert(mode) if mode else image)


def save(path, pixels):
    with path.open("xb") as output:
        Image.fromarray(pixels).save(output, format="PNG", compress_level=3)


def fade(values, lo, hi):
    t = np.clip((values-lo)/(hi-lo), 0, 1)
    return t*t*(3.-2.*t)


def regions():
    """Use the exported region weights to separate oil, sheen and relief."""
    step = GRID * .0048

    def table(letter):
        file = EXPORT / f"Skin_Regions/Regular/T_region_face_{letter}_1.png"
        with Image.open(file) as image:
            return [np.asarray(c.resize((GRID, GRID), Image.Resampling.BOX),
                               np.float32)/255 for c in image.split()]

    def blur(plane, width):
        return gaussian_filter(np.clip(plane, 0, 1), width*step)

    b, c, d, e, f, g, h = map(table, "BCDEFGH")
    x = np.abs(np.arange(GRID, dtype="f4")[None, :] - (GRID-1)/2)/step
    orbital = blur((e[3]+g[0]+f[0])*(1.-f[1]), .84)
    bridge = (b[3]+b[2]) * (1.-fade(x, 9., 16.))
    nose = blur(.9*bridge + (c[0]+c[1]+c[2]), 1.25) * (1.-blur(c[3], .5))
    cheek = blur(h[2]+b[2]+b[3]+.5*g[2], 2.5) * (1.-nose)
    chin = blur(h[1]+.33*g[3]*(1.-fade(x, 14., 29.)), 2.45)
    # Preserve the separate optically wet vermilion, even at the margins.
    lip = blur(d[3]+e[0]+f[1]+f[2], 1.68)
    outside = 1.-fade(lip, .001, .12)
    return tuple(mask*outside for mask in (nose, cheek, chin, orbital))


def crop(chart):
    if chart.shape[:2] != (GRID, GRID):
        raise ValueError("Expected a 1024-square region chart")
    left, top, right, bottom = [n*GRID//SIZE for n in RECT]
    return cv2.resize(chart[top:bottom, left:right], (WIDTH, HEIGHT),
                      interpolation=cv2.INTER_LINEAR)


def smooth(array, width_mm):
    """Keep at least four samples per standard deviation on reduced levels."""
    sigma = PER_MM * width_mm
    d = 8 if sigma >= 32 else 4 if sigma >= 16 else 2 if sigma >= 8 else 1
    if d == 1:
        return cv2.GaussianBlur(array, (0, 0), sigma)
    small = cv2.resize(array, (WIDTH//d, HEIGHT//d), interpolation=cv2.INTER_AREA)
    blurred = cv2.GaussianBlur(small, (0, 0), sigma/d)
    return cv2.resize(blurred, (WIDTH, HEIGHT), interpolation=cv2.INTER_LINEAR)


def feather(start, stop):
    y, x = np.ogrid[:HEIGHT, :WIDTH]
    vertical = fade(np.minimum(y, HEIGHT-1-y).astype("f4"), start, stop)
    horizontal = fade(np.minimum(x, WIDTH-1-x).astype("f4"), start, stop)
    return vertical*horizontal


def noise_field(seed):
    """One deterministic stream per relief field, fixed to the rest surface."""
    rng = np.random.default_rng(seed)

    def noise(mm, aspect=1):
        size = round(HEIGHT/(PER_MM*mm)), round(WIDTH/(PER_MM*mm*aspect))
        values = rng.standard_normal(size, dtype="f4")
        return cv2.resize(values, (WIDTH, HEIGHT), interpolation=cv2.INTER_CUBIC)

    return noise

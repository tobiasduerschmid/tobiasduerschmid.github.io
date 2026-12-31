"""Carry blocked solid angle into alpha of the existing skin fine map.

Use a new output directory. The RGB channels retain their previous values.
Run with the same Python as vermilion.py and the offline Numba package.
"""
import argparse
from pathlib import Path
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

from visibility import obscurance

CLIP = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(CLIP / 'sketches/tools/sets/complexion/skin_map'))
from geometry import FACES, Head


def atlas(uv, triangles, values, size):
    """Interpolate only the small affected area on the continuous nose chart."""
    image = np.zeros((size, size), np.float32)
    for tri in triangles[values[triangles].max(axis=1) > .0001]:
        # The two vertex charts only differ on cut edges. At the back
        # of the vestibule the second one spans the continuous triangle.
        first, other = uv[tri, :2], uv[tri, 2:]
        chart = min((first, other), key=lambda a: np.ptp(a, axis=0).max())
        p = chart*[size, -size] + [-.5, size-.5]
        x, y = np.ceil(p.min(axis=0)).astype(int)
        right, bottom = np.floor(p.max(axis=0)).astype(int)+1
        if right <= x or bottom <= y:
            continue
        if min(x, y) < 0 or max(right, bottom) > size or max(right-x, bottom-y) > size/12:
            raise ValueError('Unexpected seam across the nose')
        a, b, c = p
        area = (b[1]-c[1])*(a[0]-c[0]) + (c[0]-b[0])*(a[1]-c[1])
        if abs(area) < 1.e-6:
            continue
        rows, cols = np.ogrid[y:bottom, x:right]
        u = ((b[1]-c[1])*(cols-c[0])+(c[0]-b[0])*(rows-c[1]))/area
        v = ((c[1]-a[1])*(cols-c[0])+(a[0]-c[0])*(rows-c[1]))/area
        w = 1.-u-v
        valid = np.minimum(np.minimum(u, v), w) > -1.e-7
        first, second, third = values[tri]
        image[y:bottom, x:right][valid] = (u*first + v*second + w*third)[valid]
    return image


def nasal_region(points):
    def fade(value, start, end):
        t = np.clip((value - start) / (end - start), 0, 1)
        return t*t*(3.-2.*t)

    x, y, z = (points - points[17088]).T
    return ((1.-fade(abs(x), 18., 24.))*fade(y, -16., -11.) *
            (1.-fade(y, 5., 13.))*fade(z, -26., -20.))


def bake(key, form, output):
    head = Head(key)
    offset = np.fromfile(form / (key+'-form.bin'), '<f4').reshape(-1, 3)
    points = (head.position.astype('<f4') + offset).astype(float)*1000
    weight = nasal_region(points)
    sites = np.flatnonzero((weight > .0001) & (np.arange(len(points)) < head.meta['teeth'][0]))
    blocked = obscurance(points, head.triangles, head.normals_of(points), sites)
    uv = np.fromfile(FACES / (key+'-skin.bin'), '<f4').reshape(-1, 4)
    name = key+'-skin-fine.png'
    with Image.open(FACES/name) as current:
        image = current.convert('RGB')
    if image.width != image.height:
        raise ValueError('Expected a square fine map')
    chart = atlas(uv, head.triangles, weight*blocked, image.width)
    blocked = gaussian_filter(chart, .236*.0048*image.width)
    if not np.isfinite(blocked).all() or not .25 < blocked.max() <= 1.:
        raise ValueError('No reliable opening on this fit')
    # Keep alpha well above zero during browser decoding. The viewer
    # recovers the blocked fraction from (1 - alpha) * 255 / 128.
    image.putalpha(Image.fromarray(np.uint8(np.clip(255.5-128.*blocked, 0, 255))))
    with (output/name).open('xb') as f:
        image.save(f, format='PNG', compress_level=3)
    print(output/name, len(sites), 'vertices, peak blocked fraction', float(blocked.max()))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('key')
    parser.add_argument('form', type=Path)
    parser.add_argument('output', type=Path)
    bake(**vars(parser.parse_args()))

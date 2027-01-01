#!/usr/bin/env python3
"""Measures how the skin map, drawn in the player, differs in broad colour from the old projection at the paintings' two cameras.

  cd tmp/stargazer-interludes/clip-5
  python3 sketches/tools/sets/complexion/skin_map/cuts.py <folder> --live          draws both (raw/<key>-<view>-new.jpg and -old.jpg)
  python3 sketches/tools/sets/complexion/skin_map/match.py <folder> [sophia ...] [--fresh]
  then bake again: bake.py multiplies the stored field into the map.

Why: the old projection's colour at the paintings' cameras is the accepted look of each person (warmth, the depth of lips and
sockets). Hair, eyes, light and shape are the same in both drawings, so wherever the two differ it is the skin's own colour that
differs. The difference (old over new, in stops per colour) is carried into the chart through each camera, only where the camera
faces the skin, and smoothed over SMOOTH_MM; it says nothing about pores or lines, which stay the map's own. Left out: places under
hair in the paintings (the old projection shows painted strands there), Mara's soot (a layer of its own), the scalp.
The field adds up over runs (film/crew-check/skin-match/<key>.npz); --fresh starts from nothing.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import Head, View, camera, rasterize, interpolate, SKIN_POINTS, CLIP

MATCH = CLIP/'film/crew-check/skin-match'
LOW = 512
MM = .0048
SMOOTH_MM = 3.
MOST = .45           # stops; more than this is not a difference of tone but something else in the picture
LUMA = np.array([.2126, .7152, .0722], np.float32)


def smoothstep(x, a, b):
    t = np.clip((x - a)/(b - a), 0, 1)
    return t*t*(3 - 2*t)


def light(path):
    picture = Image.open(path); w, h = picture.size
    picture = picture.crop((w//2 - h//2, 0, w//2 + h//2, h)).filter(ImageFilter.GaussianBlur(2))
    steps = np.asarray(picture, np.float32)/255
    return np.where(steps <= .04045, steps/12.92, ((steps + .055)/1.055)**2.4)


def read(picture, uv):
    rows, cols = picture.shape[:2]
    r = np.clip(((1 - uv[..., 1])*rows).astype(int), 0, rows - 1); c = np.clip((uv[..., 0]*cols).astype(int), 0, cols - 1)
    return picture[r, c]


def blur(x, sigma):
    """Gaussian blur of a float field along its first two axes (NumPy only)."""
    reach = int(3*sigma + 1)
    kernel = np.exp(-.5*(np.arange(-reach, reach + 1)/sigma)**2); kernel /= kernel.sum()
    for axis in (0, 1):
        padded = np.pad(x, [(reach, reach) if a == axis else (0, 0) for a in range(x.ndim)], mode='edge')
        x = sum(k*np.take(padded, np.arange(i, i + x.shape[axis]), axis) for i, k in enumerate(kernel))
    return x.astype(np.float32)


def match(key, folder, fresh):
    head = Head(key)
    grid = rasterize(head.chart, LOW, last=~head.pockets())
    points = slice(0, SKIN_POINTS)
    stored_masks = np.load(MATCH/f'{key}-masks.npz')
    masks = {name: np.asarray(Image.fromarray(stored_masks[name].astype(np.float32)).resize((LOW, LOW), Image.BILINEAR)) for name in stored_masks.files}
    # Brows are left out as well: how much of the painted brow stays under the fibres is the hair builder's number (BROW_PAINT).
    usable = (1 - masks['clutter'])*(1 - masks['marks'])*(1 - masks['scalp'])*(1 - masks['brows'])*masks['have']
    total = np.zeros((LOW, LOW), np.float32); summed = np.zeros((LOW, LOW, 3), np.float32)
    for view, (uv, trust) in {'front': (head.front_uv, head.features[:, 0]), 'turn': (head.turning[:, :2], head.turning[:, 2])}.items():
        old, new = folder/f'raw/{key}-{view}-old.jpg', folder/f'raw/{key}-{view}-new.jpg'
        if not (old.exists() and new.exists()): continue
        P, _ = camera(head.position[points], uv[points], trust[points])
        sight = View(P, head.position[points], head.triangles)
        facing = (sight.behind(head.position[points]) < .0015)*smoothstep(sight.cosine(head.position[points], head.normal[points]), .45, .8)
        fields = interpolate(*grid, head.triangles, np.c_[uv[points], facing])
        where, weight = fields[..., :2], fields[..., 2]*usable
        stops = np.log2((read(light(old), where) + .004)/(read(light(new), where) + .004))
        weight = weight*(np.abs(stops@LUMA) < 1.2)
        summed += stops*weight[..., None]; total += weight
    sigma = SMOOTH_MM*MM*LOW
    field = blur(summed, sigma)/np.maximum(blur(total, sigma), 1e-4)[..., None]
    field *= smoothstep(blur(total, sigma), .15, .6)[..., None]
    stored = MATCH/f'{key}.npz'
    before = np.load(stored)['stops'] if stored.exists() and not fresh else 0
    field = np.clip(before + field, -MOST, MOST).astype(np.float32)
    np.savez_compressed(stored, stops=field)
    print(key, 'difference still measured: mean', float(np.abs(field - before).mean().round(3)), '| stored field: mean', float(np.abs(field).mean().round(3)), 'most', float(np.abs(field).max().round(2)), flush=True)
    picture = np.clip(.5 + field/(2*MOST), 0, 1)
    Image.fromarray((picture*255).astype(np.uint8)).save(MATCH/f'{key}-field.png')


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    for who in args[1:] or ['sophia', 'mara', 'malik', 'captain']: match(who, Path(args[0]).resolve(), '--fresh' in sys.argv)

"""Register a small-scale colour signal in a character's neutral surface.

Use the front sitting once during the bake. Retain narrow-band chromatic
variation and compact melanin marks on visible skin. No portrait lighting,
lashes, broad value or projection data are needed at playback.
"""
import json
from pathlib import Path
import sys

import cv2
import numpy as np
from PIL import Image

from face_chart import (CLIP, RECT, SIZE, WIDTH, HEIGHT,
                        crop, fade, feather, noise_field, regions, save, smooth)
from dermal_weave import folds, on_surface

BENCH = CLIP / "film/crew-check/bench"
sys.path.insert(0, str(BENCH))
from head import Model
sys.path.insert(0, str(CLIP / "sketches/tools/sets/complexion/skin_map"))
from geometry import Head, rasterize, interpolate

SEEDS = {"sophia": 3711, "captain": 5027, "mara": 337, "malik": 5101}


def registered_patch(key, sitting):
    head = Head(key)
    model = Model(key, sitting)
    x, y = RECT[:2]
    chart = (head.chart*SIZE - [x, SIZE-y-WIDTH])/WIDTH
    inside = ((chart.max(axis=1) >= [0., 1.-HEIGHT/WIDTH]) & (chart.min(axis=1) < 1.)).all(axis=1)
    ids, bary = rasterize(chart[inside], WIDTH, ~head.pockets()[inside])
    normal = head.normals_of(model.points)[:, 2]
    payload = np.c_[model.places*.001, normal].astype('f4')
    at = np.empty((HEIGHT, WIDTH, 3), np.float32)
    for r in range(0, HEIGHT, 128):
        rows = slice(r, min(HEIGHT, r+128))
        at[rows] = interpolate(ids[rows], bary[rows], head.triangles[inside], payload)
    return np.ascontiguousarray(at[..., :2]), fade(at[..., 2], .53, .84), model.per_mm


def portrait_signal(rgb, scale):
    """Subtract the local colour. Reject contours, specular peaks and hairs."""
    def blur(a, mm):
        return cv2.GaussianBlur(a, (0, 0), mm*scale)

    value = np.log(np.maximum(.04, (.055+rgb)/1.055))*2.4
    red, green, blue = cv2.split(value)
    light = .22*red+.62*green+.16*blue
    coarse = blur(light, 1.75)
    ridge = light - coarse
    slope = blur(abs(ridge), .84)
    edge = blur(abs(coarse-blur(coarse, 2.9)), .94)
    clear = (1.-fade(slope, .091, .22))*(1.-fade(edge, .09, .25))
    dark = fade(-ridge, .12, .35)
    _, label, stats, _ = cv2.connectedComponentsWithStats(np.uint8(dark > .08), 8)
    short = (np.max(stats[:, 2:4], axis=1) < 1.65*scale) & (stats[:, 4] < 1.37*scale**2)
    short[0] = False
    # A strand can cast a small shadow. Only a compact, warmer point
    # is evidence of pigment, and only at the centre of such a point.
    warmth = red-green
    blush = warmth - blur(warmth, 2.2)
    brown = red-blue
    spots = short[label] * dark * fade(blush+.54*(brown-blur(brown, 1.6)), -.035, .115)
    spots = blur(spots*np.clip(-ridge, 0., .44), .094)
    strand = blur((dark*(~short[label])).astype('f4'), .46)
    protect = (1.-fade(strand, .014, .165)) * (1.-fade(abs(ridge), .27, .6))
    # The soft reflected light is pale relative to the surrounding
    # tissue. Exclude it to prevent a stationary glint.
    exclusion = fade(ridge-blush, .116, .295)
    gentle = blur(blush, .18) - .33*(blur(brown, .21)-blur(brown, 2.7))
    mottled = .11*np.tanh(gentle/.11)*protect*(1.-exclusion)
    return np.dstack((spots, mottled, clear)).astype('f4')


def pigment(key, support):
    sit = json.loads((BENCH/'sittings.json').read_text())[key]['sittings']['front']
    with Image.open(CLIP/sit['painting']) as image:
        rgb = np.array(image.crop(sit['rect']).convert('RGB'), dtype='f4')/255.
    at, visible, per_mm = registered_patch(key, sit)
    raw = portrait_signal(rgb, per_mm*len(rgb)/1000.)
    registered = cv2.remap(raw, at*len(rgb)-.5, None, cv2.INTER_LINEAR)
    spots, blush, confidence = cv2.split(registered)
    confidence = smooth(visible*confidence*support, .31)*support
    return spots*confidence, blush*confidence


def tint_field(spots, blush, support, seed):
    noise = noise_field(seed)
    # The coarser capillary colour is independent of the fine relief.
    stain = .019*noise(2.41, 1.32) + .010*noise(.77) + .008*noise(.41, .67)
    stain = smooth(stain, .115)-smooth(stain, 4.58)
    signal = 1.67*blush+stain*support
    return .102*np.tanh(signal/.102) - 1.38*spots


def assemble(key, initial, target):
    cv2.setNumThreads(1)
    nose, cheek, chin, orbit = map(crop, regions())
    edge = feather(8, 66)
    support = edge*np.clip(.68*nose+cheek+.37*chin+.25*orbit, 0., 1.)
    visible = edge*np.clip(.38*nose+cheek+.29*chin+.075*orbit, 0., 1.)
    seed = SEEDS[key]
    spots, blush = pigment(key, visible)
    ink = tint_field(spots, blush, support, seed)
    height = folds(seed+248, support*(.86+.44*cheek))
    with Image.open(initial) as image:
        field = np.array(image, dtype=np.uint8)
    if field.shape != (2*HEIGHT, WIDTH, 4):
        raise ValueError("Expected a pigment page and a relief page in the face chart")
    if np.any(field[:HEIGHT, :, 3] != 255):
        raise ValueError("Use the source atlas, not a previous bake")
    field[:HEIGHT, :, 3] = np.uint8(np.clip(np.rint(220.+295.*ink), 128., 255.))
    field[HEIGHT:] = on_surface(field[HEIGHT:], height)
    save(target, field)
    print(key, target.name, "spot count", np.sum(spots > .10),
          "tint deviation", np.std(ink[support > .75]), "fold depth", height.min())


if __name__ == "__main__":
    from argparse import ArgumentParser
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("key", choices=SEEDS)
    parser.add_argument("initial", type=Path)
    parser.add_argument("target", type=Path)
    assemble(**vars(parser.parse_args()))

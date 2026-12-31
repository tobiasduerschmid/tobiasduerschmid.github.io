"""Sophia's vermilion pigment in the 4096 chart, without a second border.

A small high-resolution skin tile lives on the mesh. Its alpha says where
the *red* ends. Colour, surface roughness and lip contact are independent.
Rebake with the local fitted head and the pigment source from sophia_bake.
"""
import argparse
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.interpolate import PchipInterpolator

CHECK = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(CHECK / 'bench'))
from head import Model
sys.path.insert(0, str(CHECK.parents[1] / 'sketches/tools/sets/complexion/skin_map'))
from geometry import Head, FACES, rasterize, interpolate

SIZE = 4096
X, Y, W, H = 1536, 2112, 1024, 512
MM = SIZE * .0048


def smooth(a, b, value):
    x = np.clip((value - a) / (b - a), 0., 1.)
    return x * x * (3 - 2*x)


def blurred(a, width):
    return nd.gaussian_filter(a, (width, width, 0))


def sample_chart(source):
    with Image.open(source) as im:
        if im.size != (SIZE, SIZE):
            raise ValueError('The colour source must be the full bake')
        return np.array(im.crop((X, Y, X + W, Y + H)), dtype=np.float32) / 255


def mapped(head, data):
    # Limit the raster to the lip chart. Keep texel centres aligned with
    # the full-resolution relief, including the orientation of the v axis.
    chart = (head.chart * SIZE - [X, SIZE - Y - W]) / W
    use = ((chart.max(axis=1) > [0., 1. - H/W]) & (chart.min(axis=1) < 1.)).all(axis=1)
    owner, weight = rasterize(chart[use], W)
    values = interpolate(owner[:H], weight[:H], head.triangles[use], data)
    # The deep lips run into separate UV islands. Pad each side with its
    # own nearest sample through the eight-texel cut at the back of the mouth.
    empty = owner[:H] < 0
    distance, nearest = nd.distance_transform_edt(empty, return_indices=True)
    if distance.max() > 4:
        raise ValueError('Unexpected cut in the lip chart')
    values[empty] = values[tuple(nearest[:, empty])]
    return values


def lip_field(head, form):
    front = json.loads((CHECK / 'bench/sittings.json').read_text())['sophia']['sittings']['front']
    marks = json.loads((CHECK / 'bench/marks/sophia.json').read_text())['front']['curves']
    model = Model('sophia', front, form)
    red = np.fromfile(form / 'sophia-form-lips.bin', '<f4')
    points = np.c_[model.places, red, -head.features[:, 3]]
    x, y, coverage, inner = np.moveaxis(mapped(head, points), -1, 0)
    # The mesh carries both outer borders, except for the central 10 mm
    # between the peaks. Lift the traced Cupid's bow into the chart there.
    edge = np.array(marks['lip_up'])
    upper = PchipInterpolator(*edge.T, extrapolate=False)
    bow = (y - np.nan_to_num(upper(x), nan=1000.)) / model.per_mm
    support = smooth(1., 3., bow + 5.) * smooth(25., 14., np.abs(x - 538.))
    support *= smooth(.572, .556, (Y + np.arange(H)[:, None]) / SIZE)
    # The inside of the mouth is never a source of surrounding skin.
    outer = nd.binary_fill_holes((coverage > .5) | (inner > .45))
    signed = nd.distance_transform_edt(outer) - nd.distance_transform_edt(~outer)
    signed = nd.gaussian_filter(signed, .17 * MM) / MM
    signed += (bow - signed) * support
    return signed, np.maximum(inner, 0.)


def texture(head, form, source):
    distance, inside = lip_field(head, form)
    raw = sample_chart(source)
    log = np.log(.001 + np.where(raw < .04045, raw/12.92, ((raw+.055)/1.055)**2.4))
    # Reconstruct both sides from unpolluted material. A single soft
    # transition avoids the grey ring left by two different scan borders.
    def side(field, radius):
        weight = field[..., None].astype('f4')
        value = blurred(log * weight, MM * radius)
        return value / np.maximum(blurred(weight, MM * radius), 1.e-6)

    lip = side(smooth(.68, 1.35, distance), .98)
    skin = side(smooth(-1.35, -2.65, distance), 1.35)
    detail = log - blurred(log, .31 * MM)
    fine = log - blurred(log, .095 * MM)
    # Avoid interpreting the old pigment transition as a crease.
    detail = fine + (detail - fine) * smooth(.28, 1.42, np.abs(distance))[..., None]
    # Optical density correction inferred from the front, turn and side
    # ratios. The inside of the lips receives blood too, but no baked shade.
    lower = smooth(.583, .592, (Y + np.arange(H)[:, None]) / SIZE)
    density = np.log([1.08, .74, .56]) * (1. - lower[..., None]) + np.log([1.20, .79, .58]) * lower[..., None]
    lip += density
    lip += (log - blurred(log, 1.15 * MM)) * .4 * smooth(.8, 1.5, distance)[..., None]
    red = smooth(-.86, .74, distance)[..., None]
    albedo = np.exp(skin * (1. - red) + lip * red + detail) - .001
    # Farther skin and the deep mouth retain their own pigment.
    use = smooth(-4., -2.4, distance) * (1. - smooth(.64, .93, inside))
    colour = np.where(albedo < .0031308, albedo * 12.92, 1.055 * np.maximum(albedo, 0.)**(1/2.4) - .055)
    colour = raw + (colour - raw) * use[..., None]
    # Keep alpha positive, even at the edge, through browser PNG decoding.
    return np.concatenate((colour, .5 + .5 * red), axis=2)


def bake(form, source, output):
    rgba = texture(Head('sophia'), form, FACES / ('skin-' + source) / 'sophia-skin.jpg')
    if not np.isfinite(rgba).all():
        raise ValueError('Nonfinite pigment')
    if not output.is_dir():
        raise FileNotFoundError(output)
    target = output / 'sophia-vermilion.png'
    Image.fromarray(np.uint8(np.clip(rgba * 255 + .5, 0., 255.))).save(target)
    print(target, target.stat().st_size, 'bytes')


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('form', type=Path)
    args.add_argument('source')
    args.add_argument('output', type=Path)
    bake(**vars(args.parse_args()))

"""Fit how much of the lantern and of the sky the painter gave each part of
young Sophia's clothes, and how far the cloth there differs in colour.

Improves the tables of js/voidbound/hill-cloth-light.mjs. Needs numpy, Pillow,
node and the three pictures that render-light.mjs takes. From the repository
root, after folds, colours or lamps of her clothes have changed:
  node scripts/voidbound-girl/render-light.mjs <folder> <painted> <drawn>
  python3 scripts/voidbound-girl/fit-light.py <folder> [--even]

The film is lit by calculation. This only finds, for every eight pixels of the
painting, how strong each light has to be for the picture to be as bright and
as warm there as the painted one. A run multiplies what it finds onto the
tables, so a second one with new pictures comes closer. It prints how much is
missing: 1 means nothing. With --even it starts from even light.
"""
import re
import sys

import numpy as np
from PIL import Image

from painting import HEIGHT, LETTERS, MODULES, WIDTH, blur, letter, outline, polygon, smooth, write_tables

# The part of the painting in the pictures, as in render-light.mjs.
LEFT, TOP, ACROSS = 905, 290, 215
EVERY = 8.
GRID = .5       # the light is weighed on a grid this fine
BRIGHTEST = 6.  # the largest share a table holds
MODULE = 'hill-cloth-light.mjs'
# Garment: its outline, its part of the painting, and to which side the leg
# stands further out than painted.
GARMENTS = {
    'coat': (('hill-coat-shape.mjs', 'coatOutline'), (918, 302, 188, 262), 0),
    'leftLeg': (('hill-legs-shape.mjs', 'leftLegOutline'), (932, 540, 92, 316), -1),
    'rightLeg': (('hill-legs-shape.mjs', 'rightLegOutline'), (1004, 540, 74, 318), 1),
}
# Where the painted ponytail and its shade cover the coat.
PONYTAIL = [(1040, 296), (1044, 322), (1044, 336), (1048, 347), (1054, 355), (1061, 356), (1064, 363), (1068, 368),
            (1075, 371), (1080, 376), (1083, 381), (1092, 384), (1130, 410), (1130, 290)]
# Green says most about brightness.
WEIGHT = np.array([1., 1.2, 1.])


def look(picture, x, y):
    scale = picture.shape[1]/ACROSS
    u = np.clip((x-LEFT)*scale-.5, 0, picture.shape[1]-1.01)
    v = np.clip((y-TOP)*scale-.5, 0, picture.shape[0]-1.01)
    i, j = v.astype(int), u.astype(int)
    f, g = (v-i)[..., None], (u-j)[..., None]
    return (picture[i, j]*(1-g)+picture[i, j+1]*g)*(1-f)+(picture[i+1, j]*(1-g)+picture[i+1, j+1]*g)*f


def shares(painted, lamp, sky):
    """The shares of both lights that add up to the painted colour. Where both could do, close to 1."""
    lights = np.stack([lamp*WEIGHT, sky*WEIGHT], 1)
    pull = np.array([.02*(lamp.sum()+6), .02*(sky.sum()+6)])
    found = np.linalg.lstsq(np.vstack([lights, np.diag(pull)]), np.concatenate([painted*WEIGHT, pull]), rcond=None)[0]
    for one, least in ((0, .02), (1, .05)):
        if found[one] < least:
            other = 1-one
            rest = (lights[:, other]@(painted*WEIGHT-least*lights[:, one]))/max(1e-6, lights[:, other]@lights[:, other])
            found = np.array([least, rest] if one == 0 else [rest, least])
    return np.clip(found, .02, 4)


def fit(name, pictures):
    """For every place of the table: what is missing of lamp, sky, red, green and blue, as factors."""
    shape, (left, top, width, height), side = GARMENTS[name]
    margin = int(3*EVERY)
    xs, ys = np.meshgrid(np.arange(left-margin, left+width+margin, GRID), np.arange(top-margin, top+height+margin, GRID))
    inside = outline(*shape)[np.clip(ys.astype(int), 0, HEIGHT-1), np.clip(xs.astype(int), 0, WIDTH-1)]
    # Keep off the edge, where the night shines in.
    inside = np.clip((blur(inside, np.ones_like(inside), 1/GRID)-.62)/.3, 0, 1)
    if name == 'coat':
        inside = inside*(1-polygon(PONYTAIL, (xs[0, 0], ys[0, 0]), xs.shape, 2, scale=1/GRID))
    else:
        inside = inside*smooth(556, 562, ys)    # below the hem of the coat
    seen = [look(picture, xs+side*16*smooth(604, 813, ys), ys) for picture in pictures]
    cols, rows = int(np.ceil(width/EVERY))+3, int(np.ceil(height/EVERY))+3
    missing = np.zeros((rows, cols, 5))
    for j in range(rows):
        for i in range(cols):
            x, y = left+(i-1)*EVERY, top+(j-1)*EVERY
            for wide in (.75*EVERY, 1.2*EVERY, 2.25*EVERY, 4.5*EVERY):
                near = (np.abs(xs-x) < 3*wide) & (np.abs(ys-y) < 3*wide)
                weight = np.exp(-((xs[near]-x)**2+(ys[near]-y)**2)/(2*wide*wide))*inside[near]
                if weight.sum()*GRID*GRID > 5:
                    break
            weight = weight/max(1e-9, weight.sum())
            painted, lamp, sky = [(picture[near]*weight[:, None]).sum(0) for picture in seen]
            found = shares(painted, lamp, sky)
            tint = np.clip(painted/np.maximum(found[0]*lamp+found[1]*sky, .5), .4, 2.4)
            missing[j, i] = [*found, *tint]
    return missing


def neighbours(values):
    """What the smooth surface through coefficients VALUES has at its places."""
    wide = np.pad(values, ((1, 1), (1, 1), (0, 0)), 'edge')
    down = (wide[:-2]+4*wide[1:-1]+wide[2:])/6
    return (down[:, :-2]+4*down[:, 1:-1]+down[:, 2:])/6


def through(values):
    """Coefficients of a smooth surface close to VALUES, a little softened so that nothing rings."""
    found = values.copy()
    for _ in range(3):
        found = found+.7*(values-neighbours(found))
    return found


# A table holds coefficients from 0 to 1: roots of the shares, so that dark
# places get finer steps, and the tints from .4 to 2.
def coded(shares_and_tint):
    return np.concatenate([np.sqrt(np.clip(shares_and_tint[..., :2], 0, BRIGHTEST)/BRIGHTEST), (shares_and_tint[..., 2:]-.4)/1.6], 2)


def decoded(values):
    return np.concatenate([BRIGHTEST*np.maximum(values[..., :2], 0)**2, .4+1.6*values[..., 2:]], 2)


def present(name):
    """The coefficients that are in the module."""
    with open(MODULES+MODULE) as file:
        table = re.search(rf'^  {name}:{{.*?rows:\[\n(.*?)\n  \]', file.read(), re.M | re.S)[1]
    steps = np.array([[LETTERS.index(c) for c in row] for row in re.findall(r"'([^']+)'", table)], float)
    return steps.reshape(len(steps), -1, 5)/63


def improved(coefficients, missing):
    """Only what changes goes through the softening, so that a run with nothing missing changes nothing."""
    now = neighbours(coefficients)
    return coefficients+through(coded(decoded(now)*missing)-now)


def write(tables):
    done = {}
    for name, coefficients in tables.items():
        left, top = GARMENTS[name][1][:2]
        rows = [''.join(letter(round(63*v)) for place in row for v in place) for row in coefficients]
        done[name] = ((left-EVERY, top-EVERY), EVERY, rows)
    write_tables(MODULE, 'clothLight', done)


if __name__ == '__main__':
    folder = sys.argv[1]
    pictures = [np.asarray(Image.open(f'{folder}/{name}.png').convert('RGB')).astype(float) for name in ('painted', 'lamp', 'sky')]
    tables = {}
    for name in GARMENTS:
        missing = fit(name, pictures)
        spread = lambda values: ' '.join(f'{v:.2f}' for v in np.percentile(values, [10, 50, 90]))
        print(f'{name}: lamp {spread(missing[..., 0])}, sky {spread(missing[..., 1])}, colour {spread(missing[..., 2:])}')
        tables[name] = through(coded(missing)) if '--even' in sys.argv else improved(present(name), missing)
    write(tables)

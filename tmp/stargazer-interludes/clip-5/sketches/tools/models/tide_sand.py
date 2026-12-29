"""The sand of js/tide-sand.mjs, grain by grain, without a seam: assets/textures/tide-*.webp.

tide-grains-form, tide-grains-tone   GRAINS metres wide: every grain of the bed. form: slope in red and green, blue how much it shines
tide-coarse-form, tide-coarse-tone   COARSE metres wide: loose dark grains and bits of shell. form: slope, blue 0 where nothing lies and
                                     otherwise a number of its own for each piece, by which js decides which pieces lie where

    tools/models/blend.sh light tools/models/tide_sand.py [grains coarse]"""
import sys
from pathlib import Path

import numpy as np
from numba import njit
from PIL import Image

TEXTURES = Path(__file__).resolve().parents[2]/'assets/textures'
# How many points wide, and how many metres.
(N, GRAINS), (M, COARSE) = (1024, .16), (1536, .9)
FACES = 7


@njit(fastmath=True)
def heap(height, owner, x, y, z, size, long, turn, faces):
    """Lays grain after grain on the square. A grain is a rounded lump with a few flat broken faces; the highest one is seen."""
    n = height.shape[0]
    for i in range(len(x)):
        reach = int(np.ceil(size[i]*long[i])) + 1; c, s = np.cos(turn[i]), np.sin(turn[i])
        x0, y0 = int(x[i]), int(y[i])
        for b in range(-reach, reach + 1):
            for a in range(-reach, reach + 1):
                p, q = a + x0 - x[i], b + y0 - y[i]
                u, v = (c*p + s*q)/(size[i]*long[i]), (-s*p + c*q)/size[i]
                r = u*u + v*v
                if r >= 1.3: continue
                top = 1.15 - .95*r
                for f in range(faces.shape[1]):
                    face = faces[i, f, 3] - faces[i, f, 0]*u - faces[i, f, 1]*v
                    # Worn by the water, so the edges between the faces are round.
                    k = .14; h = min(1., max(0., .5 + .5*(face - top)/k)); top = face*(1 - h) + top*h - k*h*(1 - h)
                if top <= 0: continue
                there = z[i] + top*size[i]*.8
                if there > height[(y0 + b) % n, (x0 + a) % n]:
                    height[(y0 + b) % n, (x0 + a) % n] = there; owner[(y0 + b) % n, (x0 + a) % n] = i


def lumps(random, count):
    tilt = random.uniform(0, 2*np.pi, (count, FACES)); steep = random.uniform(.1, 1.5, (count, FACES))
    return np.stack([np.cos(tilt)*steep, np.sin(tilt)*steep, np.zeros_like(tilt), random.uniform(.55, 1.25, (count, FACES)) + .25*steep], -1)


def slopes(height, most):
    gx, gy = (np.roll(height, -1, 1) - np.roll(height, 1, 1))/2, (np.roll(height, -1, 0) - np.roll(height, 1, 0))/2
    return [np.clip(.5 + .5*g/most, 0, 1) for g in (gx, gy)]


def save(name, layers, quality=78):
    image = Image.fromarray(np.clip(np.stack(layers, -1)*255 + .5, 0, 255).astype(np.uint8))
    path = TEXTURES/f'tide-{name}.webp'; image.save(path, quality=quality, method=6); print(path.name, round(path.stat().st_size/1e6, 2), 'MB')


def srgb(colour): return np.where(colour <= .0031308, 12.92*colour, 1.055*np.maximum(colour, 0)**(1/2.4) - .055)


# Colours of single grains, linear, and how many of a hundred have them.
KINDS = [((.52, .43, .30), 44), ((.60, .53, .41), 22), ((.40, .27, .145), 17), ((.27, .15, .08), 6), ((.68, .64, .55), 6), ((.055, .05, .045), 3.4), ((.30, .33, .27), 1.6)]


def painted(random, count, kinds):
    share = np.array([k[1] for k in kinds], float); which = random.choice(len(kinds), count, p=share/share.sum())
    return np.array([k[0] for k in kinds])[which]*random.lognormal(0, .17, count)[:, None], which


def grains():
    random = np.random.default_rng(11); per = N/GRAINS
    count = 82500; size = np.clip(random.lognormal(np.log(.34e-3), .28, count), .18e-3, .9e-3)*per
    x, y = random.uniform(0, N, (2, count)); z = random.uniform(0, 2.2e-3*per, count)
    order = np.argsort(z); x, y, z, size = x[order], y[order], z[order], size[order]
    height, owner = np.full((N, N), -1e3), np.zeros((N, N), np.int64)
    heap(height, owner, x, y, z, size, random.uniform(1, 1.5, count), random.uniform(0, np.pi, count), lumps(random, count))
    colour, kind = painted(random, count, KINDS)
    # What lies deeper between the others gets less light.
    low = np.stack([np.roll(height, (a, b), (0, 1)) for a in (-5, 0, 5) for b in (-5, 0, 5)]).mean(0)
    open_ = np.clip(.86 + .045*(height - low), .42, 1.12)
    tone = colour[owner]*open_[..., None]
    shine = np.isin(kind, (1, 4))*random.random(count)
    save('grains-form', slopes(height, 2.2) + [np.clip(shine, 0, 1)[owner]])
    save('grains-tone', [srgb(tone[..., i]) for i in range(3)])


def coarse():
    random = np.random.default_rng(12); per = M/COARSE
    # First the grains, then the shards, which lie flat and are long.
    round_, shards = 26000, 2600; count = round_ + shards
    size = np.concatenate([np.clip(random.lognormal(np.log(.85e-3), .30, round_), .5e-3, 2.2e-3), np.clip(random.lognormal(np.log(1.7e-3), .42, shards), .8e-3, 5e-3)])*per
    x, y = random.uniform(0, M, (2, count)); z = random.uniform(0, .4, count); z[round_:] -= .25*size[round_:]
    order = random.permutation(count); x, y, z, size = x[order], y[order], z[order], size[order]
    long = np.where(order < round_, random.uniform(1, 1.35, count), random.uniform(1.2, 2.6, count))
    height, owner = np.zeros((M, M)), np.full((M, M), -1, np.int64)
    heap(height, owner, x, y, z, size, long, random.uniform(0, np.pi, count), lumps(random, count))
    dark, _ = painted(random, count, [((.10, .075, .05), 35), ((.19, .11, .06), 27), ((.30, .20, .11), 17), ((.045, .045, .04), 16), ((.20, .21, .16), 5)])
    shell, _ = painted(random, count, [((.66, .60, .49), 55), ((.55, .40, .28), 25), ((.34, .27, .24), 12), ((.72, .71, .66), 8)])
    colour = np.where((order < round_)[:, None], dark, shell); lies = owner >= 0
    tone = np.where(lies[..., None], colour[owner], (.2, .14, .09)); own = np.where(lies, .12 + .88*random.random(count)[owner], 0)
    save('coarse-form', slopes(height, 2.2) + [own])
    save('coarse-tone', [srgb(tone[..., i]) for i in range(3)])


for name in sys.argv[1:] or ('grains', 'coarse'): globals()[name]()

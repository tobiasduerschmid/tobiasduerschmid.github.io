"""Basalt and calcareous sand. All coordinates wrap on a square torus.

One tile represents a few metres of ground. Centimetre-scale contraction
joints have a dark floor, a paler chipped lip and an occasional mineral
deposit. Smaller vesicles are denser within bands of cooled lava. The
nearby bed collects shell fragments in the lee of the ripple crests.
"""
from math import tau

import numpy as np


def edge(a, b, x):
    t = np.clip((x-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def joints(rng, columns, rows):
    """Signed-distance proxies for seams between unequal polygonal facets."""
    points = rng.uniform(.07, .93, (rows, columns, 2)).astype(np.float32)

    def sample(u, v):
        x, y = u*columns, v*rows
        i, j = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32)
        f, g = x-i.astype(np.float32), y-j.astype(np.float32)
        near, second = np.float32(9), np.float32(9)
        for r in (-1, 0, 1):
            for c in (-1, 0, 1):
                seed = points[(j+r) % rows, (i+c) % columns]
                distance = (f-c-seed[..., 0])**2+(g-r-seed[..., 1])**2
                second = np.minimum(second, np.maximum(near, distance))
                near = np.minimum(near, distance)
        return np.sqrt(second)-np.sqrt(near)
    return sample


def basalt(rng, field):
    distort, swirl = field(rng, 7, 8), field(rng, 9, 10)
    beds, flakes = field(rng, 13, 61), field(rng, 27, 149)
    stone, chips = field(rng, 25, 21), field(rng, 96, 93)
    grit, dust = field(rng, 331, 290), field(rng, 1039, 932)
    cleave, smaller = joints(rng, 7, 5), joints(rng, 21, 16)
    vesicles, crystals = field(rng, 182, 196), field(rng, 615, 654)

    def sample(u, v):
        macro, warp = distort(u, v), swirl(u, v)
        grain, fine = grit(u, v), dust(u, v)
        mass, scale = stone(u, v), chips(u, v)
        tooth = .00084*grain+.00032*fine
        a = u+.024*warp+.0037*mass+.0013*scale+tooth
        b = v+.016*macro-.0027*mass+.0017*scale-tooth
        plate = beds(a, b)
        flake = flakes(a, b)
        breakage, fracture = cleave(a, b), smaller(b, a)
        # A joint opens and closes unevenly, then flakes off to one side.
        width = .044+.028*scale+.019*plate
        fissure = 1-edge(.003, width, breakage)
        lip = edge(.006, .061, breakage)*(1-edge(.07, .18, breakage))
        weather = (1-edge(.015, .085, fracture))*edge(-.21, .45, warp-.36*mass)
        pore = edge(.40, .83, vesicles(a, b)+grain*.24+plate*.22)
        quartz = edge(.52, .86, crystals(u, v)+scale*.21)
        iron = edge(-.16, .5, .71*plate+.4*mass+.39*scale)
        height = (.56+.090*mass+.092*plate+.052*flake+.068*scale+.036*grain+.016*fine
                  - .40*fissure+.076*lip-.18*weather-.185*pore+.046*quartz)
        value = (.42+.10*warp+.14*scale+.13*flake+.077*grain+.06*fine+.21*iron
                 - .47*fissure-.23*weather-.24*pore+.21*lip+.42*quartz)
        return height, value
    return sample


def sand(rng, field):
    drift, current = field(rng, 4, 5), field(rng, 7, 3)
    fan, crest = field(rng, 21, 28), field(rng, 32, 24)
    coarse, silt = field(rng, 161, 168), field(rng, 970, 1083)
    fragments, spalls = field(rng, 224, 378), field(rng, 440, 281)

    def sample(u, v):
        river, curve = drift(u, v), current(u, v)
        banks, lee = fan(u, v), crest(u, v)
        # Two crossing, asymmetric wave trains. Keep ripple direction coherent
        # while individual ridges merge, flatten and split down-current.
        phase = tau*(v*12+u*2+.61*river+.32*curve+.069*lee+.032*banks)
        wave = np.sin(phase)+.28*np.sin(2*phase+.74)
        shear = np.sin(tau*(v*9-u*3+.35*curve+.075*banks))
        dune = .73*wave+.27*shear
        flakes = edge(.46, .85, fragments(u, v)+.16*banks-.09*dune)
        dark = edge(.49, .79, spalls(u, v)-.18*banks+.12*lee)
        grit, fine = coarse(u, v), silt(u, v)
        height = .49+.176*dune+.038*lee+.031*banks+.064*grit+.082*fine+.17*flakes+.117*dark
        pigment = .45+.14*dune+.061*banks+.13*grit+.18*fine+.47*flakes-.27*dark
        return height, pigment
    return sample


def generate(folder, side, field, tile):
    for name, seed, make in [('basalt-fracture', 4712, basalt), ('shell-sand', 1424, sand)]:
        print(f'Building {side} × {side} {name}', flush=True)
        tile(side, make(np.random.default_rng(seed), field)).tofile(folder / (name+'.rgba'))

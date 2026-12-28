"""Build the linear, tileable material maps used only in the recording studio.

Run in Blender's Python so the asset build needs no additional packages.
Each material supplies a height and an optical property. The common tile
sampler packs the corresponding tangent slopes, property and height into
RGBA, all in linear space. Scale and interpretation are set per material.
"""
import argparse
from math import tau
from pathlib import Path
import sys

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import marine_textures as marine
import organic_textures as organic


def field(rng, across, along):
    """Periodic noise. Long, narrow cells follow a tool's direction of travel."""
    grain = rng.uniform(-1, 1, (along, across)).astype(np.float32)
    def bracket(q, cells):
        x = q*cells
        i = np.floor(x).astype(np.int32)
        t = x-i.astype(np.float32)
        return i % cells, (i+1) % cells, t*t*(3-2*t)

    def sample(u, v):
        x, xx, s = bracket(u, across)
        y, yy, t = bracket(v, along)
        a = grain[y, x]*(1-s)+grain[y, xx]*s
        b = grain[yy, x]*(1-s)+grain[yy, xx]*s
        return a*(1-t)+b*t
    return sample


def tracks(rng, side, count, span, width, curl):
    """Fine abrasions cut into the finish, tapering out at both ends.

    Scatter short arcs on a torus. Sample the centre line at subtexel
    intervals and roll the tool off the high side as the contact ends.
    """
    marks = np.zeros((side, side), np.float32)
    for _ in range(count):
        u, v = rng.random(2)*side
        heading = rng.random()*tau
        length = rng.uniform(.09, 1.)**2*side*span
        radius = max(.43, rng.uniform(.20, 1.)*width*side/4096)
        teeth = np.arange(-np.ceil(2*radius), np.ceil(2*radius)+1)[:, None]
        s = np.linspace(-.5, .5, int(length*2)+3)
        angle = heading+curl*rng.uniform(-1., 1.)*s
        x = u+length*s*np.cos(angle)
        y = v+length*s*np.sin(angle)
        force = rng.uniform(.24, 1.)*(1.-4*s*s)**.6
        # Stamp along the axis more nearly perpendicular to the stroke.
        vertical = np.abs(np.cos(angle)) > .707
        dx = np.rint(x+teeth*(~vertical))
        dy = np.rint(y+teeth*vertical)
        distance = (dx-x)*np.sin(angle)-(dy-y)*np.cos(angle)
        np.maximum.at(marks, (dy.astype(int) % side, dx.astype(int) % side),
                      force*np.exp(-(distance/radius)**2))

    def sample(u, v):
        return marks[(v*side).astype(int), (u*side).astype(int)]
    return sample


def enamel(rng, side):
    """Sprayed ceramic on the plates, with a soft meniscus round each chip."""
    spray = field(rng, 788, 725)
    cures = field(rng, 149, 132)
    stains = field(rng, 17, 14)
    gouges = tracks(rng, side, 2700, .062, 2.3, .11)
    def sample(u, v):
        over = stains(u, v)
        fine = spray(u, v)
        bead = cures(u, v)
        edge = gouges(u, v)
        cavity = np.clip((fine*.64+bead*.43-over*.24-.62)*5, 0, 1)
        chip = np.maximum(edge, cavity)
        lip = organic.bell((chip-.25)*10)
        height = .54+.035*fine+.065*bead+.046*over-.34*chip+.07*lip
        rough = .50+.075*fine+.11*over+.049*bead+.35*chip-.13*lip
        return height, rough
    return sample


def satin(rng, side):
    """Directional passes of a brush interrupted by short cross-grain scuffs."""
    coarse = field(rng, 23, 241)
    lines = field(rng, 50, 1795)
    dots = field(rng, 904, 822)
    drift = field(rng, 7, 11)
    scrapes = tracks(rng, side, 1600, .082, 1.6, .35)
    def sample(u, v):
        age = drift(u, v)
        w = v+.00026*np.sin(tau*(4*u+v))+.00065*age
        feed = coarse(u, w)
        stroke = lines(u, w)
        dot = dots(u, v)
        pit = np.clip((dot-.35*age-.76)*3.6, 0, 1)
        scar = scrapes(u, v)
        height = .50+.074*stroke+.052*feed+.019*dot-.15*pit-.27*scar
        rough = .50-.18*stroke+.09*feed+.12*age+.30*pit-.38*scar
        return height, rough
    return sample


def polish(rng, side):
    """Faint wiping arcs, scattered pits and stress on the recording glass."""
    ripples = field(rng, 4, 6)
    pores = field(rng, 1164, 1298)
    wipes = field(rng, 9, 320)
    arcs = tracks(rng, side, 1360, .046, 1.4, .58)
    def sample(u, v):
        wave = ripples(u, v)
        swath = wipes(u, v+.014*np.cos(tau*u)+.002*wave)
        pin = np.clip((pores(u, v)-.90)*13, 0, 1)
        hair = arcs(u, v)
        height = .53+.14*wave+.009*swath-.22*hair-.11*pin
        haze = .05+.044*swath+.23*pin+.48*hair
        return height, haze
    return sample


def generate(folder, side, hardware_only=False):
    folder.mkdir(exist_ok=True, parents=True)
    for name, design, seed in [('hull-enamel', enamel, 323),
                               ('satin-metal', satin, 148),
                               ('optical-polish', polish, 583)]:
        print(f'Building {side} × {side} {name}', flush=True)
        rng = np.random.default_rng(seed)
        organic.tile(side, design(rng, side)).tofile(folder / (name+'.rgba'))
    if not hardware_only:
        organic.generate(folder, side)
        marine.generate(folder, side, field, organic.tile)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache', type=Path)
    parser.add_argument('--side', type=int, choices=(512, 1024, 2048, 4096, 8192), default=4096)
    parser.add_argument('--hardware-only', action='store_true')
    options = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    generate(options.cache / 'textures', options.side, options.hardware_only)

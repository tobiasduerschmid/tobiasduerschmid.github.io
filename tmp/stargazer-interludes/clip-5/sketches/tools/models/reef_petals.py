"""Bake the sculpted half of one roof petal for city.mjs, mirrored along its central rib.

blender -b --factory-startup --python-exit-code 1 -P reef_petals.py
The optional argument after -- is the output path. Only Blender's own Python is needed.
"""
from math import cos, pi, sin
from pathlib import Path
import sys

import bpy
from mathutils.bvhtree import BVHTree
import numpy as np


W, H = 160, 640
UP = (0, 0, -1)


def casting(name):
    """A set of round wires laid on shell, one unit wide by four high."""
    form = bpy.data.curves.new(name, 'CURVE')
    form.dimensions = '3D'
    form.bevel_depth = 1.
    form.bevel_resolution = 5
    form.use_fill_caps = True
    obj = bpy.data.objects.new(name, form)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def wire(obj, path, width, count=72, ring=False):
    strand = obj.data.splines.new('POLY')
    strand.points.add(count - 1)
    strand.use_cyclic_u = ring
    for i, p in enumerate(strand.points):
        t = i / (count if ring else count - 1)
        x, y, z = path(t)
        p.co = x, y, z, 1
        p.radius = width(t)


def petal():
    gold, pearl = casting("Paired shell ribs"), casting("Pearl inlay")
    # A rolled rim and a double spine. The rib next to it sweeps back into the neck.
    wire(gold, lambda t: (0, 4*t, .008), lambda t: .056 + .05*sin(pi*t))
    wire(gold, lambda t: (.07 + .135*sin(pi*t), 4*t, 0), lambda t: .021)
    wire(gold, lambda t: (.965, 4*t, .008), lambda t: .055)
    wire(gold, lambda t: (.91 - .10*sin(pi*t)**2, 4*t, 0), lambda t: .023)
    # Ribs on the shoulder part around an almond of nacre. Flutes branch off the spine
    # like the fine rays on the builders' wings.
    for side in (-1, 1):
        wire(gold, lambda t: (.51 + side*.29*sin(pi*t)**1.4, 1.25 + 1.64*t, .006),
             lambda t: .014 + .041*sin(pi*t))
        wire(pearl, lambda t: (.51 + side*.205*sin(pi*t)**1.4, 1.42 + 1.30*t, .009),
             lambda t: .011 + .019*sin(pi*t))
    for i in range(8):
        base = .26 + i*.51
        wire(gold, lambda t: (.09 + .87*t, base-.43*sin(1.54*t), -.008),
             lambda t: .026 + .013*sin(pi*t), 32)
    # Each socket has a gilt rolled lip and a domed centre, tallest at the shoulder.
    for x, y, radius in ((.51, 2.07, .172), (.51, 2.52, .067), (.51, 1.62, .067),
                         (.51, .94, .083), (.51, 3.13, .083)):
        wire(gold, lambda t: (x+radius*cos(2*pi*t), y+radius*1.12*sin(2*pi*t), .026),
             lambda t: radius*.24, 48, True)
        wire(pearl, lambda t: (x, y+(t-.5)*radius*1.75, .022),
             lambda t: radius*.79*(4*t*(1-t))**.5, 24)
    return gold, pearl


def relief(obj):
    """Project the bevel and its normals orthographically into the shell's coordinates."""
    tree = BVHTree.FromObject(obj, bpy.context.evaluated_depsgraph_get())
    height = np.zeros((H, W), dtype=np.float32)
    facing = np.zeros_like(height)
    for row in range(H):
        for col in range(W):
            point, normal, _, _ = tree.ray_cast(((col+.5)/W, (row+.5)*4/H, 1.), UP, 1.)
            if point is not None:
                height[row, col] = point.z
                facing[row, col] = max(0., normal.z)
    return height, facing


def bake(target):
    gold, pearl = petal()
    high, normal = relief(gold)
    button, glint = relief(pearl)
    # The hollows beside the moulding keep their blue-green patina. Both edges
    # mirror onto the next face, so reflected padding keeps the seams clean.
    pad = np.pad(high, 10, mode='reflect')
    shadow = np.zeros_like(high)
    for d in (3, 7, 10):
        for x, y in ((d, 0), (-d, 0), (0, d), (0, -d)):
            shadow = np.maximum(shadow, (pad[10+y:10+y+H, 10+x:10+x+W]-high)*W/d)
    channels = np.stack((normal**1.4, shadow*.63, glint*(button > high), np.ones_like(high)), -1)
    image = bpy.data.images.new('Shell relief', W, H, alpha=False, is_data=True)
    image.pixels.foreach_set(channels.clip(0, 1).astype(np.float32).ravel())
    scene = bpy.context.scene
    scene.view_settings.view_transform = 'Raw'
    settings = scene.render.image_settings
    settings.file_format, settings.color_mode, settings.quality = 'WEBP', 'RGB', 100
    image.save_render(str(target), scene=scene)
    print('Wrote', target)


if __name__ == '__main__':
    base = Path(__file__).resolve().parents[2] / 'assets'
    if (base / 'voidbound' / 'other-astronomers').is_dir():
        base = base / 'voidbound' / 'other-astronomers'
    args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    bake(Path(args[0]).resolve() if args else base / 'textures' / 'reef-petal.webp')

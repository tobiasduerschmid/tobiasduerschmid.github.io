"""Sculpt the builder's light organs and project them onto its existing skin.

Run after builder_skin.py pigment, using Blender 5.3:
    blender -b --factory-startup --python-exit-code 1 --python builder_photophores.py

The signed profile goes in builder-pigment's alpha. The original compressed RGB
is kept byte for byte, so this can also run directly on the shipped texture.
"""
import json
from math import cos, pi, sin
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform

ASSETS = Path(__file__).resolve().parents[2] / 'assets'
if not (ASSETS / 'models/builder.json').exists():
    ASSETS /= 'voidbound/other-astronomers'


def lens():
    """A clear raised pearl in a shallow cup, with a fluted lid drawn out behind it."""
    rings = [(.09, 1.), (.30, .94), (.51, .54), (.59, -.48),
             (.69, -.53), (.76, .35), (.88, .11), (1., 0.)]
    vertices, faces = [], []
    sides = 32
    for radius, height in rings:
        for i in range(sides):
            a = i * 2 * pi / sides
            rib = sin(8 * a + radius) * max(0, radius - .55)
            x = radius * cos(a)
            y = radius * sin(a) * (1 - .29 * x + .11 * rib)
            vertices.append((x, y, height + .24 * rib * sin(pi * radius)))
            if radius != rings[0][0]:
                j = len(vertices) - 1
                k = j + 1 if i + 1 < sides else j + 1 - sides
                faces.append((j - sides, j, k, k - sides))
    faces.append(tuple(range(sides)))
    mesh = bpy.data.meshes.new('Photophore')
    mesh.from_pydata(vertices, [], faces)
    organ = bpy.data.objects.new('Crystalline lens and pigment cup', mesh)
    bpy.context.collection.objects.link(organ)
    organ.modifiers.new('Smooth tissue', 'SUBSURF').levels = 2
    tree = BVHTree.FromObject(organ, bpy.context.evaluated_depsgraph_get())
    tile = np.zeros((257, 257), np.float32)
    for j, i in np.ndindex(tile.shape):
        point = tree.ray_cast(((i-128)/128, (j-128)/128, 2), (0, 0, -1))[0]
        if point:
            tile[j, i] = point.z
    return tile


def skin_projection():
    """The other wing shares this UV chart. Exclude the folded arms below it."""
    model = json.loads((ASSETS / 'models/builder.json').read_text())
    data = (ASSETS / 'models/builder.bin').read_bytes()
    mesh = next(m for m in model['meshes'] if m['name'] == 'near2')

    def read(attr, size):
        return np.frombuffer(data, attr['type'], attr['count'] * size, attr['offset']).reshape(-1, size)

    p = read(mesh['attributes']['position'], 3)
    uv = read(mesh['attributes']['uv'], 2) / 65535.
    faces = read(mesh['index'], 1).reshape(-1, 3)
    faces = faces[((p[:, 0] >= 0) & (uv[:, 0] < .634))[faces].all(axis=1)]
    body = BVHTree.FromPolygons(p.tolist(), faces.tolist(), all_triangles=True)
    chart = [Vector((u, v, 0)) for u, v in uv]
    vertices = list(map(Vector, p))

    def project(x, z, side):
        point, _, face, _ = body.ray_cast((x, side, z), (0, -side, 0))
        if point is None:
            return None
        a, b, c = faces[face]
        return barycentric_transform(point, vertices[a], vertices[b], vertices[c],
                                     chart[a], chart[b], chart[c]).xy
    return project


def organs():
    """Give each ray a broken chain of lenses and smaller, offset satellite buds."""
    rng = Random(371)
    for i in range(10):
        def ray(x):
            front = -.713 + 1.581*x**1.45
            back = .713 + .155*x - .4185*sin(pi*x)
            return back - (back-front)*(.05 + .1*i + .055*sin(pi*x) + .009*sin(13*x+i))

        x = rng.uniform(.205, .29)
        while x < .873:
            taper = 1 - .68*x
            radius = rng.uniform(.015, .026) * taper
            z = ray(x) + rng.uniform(-.005, .005)
            if rng.random() > .19:
                yield x, z, radius, ray(x+.01) - ray(x), .01
                if rng.random() < .47:
                    yield x, z + 1.14*radius, .49*radius, ray(x+.01) - ray(x), .01
            x += rng.uniform(.042, .078) * taper

    # Paired sensory lines follow the widening crown and taper along the back.
    for row in range(2):
        z = -.97 + .18*row
        while z < .73 - .21*row:
            x = .027 + .081*sin(pi*(z+1.02)/1.85)**1.4
            x *= (.47 if row else 1.) + rng.uniform(-.080, .080)
            radius = rng.uniform(.010, .022) * (1-.34*row)
            yield x, z, radius, .01, .002*sin(9*z)
            if not row and rng.random() < .52:
                yield x-.73*radius, z+1.11*radius, .43*radius, .01, -.003
            z += rng.uniform(.039, .085)


def bake(size):
    stamp, project = lens(), skin_projection()
    field = np.zeros((size, size), np.float32)
    for x, z, radius, dz, dx in organs():
        for side in (1, -1):
            uv = project(x, z, side)
            tip = project(x+dx, z+dz, side)
            if uv is None or tip is None:
                continue
            heading = (tip-uv).normalized()
            r = radius*size/2.30  # builder_charts.SIDE, in half spans
            u, v = size*uv - Vector((.5, .5))
            rows = slice(max(0, int(v-r)), min(size, int(v+r)+2))
            cols = slice(max(0, int(u-r)), min(size, int(u+r)+2))
            j, i = np.mgrid[rows, cols]
            along = (i-u)*heading.x + (j-v)*heading.y
            across = (j-v)*heading.x - (i-u)*heading.y
            def sample(t):
                return np.clip(128 + t*128/r, 0, 256).round().astype(int)
            relief = stamp[sample(across/.64), sample(along)]
            patch = field[rows, cols]
            np.copyto(patch, relief, where=abs(relief) > abs(patch))
    return field


def chunk(data, name):
    i = 12
    while i < len(data):
        size = int.from_bytes(data[i+4:i+8], 'little')
        end = i + 8 + size + size%2
        if data[i:i+4] == name:
            return data[i:end]
        i = end
    raise ValueError(f'Missing WebP chunk {name}')


def paint(path):
    original = path.read_bytes()
    rgb = chunk(original, b'VP8 ')
    size = int.from_bytes(rgb[14:16], 'little')
    assert size == int.from_bytes(rgb[16:18], 'little')
    pixels = np.zeros((size, size, 4), np.float32)
    # Reserve fully opaque alpha as neutral for legacy maps without a mask.
    pixels[:, :, 3] = (160 + 90*bake(size))/255
    image = bpy.data.images.new('Photophores', width=size, height=size, alpha=True)
    image.pixels.foreach_set(pixels.ravel())
    scene = bpy.context.scene
    settings = scene.render.image_settings
    settings.file_format, settings.color_mode, settings.quality = 'WEBP', 'RGBA', 90
    with TemporaryDirectory() as folder:
        mask = Path(folder) / 'organs.webp'
        image.save_render(str(mask), scene=scene)
        alpha = chunk(mask.read_bytes(), b'ALPH')
    # VP8X signals a separate alpha plane. Do not import Blender's colour profile
    # into the linear measurement channels or recompress any pigment values.
    header = b'VP8X' + (10).to_bytes(4, 'little') + (16).to_bytes(4, 'little')
    data = b'WEBP' + header + (size-1).to_bytes(3, 'little')*2 + alpha + rgb
    path.write_bytes(b'RIFF' + len(data).to_bytes(4, 'little') + data)
    print(f'{path}: {len(alpha)} bytes of lens relief')


if __name__ == '__main__':
    paint(ASSETS / 'textures/builder-pigment.webp')

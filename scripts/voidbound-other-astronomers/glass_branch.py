"""Growth curves from the glass workshop, in the film's Y-up frame.

Tapered curve radii blend in a voxel remesh wherever root, trunk, or arch
meet. The three physical surfaces feed both Blender and glass-metal.mjs.
"""
from math import tau

import bpy
import numpy as np


# Linear albedo, roughness, metal fraction, edge wear, patina.
SURFACES = {
    'grown': ((.120, .078, .040), .40, 1., 1., 1.),
    'bright': ((.52, .33, .15), .28, 1., .2, 0.),
    'pale': ((.62, .55, .45), .35, 0., 0., 0.),
}


def smooth(points, steps=14):
    """Catmull-Rom curve with extrapolated endpoints and a varying radius."""
    p = np.asarray(points, float)
    p = np.vstack([2*p[0]-p[1], p, 2*p[-1]-p[-2]])
    t = np.linspace(0, 1, steps, endpoint=False)[:, None]
    result = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        result.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return np.vstack(result+[p[-2:-1]])


def ring(height, radius, wire, samples=144):
    angles = np.linspace(0, tau, samples+1)
    return np.column_stack(np.broadcast_arrays(radius*np.cos(angles), height, radius*np.sin(angles), wire))


def z_up(points):
    return np.stack([points[:, 0], -points[:, 2], points[:, 1]], 1).astype(np.float32)


def branches(name, paths, depth, resolution, caps):
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth, curve.bevel_resolution = depth, resolution
    curve.use_fill_caps = caps
    for path in paths:
        path = np.asarray(path, float)
        points = curve.splines.new('POLY').points
        points.add(len(path)-1)
        points.foreach_set('co', np.c_[z_up(path), np.ones(len(path), np.float32)].ravel())
        if path.shape[1] == 4:
            points.foreach_set('radius', path[:, 3].astype(np.float32))
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target='MESH')
    return obj


def apply(obj, kind, **settings):
    modifier = obj.modifiers.new(kind, kind)
    for key, value in settings.items():
        setattr(modifier, key, value)
    bpy.ops.object.modifier_apply(modifier=modifier.name)


def finish(obj, material):
    apply(obj, 'TRIANGULATE')
    mesh = obj.data
    mesh.polygons.foreach_set('use_smooth', np.ones(len(mesh.polygons), bool))
    while mesh.uv_layers:
        mesh.uv_layers.remove(mesh.uv_layers[0])
    # Each mesh has a single material. Place it on points, including the
    # default exposure of 1. The final Blender ray bake fills the green channel.
    colour, roughness, metal, wear, age = SURFACES[material]
    for name, channels in [('skin', (*np.sqrt(colour), metal)), ('finish', (roughness, 1., wear, age))]:
        layer = mesh.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
        values = np.tile(np.array(channels, np.float32), (len(mesh.vertices), 1))
        layer.data.foreach_set('color', values.ravel())
    obj.select_set(False)
    return obj


def grown(name, limbs, spacing, budget):
    obj = branches(name, limbs, 1., 5, True)
    apply(obj, 'REMESH', mode='VOXEL', voxel_size=spacing)
    apply(obj, 'SMOOTH', iterations=9, factor=.5)
    ratio = min(1., budget/max(1, 2*len(obj.data.polygons)))
    if ratio < 1:
        apply(obj, 'DECIMATE', ratio=ratio)
    return finish(obj, 'grown')


def wire(name, paths, radius):
    return finish(branches(name, paths, radius, 3, False), 'bright')


def pearl(name, points, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(z_up(points).tolist(), [], faces.tolist())
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    return finish(obj, 'pale')

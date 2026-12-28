"""Assemble Blender inspection views of assets the film instances in shaders.

Original parts keep their rest coordinates. Linked copies share one editable
mesh. The synthetic dome and fan membrane are studio views of procedural film
geometry, separate from the exported meshes.
"""
from math import pi, tau, sin, cos

import bpy
from mathutils import Vector, Matrix
import numpy as np

from master_materials import FINISHES, principled, silk


def instance(obj, index):
    if not index:
        return obj
    linked = bpy.data.objects.new(f'{obj.name} · {index+1}', obj.data)
    bpy.context.collection.objects.link(linked)
    return linked


def radial(obj, count, angle=0):
    for i in range(count):
        instance(obj, i).rotation_euler = (pi/2, 0, angle+tau*i/count)


def dishes(source):
    dish = bpy.data.objects['dish']
    up = Vector((0, 1, 0))
    upright = dish.rotation_euler.to_quaternion()
    for i, direction in enumerate(source['directions']):
        obj = instance(dish, i)
        obj.rotation_mode = 'QUATERNION'
        obj.rotation_quaternion = upright @ up.rotation_difference(Vector(direction))


def launch(source):
    radial(bpy.data.objects['frame'], source['ribs'])
    radial(bpy.data.objects['legs'], 6)
    for name in ('comb', 'plates'):
        for i, angle in enumerate((pi-.15*pi+.16, -.15*pi-.10)):
            instance(bpy.data.objects[name], i).rotation_euler = (pi/2, 0, -angle)


def polar(source):
    for name in ('flower', 'harps', 'cradle'):
        radial(bpy.data.objects[name], 6, .8)
    bpy.data.objects['vessel'].location.z = -7.58
    for i, (x, y, z, radius, length, light) in enumerate(source['pillars']):
        obj = instance(bpy.data.objects[f'pillar{i % 3}'], i//3)
        obj.location = x, -z, y+1.5
        obj.scale = radius, length*1.15+1.2, radius
        obj.rotation_euler = pi/2, 0, i*2.4
    for i, (x, y, z, length, light) in enumerate(source['spears']):
        obj = instance(bpy.data.objects[f'spear{i % 3}'], i//3)
        obj.location = x, -z, y+.82
        obj.scale = .75, length+.7, .75
        obj.rotation_euler = pi/2, 0, i*2.4
    dome()


def surface(name, points, material):
    rows, columns = points.shape[:2]
    idx = np.arange(rows*columns).reshape(rows, columns)
    faces = np.stack([idx[:-1,:-1], idx[:-1,1:], idx[1:,1:], idx[1:,:-1]], -1)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points.reshape(-1, 3).tolist(), [], faces.reshape(-1, 4).tolist())
    mesh.polygons.foreach_set('use_smooth', np.ones(len(mesh.polygons), bool))
    mesh.materials.append(material)
    uv = np.stack(np.meshgrid(np.linspace(0, 1, columns), np.linspace(0, 1, rows)), -1)
    chart = mesh.uv_layers.new(name='uv')
    chart.uv.foreach_set('vector', uv.reshape(-1, 2)[faces.ravel()].astype('f4').ravel())
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)


def dome():
    rise, bowl = 1.36, 1.95
    radius = (bowl**2+rise**2)/(2*rise)
    seam = np.arccos((radius-rise)/radius)
    azimuth, polar_angle = np.meshgrid(np.linspace(0, tau, 193), np.linspace(seam, .0001, 65))
    ring = radius*np.sin(polar_angle)
    z = -7.36 + rise - radius*(1-np.cos(polar_angle))
    dome_points = np.stack([ring*np.cos(azimuth), ring*np.sin(azimuth), z], -1)
    surface('Polar window', dome_points, principled('Sapphire', FINISHES['glass'])[0])


def workshop():
    """Static versions of the air pocket and vibrating strings in the plates."""
    at = bpy.data.objects['furnace'].location + Vector((0, 0, 1.75))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=1.05, location=at)
    globe = bpy.context.object
    globe.name = 'Air pocket'
    globe.data.polygons.foreach_set('use_smooth', np.ones(len(globe.data.polygons), bool))
    material, shader = principled('Air in water', FINISHES['glass'])
    shader.inputs['IOR'].default_value = .75
    globe.data.materials.append(material)
    flame = bpy.data.lights.new('Furnace flame', 'POINT')
    flame.energy, flame.color, flame.shadow_soft_size = 115, (1., .40, .11), .16
    lamp = bpy.data.objects.new(flame.name, flame)
    lamp.location = at
    bpy.context.collection.objects.link(lamp)

    strings = bpy.data.curves.new('Strings', 'CURVE')
    strings.dimensions, strings.bevel_depth, strings.bevel_resolution = '3D', .0035, 3
    t = np.linspace(0, 1, 91)
    for q in np.linspace(.34, pi-.34, 34):
        points = strings.splines.new('POLY').points
        points.add(len(t)-1)
        x = (2*t-1)*(1.55+.55*sin(q))
        z = 3.3*sin(q)-.05*np.sin(pi*t)
        row = np.column_stack(np.broadcast_arrays(x, -1.35*cos(q), z, 1))
        points.foreach_set('co', row.astype('f4').ravel())
    strings.materials.append(principled('Glass strings', FINISHES['lumens'])[0])
    harp = bpy.data.objects.new('Harp strings', strings)
    harp.location = bpy.data.objects['harp'].location
    bpy.context.collection.objects.link(harp)


def fan(source):
    """The receiver posed at full span. Its long tips bend toward the viewer."""
    count = source['rays']
    shares = np.linspace(-.5, .5, count)
    angles = 2*np.deg2rad(84)*shares
    sizes = .735+.265*np.cos(pi*shares)**.8
    for name in ('ray', 'drop', 'pits'):
        master = bpy.data.objects[name]
        curved = master.data.copy()
        coords = np.empty((len(curved.vertices), 3), dtype='f4')
        curved.vertices.foreach_get('co', coords.ravel())
        along = np.minimum(coords[:, 1], 10.6 if name == 'drop' else 11)
        coords[:, 2] += 1.3*(along/11)**2
        curved.vertices.foreach_set('co', coords.ravel())
        curved.update()
        for i, (angle, size) in enumerate(zip(angles, sizes)):
            obj = bpy.data.objects.new(f'{name} · {i+1}', curved)
            bpy.context.collection.objects.link(obj)
            turn = Matrix.Rotation(pi/2, 4, 'X') @ Matrix.Rotation(-angle, 4, 'Z')
            obj.matrix_world = turn @ Matrix.Translation((0, 1.36, 0)) @ Matrix.Diagonal((1., size, 1., 1.))
    silk_material = silk()
    share, along = np.meshgrid(np.linspace(0, 1, 17), np.linspace(.1, 10.3, 105))
    for i in range(count-1):
        def on_ray(index):
            angle = angles[index]
            reach = 1.36+sizes[index]*along
            return np.stack([reach*sin(angle), -1.3*(along/11)**2, reach*cos(angle)], -1)
        a, b = on_ray(i), on_ray(i+1)
        arch = 4*share*(1-share)
        points = a+(b-a)*share[:,:,None]
        points[:,:,1] -= .035*arch*np.sin(1.9*i+along*.8)*along/11
        surface(f'Web · {i+1}', points, silk_material)


def place(family, source):
    if family == 'deep-eye':
        dishes(source)
    elif family == 'deep-ice':
        polar(source)
    elif family == 'launch-cradle':
        launch(source)
    elif family == 'listeners-fan':
        fan(source)
    elif family == 'glass-world':
        workshop()
    elif family == 'vessel':
        for name in ('engine', 'frame', 'fittings'):
            radial(bpy.data.objects[name], 12)

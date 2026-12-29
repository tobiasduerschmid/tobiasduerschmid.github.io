"""The Cathedral of the earlier films as linked Blender components."""

import json
from pathlib import Path
from subprocess import check_output

import bpy
import numpy as np
from mathutils import Matrix

from atelier import geometry, place, section, unit, Y, Surface
from surface import material, node


def parts():
    script = Path(__file__).with_name('source-cathedral.mjs')
    header, data = check_output(['node', str(script)]).split(b'\n', 1)
    metadata = json.loads(header)
    offset = 0
    shapes = {}
    for name, count in metadata['lengths'].items():
        block = np.frombuffer(data, '<f4', count=count, offset=offset)
        shapes[name] = block.reshape(-1, metadata['cornerSize'])
        offset += count*4
    mirrors = np.frombuffer(data, '<f4', offset=offset).reshape(-1, 10)
    return metadata, shapes, mirrors


def facing(source, center):
    """The same rose window as shot 34 faces us, a little from the side."""
    rose = unit(np.array(source['parts']['rose'][8]['middle']))
    north = unit(Y-rose*rose[1])
    side = np.cross(north, rose)
    x, y = source['view']
    back = unit(rose+side*x+north*y)
    right = unit(np.cross(north, back))
    shell = np.stack([right, np.cross(back, right), back], axis=1)
    gaze = unit(-center)
    east = unit(np.cross(-Y, gaze))
    world = np.stack([east, np.cross(gaze,east), gaze], axis=1)
    return Matrix(world @ shell.T)


def mirrors_open(data):
    p = data[:, :9].reshape(-1, 3, 3)
    a, b, c = p.transpose(1, 0, 2)
    center = p.mean(axis=1)
    axis = unit(c-b)
    normal = unit(np.cross(axis, a-.5*(b+c)))
    normal *= np.sign(np.sum(normal*center, axis=1))[:, None]
    cross = np.cross(normal, axis)
    v = (p-center[:, None])*.985
    length = np.sum(v*axis[:, None], axis=-1, keepdims=True)
    width = np.sum(v*cross[:, None], axis=-1, keepdims=True)
    return (center[:, None]+length*axis[:, None]+width*normal[:, None]).reshape(-1, 3)


def triangle_mesh(name, points):
    return geometry(name, points, np.arange(len(points), dtype=np.int32).reshape(-1, 3), smooth=False)


def ironwork(name, data):
    # Only the solid profiles are needed in Cycles. The distant stand-ins would
    # cover filigree which is visible from the near side of the structure.
    # The quarter-pixel girders need the continuous central web for denoised shots.
    visible = data.reshape(-1, 3, data.shape[1])[:, 0, 9] < (16 if name == 'Girder' else 12)
    corners = data.reshape(-1, 3, data.shape[1])[visible].reshape(-1, data.shape[1])
    width = 1.38 if name == 'Girder' else 1.
    mesh = triangle_mesh(name, corners[:, :3]+width*corners[:, 3:6])
    for finish in ['Oxide', 'Old bronze', 'Polish', 'Braid']:
        mesh.materials.append(bpy.data.materials[finish])
    mesh.polygons.foreach_set('material_index', (corners[::3, 9] % 4).astype(np.int32))
    return mesh


def skeleton(header, models, parent):
    vault = section('10   /   Cathedral')
    for key, values in models.items():
        mesh = ironwork(key.title(), values)
        for i, part in enumerate(header['parts'][key]):
            xyz, *basis = np.asarray(part['place']).reshape(4, 3)
            part = place(vault, mesh, f'{key.title()}   {i+1:03d}')
            part.parent = parent
            part.matrix_basis = Matrix.Translation(xyz) @ Matrix(basis).transposed().to_4x4()


def solar_material():
    mat, shader = material('Granules', (1., .412, .041), Roughness=1.)
    tree = mat.node_tree
    coords = node(tree, 'TexCoord', (-1070, 0))
    noise = node(tree, 'TexNoise', (-845, 0))
    noise.inputs['Scale'].default_value = 36.
    noise.inputs['Detail'].default_value = 6.4
    noise.inputs['Roughness'].default_value = .62
    heat = node(tree, 'ValToRGB', (-451, 0))
    lows, highs = heat.color_ramp.elements
    lows.position = .357
    lows.color = (.061, .004, .00017, 1.)
    highs.position = .633
    highs.color = (1., .91, .527, 1.)
    for at, color in [(.43, (.18, .022, .0004)), (.53, (.85, .355, .021))]:
        heat.color_ramp.elements.new(at).color = (*color, 1.)
    tree.links.new(coords.outputs['Generated'], noise.inputs['Vector'])
    tree.links.new(noise.outputs['Fac'], heat.inputs[0])
    tree.links.new(heat.outputs['Color'], shader.inputs['Emission Color'])
    ray = node(tree, 'LightPath', (-877,-541))
    power = node(tree, 'Math', (-569,-562))
    power.operation = 'MULTIPLY_ADD'
    power.inputs[1].default_value = -35.8
    power.inputs[2].default_value = 42.
    tree.links.new(ray.outputs['Is Camera Ray'], power.inputs[0])
    tree.links.new(power.outputs[0], shader.inputs['Emission Strength'])
    return mat


def little_stars():
    """Actual distant stars keep the space round the sail editable and visible in reflections."""
    sky = section('11   /   The night')
    random = np.random.default_rng(53361)
    directions = unit(random.normal(size=(40718,3)))
    distances = random.uniform(490000, 610000, len(directions))[:, None]
    centers = directions*distances
    size = distances*(.00014+.00067*random.random((len(directions),1))**10)
    tetra = np.array([[1.,0.,0.], [-.5,.866,0.], [-.5,-.866,0.], [0.,0.,1.25]])
    points = centers[:, None]+size[:, None]*tetra
    indices = np.arange(len(centers))[:,None,None]*4+np.array([[0,1,2],[0,3,1],[1,3,2],[2,3,0]])
    mesh = geometry('Starlight', points.reshape(-1,3), indices.reshape(-1,3), smooth=False)
    mesh.materials.append(bpy.data.materials['Star dust'])
    mesh.materials.append(bpy.data.materials['Far glints'])
    mesh.polygons.foreach_set('material_index', np.repeat(random.random(len(centers))>.72, 4).astype(np.int32))
    place(sky, mesh)


def cathedral(center, half_angle):
    header, shapes, mirrors = parts()
    homesun = section('09   /   Their star')
    radius = np.linalg.norm(center)*np.sin(np.radians(half_angle))
    parent = bpy.data.objects.new('Cathedral   ·   origin', None)
    homesun.objects.link(parent)
    parent.matrix_world = Matrix.Translation(center) @ facing(header,center).to_4x4() @ Matrix.Scale(radius,4)
    skeleton(header, shapes, parent)

    panels = triangle_mesh('62,720 mirrors   ·   open', mirrors_open(mirrors))
    panels.materials.append(bpy.data.materials['Night metal'])
    place(homesun, panels).parent = parent
    sphere = Surface()
    sphere.bead([0.,0.,0.], header['starSize'], sides=320)
    sun = sphere.finish(homesun, 'Photosphere', solar_material().name)
    sun.parent = parent
    little_stars()

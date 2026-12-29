"""Bring the original painted rig into the lounge at the measured performance."""
import json
import bpy
import numpy as np
from studio import CACHE, cells

SIZE = .410
DISTANCE = SIZE*1440/724
ORIGIN = np.array([0, 1.4, 0])


def physical(uv, z):
    # Apply the calibration lens once, at authoring time. From then on the
    # subject stays in the room even when the film camera moves off axis.
    xy = (uv-.5)*SIZE*(1-z[:, None]/DISTANCE)
    return np.column_stack([xy, z])+ORIGIN


def complexion(stage):
    name = "Sophia / portrait"
    material = stage.material(name, 0xffffff)
    nodes, links = material.node_tree.nodes, material.node_tree.links
    projection = nodes.new('ShaderNodeTexImage')
    projection.image = bpy.data.images.load(str(CACHE/'skin.png'))
    projection.image.pack()
    projection.extension = 'CLIP'
    projection.location = (-600, 130)
    shader = nodes.get('Principled BSDF')
    shader.inputs['Emission Strength'].default_value = 1.42
    shader.inputs['Specular IOR Level'].default_value = .002
    shader.inputs['Base Color'].default_value = (.002, .002, .003, 1)
    links.new(projection.outputs['Color'], shader.inputs['Emission Color'])
    links.new(projection.outputs['Alpha'], shader.inputs['Alpha'])
    stage.layout['actor'] = dict(paint=name, distance=DISTANCE, origin=ORIGIN.tolist())
    return name


def sculpt(stage, name, paint, uv, z, triangles):
    keep, remap = np.unique(triangles.ravel(), return_inverse=True)
    verts = physical(uv[keep], z[keep])
    # Calibrated portrait cameras wind visible faces clockwise.
    shape = stage.mesh(name, paint, verts, remap.reshape(-1, 3)[:, ::-1], uv[keep])
    shape.visible_diffuse = False
    shape.visible_glossy = False
    return shape


def head(stage, paint):
    spec = json.loads((CACHE/'pose.json').read_text())
    stage.layout['actor']['time'] = spec['at']
    stage.layout['actor']['pose'] = spec['pose']
    posed = np.fromfile(CACHE/'posed.f32', np.float32).reshape(-1, 7)
    triangles = np.fromfile(CACHE/'indices.u32', np.uint32).reshape(-1, 3)
    uv = .5+.5*posed[:, 3:5]/posed[:, 6:7]
    z = SIZE*posed[:, 2]/spec['side']
    starts = spec['starts']
    start, eyes, mouth, gear = [starts[key]//3 for key in ('skin', 'eyes', 'mouth', 'gear')]
    sculpt(stage, 'Face • skin and mandible', paint, uv, z, triangles[start:eyes])
    sculpt(stage, 'Face • open eyes', paint, uv, z, triangles[eyes:mouth])
    sculpt(stage, 'Face • last plates', paint, uv, z, triangles[mouth:gear])
    hair = triangles[gear:]
    center = uv[hair].mean(axis=1)
    x, y = center[:, 0], 1-center[:, 1]
    # Keep the crown, side hair and ear on their own native depth layer.
    outer = (x < .445) | (x > .734) | (y < .32-.12*(x-.55))
    sculpt(stage, 'Hair • bun and headset', paint, uv, z+.0004, hair[outer])


def collar(stage, paint):
    # From the nape down to the open collar, then over the two shoulders.
    height = [.565, .66, .722, .743, .796, .833, .889, .945, 1]
    left = [.332, .345, .345, .310, .272, .21, .084, .015, .001]
    right = [.631, .628, .628, .645, .696, .754, .904, .993, .995]
    y = np.linspace(height[0], 1., 90)
    row = np.linspace(-np.pi/2, np.pi/2, 136)
    low, high = np.interp(y, height, left), np.interp(y, height, right)
    depth = np.interp(y, height, [.026, .042, .060, .062, .064, .067, .072, .076, .077])
    x = (low+high)[:, None]*.5 + (high-low)[:, None]*.5*np.sin(row)
    z = .001+depth[:, None]*np.cos(row)
    uv = np.column_stack([x.ravel(), np.repeat(1-y, len(row))])
    # Beneath the jaw, paint the revealed throat with its own shadow. With
    # the original coordinates the edge of the chin appears twice on a pan.
    skin = uv.copy()
    under_jaw = (uv[:, 1] > .291) & (uv[:, 0] > .587)
    skin[under_jaw, 1] = .289 + .013*(.29-uv[under_jaw, 1])
    skin[under_jaw, 0] = np.minimum(uv[under_jaw, 0], .623)
    mesh = stage.mesh('Neck • collar and shoulders', paint, physical(uv, z.ravel()),
                      cells(len(y), len(row), False)[:, ::-1], skin)
    mesh.visible_diffuse = False
    mesh.visible_glossy = False


def dress(stage):
    stage.material('Officer twill', 0x1a273a, rough=.81, grain=920)
    rows = [(.71, .145, .109), (1.025, .170, .110), (1.155, .214, .117),
            (1.189, .205, .107), (1.219, .192, .098), (1.237, .138, .084)]
    angle = np.arange(72)*2*np.pi/72
    verts = []
    for y, w, d in rows:
        seam = .004*np.cos(15*angle+.65*y)+.002*np.sin(23*angle+22*y)
        verts.append(np.stack([(w+seam)*np.cos(angle)-.004, y+seam, -(d+seam)*np.sin(angle)-.054], axis=-1))
    stage.mesh('Jacket • indigo twill', 'Officer twill', verts, cells(len(rows), 72))


def portrait(stage):
    stage.group('01 • Sophia')
    paint = complexion(stage)
    head(stage, paint)
    collar(stage, paint)
    dress(stage)

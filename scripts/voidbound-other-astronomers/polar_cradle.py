"""Blender -b --factory-startup -P polar_cradle.py
Fit a sixth of the polar observatory to the bowl in deep-ice.bin. Rebuild after deep-ice.py.
The three coordinates here are Blender's. The film looks up along y.
"""
import json
from math import cos, sin, pi, sqrt
from pathlib import Path

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

assets = Path(__file__).resolve().parents[2] / 'assets'
models = (assets / 'models' if (assets / 'models/deep-ice.json').exists()
          else assets / 'voidbound/other-astronomers/models')
bowl, level, sector = 1.95, -7.6, pi / 3
gold, shell, flame = (.91, .62, .27), (.48, .71, .69), (1., .83, .50)
patina = (.20, .40, .42)
strands = {}


def point(r, a, height):
    return r*cos(a), r*sin(a), height


def draw(pigment, radius, path, count, closed=False):
    """A group of wires sharing the same polish. The radii can taper down to their roots."""
    if pigment not in strands:
        curve = bpy.data.curves.new('Grown metal', 'CURVE')
        curve.dimensions = '3D'
        curve.bevel_depth = .01
        curve.bevel_resolution = 1
        strands[pigment] = curve
    spline = strands[pigment].splines.new('POLY')
    spline.use_cyclic_u = closed
    spline.points.add(count-1)
    for i, p in enumerate(spline.points):
        t = i / (count if closed else count-1)
        p.co = (*path(t), 1.)
        p.radius = (radius(t) if callable(radius) else radius)*100


def cage():
    # The pale inner and gilded outer leaves wind in opposite directions, a hand's
    # breadth above the still surface. The horizontal bands continue in the next bay.
    for r, z, size in [(1.99, .12, .023), (1.99, .025, .018), (.66, -1.80, .026)]:
        draw(gold, size, lambda t: point(r, (t-.5)*sector, level+z), 25)

    def leaf(t, angle, rise=0):
        q = t*1.25
        return point((bowl+.042+rise)*cos(q), angle, level+.04-(1.93+rise)*sin(q))

    for hand in (-1, 1):
        draw(gold, lambda t: .014+.01*cos(pi*t)**6,
             lambda t: leaf(t, hand*(.04+.42*sin(t*pi))), 35)
        draw(shell, .012, lambda t: leaf(t, hand*(.055+.29*sin(t*pi)), .008), 28)
        # The curling ends belong to the same shell motif as the twisted stem above.
        def curl(t):
            phase, radius = 2.9*pi*t, .155*(1-.94*t)
            return leaf(.34-.64*radius*sin(phase), hand*(.176+radius*cos(phase)), .016)
        draw(gold, lambda t: .014-.006*t, curl, 31)
        draw(gold, .016, lambda t: point(.215+.32*(1-t)**2,
             hand*(.08+.30*sin(pi*t)), -2.91-.54*t), 16)

    # The glass beads sit inside concentric brass sockets. Their luminous centres
    # and the halos in detector-ice.mjs share the same world-space axis.
    for i in range(-2, 4):
        a = i*sector/6
        radius = .098 if not i else .035
        for tint, wire, ring, axis in [(gold,.22,1.,2.014), (flame,.35,.34,2.044)]:
            draw(tint, radius*wire, lambda t: point(axis, a+radius*ring*cos(2*pi*t)/axis,
                 level+.111+radius*ring*sin(2*pi*t)), 16 if not i else 8, True)
    for r, h, size in [(.448,-3.058,.027),(.365,-3.14,.019),(.292,-3.228,.024)]:
        draw(gold if h > -3.2 else flame, size, lambda t: point(r, (t-.5)*sector,h), 12)


def string_ends():
    """Measure the actual glass terminations, including the sweep of each rail."""
    meshes = json.loads((models/'deep-ice.json').read_text())['meshes']
    harp = next(part for part in meshes if part['name'] == 'harps')
    def attribute(name):
        spec = harp['attributes'][name]
        return np.fromfile(models/'deep-ice.bin', spec['type'], offset=spec['offset'],
                           count=spec['count']*spec['size']).reshape(-1, spec['size'])
    along, string = attribute('surface')[:, :2].T
    coords = attribute('position')[:, [0, 2, 1]] * [1, -1, 1]
    for end in (0, 255):
        yield np.array([coords[(along == end) & (string == k)].mean(0)
                        for k in np.unique(string) if k])


def ferrules():
    """Every sixth string carries a heavier, double-lipped tension sleeve."""
    for ends in string_ends():
        for i in range(3, len(ends)-1, 6):
            axis = ends[i+1]-ends[i-1]
            axis /= np.linalg.norm(axis)
            across = np.cross(axis, [0, 1, 0])
            across /= np.linalg.norm(across)
            up = np.cross(axis, across)
            radius = .066*(1-.45*(.13+.8*i/(len(ends)-1)))
            for offset, tint, gauge in [(0, patina, .020), (-.026, gold, .012), (.026, gold, .012)]:
                centre = ends[i]+offset*axis
                draw(tint, gauge, lambda t: centre+(radius+.005)*(
                     across*cos(2*pi*t)+up*sin(2*pi*t)), 10, True)


def suspension():
    """Forked stays spread the load from each suspension rod onto the rim."""
    for hand in (-1, 1):
        draw(gold, lambda t: .013+.020*t**4, lambda t:
             point(1.79+.23*t, hand*.112*t*t, -6.41-.97*t), 17)
        draw(patina, lambda t: .021+.020*t**3, lambda t:
             point(1.86+.146*t, hand*.064*t*t, -6.77-.59*t), 14)
        # Fins flare out of the neck below the ice and return to the lamp bezel.
        draw(gold, lambda t: .012+.019*sin(pi*t), lambda t:
             point(.44+.21*sin(pi*t), hand*(.07+.34*sin(pi*t)), -2.49-.57*t), 18)
        draw(shell, .012, lambda t:
             point(.43+.19*sin(pi*t), hand*.19*sin(pi*t), -2.49-.57*t), 16)
    for r, z, wire, tint in [(1.99, level+.24, .073, patina), (1.99, level+.305, .014, gold),
                             (1.99, level+.173, .012, gold), (.40, -3.10, .043, patina)]:
        draw(tint, wire, lambda t: point(r, (t-.5)*sector, z), 32)


def cast():
    """Evaluate the bevels in Blender, and bake soft contact shadows into the metal."""
    meshes = []
    for tint, curves in strands.items():
        obj = bpy.data.objects.new('Filigree', curves)
        bpy.context.scene.collection.objects.link(obj)
        base = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
        mesh = base.to_mesh()
        mesh.calc_loop_triangles()
        meshes.append((tint, [v.co.copy() for v in mesh.vertices], [v.normal.copy() for v in mesh.vertices],
                       [tuple(t.vertices) for t in mesh.loop_triangles]))
        base.to_mesh_clear()
    points, normals, tints, faces = [], [], [], []
    for tint, coords, ns, triangles in meshes:
        start = len(points)
        faces.extend(tuple(i+start for i in tri) for tri in triangles)
        points.extend(coords)
        normals.extend(ns)
        tints.extend([tint]*len(ns))
    tree = BVHTree.FromPolygons(points, faces, all_triangles=True)
    rays = [(sqrt(1-z*z)*cos(i*2.4), sqrt(1-z*z)*sin(i*2.4), z)
            for i in range(32) for z in [(i+.5)/16-1]]
    surface = []
    for p, n in zip(points, normals):
        blocked = sum(n.dot(d) for d in rays if n.dot(d)>0 and
                      tree.ray_cast(p+.0003*n,d,.18)[0] is not None)
        surface.append((max(.24, 1-blocked/8), .1, .96, .23))
    return dict(position=np.array([(x,z,-y) for x,y,z in points], '<f4'),
                normal=np.rint(np.array([(x,z,-y,0.) for x,y,z in normals])*127).astype('i1'),
                tint=np.rint(np.column_stack((tints,np.ones(len(tints))))*255).astype('u1'),
                surface=np.rint(np.array(surface)*255).astype('u1'), index=np.array(faces,'<u2').ravel())


def fit(arrays):
    """Append one indexed sector to the existing buffer, replacing a previous bake."""
    meta, data = models/'deep-ice.json', models/'deep-ice.bin'
    info = json.loads(meta.read_text())
    raw = bytearray(data.read_bytes())
    meshes = info['meshes']
    if meshes[-1]['name'] == 'cradle':
        del raw[meshes.pop()['attributes']['position']['offset']:]
    assert not any(m['name']=='cradle' for m in meshes)
    assert len(arrays['position']) < 65536
    result = dict(name='cradle', triangles=len(arrays['index'])//3,
                  vertices=len(arrays['position']), attributes={})
    for name, values in arrays.items():
        part = dict(type=values.dtype.name, offset=len(raw), count=len(values))
        if name=='index':
            result['index'] = part
        else:
            part['size'] = values.shape[1]
            result['attributes'][name] = part
        raw.extend(values.tobytes())
        raw.extend(bytes(-len(raw)%4))
    meshes.append(result)
    print('Polar sector', result)
    data.write_bytes(raw)
    meta.write_text(json.dumps(info, indent=1)+'\n')


if __name__ == '__main__':
    cage()
    suspension()
    ferrules()
    fit(cast())

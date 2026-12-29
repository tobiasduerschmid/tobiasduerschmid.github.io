"""Fit one sector of the vessel with the shellwork of the builders.

After vessel.py, or directly on a copy of the shipped model:
    blender -b --factory-startup --python-exit-code 1 -P vessel_fit.py

All coordinates are metres in the film's right-handed, Y-up frame. The origin
is the centre of the vessel. The sector faces +X. The shipyard repeats it 12 times.
"""
import json
from math import cos, pi, sin, sqrt
from pathlib import Path
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from vessel_crown import crown
from vessel_drive import drive
from vessel_shell import shell

assets = Path(__file__).resolve().parents[2] / 'assets'
folder = (assets/'models' if (assets/'models/vessel.json').exists()
          else assets/'voidbound/other-astronomers/models')

# Linear albedo, metal fraction, roughness, light output. Each vertex keeps
# its own finish, so the whole assembly can be drawn as one instanced mesh.
finish = {
    'gold':   ((.87, .472, .135), .87, .23, 0),
    'bronze': ((.39, .155, .050), .80, .35, 0),
    'dark':   ((.025, .052, .070), .59, .33, 0),
    'jade':   ((.023, .224, .214), .48, .24, 0),
    'pearl':  ((.72, .77, .60), .23, .28, 0),
    'lamp':   ((1., .44, .083), .27, .18, 1),
    'signal': ((.052, .82, .83), .18, .22, .61),
}


class Sector:
    def __init__(self, outline):
        self.heights, self.radii = np.array(outline).T
        self.points, self.faces, self.finishes = [], [], []

    def wall(self, y):
        return float(np.interp(y, self.heights, self.radii))

    def at(self, u, y, offset=0):
        r, a = self.wall(y)+offset, u*pi/6
        return (r*cos(a), y, r*sin(a))

    def grid(self, material, rows, around=False, closed=False):
        """First coordinate runs up the ship, second around it. Wrap at seams."""
        first = len(self.points)
        m, n = len(rows), len(rows[0])
        for row in rows:
            assert len(row) == n
            self.points.extend(row)
            self.finishes.extend([material]*n)
        for i in range(m if closed else m-1):
            a, b = first+i*n, first+(i+1)%m*n
            for j in range(n if around else n-1):
                k = (j+1)%n
                self.faces.append((a+j, b+j, b+k, a+k))

    def tube(self, material, points, radius, sides=6, closed=False):
        """Parallel transport keeps the flutes of a long, curved pipe aligned."""
        path = [Vector(p) for p in points]
        width = np.broadcast_to(radius, (len(path),))
        rows, axis = [], None
        for i, center in enumerate(path):
            a = path[i-1] if i or closed else center
            b = path[(i+1)%len(path)] if i<len(path)-1 or closed else center
            forward = (b-a).normalized()
            axis = forward.orthogonal().normalized() if axis is None else (axis-forward*axis.dot(forward)).normalized()
            side = axis.cross(forward)
            rows.append([tuple(center+float(width[i])*(cos(2*pi*k/sides)*axis+sin(2*pi*k/sides)*side))
                         for k in range(sides)])
        self.grid(material, rows, around=True, closed=closed)

    def oval(self, material, center, radii, sides=10, rings=6):
        x,y,z = center
        a,b,c = radii
        rows = []
        for k in range(rings+1):
            t = pi*(k/rings-.5)
            r = max(.001, cos(t))
            rows.append([(x+a*r*cos(2*pi*j/sides), y+b*sin(t), z+c*r*sin(2*pi*j/sides))
                         for j in range(sides)])
        self.grid(material, rows, around=True)

    def bake(self):
        mesh = bpy.data.meshes.new('One bay of the sea vessel')
        mesh.from_pydata(self.points, [], self.faces)
        mesh.validate()
        mesh.update()
        mesh.calc_loop_triangles()
        assert len(mesh.vertices) == len(self.points) < 65536
        tree = BVHTree.FromPolygons(self.points, self.faces)
        # Contact shadows between overlapping vanes, clamps and the lines they hold.
        rays = [(sqrt(1-z*z)*cos(i*2.4), sqrt(1-z*z)*sin(i*2.4), z)
                for i in range(36) for z in [(i+.5)/18-1]]
        surfaces, tints = [], []
        for vertex, kind in zip(mesh.vertices, self.finishes):
            n = vertex.normal
            origin = vertex.co+.002*n
            blocked = sum(n.dot(d) for d in rays if n.dot(d)>0 and
                          tree.ray_cast(origin, d, .68)[0] is not None)
            color, metal, rough, lamp = finish[kind]
            surfaces.append((max(.18, 1-blocked/9), metal, rough, lamp))
            tints.append((*color, 1))
        return dict(position=np.asarray(self.points, '<f4'),
                    normal=np.rint(np.array([(*v.normal, 0) for v in mesh.vertices])*127).astype('i1'),
                    tint=np.rint(np.array(tints)*255).astype('u1'),
                    surface=np.rint(np.array(surfaces)*255).astype('u1'),
                    index=np.asarray([tuple(t.vertices) for t in mesh.loop_triangles], '<u2').ravel())


def fit():
    meta, data = folder/'vessel.json', folder/'vessel.bin'
    info = json.loads(meta.read_text())
    kit = Sector(info['wall'])
    for make in [drive, shell, crown]:
        start = len(kit.faces)
        make(kit)
        print(make.__name__, (len(kit.faces)-start)*2, 'triangles per bay')
    arrays = kit.bake()
    raw = bytearray(data.read_bytes())
    meshes = info['meshes']
    if meshes[-1]['name'] == 'fittings':
        del raw[meshes.pop()['attributes']['position']['offset']:]
    assert not any(m['name']=='fittings' for m in meshes)
    block = dict(name='fittings', triangles=len(arrays['index'])//3,
                 vertices=len(arrays['position']), attributes={})
    for name, values in arrays.items():
        assert np.isfinite(values).all()
        part = dict(type=values.dtype.name, offset=len(raw), count=len(values))
        if name=='index':
            block['index'] = part
        else:
            part['size'] = values.shape[1]
            block['attributes'][name] = part
        raw.extend(values.tobytes())
        raw.extend(bytes(-len(raw)%4))
    meshes.append(block)
    print('Fitted', block['vertices'], 'vertices,', block['triangles'], 'triangles')
    data.write_bytes(raw)
    meta.write_text(json.dumps(info, indent=1)+'\n')


if __name__ == '__main__':
    fit()

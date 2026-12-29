"""Mesh making in metres. Native Blender +Z is the way away from the star."""

import bpy
import numpy as np
from mathutils import Matrix

X, Y, Z = np.eye(3)
WEB_FROM_SET = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))


def section(title):
    collection = bpy.data.collections.new(title)
    bpy.context.scene.collection.children.link(collection)
    return collection


def unit(v):
    return v / np.maximum(1.e-12, np.linalg.norm(v, axis=-1, keepdims=True))


def ring(radius, z, angle):
    return np.stack(np.broadcast_arrays(radius*np.cos(angle), radius*np.sin(angle), z), axis=-1)


def perpendicular(axis):
    return unit(np.cross(axis, X if abs(axis[0]) < .74 else Y))


def grid_faces(rows, columns, closed):
    ids = np.arange(rows*columns, dtype=np.int32).reshape(rows, columns)
    if closed:
        ids = np.column_stack((ids, ids[:, 0]))
    return np.stack([ids[:-1, :-1], ids[:-1, 1:], ids[1:, 1:], ids[1:, :-1]], axis=-1).reshape(-1, 4)


def geometry(name, points, faces, *, smooth=True):
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(len(points))
    mesh.vertices.foreach_set('co', np.asarray(points, dtype='f').ravel())
    mesh.loops.add(faces.size)
    mesh.loops.foreach_set('vertex_index', np.asarray(faces, dtype=np.int32).ravel())
    mesh.polygons.add(len(faces))
    mesh.polygons.foreach_set('loop_start', np.arange(len(faces), dtype=np.int32)*faces.shape[1])
    mesh.polygons.foreach_set('use_smooth', np.full(len(faces), smooth, dtype=bool))
    mesh.update()
    return mesh


def place(collection, mesh, name=None):
    obj = bpy.data.objects.new(name or mesh.name, mesh)
    collection.objects.link(obj)
    return obj


def bent_path(stations, samples=12):
    """A smooth rib through every design station. Last column may carry its radius."""
    p = np.array(stations)
    p = np.concatenate((2*p[:1]-p[1:2], p, 2*p[-1:]-p[-2:-1]))
    t = np.arange(samples)[:, None]/samples
    spans = [.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3)
             for a, b, c, d in zip(p, p[1:], p[2:], p[3:])]
    return np.concatenate(spans+[p[-2:-1]])


class Surface:
    """One film mesh per finish and assembly, with separate islands for editing."""

    def __init__(self):
        self.points = []
        self.faces = []
        self.count = 0

    def grid(self, positions, *, closed=False):
        rows, columns = positions.shape[:2]
        self.points.append(positions.reshape(-1, 3))
        self.faces.append(grid_faces(rows, columns, closed) + self.count)
        self.count += rows * columns

    def cord(self, path, radius, *, sides=8, side=None, flatten=1):
        center = np.array(path, dtype=float)
        tangent = unit(np.gradient(center, axis=0))
        guide = perpendicular(tangent[0]) if side is None else np.asarray(side)
        across = unit(np.cross(tangent, guide))
        along = np.cross(tangent, across)
        angle = 2*np.pi*np.arange(sides)[:, None]/sides
        offset = across[:, None]*np.cos(angle) + along[:, None]*np.sin(angle)*flatten
        self.grid(center[:, None]+np.asarray(radius).reshape(-1, 1, 1)*offset, closed=True)

    def hoop(self, center, axis, size, width, *, segments=28, sides=8):
        normal = unit(np.array(axis))
        basis = perpendicular(normal)
        phase = np.linspace(0, 2*np.pi, segments+1)[:, None]
        curve = center+size*(basis*np.cos(phase)+np.cross(normal, basis)*np.sin(phase))
        self.cord(curve, width, sides=sides, side=normal)

    def bead(self, center, radius, *, axis=Z, long=1, sides=12):
        angle = 2*np.pi*np.arange(sides)/sides
        lat = np.linspace(-1.569, 1.569, sides//2+1)[:, None]
        ball = ring(radius*np.cos(lat), long*radius*np.sin(lat), angle)
        a = perpendicular(axis)
        self.grid(ball @ np.stack([a, np.cross(axis, a), axis]) + center, closed=True)

    def finish(self, collection, title, finish, *, smooth=True):
        mesh = geometry(title, np.concatenate(self.points), np.concatenate(self.faces), smooth=smooth)
        mesh.materials.append(bpy.data.materials[finish])
        obj = place(collection, mesh)
        obj['finish'] = finish
        return obj

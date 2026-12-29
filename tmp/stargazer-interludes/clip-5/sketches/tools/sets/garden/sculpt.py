"""Surfaces for the seven-year beds. Build smooth editable quads in Blender, in metres."""
from dataclasses import dataclass, field
import bpy
import numpy as np
from numpy import cos, pi, sin


def xyz(x, y, z):
    return np.stack(np.broadcast_arrays(x, y, z), axis=-1)


def mix(a, b, ratio):
    return np.asarray(a) + np.asarray(ratio)[..., None] * (np.asarray(b) - a)


def axis(angle):
    return xyz(cos(angle), sin(angle), 0)


def unit(path):
    return path / np.maximum(1e-9, np.linalg.norm(path, axis=-1, keepdims=True))


def patch(steps, sides, closed=False):
    return np.meshgrid(np.linspace(0, 1, steps+1), np.linspace(0, 1, sides+int(not closed), endpoint=not closed), indexing='ij')


def quads(shape, wrapped, base):
    rows, cols = shape
    v = np.arange(rows*cols, dtype=np.int32).reshape(rows, cols) + base
    if wrapped:
        v = np.column_stack((v, v[:, 0]))
    return np.stack((v[:-1, :-1], v[1:, :-1], v[1:, 1:], v[:-1, 1:]), axis=-1).reshape(-1, 4)


def layer(mesh, name, rgb):
    colors = mesh.color_attributes.new(name=name, type="FLOAT_COLOR", domain="POINT")
    rgba = np.ones((len(rgb), 4), dtype=np.float32)
    rgba[:, :3] = rgb
    colors.data.foreach_set("color", rgba.ravel())


@dataclass
class Sculpt:
    """Tissue records petal, leaf and wax masks. UVs follow the direction each surface grew."""
    positions: list = field(default_factory=list)
    faces: list = field(default_factory=list)
    colors: list = field(default_factory=list)
    tissue: list = field(default_factory=list)
    uvs: list = field(default_factory=list)
    vertices: int = 0

    def surface(self, points, color, *, mask=(0, 0, 0), wrapped=False, outward=1, uv=None):
        faces = quads(points.shape[:2], wrapped, self.vertices)
        self.faces.append(faces if outward > 0 else faces[:, ::-1])
        self.positions.append(points.reshape(-1, 3))
        self.colors.append(np.broadcast_to(color, points.shape).reshape(-1, 3))
        self.tissue.append(np.broadcast_to(mask, points.shape).reshape(-1, 3))
        if uv is None:
            uv = patch(len(points)-1, points.shape[1]-int(not wrapped), wrapped)
        self.uvs.append(np.stack(uv, axis=-1).reshape(-1, 2))
        self.vertices += points.size//3

    def tube(self, spine, radius, color, *, sides=12, mask=(0, 0, 0), ref=(1, 0, 0), twist=0):
        tangent = unit(np.gradient(spine, axis=0))
        right = unit(np.cross(ref, tangent))
        up = np.cross(tangent, right)
        t, arc = patch(len(spine)-1, sides, True)
        theta = 2*pi*arc+twist*t
        normal = right[:, None]*cos(theta)[..., None] + up[:, None]*sin(theta)[..., None]
        points = spine[:, None]+normal*np.broadcast_to(radius, len(spine))[:, None, None]
        self.surface(points, color, wrapped=True, outward=-1, mask=mask, uv=(t, arc))

    def bead(self, middle, radii, color, *, tilt=0, roll=0, sides=12, steps=7, mask=(0, 0, 0)):
        t, v = patch(steps, sides, True)
        a = (t-.5)*(pi-.002)
        b = v*2*pi
        local = xyz(cos(a)*cos(b), cos(a)*sin(b), sin(a))*radii
        if tilt or roll:
            local = rotate(local, tilt, roll)
        self.surface(middle+local, color, wrapped=True, outward=-1, mask=mask, uv=(t, v))

    def make(self, name, material):
        mesh = bpy.data.meshes.new(name)
        points = np.concatenate(self.positions).astype(np.float32)
        faces = np.concatenate(self.faces)
        mesh.vertices.add(len(points))
        mesh.vertices.foreach_set('co', points.ravel())
        mesh.loops.add(faces.size)
        mesh.loops.foreach_set('vertex_index', faces.ravel())
        mesh.polygons.add(len(faces))
        mesh.polygons.foreach_set('loop_start', np.arange(0, faces.size, 4, dtype=np.int32))
        mesh.polygons.foreach_set('use_smooth', np.ones(len(faces), bool))
        mesh.update()
        layer(mesh, 'color', np.concatenate(self.colors))
        layer(mesh, 'tissue', np.concatenate(self.tissue))
        uv = mesh.uv_layers.new(name='Growth')
        uv.uv.foreach_set('vector', np.concatenate(self.uvs)[faces].astype(np.float32).ravel())
        mesh.materials.append(material)
        return mesh


def rotate(points, tilt, roll):
    """Tilt towards the near rim, then turn around vertical."""
    x, y, z = points[..., 0], points[..., 1], points[..., 2]
    w = cos(tilt)*y - sin(tilt)*z
    return xyz(x*cos(roll)-w*sin(roll), x*sin(roll)+w*cos(roll), sin(tilt)*y+cos(tilt)*z)

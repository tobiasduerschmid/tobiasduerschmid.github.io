"""Native, editable Stargazer props. Dimensions in metres, y up towards the ceiling."""
from pathlib import Path
from math import pi, sin, cos
import bpy
import numpy as np
from mathutils import Vector
from pack import pack

ROOT = Path(__file__).resolve().parents[4]
CACHE = ROOT / "study/keylight/lounge"
FILM = ROOT / "film/blender/lounge"
TAU = 2*pi
UP = (0, 1, 0)
FORWARD = (0, 0, 1)


def native(v):
    return Vector((v[0], -v[2], v[1]))


def colour(rgb):
    def linear(v):
        v = v/255
        return v/12.92 if v < .04045 else ((v+.055)/1.055)**2.4
    return [linear((rgb >> shift) & 255) for shift in (16, 8, 0)]


def coordinates(v):
    p = np.array(v).reshape(-1, 3)
    return np.stack([p[:, 0], -p[:, 2], p[:, 1]], axis=1)


def oriented(axis):
    normal = np.asarray(axis)/np.linalg.norm(axis)
    ref = UP if abs(normal[1]) < .97 else FORWARD
    across = np.cross(ref, normal)
    across /= np.linalg.norm(across)
    return across, np.cross(normal, across)


def cells(rows, columns, loop=True):
    a = np.arange(rows*columns).reshape(rows, columns)
    order = np.stack([a[:-1], np.roll(a[:-1], -1, axis=1),
                      np.roll(a[1:], -1, axis=1), a[1:]], axis=-1)
    return (order if loop else order[:, :-1]).reshape(-1, 4)


def circle(count):
    angle = np.arange(count)*TAU/count
    return np.cos(angle), np.sin(angle)


def smooth(mesh):
    mesh.polygons.foreach_set('use_smooth', np.ones(len(mesh.polygons), dtype=bool))


def surface(name, vertices, faces, uvs=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(coordinates(vertices).tolist(), [], np.asarray(faces).tolist())
    mesh.update()
    smooth(mesh)
    if uvs is not None:
        layer = mesh.uv_layers.new(name="Projection")
        corners = np.asarray(uvs, np.float32)[np.asarray(faces).ravel()]
        layer.uv.foreach_set('vector', corners.ravel())
    return mesh


def worn_surface(nodes, links, shader, scale):
    tex = nodes.new('ShaderNodeTexCoord')
    tex.location = (-720, -150)
    grain = nodes.new('ShaderNodeTexNoise')
    grain.location = (-510, -170)
    grain.inputs['Scale'].default_value = scale
    grain.inputs['Detail'].default_value = 2.7
    grain.inputs['Roughness'].default_value = .72
    links.new(tex.outputs['Object'], grain.inputs['Vector'])
    bump = nodes.new('ShaderNodeBump')
    bump.location = (-220, -130)
    bump.inputs['Strength'].default_value = .17
    bump.inputs['Distance'].default_value = .00043
    links.new(grain.outputs['Fac'], bump.inputs['Height'])
    links.new(bump.outputs['Normal'], shader.inputs['Normal'])


def pbr(name, spec):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = nodes.get('Principled BSDF')
    mat.diffuse_color = (*colour(spec['color']), spec['alpha'])
    shader.inputs['Base Color'].default_value = mat.diffuse_color
    shader.inputs['Metallic'].default_value = spec['metal']
    shader.inputs['Roughness'].default_value = spec['rough']
    shader.inputs['Alpha'].default_value = spec['alpha']
    if spec['light']:
        shader.inputs['Emission Color'].default_value = mat.diffuse_color
        shader.inputs['Emission Strength'].default_value = spec['light']
    if spec['grain']:
        worn_surface(nodes, links, shader, spec['grain'])
    return mat


class Set:
    """Each department owns a Blender collection. The same meshes feed the live camera."""

    def __init__(self):
        self.scene = bpy.context.scene
        self.materials, self.objects, self.collections = {}, {}, {}
        self.layout = dict(finishes={}, groups={}, cameras=[], lamps=[])
        self.group("01 • Sophia")

    def material(self, name, color, *, rough=.52, metal=0, grain=0, light=0, alpha=1):
        spec = dict(color=color, rough=rough, metal=metal, grain=grain, light=light, alpha=alpha)
        self.layout['finishes'][name] = spec
        self.materials[name] = pbr(name, spec)
        return self.materials[name]

    def group(self, name):
        if name not in self.collections:
            c = bpy.data.collections.new(name)
            self.scene.collection.children.link(c)
            self.collections[name] = c
            self.layout['groups'][name] = {}
        self.current = self.collections[name]
        self.props = self.layout['groups'][name]

    def place(self, name, mesh, material):
        obj = bpy.data.objects.new(name, mesh)
        self.current.objects.link(obj)
        mesh.materials.append(self.materials[material])
        self.objects[obj.name] = obj
        self.props[obj.name] = material
        return obj

    def mesh(self, name, material, vertices, faces, uvs=None):
        return self.place(name, surface(name, vertices, faces, uvs), material)

    def globe(self, name, material, center, radii, *, count=40):
        x, z = circle(count)
        phi = np.linspace(-pi/2, pi/2, count//2+1)[:, None]
        c, s = np.cos(phi), np.sin(phi)
        xyz = np.stack([c*x, s*np.ones_like(x), -c*z], axis=-1)
        return self.mesh(name, material, xyz*radii+center, cells(len(phi), count))

    def turn(self, name, material, center, profile, *, axis=UP, count=72):
        """(radius, height) pairs, beginning under the foot and ending at the crown."""
        x, y = circle(count)
        u, v = oriented(axis)
        normal = x[:, None]*u+y[:, None]*v
        rows = [center + normal*r + np.asarray(axis)*h for r, h in profile]
        return self.mesh(name, material, rows, cells(len(rows), count))

    def hoop(self, name, material, center, r, wire, *, axis=UP, count=80):
        t = np.linspace(-pi/2, 1.5*pi, 13)
        profile = list(zip(r + wire*np.cos(t), wire*np.sin(t)))
        return self.turn(name, material, center, profile, axis=axis, count=count)

    def tube(self, name, material, path, radius, *, count=12):
        path = np.array(path, dtype=float)
        along = np.gradient(path, axis=0)
        radii = np.broadcast_to(radius, len(path))
        x, y = circle(count)
        u, v = oriented(along[0])
        rows = []
        for p, w, r in zip(path, along, radii):
            w = w/np.linalg.norm(w)
            v = np.cross(w, u)
            v = v/np.linalg.norm(v)
            u = np.cross(v, w)
            rows.append(p + r*(x[:, None]*u+y[:, None]*v))
        return self.mesh(name, material, rows, cells(len(rows), count))

    def bar(self, name, material, center, size, *, radius=.004):
        x, y, z = np.array(size)/2
        ring = [(-x, -y), (x, -y), (x, y), (-x, y)]
        verts = [(a, b, c) for c in [-z, z] for a, b in ring]
        faces = [*cells(2, 4), (0, 3, 2, 1), (4, 5, 6, 7)]
        obj = self.mesh(name, material, np.array(verts)+center, faces)
        bevel = obj.modifiers.new('Polished corners', type='BEVEL')
        bevel.width = min(radius, min(size)*.475)
        bevel.segments = 5
        bevel.harden_normals = True
        obj.modifiers.new('Face weights', type='WEIGHTED_NORMAL')
        return obj

    def light(self, name, at, tint, watts, power, radius, *, aim=None):
        data = bpy.data.lights.new(name, type='AREA' if aim else 'POINT')
        data.color = colour(tint)
        data.energy = watts
        lamp = bpy.data.objects.new(name, data)
        lamp.location = native(at)
        if aim:
            data.shape = 'DISK'
            data.size = radius*2
            lamp.rotation_euler = (native(aim)-lamp.location).to_track_quat('-Z', 'Y').to_euler()
        else:
            data.shadow_soft_size = radius
        self.current.objects.link(lamp)
        self.layout['lamps'].append(dict(name=name, at=at, tint=tint, power=power, radius=radius, aim=aim))

    def camera(self, name, *, eye, aim, focus, fov, aperture):
        lens = bpy.data.cameras.new(name)
        lens.lens = 36/(2*np.tan(np.deg2rad(fov)*.5)*16/9)
        lens.clip_start, lens.clip_end = .02, 160
        cam = bpy.data.objects.new(name, lens)
        cam.location = native(eye)
        cam.rotation_euler = (native(aim)-cam.location).to_track_quat('-Z','Y').to_euler()
        lens.dof.use_dof = True
        lens.dof.focus_distance = focus
        lens.dof.aperture_fstop = aperture
        lens.dof.aperture_blades = 9
        lens.display_size = .085
        self.current.objects.link(cam)
        self.layout['cameras'].append(dict(name=name, eye=eye, aim=aim, focus=focus, fov=fov, fstop=aperture))
        return cam

    def export(self):
        bpy.context.view_layer.update()
        pack('film-lounge', self.objects, about=self.layout)
        FILM.mkdir(exist_ok=True, parents=True)
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(FILM/'03.blend'), compress=True)

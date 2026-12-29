"""Geometry conventions shared by the Blender modeller and the realtime loader."""
from pathlib import Path
import json
import math

import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[3]
FILES = ROOT / "film/blender"
ASSETS = ROOT / "sketches/assets"
MATERIALS = ROOT / "borrowed/clip-4/assets/textures"
CACHE = ROOT / "study/keylight/stage"
UP = Matrix(((1,0,0,0), (0,0,-1,0), (0,1,0,0), (0,0,0,1)))
DOWN = UP.transposed()


def matrix(numbers):
    return Matrix(np.reshape(numbers, (4, 4)).T.tolist())


def local(numbers):
    return UP @ matrix(numbers) @ DOWN


def xyz(v):
    return Vector((v[0], -v[2], v[1]))


def positions(raw):
    values = np.reshape(raw, (-1,3))[:,[0,2,1]].copy()
    values[:,1] *= -1
    return values


def columns(m):
    return [s for row in m.transposed() for s in row]


class Stage:
    def __init__(self, key):
        self.key = key
        self.folder = CACHE / key
        with open(self.folder / "stage.json") as f:
            self.info = json.load(f)
        self.raw = np.memmap(self.folder / "surfaces.bin", mode="r", dtype="u1")

    def read(self, block, width=1, dtype="<f4"):
        offset, size = block
        return np.frombuffer(self.raw, dtype=dtype, count=size//np.dtype(dtype).itemsize,
                             offset=offset).reshape((-1, width))

    def colour_map(self, name):
        if name not in self.info["organs"]:
            return None
        path = ASSETS / "textures" / ("cups-"+name+".png")
        values = self.read(self.info["organs"][name], dtype="u1").tobytes()
        if not path.exists() or path.read_bytes() != values:
            path.write_bytes(values)
        return path


def triangles(name, verts, faces, normal=None):
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(len(verts))
    mesh.vertices.foreach_set("co", np.ascontiguousarray(verts.ravel(), dtype=np.float32))
    if faces is not None:
        mesh.loops.add(faces.size)
        mesh.loops.foreach_set("vertex_index", np.ascontiguousarray(faces.ravel(), dtype=np.int32))
        mesh.polygons.add(faces.size//3)
        mesh.polygons.foreach_set("loop_start", np.arange(0, faces.size, 3, dtype=np.int32))
        mesh.polygons.foreach_set("use_smooth", np.ones(faces.size//3, dtype=bool))
    mesh.update(calc_edges=True)
    if normal is not None and len(normal)==len(verts) and len(mesh.polygons):
        mesh.normals_split_custom_set_from_vertices(normal)
    return mesh


def layer(mesh, name, values, faces):
    uv = mesh.uv_layers.new(name=name, do_init=False)
    uv.uv.foreach_set('vector', np.ascontiguousarray(values[faces].ravel(), dtype=np.float32))


def paint(mesh, name, rgb):
    attr = mesh.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
    if rgb.shape[1] == 3:
        rgb = np.column_stack([rgb,np.ones(len(rgb), dtype=np.float32)])
    attr.data.foreach_set('color', np.ascontiguousarray(rgb.ravel(), dtype=np.float32))


def scalar(mesh, name, values):
    attr = mesh.attributes.new(name,'FLOAT','POINT')
    attr.data.foreach_set('value', np.ascontiguousarray(values.ravel(), dtype=np.float32))


def skin_maps(mesh, stage, values, faces):
    """Layer the chromatophore map and the wing plates on the *resting* animal."""
    x, _, z = stage.read(values['rest'], 3).T
    up = stage.read(values['up'], 3)[:,1]
    limb = stage.read(values['uv'], 2)[:,0] >= .634
    u = np.minimum(.9995,np.abs(x))
    edge = 1-u
    a = -.713 + 1.581 * u**1.45 + .022*np.sin(3.1*u)*edge
    t = np.clip((u-.12)/.28,0,1)
    s = np.clip((u-.2)/.3,0,1)
    b = .713+.155*u-.4185*np.sin(np.pi*u)+.010*np.sin(23*u+.6)*t*t*(3-2*t)+.006*np.sin(41*u)*s*s*(3-2*s)
    layer(mesh,'Lamellae',np.column_stack([u,(b-z)/np.maximum(b-a,1e-4)]),faces)
    layer(mesh,'Pattern',np.column_stack([.5+.5*x,.5-.5*z]),faces)
    wing = np.clip((u-.12)/.3,0,1)*(z<.95)*(~limb)
    dorsal = np.clip((up-.04)/.29,0,1)*(~limb)
    paint(mesh, 'Mantle', np.column_stack([wing,dorsal,limb.astype(np.float32)]))


def surface(stage, name, desc):
    vertices = positions(stage.read(desc['position'],3))
    if not np.isfinite(vertices).all():
        raise ValueError(f'{name} contains non-finite points')
    indices = stage.read(desc['index'],dtype='<u4').ravel() if 'index' in desc else np.arange(len(vertices),dtype=np.int32)
    first,count = desc.get('draw',[0,None])
    indices = indices[first:first+count if count is not None else None]
    faces = indices[:len(indices)//3*3].reshape((-1,3))
    faces = faces[(faces[:,0]!=faces[:,1]) & (faces[:,1]!=faces[:,2]) & (faces[:,0]!=faces[:,2])]
    if not len(faces):
        return None
    if faces.max() >= len(vertices):
        raise ValueError('Face outside mesh '+name)
    normals = positions(stage.read(desc['normal'],3)) if desc.get('normal') else None
    mesh = triangles(name, vertices, faces, normals)
    if desc.get('uv') and desc['uv'][1]==len(vertices)*8:
        layer(mesh,'Surface',stage.read(desc['uv'],2),faces)
    if desc.get('rest'):
        skin_maps(mesh, stage, desc, faces)
    if desc.get('color') and desc['color'][1]==len(vertices)*12:
        paint(mesh,'Spectrum',stage.read(desc['color'],3))
    return mesh


def camera(scene, group, lens, label, shift=None):
    data = bpy.data.cameras.new(label)
    data.sensor_fit = 'HORIZONTAL'
    data.sensor_width = 36
    data.lens = 18 / (lens['aspect'] * math.tan(math.radians(lens['fov'])/2))
    data.clip_start = lens['near']
    data.clip_end = lens['far']
    data.dof.focus_distance = lens.get('focus') or 8
    data.dof.use_dof = bool(lens.get('aperture'))
    data.dof.aperture_fstop = max(1.8, .91 / max(.03,lens.get('aperture') or 0))
    data.dof.aperture_blades = 9
    data.passepartout_alpha = .98
    body = bpy.data.objects.new(label,data)
    group.objects.link(body)
    body.matrix_world = UP @ matrix(lens['world'])
    if shift is None:
        scene.camera=body
    else:
        here, target = shift
        body.location = xyz(here)
        body.rotation_euler=(xyz(target)-body.location).to_track_quat('-Z','Y').to_euler()
        data.dof.focus_distance=(xyz(target)-body.location).length
    body['pupil'] = lens.get('aperture') or 0.
    return body

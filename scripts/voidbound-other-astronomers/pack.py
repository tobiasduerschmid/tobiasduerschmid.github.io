"""Pack Blender meshes for the Other Astronomers asset loader.

    from pack import pack
    pack('lantern', { 'ribs':ob, 'panes':other }, about={ 'height':8.0 })

Positions are float32, normals int8, uv uint16 (float32 when they leave 0..1), masks (colour attributes) uint8.
Blender's z points up; here y does, and -y of Blender becomes z, towards the viewer."""
import json
from pathlib import Path

import bpy
import numpy as np

assets = Path(__file__).resolve().parents[2] / 'assets'
MODELS = (assets / 'models' if (assets / 'models/builder.json').exists()
          else assets / 'voidbound/other-astronomers/models')


def _corners(ob):
    """One row for each corner of each triangle, with everything that belongs to it."""
    mesh = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); mesh.transform(ob.matrix_world); mesh.calc_loop_triangles()
    triangles, loops, points = mesh.loop_triangles, mesh.loops, mesh.vertices
    at = np.empty(len(triangles)*3, np.int32); triangles.foreach_get('loops', at)
    of = np.empty(len(loops), np.int32); loops.foreach_get('vertex_index', of)
    place = np.empty(len(points)*3, np.float32); points.foreach_get('co', place)
    normal = np.empty(len(loops)*3, np.float32); mesh.corner_normals.foreach_get('vector', normal)
    turned = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
    parts = { 'position':turned(place.reshape(-1, 3))[of[at]], 'normal':turned(normal.reshape(-1, 3))[at] }
    for i, layer in enumerate(mesh.uv_layers):
        flat = np.empty(len(loops)*2, np.float32); layer.uv.foreach_get('vector', flat); parts['uv' + (str(i) if i else '')] = flat.reshape(-1, 2)[at]
    for layer in mesh.color_attributes:
        if layer.name.startswith('.'): continue
        many = len(loops) if layer.domain == 'CORNER' else len(points); flat = np.empty(many*4, np.float32); layer.data.foreach_get('color', flat)
        parts[layer.name] = flat.reshape(-1, 4)[at if layer.domain == 'CORNER' else of[at]]
    ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh_clear(); return parts


def _stored(name, values):
    """How a part goes into the file: its values, their type, and how many make one corner."""
    if name == 'position': return values.astype(np.float32), 'float32', 3
    if name == 'normal': return np.pad(np.round(values*127).clip(-127, 127), ((0, 0), (0, 1))).astype(np.int8), 'int8', 4
    if name.startswith('uv'):
        if values.min() < 0 or values.max() > 1: return values.astype(np.float32), 'float32', 2
        return np.round(values*65535).astype(np.uint16), 'uint16', 2
    return np.round(values.clip(0, 1)*255).astype(np.uint8), 'uint8', 4


def pack(name, objects, about=None, folder=MODELS):
    blocks, meshes, size = [], [], 0
    def keep(array):
        nonlocal size
        data = array.tobytes(); data += b'\0'*(-len(data) % 4); offset = size; blocks.append(data); size += len(data); return offset
    for title, ob in objects.items():
        stored = { key:_stored(key, values) for key, values in _corners(ob).items() }
        rows = np.concatenate([np.ascontiguousarray(values).view(np.uint8).reshape(len(values), -1) for values, _, _ in stored.values()], 1)
        _, first, index = np.unique(rows.view(np.dtype((np.void, rows.shape[1]))).ravel(), return_index=True, return_inverse=True)
        # In the order in which the triangles need them, so that the card finds neighbours beside each other.
        order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order)); first, index = first[order], rank[index.ravel()]
        small = len(first) < 65536
        meshes.append({ 'name':title, 'triangles':len(index)//3, 'vertices':len(first),
            'attributes':{ key:{ 'type':kind, 'offset':keep(values[first]), 'count':len(first), 'size':many } for key, (values, kind, many) in stored.items() },
            'index':{ 'type':'uint16' if small else 'uint32', 'offset':keep(index.astype(np.uint16 if small else np.uint32)), 'count':len(index) } })
    folder = Path(folder); folder.mkdir(parents=True, exist_ok=True)
    (folder/f'{name}.bin').write_bytes(b''.join(blocks)); (folder/f'{name}.json').write_text(json.dumps({ **(about or {}), 'meshes':meshes }, indent=1) + '\n')
    print(f'{name}: {size/1e6:.2f} MB,', ', '.join(f"{m['name']} {m['triangles']} triangles" for m in meshes), flush=True)

"""Write linked meshes once for the player. Read transforms and lenses from the .blend."""

from film_surface import quantize, append_channel, encode
from pathlib import Path
from subprocess import run
import json
import bpy
import numpy as np
from mathutils import Matrix
from atelier import WEB_FROM_SET, unit
from pack import pack


def columns(matrix):
    return np.array(matrix).T.round(8).ravel().tolist()


def observations():
    cameras = {}
    for obj in bpy.context.scene.objects:
        if obj.type == 'CAMERA':
            cameras[obj.get('shot', obj.name)] = {
                'fov': np.degrees(2*np.arctan(obj.data.sensor_width*9/32/obj.data.lens)),
                'pose': columns(WEB_FROM_SET @ obj.matrix_world),
                'focus': obj.data.dof.focus_distance,
            }
    return cameras


def collect():
    objects, layout = {}, {}
    for obj in bpy.context.scene.objects:
        if obj.type != 'MESH' or obj.hide_render:
            continue
        mesh = obj.data
        if not ('source' in mesh or 'crossing' in mesh):
            continue
        finish = mesh.materials[0].name
        batch = layout.setdefault(mesh.name, {'material': finish, 'poses': []})
        objects[mesh.name] = obj
        if 'filaments' in mesh:
            batch['filaments'] = list(mesh['filaments'])
        if 'squadron' in obj:
            batch['squadron'] = True
        batch['poses'].append(columns(WEB_FROM_SET @ obj.matrix_world @ WEB_FROM_SET.inverted()))
    return objects, layout


def normal_residuals(folder, models):
    """Keep sub-degree changes of the foil's normal that would vanish in int8."""
    info = json.loads((folder/'crossing.json').read_text())
    data = (folder/'crossing.bin').read_bytes()
    graph = bpy.context.evaluated_depsgraph_get()
    for i, mesh in enumerate(info['meshes']):
        original = models[mesh['name']].evaluated_get(graph).data
        if original.materials[0].name not in {'Deposited aluminium', 'Splice foil', 'Sea glass'}:
            continue
        slot = mesh['attributes']['normal']
        encoded = np.frombuffer(data, slot['type'], slot['count']*4, slot['offset']).reshape(-1,4)[:, :3]
        indices = mesh['index']
        order = np.frombuffer(data, indices['type'], indices['count'], indices['offset'])
        original.calc_loop_triangles()
        triangles = np.empty(len(order), np.int32)
        original.loop_triangles.foreach_get('loops', triangles)
        corners = np.empty(3*len(original.loops), dtype='f')
        original.corner_normals.foreach_get('vector', corners)
        target = np.zeros((len(encoded), 3), 'f')
        target[order] = corners.reshape(-1, 3)[triangles][:,(0,2,1)]*[1.,1.,-1.]
        yield i, mesh['name'], target-unit(encoded.astype(float))


def normal_map(folder, changes, edition):
    layers, payload = [], bytearray()
    for i,name,values in changes:
        if edition == 'crossing-live':
            values = values[np.fromfile(folder/f'vertices-{i}.bin', dtype='<u4')]
        delta = append_channel(payload, *quantize(values, .00035))
        if delta:
            layers.append(dict(name=name, count=len(values), normal=delta))
    (folder/'surface').mkdir(exist_ok=True)
    (folder/f'surface/{edition}.bin').write_bytes(encode(layers, payload))


def editions(models, header):
    staging = Path(__file__).resolve().parents[4]/'study/keylight/crossing-cache'
    pack('crossing', models, header, folder=staging)
    run(['node', str(Path(__file__).with_name('source-live.mjs')), str(staging)], check=True)
    changes = list(normal_residuals(staging, models))
    target = Path(__file__).resolve().parents[3]/'assets/models'
    (target/'surface').mkdir(exist_ok=True)
    for edition in ('crossing','crossing-live'):
        normal_map(staging, changes, edition)
        for name in [f'{edition}.bin', f'surface/{edition}.bin', f'{edition}.json']:
            (staging / name).replace(target / name)
            print(name, (target / name).stat().st_size)


def for_player():
    """The native edit file stays untouched when the artist re-exports a change."""
    bpy.context.view_layer.update()
    models, layout = collect()
    header = {'cameras': observations(), 'layout': layout, 'sun': list(bpy.context.scene['sun'])}
    originals = {ob: ob.matrix_world.copy() for ob in models.values()}
    try:
        for ob in originals:
            ob.matrix_world = Matrix.Identity(4)
        bpy.context.view_layer.update()
        editions(models, header)
    finally:
        for ob, matrix in originals.items():
            ob.matrix_world = matrix
        bpy.context.view_layer.update()

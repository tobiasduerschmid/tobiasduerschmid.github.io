"""Build the offline model archive and editable, self-contained Blender files.

First expand compressed models with control-meshes.mjs into CACHE/control.
Then run Blender in the background with its bundled NumPy installation.

    blender -b -t 3 --factory-startup --python-exit-code 1 -P build_masters.py -- CACHE
    blender -b -t 3 --factory-startup --python-exit-code 1 -P build_masters.py -- CACHE --only recording-camera

The compact game assets are read-only inputs. Generated files stay below CACHE.
"""
import argparse
from dataclasses import replace
import json
from pathlib import Path
import sys
from time import perf_counter

import bpy
import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import master_optics
from glass_world import write_controls
from master_files import publish, sources
from master_geometry import unpack
from master_hands import bind_groups, grip_scene
from master_materials import finish_object
from master_rays import bake_access
from master_scene import stage, studio
from master_settlement import shade_foundations
from master_surface import model, FAMILIES


def options(argv):
    parser = argparse.ArgumentParser(description='Blender models for The Other Astronomers')
    parser.add_argument('cache', type=Path)
    parser.add_argument('--only', nargs='+', choices=sorted(FAMILIES))
    parser.add_argument('--rays', type=int, default=16, help='Occlusion rays per vertex')
    args = parser.parse_args(argv)
    if args.rays < 1:
        parser.error('--rays must be positive')
    return args


def geometry(part):
    mesh = bpy.data.meshes.new(part.name)
    mesh.vertices.add(len(part.positions))
    mesh.vertices.foreach_set('co', part.positions.ravel())
    mesh.loops.add(part.faces.size)
    mesh.loops.foreach_set('vertex_index', part.faces.ravel())
    mesh.polygons.add(len(part.faces))
    mesh.polygons.foreach_set('loop_start', np.arange(0, part.faces.size, 3, dtype=np.int32))
    mesh.update(calc_edges=True)
    if mesh.validate():
        raise ValueError(f'Blender repaired {part.name}, refusing to publish inconsistent triangles')
    mesh.polygons.foreach_set('use_smooth', np.ones(len(part.faces), dtype=bool))
    mesh.normals_split_custom_set_from_vertices(part.normals.tolist())
    obj = bpy.data.objects.new(part.name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def editable_layers(mesh, part):
    for name, raw in part.layers.items():
        if name in ('position', 'normal'):
            continue
        values = raw.astype(np.float32)
        if part.normalized[name]:
            values /= np.iinfo(raw.dtype).max
        if name.startswith('uv'):
            layer = mesh.uv_layers.new(name=name)
            layer.uv.foreach_set('vector', values[part.faces.ravel()].ravel())
        elif values.shape[1] == 4:
            layer = mesh.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
            layer.data.foreach_set('color', values.ravel())
        elif values.shape[1] == 1:
            layer = mesh.attributes.new(name, 'FLOAT', 'POINT')
            layer.data.foreach_set('value', values.ravel())
        else:
            raise ValueError(f'Unsupported Blender attribute {name} on {part.name}')


def from_blender(obj, part):
    """Use Blender's rest geometry in the film. Object transforms belong to the shot."""
    points, faces = np.empty_like(part.positions), np.empty_like(part.faces)
    obj.data.vertices.foreach_get('co', points.ravel())
    obj.data.loops.foreach_get('vertex_index', faces.ravel())
    return replace(part.with_layers(position=points), faces=faces)


def make_one(name, part, source, args):
    refined = model(name, part, source)
    if name == 'recording-camera':
        refined = master_optics.install(refined)
    obj = geometry(refined)
    refined = bake_access(name, obj, refined, args.rays)
    if name == 'reef-ground' and part.name == 'sand':
        refined = shade_foundations(refined, args.cache, source['foundations'], args.rays)
    editable_layers(obj.data, refined)
    bind_groups(obj, refined)
    finish_object(obj, name, refined, source)
    obj['filmPart'] = refined.name
    if refined.grades:
        obj['gradeEnds'] = refined.grades
    return from_blender(obj, refined)


def save_as(cache, name):
    directory = cache/'blender'
    directory.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.context.preferences.filepaths.file_preview_type = 'NONE'
    bpy.ops.wm.save_as_mainfile(filepath=str((directory/f'{name}.blend').resolve()), compress=True)


def build(path, args):
    start = perf_counter()
    name = path.stem
    print(f'Building {name}', flush=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    data = json.loads(path.read_text())
    source, binary = data.get('source', data), path.with_suffix('.bin').read_bytes()
    parts = (make_one(name, unpack(spec, binary), source, args) for spec in data['meshes'])
    count = publish(args.cache, name, source, parts)
    stage(name, source)
    save_as(args.cache, name)
    print(f'{name} saved, {count:,} triangles in {perf_counter()-start:.1f}s', flush=True)


def main(args):
    names = args.only or sorted(FAMILIES)
    if 'glass-world' in names:
        write_controls(args.cache/'control')
    available = sources(args.cache)
    missing = set(names)-available.keys()
    if missing:
        raise FileNotFoundError(f'Run control-meshes.mjs for {", ".join(sorted(missing))}')
    for name in names:
        build(available[name], args)
    if {'recording-swimmer', 'recording-camera'} <= set(names):
        from mathutils import Vector
        grip_scene(args.cache)
        # Frame the wings and both grips. The narrow tail trails out of shot.
        studio('camera-operator', [Vector((-1.59, 0, -.43)), Vector((1.09, 0, 1.61))])
        save_as(args.cache, 'camera-operator')


if __name__ == '__main__':
    main(options(sys.argv[sys.argv.index('--')+1:]))

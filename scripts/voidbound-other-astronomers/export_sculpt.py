"""Export edited Blender rest meshes to a separate directory for offline rendering.

From the repository root, copy one or more CACHE/blender files to a work
directory. Keep their filenames, such as recording-camera.blend. Move existing
vertices in Edit Mode or Sculpt Mode and save. Keep topology and vertex order
fixed. Avoid dynamic topology, remeshing, shape keys and applied modifiers.

    blender -b -t 3 --factory-startup --python-exit-code 1 \\
      -P scripts/voidbound-other-astronomers/export_sculpt.py -- \\
      CACHE OVERRIDES work/recording-camera.blend work/recording-swimmer.blend

Use --overrides OVERRIDES when recording. Each selected family writes a
complete pair under OVERRIDES/models. Omitted families use the base cache.
Re-exporting an untouched file restores that family in the override directory.

Only local mesh coordinates are read. The film keeps its own transforms,
animation, skin weights, UVs, shader masks, materials and lighting. The
camera-operator.blend studio pose is for inspection. Edit its two source
families separately. Use the same version of the cache as the source files.
"""
import argparse
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from master_files import publish
from master_geometry import read_part
from master_sculpt import edited_part


def options(argv):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('cache', type=Path)
    parser.add_argument('overrides', type=Path)
    parser.add_argument('files', type=Path, nargs='+')
    parser.add_argument('--rays', type=int, default=16, help='Occlusion rays per edited vertex')
    args = parser.parse_args(argv)
    if args.rays < 1:
        parser.error('--rays must be positive')
    return args


def check_paths(args):
    base = (args.cache/'models').resolve()
    target = (args.overrides/'models').resolve()
    if target.is_relative_to(base) or base.is_relative_to(target):
        raise ValueError('Choose an override directory separate from the original model archive.')
    if len({path.stem for path in args.files}) != len(args.files):
        raise ValueError('Supply only one file per model family.')
    for path in args.files:
        if not path.is_file() or path.suffix != '.blend':
            raise ValueError(f'Expected a Blender file at {path}.')
        if path.stem == 'camera-operator':
            raise ValueError('Edit recording-camera.blend and recording-swimmer.blend separately.')
        if not all((base/path.with_suffix(ext).name).is_file() for ext in ('.json', '.bin')):
            raise FileNotFoundError(f'No source model for {path.name}. Keep the original family filename.')
    return target


def open_objects(path, meshes):
    import bpy
    bpy.ops.wm.open_mainfile(filepath=str(path.resolve()), load_ui=False, use_scripts=False)
    objects = {}
    for obj in bpy.context.scene.objects:
        if 'filmPart' not in obj:
            continue
        key = obj['filmPart']
        if key in objects or obj.type != 'MESH':
            raise ValueError(f'Expected a single mesh for {key} in {path.name}.')
        if obj.data.shape_keys:
            raise ValueError(f'Edit {key} directly. The film cannot apply shape keys.')
        objects[key] = obj
    if set(objects) != {mesh['name'] for mesh in meshes}:
        raise ValueError(f'The film parts in {path.name} differ from the source archive.')
    return objects


def transfer(family, part, obj, samples):
    import bpy
    from master_rays import bake_access
    mesh = obj.data
    points = np.empty((len(mesh.vertices), 3), dtype=np.float32)
    mesh.vertices.foreach_get('co', points.ravel())
    if len(mesh.polygons) != len(part.faces) or len(mesh.loops) != part.faces.size:
        raise ValueError(f'{part.name} changed topology. Keep the original triangles.')
    faces = np.empty_like(part.faces)
    mesh.loops.foreach_get('vertex_index', faces.ravel())
    edited = edited_part(part, points, faces)
    if edited is part:
        return part
    print(f'Rebaking {family} / {part.name}', flush=True)
    # An unparented instance at identity excludes the studio pose, armature
    # and view modifiers from the rest-mesh occlusion bake.
    rest = bpy.data.objects.new('Rest mesh', mesh)
    bpy.context.scene.collection.objects.link(rest)
    try:
        return bake_access(family, rest, edited, samples)
    finally:
        bpy.data.objects.remove(rest, do_unlink=True)


def export_one(cache, folder, path, samples):
    name = path.stem
    base = cache/'models'
    spec = json.loads((base/f'{name}.json').read_text())
    binary = (base/f'{name}.bin').read_bytes()
    objects = open_objects(path, spec['meshes'])
    parts = (transfer(name, read_part(mesh, binary), objects[mesh['name']], samples)
             for mesh in spec['meshes'])
    publish(folder, name, spec['source'], parts)


def main(args):
    target = check_paths(args)
    target.mkdir(parents=True, exist_ok=True)
    # Do not replace an earlier take if a later file fails validation.
    with TemporaryDirectory(dir=target) as temp:
        for path in args.files:
            export_one(args.cache, Path(temp), path, args.rays)
        for path in sorted((Path(temp)/'models').iterdir()):
            path.replace(target/path.name)
    print(f'Exported {len(args.files)} model families to {target}', flush=True)


if __name__ == '__main__':
    main(options(sys.argv[sys.argv.index('--')+1:]))

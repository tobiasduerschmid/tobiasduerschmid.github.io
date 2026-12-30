"""Check the editable portrait materials on the neutral cast.

Run sketches/tools/models/blend.sh light sketches/tools/sets/complexion/bench.py sophia
for the lightweight scene check. Use heavy and --render for the small CPU proof.
Use --save for a study or --asset for a packed collection including all controls and hair.
"""

import argparse
import json
from pathlib import Path
import sys

import bpy
from mathutils import Quaternion

HERE = Path(__file__).resolve().parent
for folder in (HERE.parent, HERE.parent/'cast', HERE.parent/'faces', HERE):
    sys.path.insert(0, str(folder))

from assemble import fresh
from coordinates import UP, DOWN, ROOT, xyz
from crew import load
from packet import study
from portrait_uv import DATA, OUTPUT
from portrait_stage import direct, lighting, studio
from native_skin import install
from inspection import verify


def camera(scene, member, view):
    record = json.loads((OUTPUT/(member.key+'.json')).read_text())
    photo = record['samples'][view]
    origin = (.0, 1.442, .074)
    x, y, z, w = photo['rotation']
    rotation = Quaternion((w, x, y, z)).to_matrix().to_4x4()
    actor = UP@rotation@DOWN
    actor.translation = xyz(origin)-actor.to_3x3()@xyz(photo['center'])
    member.rig.matrix_world = actor

    lens = bpy.data.cameras.new('Calibrated portrait')
    lens.sensor_width = 36.
    lens.lens = lens.sensor_width*photo['lens']
    lens.clip_start = .015
    lens.clip_end = 18.
    obj = bpy.data.objects.new(view.title(), lens)
    scene.collection.objects.link(obj)
    obj.matrix_world = UP.copy()
    obj.location = xyz(origin)-xyz(photo['shift'])
    scene.camera = obj
    return origin


def pose_for_study(member, payload):
    """Use a captured expression sample without changing the portrait lens."""
    head = member.head
    for key, value in payload.items():
        if key in head.data.shape_keys.key_blocks:
            head.data.shape_keys.key_blocks[key].value = value
        elif key in head and isinstance(head[key], float):
            head[key] = value
    head.update_tag()
    bpy.context.view_layer.update()


def crop(scene, member, region, rings):
    """Limit close-up proof renders to the chosen moving feature."""
    head = member.head.evaluated_get(bpy.context.evaluated_depsgraph_get())
    vertices = head.data.vertices
    if region == 'eyes':
        rim = [vertices[i].co for loop in rings[:2] for i in loop]
        center = sum(rim[1:], rim[0])/len(rim)
        width, height = .245, .098
    else:
        center = (vertices[12415].co+vertices[12742].co)*.5
        width, height = .193, .111
    camera = scene.camera
    point = camera.matrix_world.inverted()@head.matrix_world@center
    focal = camera.data.lens/camera.data.sensor_width
    point.x, point.y = .5-focal*point.x/point.z, .5-focal*point.y/point.z
    render = scene.render
    render.use_border = True
    render.use_crop_to_border = True
    render.border_min_x = max(0., point.x-width)
    render.border_max_x = min(1., point.x+width)
    render.border_min_y = max(0., point.y-height)
    render.border_max_y = min(1., point.y+height)


def prepare(scene, size, samples):
    scene.render.engine = 'CYCLES'
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 1
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.use_simplify = False
    scene.render.filter_size = .989
    scene.cycles.sample_clamp_indirect = 3.2
    scene.cycles.use_light_tree = True
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.max_bounces = 5
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = .35
    scene.render.image_settings.file_format = 'PNG'


def check(args):
    scene = fresh()
    member = load(scene, args.actor)
    member.standing()
    packet = study(member.key, DATA if args.acting or args.pose else None)
    centres = install(member, packet)
    if args.groom:
        import groom
        groom.attach(member)
    setup = studio(member.key, args.view)
    pose = setup['pose']
    direct(member, centres, pose)
    lighting(scene, camera(scene, member, args.view), setup)
    bpy.context.view_layer.update()
    verify(member, packet, pose)
    if setup['stance'] and not args.pose:
        member.align_portrait(**setup['stance'])
    if args.pose:
        pose.update(json.loads(args.pose.read_text()))
        direct(member, centres, pose)
    pose_for_study(member, pose)
    mesh = member.head.data
    for field in ('Features', 'Contours', 'Cornea'):
        if field not in mesh.uv_layers:
            raise ValueError('Missing '+field)
    iris = [o for o in member.group.objects if o.name.endswith(' · Iris')]
    print(member.key, len(mesh.vertices), 'vertices,', len(mesh.shape_keys.key_blocks), 'shape keys')
    print('Iris positions anterior to orbital equator, mm', [round(m['Iris position, mm'], 3) for m in iris])
    prepare(scene, args.size, args.samples)
    if args.detail:
        crop(scene, member, args.detail, packet[5])
    if args.asset:
        from performer import prepare_asset
        prepare_asset(scene, member, args.asset)
    if args.save:
        args.save.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(args.save.resolve()), compress=True)
    if args.render:
        label = 'native-'+member.key+'-'+args.view
        if args.pose:
            label += '-'+args.pose.stem
        if args.detail:
            label += '-'+args.detail
        target = ROOT/'study/keylight/complexion'/(label+'.png')
        target.parent.mkdir(parents=True, exist_ok=True)
        scene.render.filepath = str(target)
        bpy.ops.render.render(write_still=True)
        print('Saved', target)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('actor', choices=('sophia', 'mara', 'malik', 'captain'))
    parser.add_argument('--view', choices=('front', 'turn'), default='turn')
    parser.add_argument('--render', action='store_true')
    dest = parser.add_mutually_exclusive_group()
    dest.add_argument('--save', type=Path, help='Keep the editable portrait study in this .blend file')
    dest.add_argument('--asset', type=Path, help='Pack a reusable crew collection in this .blend file')
    parser.add_argument('--groom', action='store_true')
    parser.add_argument('--acting', action='store_true', help='Load the complete speech and expression library')
    parser.add_argument('--size', type=int, default=480)
    parser.add_argument('--samples', type=int, default=4)
    parser.add_argument('--pose', type=Path, help='JSON object of named shape and wrinkle weights')
    parser.add_argument('--detail', choices=('eyes', 'mouth'), help='Render only the selected feature')
    args = parser.parse_args()
    if args.asset:
        if args.detail or args.render:
            parser.error('Keep asset assembly separate from a cropped or rendered proof.')
        args.acting = args.groom = True
    check(args)

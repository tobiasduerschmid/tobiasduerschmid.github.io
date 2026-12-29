"""Inspect a single static camera in Blender. Queue with blend.sh gpu or heavy."""
from pathlib import Path
import argparse
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
from stage import STUDIO, ROOT


def engine(scene):
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 4
    prefs = bpy.context.preferences.addons['cycles'].preferences
    if 'METAL' in {kind[1] for kind in prefs.get_device_types(bpy.context)}:
        prefs.compute_device_type = 'METAL'
        prefs.refresh_devices()
        for card in prefs.devices:
            card.use = card.type=='METAL'
        if any(card.use for card in prefs.devices):
            scene.cycles.device = 'GPU'


def render(args):
    file = STUDIO / ('Calendar.blend' if args.calendar else 'With-City.blend' if args.full else 'Garden.blend')
    bpy.ops.wm.open_mainfile(filepath=str(file))
    scene = bpy.data.scenes[args.scene]
    bpy.context.window.scene = scene
    engine(scene)
    suffix = '-side' if args.side else ''
    if args.side:
        scene.camera = next(c for c in scene.objects if c.type=='CAMERA' and 'Parallax' in c.name)
    scene.render.resolution_x = args.width
    scene.render.resolution_y = round(9*args.width/16)
    scene.cycles.samples = args.samples
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 96
    scene.render.filepath = str(ROOT / f'study/keylight/garden-native-{args.scene}{suffix}.jpg')
    bpy.ops.render.render(write_still=True, scene=scene.name)


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('scene', choices=('36','44','66'))
    sources = parser.add_mutually_exclusive_group()
    sources.add_argument('--calendar', action='store_true')
    sources.add_argument('--full', action='store_true')
    parser.add_argument('--side', action='store_true')
    parser.add_argument('--width', type=int, default=1280)
    parser.add_argument('--samples', type=int, default=8)
    args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:]
    render(parser.parse_args(args))

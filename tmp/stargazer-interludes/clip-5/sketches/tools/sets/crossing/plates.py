"""Native Cycles angle checks. One low-priority render via blend.sh heavy or gpu."""

import sys
from pathlib import Path
import bpy

CLIP = Path(__file__).resolve().parents[4]
MASTER = CLIP/'film/blender/crossing/33 - Every way.blend'


def render(camera_name, width, samples):
    bpy.ops.wm.open_mainfile(filepath=str(MASTER))
    scene = bpy.context.scene
    scene.camera = next(c for c in scene.objects if c.type == 'CAMERA' and c['shot'] == camera_name)
    scene.render.resolution_x = width
    scene.render.resolution_y = width*9//16
    scene.render.resolution_percentage = 100
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 3
    scene.cycles.samples = samples
    scene.cycles.max_bounces = 5
    scene.cycles.use_denoising = True
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = .028
    if '--' in sys.argv:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for device in prefs.devices:
            device.use = device.type == 'METAL'
        scene.cycles.device = 'GPU'
    scene.render.filepath = str(CLIP / f'study/keylight/crossing-cycles-{camera_name}-{width}.png')
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    name, wide, count = sys.argv[-3:]
    render(name, int(wide), int(count))

"""Render one static angle from the saved .blend at low priority."""
import sys
from pathlib import Path
import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from studio import CACHE, FILM

args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:]
camera, samples, width = map(int, args)
bpy.ops.wm.open_mainfile(filepath=str(FILM/'03.blend'))
scene = bpy.context.scene
scene.camera = sorted((obj for obj in scene.objects if obj.type == 'CAMERA'), key=lambda o:o.name)[camera]
scene.cycles.samples = samples
scene.render.resolution_x = width
scene.render.resolution_y = width*9//16
scene.render.threads_mode = 'FIXED'
scene.render.threads = 4
scene.render.image_settings.file_format = 'JPEG'
scene.render.image_settings.quality = 97
scene.render.filepath = str(CACHE/f'cycles-{camera}.jpg')
print(scene.camera.name, scene.camera.location[:], len(scene.objects), 'objects')
bpy.ops.render.render(write_still=True)

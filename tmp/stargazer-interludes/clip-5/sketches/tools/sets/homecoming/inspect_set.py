"""Re-open the packed set offscreen. Sample its actual Cycles camera."""
from pathlib import Path
import sys
import bpy
import math

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[3]
MOTION=ROOT/'film/blender/homecoming'
SCRATCH=ROOT/'study/keylight/homecoming'


def inspect(n,t=None,width=640,samples=3):
    path=next(MOTION.glob(f'{n:02d}*.blend'))
    bpy.ops.wm.open_mainfile(filepath=str(path),load_ui=False)
    scene=bpy.context.scene
    for lib in bpy.data.libraries:
        linked=Path(bpy.path.abspath(lib.filepath))
        if not linked.exists(): raise FileNotFoundError(linked)
    if t is None: t=scene.frame_current/24.
    scene.frame_set(round(t*24))
    if len(sys.argv)>5: scene.camera=next(c for c in scene.objects if c.type=='CAMERA' and c.name.startswith(sys.argv[5]))
    cam=scene.camera
    print(f'Frame {scene.frame_current}, lens {cam.data.lens:.2f} mm; {len(scene.objects)} objects',flush=True)
    scene.render.threads_mode='FIXED'
    scene.render.threads=3
    scene.cycles.device='CPU'
    scene.cycles.samples=samples
    scene.cycles.use_denoising=True
    scene.cycles.texture_limit_render='1024'
    scene.cycles.max_bounces=3
    scene.cycles.use_light_tree=False
    scene.render.resolution_percentage=100
    scene.render.resolution_x=width
    scene.render.resolution_y=round(width*9/16)
    scene.render.image_settings.file_format='JPEG'
    scene.render.image_settings.quality=95
    scene.render.filepath=str(SCRATCH/f'editor-{n:02d}-{cam.name[0]}-{scene.frame_current}.jpg')
    bpy.ops.render.render(write_still=True)


if __name__=='__main__':
    inspect(int(sys.argv[1]),float(sys.argv[2]) if len(sys.argv)>2 else None,
        int(sys.argv[3]) if len(sys.argv)>3 else 640,int(sys.argv[4]) if len(sys.argv)>4 else 3)

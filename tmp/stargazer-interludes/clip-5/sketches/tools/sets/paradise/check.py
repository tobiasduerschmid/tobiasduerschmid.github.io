"""A low-memory Cycles proof at a chosen film time from the saved 3D cut."""
import sys
from pathlib import Path
import bpy
from stagecraft import FILE, SCRATCH


def check(time,part='all',width=640,samples=4):
    source=FILE if part=='all' else SCRATCH/(part+'.blend')
    bpy.ops.wm.open_mainfile(filepath=str(source),load_ui=False)
    for lib in bpy.data.libraries:
        if not Path(bpy.path.abspath(lib.filepath)).exists(): raise FileNotFoundError(lib.filepath)
    frame=round(time*24)
    render=next(scene for scene in bpy.data.scenes if scene.name.startswith('17 · '+
        ('Into Paradise' if part=='all' else dict(orbit='Orbit',reef='Reef',sea='Surface')[part])))
    for scene in bpy.data.scenes:
        scene.render.threads_mode='FIXED'
        scene.render.threads=3
        scene.render.resolution_percentage=100
        scene.render.resolution_x=width
        scene.render.resolution_y=round(width*9/16)
        scene.render.image_settings.file_format='JPEG'
        scene.render.image_settings.quality=96
        scene.cycles.device='CPU'
        scene.cycles.samples=samples
        scene.cycles.preview_samples=samples
        scene.cycles.use_denoising=True
        scene.cycles.texture_limit_render='1024'
        scene.cycles.max_bounces=3
        scene.cycles.use_light_tree=False
    bpy.context.window.scene=render
    # Seek only the actual output. Scene strips must resolve their own cameras.
    render.frame_set(frame)
    render.render.filepath=str(SCRATCH/f'{part}-{frame}.jpg')
    print(render.name,frame,render.render.filepath,flush=True)
    if 'FINISHED' not in bpy.ops.render.render(write_still=True): raise RuntimeError('Preview cancelled')


if __name__=='__main__':
    check(float(sys.argv[1]),sys.argv[2] if len(sys.argv)>2 else 'all',
          int(sys.argv[3]) if len(sys.argv)>3 else 640,int(sys.argv[4]) if len(sys.argv)>4 else 4)

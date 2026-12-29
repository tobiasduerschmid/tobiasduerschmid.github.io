"""Tiny CPU checks of the native cameras. Run with the shared heavy lock."""

import sys
from pathlib import Path
import bpy

from measurements import EDIT, MOVIES, Run, STILLS

HERE=Path(__file__).resolve().parent
FOLDER=HERE.parents[3]/'film/blender/farewell'
CHECKS=HERE.parents[3]/'study/keylight/farewell-native'


def proof_settings(scene):
    scene.render.engine='CYCLES'
    scene.render.threads_mode='FIXED'
    scene.render.threads=5
    scene.cycles.device='CPU'
    scene.cycles.samples=3
    scene.cycles.max_bounces=3
    scene.cycles.use_denoising=True
    scene.render.resolution_percentage=100
    scene.render.resolution_x=352
    scene.render.resolution_y=198
    scene.render.image_settings.file_format='JPEG'
    scene.render.image_settings.quality=91


def render(key,seconds):
    CHECKS.mkdir(parents=True,exist_ok=True)
    master=key=='cut'
    run=Run('19' if master else key)
    name=EDIT if master else MOVIES[key]
    bpy.ops.wm.open_mainfile(filepath=str(FOLDER/(name+'.blend')),load_ui=False)
    scene=bpy.context.scene
    proof_settings(scene)
    if master:
        # Use transient copies to reduce the preview resolution of every
        # live strip, even if its source file is linked read-only.
        for strip in scene.sequence_editor.strips:
            if strip.type!='SCENE':continue
            preview=strip.scene.copy()
            proof_settings(preview)
            strip.scene=preview
        if not seconds:seconds=[253.625]
    for t in seconds or [STILLS[key]]:
        scene.frame_set(run.frame(t))
        scene.render.filepath=str(CHECKS/f'check-{t:.2f}.jpg')
        bpy.ops.render.render(write_still=True)


if __name__=='__main__':
    render(sys.argv[1],[float(t) for t in sys.argv[2:]])

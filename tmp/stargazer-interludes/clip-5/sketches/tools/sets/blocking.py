"""Bake two Blender camera marks and local placement edits for the shared lens.

Use the stored set hierarchy even when an object has been renamed in the editor.
The matrices remain valid at either live or offline mesh resolution.
"""
import sys
import json
import math
from pathlib import Path
import bpy
import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parent))
from coordinates import ASSETS, DOWN, UP, columns


def lens(ob):
    m=DOWN@ob.matrix_world
    aspect=16/9
    return dict(world=columns(m),
                fov=math.degrees(2*math.atan(ob.data.sensor_width/(2*ob.data.lens*aspect))),
                near=ob.data.clip_start,far=ob.data.clip_end,
                focus=ob.data.dof.focus_distance,
                aperture=ob.get('pupil',0) if ob.data.dof.use_dof else 0)


def placements(scene):
    marks=[]
    for ob in scene.objects:
        item=ob.get('stage_id')
        index=ob.get('element')
        if index is not None and ob.parent:
            item=ob.parent.get('stage_id')
        if not item or 'start' not in ob:continue
        change=dict(target=item)
        if not np.allclose(columns(ob.matrix_basis),ob['start'],rtol=2e-5,atol=3e-6):
            change['local']=columns(DOWN@ob.matrix_basis@UP)
        if ob.hide_render: change['visible']=False
        if ob.type=='LIGHT' and 'watts per unit' in ob:
            energy=ob.data.energy/ob['watts per unit']
            if abs(energy-ob['source power'])>.0001:
                change['power']=energy
        if len(change)>1:
            if index is not None:change['index']=index
            marks.append(change)
    return marks


def export(scene):
    cameras={ob.name.split(' ')[0]:lens(ob) for ob in scene.objects if ob.type=='CAMERA'}
    if not {'A','B'}<=set(cameras): raise ValueError('Both camera marks required')
    target=ASSETS/'clip5/sets'/f"{scene['study']}.json"
    data=dict(cameras=cameras,changes=placements(scene))
    target.write_text(json.dumps(data,indent=2)+'\n')
    print(target,len(data['changes']),'placement edits')


if __name__=='__main__':
    for source in sys.argv[1:]:
        bpy.ops.wm.open_mainfile(filepath=str(Path(source).resolve()),load_ui=False)
        export(bpy.context.scene)

"""Reload each saved shot and check the editable motion against the film records."""
from pathlib import Path
import sys
import math

import bpy
import numpy as np

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent),str(HERE.parent/'architect')]
from coordinates import matrix, UP, local, FILES, positions
from measurements import EDIT, MOVIES, Run

folder=FILES/'farewell'


def inspect(key):
    run=Run(key)
    bpy.ops.wm.open_mainfile(filepath=str(folder/(MOVIES[key]+'.blend')),load_ui=False)
    scene=bpy.context.scene
    paths={obj['stage_id']:obj for obj in scene.objects if obj.get('stage_id')}
    if (scene.frame_start,scene.frame_end)!=(run.start,run.end):raise ValueError('Length differs')
    broken=[lib.filepath for lib in bpy.data.libraries if lib.is_missing or not lib.filepath.startswith('//')]
    if broken:raise ValueError('Broken links '+str(broken))
    missing=[obj.name for obj in scene.objects if obj.is_missing or (obj.data and obj.data.is_missing)]
    if missing:raise ValueError('Missing geometry '+str(missing[:8]))
    lenses=run.script['lenses']
    errors=[]
    steps=lenses[::max(1,len(lenses)//14)]+lenses[-1:]
    for frame,world,field,_,_ in steps:
        scene.frame_set(frame)
        camera=scene.camera
        target=UP@matrix(world)
        actual=camera.matrix_world
        angle=math.degrees(2*math.atan(camera.data.sensor_width*9/32/camera.data.lens))
        error=max(abs(s-e) for left,right in zip(actual,target) for s,e in zip(left,right))
        if error>.0001 or abs(angle-field)>.001:raise ValueError(f'Wrong camera {key} at {frame} · {error} m, {angle} vs {field}')
        errors.append(error)
    print(key,'· frames',run.start,run.end,'· largest camera difference',max(errors),'· links',
          [l.filepath for l in bpy.data.libraries])
    for player in run.script['players']:
        actor=paths[player['path']]
        poses=list(run.poses(player))
        if len(actor.data.shape_keys.key_blocks)!=len(poses):raise ValueError('Missing shapes')
        first=poses[0][1]
        if np.mean(np.abs(poses[len(poses)//2][1]-first))<.0005:raise ValueError('Static '+player['role'])
        frame,values=poses[len(poses)//2]
        scene.frame_set(frame)
        fitted=actor.evaluated_get(bpy.context.evaluated_depsgraph_get())
        coords=np.empty(values.size,dtype=np.float32)
        fitted.data.vertices.foreach_get('co',coords)
        error=np.max(np.abs(positions(values).ravel()-coords))
        if error>.00015:raise ValueError(f'Pose lost on {actor.name} at {frame} · error {error}')
    if key in ['22','25']:
        path='s.20.44' if key=='22' else 's.13.44'
        for frame,*values in run.curves[path]['basis'][::12]:
            scene.frame_set(frame)
            expected=local(values).translation
            if (paths[path].matrix_basis.translation-expected).length>.001:raise ValueError('Missed lamp')
        print('Lamp follows its mark')
    if key=='19':
        if not paths['s.32.1'].active_material.node_tree.animation_data:raise ValueError('The answer is static')
        scene.frame_set(run.frame(220.))
        if not paths['s.32.1'].hide_render:raise ValueError('Early answer')
        scene.frame_set(run.frame(225.))
        if paths['s.32.1'].hide_render:raise ValueError('No green answer')
    if key!='23':
        water=paths[run.extras['water']['path']]
        heights=[]
        for frame in [run.start,run.end]:
            scene.frame_set(frame)
            mesh=water.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
            heights.append(np.asarray([v.co.z for v in mesh.vertices]))
        spread=np.max(np.abs(heights[0]-heights[1]))
        if spread<.01:raise ValueError('No motion in the brine')
        print('Brine displaced by',round(spread,4),'metres')
    print(key,'verified')


if __name__=='__main__':
    for key in sys.argv[1:] or MOVIES:inspect(key)

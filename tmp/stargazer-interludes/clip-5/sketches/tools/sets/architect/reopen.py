"""Check that the stored scenes still contain the camera track and linked sets."""

import json
import math
from pathlib import Path
import sys

import bpy

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
from coordinates import FILES, ROOT, matrix, UP, local
from choreography import SOURCE

files={
    '11':'lab/11.blend',
    '12':'lab/12-motion.blend',
    '14':'14-first-light-motion.blend',
    '16':'16-trial-pools-motion.blend',
    '13':'13-hall.blend',
    '15':'15-three-measures.blend',
    '31':'crossing/31 - One flight.blend',
    '34':'crossing/34 - The whirl.blend',
}


def check(key):
    path=FILES/files[key]
    bpy.ops.wm.open_mainfile(filepath=str(path),load_ui=False)
    scene=bpy.context.scene
    track=json.loads((ROOT/'study/keylight/architect'/(key+'-motion.json')).read_text())
    lens=scene.camera
    if not lens or scene.frame_end!=track['count']:
        raise ValueError('Missing taking camera or frame range')
    if key in ('12','14','16'):
        master=path.name.replace('-motion','')
        legal=[lib for lib in bpy.data.libraries if not lib.is_missing and lib.filepath=='//'+master]
        if len(legal)!=1:raise ValueError('Missing source set '+master)
        if not any(ob.animation_data and ob.type!='CAMERA' for ob in scene.objects):
            raise ValueError('Missing animated actors')
    if key in ('31','34'):
        origin=bpy.data.libraries.get(SOURCE.name)
        if not origin or not origin.filepath.startswith('//') or origin.is_missing:
            raise ValueError('Broken source link: '+str([lib.filepath for lib in bpy.data.libraries]))
        if not any(o.type=='MESH' and o.data.name=='Photosphere' for o in scene.objects):
            raise ValueError('No star in the native scene')
    if any(o.is_missing or (o.data and o.data.is_missing) for o in scene.objects):
        raise ValueError('Linked material or object missing')
    frames=track['lenses']
    one=max(1,len(frames)//12)
    position,angle,fov=0.,0.,0.
    for frame,world,vertical,_,_ in frames[::one]+frames[-1:]:
        scene.frame_set(frame)
        actual=lens.matrix_world
        target=UP @ matrix(world)
        position=max(position,(actual.translation-target.translation).length)
        angle=max(angle,1-abs(actual.to_quaternion().dot(target.to_quaternion())))
        current=math.degrees(2*math.atan(lens.data.sensor_width*9/32/lens.data.lens))
        fov=max(fov,abs(current-vertical))
    if position>.01 or angle>.000001 or fov>.01:
        raise ValueError(f'{key}: camera differs by {position} metres, {angle} quaternion residual, {fov} degrees')
    print(f'{key} · {len(scene.objects)} objects · {scene.frame_end} frames',
          f'· largest lens position error {position:.6g} m and field angle error {fov:.5g}°')
    if key in ('12','14','16'):
        parts={o['stage_id']:o for o in scene.objects if 'stage_id' in o}
        main={'12':'s.17','14':'s.16','16':'s.30'}[key]
        light={'12':'s.18','14':'s.3','16':'s.4'}[key]
        changes={o['path']:o for o in track['curves']}
        for frame,*values in changes[main]['basis'][::25]:
            scene.frame_set(frame)
            if (parts[main].matrix_basis.translation-local(values).translation).length>.001:
                raise ValueError('Actor lost its mark')
        for frame,power in changes[light]['power'][::21]:
            scene.frame_set(frame)
            if abs(parts[light].data.energy-power*parts[light]['watts per unit'])>.001:
                raise ValueError('Lamp at the wrong level')
        if key=='14':
            for frame,on in changes['s.32']['visible']:
                scene.frame_set(frame)
                if parts['s.32.0'].hide_render==bool(on):raise ValueError('Missing dark pause')
            sheet=parts['s.32.0'].active_material.node_tree
            if not sheet.animation_data:raise ValueError('Stationary rays')
        print(key,'· actor, optics and sources in sync with the player')
    if key=='11':
        body=next(o for o in scene.objects if o.name=='Working models')
        print('11 ·',len(body.data.vertices),'model stars')
    if key=='31':
        craft=sum(1 for o in scene.objects if o.name.startswith('Vessel ') and o.animation_data)
        print('31 ·',craft,'animated craft')
    if key=='34':
        crew=sum(1 for o in scene.objects if o.name.startswith('Listener ') and o.animation_data)
        print('34 ·',crew,'animated swimmers')


if __name__=='__main__':
    for chosen in sys.argv[1:] or files:
        check(chosen)

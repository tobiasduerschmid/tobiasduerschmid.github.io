"""Pose the foreground characters, then the groups that turn and swim away."""

import bpy
import numpy as np

from assemble import group
from choreography import move
from coordinates import layer, local, positions, skin_maps, triangles


def rig(run,cast):
    for artist in run.script['players']:
        figure=cast.ids[artist['path']]
        desc=run.script['types'][str(artist['level'])]
        indices=run.read(desc['index'],3,'<u4')
        poses=list(run.poses(artist))
        name=artist['role']
        frame0,rest=poses[0]
        source=figure.active_material
        mesh=triangles(name+' · flexible skin',positions(rest),indices)
        layer(mesh,'Surface',run.read(desc['uv'],2),indices)
        skin_maps(mesh,run,desc,indices)
        mesh.materials.append(source)
        figure.data=mesh
        figure.name=name+' · swimming'
        figure.shape_key_add(name='Rest',from_mix=False)
        # One engaged key at each recorded pose. Intermediate positions are
        # blended between the adjacent poses in the same coordinates as skin.
        previous=frame0
        for i,(frame,values) in enumerate(poses[1:],1):
            shape=figure.shape_key_add(name=f'{run.time(frame):.2f} s',from_mix=False)
            shape.data.foreach_set('co',positions(values).ravel())
            shape.value=0.
            shape.keyframe_insert('value',frame=previous)
            shape.value=1.
            shape.keyframe_insert('value',frame=frame)
            if i+1<len(poses):
                shape.value=0.
                shape.keyframe_insert('value',frame=poses[i+1][0])
            previous=frame
        print(name,frame0,'–',previous,len(poses),'fitted poses',len(rest),'vertices')


def templates(source):
    pairs={}
    for model in source.objects:
        if model.type!='MESH' or 'element' not in model or not model.parent:continue
        if not model.active_material or 'Living skin' not in model.active_material.name:continue
        level='near' if len(model.data.vertices)>5000 else 'far'
        pairs.setdefault(level,model.data)
    return pairs


def schools(run,cast,source):
    shapes=templates(source)
    groups=group(cast.scene,'45 · Travelling families' if run.key=='23' else '45 · The gallery')
    count=0
    for row in run.script['schools']:
        swimmers=[]
        for i in range(row['count']):
            body=cast.instances.get((row['path'],i))
            if not body:
                body=bpy.data.objects.new('Swimmer '+str(count+1).zfill(3),shapes[row['style']])
                groups.objects.link(body)
                body['school']=row['path']
                body['element']=i
            swimmers.append(body)
            count+=1
        for frame,block in row['poses']:
            for body,values in zip(swimmers,run.read(block,16),strict=True):
                if np.linalg.norm(values[:3])<.0001:
                    # The school vanishes below the brine. Keep the previous
                    # quaternion at zero scale instead of normalising zero.
                    body.scale=(0,0,0)
                    body.keyframe_insert('scale',frame=frame)
                    continue
                move(body,frame,local(values),scale=True)
    print(count,'individually moving swimmers')

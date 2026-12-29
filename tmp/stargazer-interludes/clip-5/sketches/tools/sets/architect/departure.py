"""31–33. One camera circles the hero ship as the whole fleet takes flight."""

from pathlib import Path
import sys
import math

import bpy

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
from assemble import fresh, group
from coordinates import camera, local
from choreography import CROSSING, frame_of, motion, move, move_camera, save_crossing, sky


def golden_foil(track,far):
    mat=bpy.data.materials['Deposited aluminium'].copy()
    mat.name='Gold reflected by '+('distant sails' if far else 'the near quadrants')
    nodes=mat.node_tree.nodes
    sides=next(n for n in nodes if n.type=='MIX_RGB')
    sides.inputs[1].default_value=(.874,.395,.075,1)
    sides.inputs[2].default_value=(1.,.57,.153,1)
    level=next(n for n in nodes if n.type=='MATH' and n.operation=='MULTIPLY').inputs[1]
    level.default_value=.68
    if far:
        for state in track['poses']:
            frame=state['at']
            t=track['from']+(frame-1)/track['fps']-327.83
            level.default_value=2.15+3.3*math.exp(-30*t*t)
            level.keyframe_insert('default_value',frame=frame)
    return mat


def leaf(obj,gold):
    slot=obj.material_slots[0]
    slot.link='OBJECT'
    slot.material=gold


def hero(scene,parts,track):
    arms=group(scene,'01   /   The unfurling sail')
    centre=bpy.data.objects.new('Four booms deploy',None)
    arms.objects.link(centre)
    for src in [parts[1],parts[2]]:
        for part in src.objects:
            obj=part.copy()
            arms.objects.link(obj)
            if part.name!='Reels and load-bearing collar':
                obj.parent=centre
    gold=golden_foil(track,False)
    for obj in arms.objects:
        if obj.type=='MESH' and obj.data.name.startswith('Quadrant'):
            leaf(obj,gold)
    for state in track['poses']:
        s=state['unfurled']
        centre.scale=(s,s,1)
        centre.keyframe_insert('scale',frame=state['at'])


def ship(collection,model,index,gold):
    owner=bpy.data.objects.new('Vessel '+str(index+1).zfill(3),None)
    collection.objects.link(owner)
    for name in [model,model.replace('Sail','Hull')]:
        obj=bpy.data.objects.new(name,bpy.data.meshes[name])
        collection.objects.link(obj)
        obj.parent=owner
        if name.startswith('Sail'):
            leaf(obj,gold)
    return owner


def departures(scene,track):
    passengers=group(scene,'07   /   Away from home')
    neon=golden_foil(track,True)
    poses=track['poses']
    count=0
    for team,name in enumerate(track['names']):
        for start in range(0,len(poses[0]['groups'][team]),16):
            body=ship(passengers,name,count,neon)
            count+=1
            for state in poses:
                pose=local(state['groups'][team][start:start+16])
                move(body,state['at'],pose,scale=True)
    passing=group(scene,'07   /   Passing close')
    for index in range(len(poses[0]['flotilla'])):
        body=ship(passing,'Sail   100%',count+index,neon)
        for state in poses:
            move(body,state['at'],local(state['flotilla'][index]),scale=True)
    print(count,'distant departures and',len(poses[0]['flotilla']),'passing craft')


def build():
    scene=fresh()
    scene.name='31–33   /   The light of their own star'
    scene.unit_settings.system='METRIC'
    scene.render.engine='CYCLES'
    scene.cycles.samples=48
    scene.cycles.use_denoising=True
    scene.render.resolution_x=3840
    scene.render.resolution_y=2160
    scene.render.resolution_percentage=100
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    track=motion(scene,'31')
    parts=sky(scene,including_ship=True)
    hero(scene,parts,track)
    departures(scene,track)
    rack=group(scene,'00   /   Taking camera')
    _,world,fov,focus,aperture=track['lenses'][0]
    lens=dict(world=world,fov=fov,aspect=16/9,focus=focus,aperture=aperture,near=.75,far=800000)
    eye=camera(scene,rack,lens,'Camera   /   One flight')
    move_camera(eye,track)
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.clip_end=800000
            space.region_3d.view_perspective='CAMERA'
            space.overlay.show_overlays=False
            space.shading.color_type='MATERIAL'
    scene.frame_set(frame_of(track,329.77))
    save_crossing(CROSSING/'31 - One flight.blend')


if __name__=='__main__':
    build()

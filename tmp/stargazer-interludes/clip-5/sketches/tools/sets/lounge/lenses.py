"""Bake one animated lens per shot, preserving the empty chair's eyeline."""
import bpy
import numpy as np
from mathutils import Quaternion
from coordinates import UP
from curves import trace
from furnishings import convert


def cameras(scene, moves, traveller):
    group = bpy.data.collections['02 • Photography']
    basis = UP.to_quaternion()
    for shot in moves.shots:
        number = shot['number']
        role = shot.get('person') or shot['view']
        label = f'{number:02} • {role}'
        marker = scene.timeline_markers.new(label, frame=shot['first'])
        if number == 75:
            marker.camera = traveller
            continue
        select = moves.selection(shot)
        t = moves.frames[select]
        track = moves.stage['lens'][select]
        data = bpy.data.cameras.new(label)
        obj = bpy.data.objects.new(label, data)
        group.objects.link(obj)
        data.display_size = .057
        data.clip_start, data.clip_end = .015, 85.
        data.sensor_width = 36.
        data.dof.use_dof = True
        data.dof.aperture_blades = 9
        obj.rotation_mode = 'QUATERNION'
        rot = [tuple(basis @ Quaternion((w,x,y,z))) for x,y,z,w in track[:, 3:7]]
        trace(obj, 'location', t, convert(track[:, :3]))
        trace(obj, 'rotation_quaternion', t, rot)
        trace(data, 'lens', t, 18.*9./16./np.tan(.5*np.radians(track[:, 7])))
        trace(data.dof, 'focus_distance', t, track[:, 9])
        trace(data.dof, 'aperture_fstop', t, np.clip(.91/np.maximum(.03, track[:, 8]), 1.8, 32.))
        marker.camera = obj
        obj['Absolute start'] = shot['from']
        obj['Film view'] = shot['view']
        obj['Shot'] = number
        if number == 58:
            scene.camera = obj
    markers = [m for m in scene.timeline_markers if m.camera]
    if len(markers) != len(moves.shots):
        raise ValueError('Wrong number of camera markers')
    scene.camera.data.show_passepartout = True
    scene.camera.data.passepartout_alpha = 1.

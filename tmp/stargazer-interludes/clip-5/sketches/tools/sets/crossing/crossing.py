"""Clip 5 • 33. Run through sketches/tools/models/blend.sh light."""

from pathlib import Path
import json
from subprocess import check_output
import sys
import bpy
import numpy as np
from mathutils import Matrix, Vector

from atelier import place, section, WEB_FROM_SET, unit
from surface import palette
from hull import CLIP, vessel
from canopy import sail
from deployer import mechanism
from night import galaxy
from fleet import flotilla
from transfer import for_player

OUTPUT = CLIP / 'film/blender/crossing/33 - Every way.blend'
PLAN = json.loads(check_output(['node', str(Path(__file__).with_name('source-cathedral.mjs')), '--plan']))
SUN = np.array(WEB_FROM_SET.inverted().to_3x3()) @ (300000.*unit(np.asarray(PLAN['way'])))
HALF_ANGLE = PLAN['halfDegrees']


def observation(group, name, eye, aim, *, fov=39., roll=0., focus=None):
    data = bpy.data.cameras.new(name)
    data.clip_start = .35
    data.clip_end = 800000
    data.lens = data.sensor_width*9/32 / np.tan(np.radians(fov)/2)
    data.sensor_fit = 'HORIZONTAL'
    data.dof.focus_distance = focus or np.linalg.norm(np.array(aim) - eye)
    camera = place(group, data)
    camera['shot'] = name
    back = unit(np.array(eye) - aim)
    east = unit(np.cross([0., -1., 0.], back))
    north = unit(np.cross(back, east))
    camera.matrix_world = Matrix.Translation(eye) @ Matrix([east, north, back]).transposed().to_4x4() @ Matrix.Rotation(np.radians(roll), 4, 'Z')
    return camera


def cameras():
    group = section('00   /   Camera positions')
    primary = observation(group, 'quadrants', [3950., -390., 3580.], [2100., -365., 125.], roll=-11., fov=54.)
    observation(group, 'horizon', [3150., -715., 1953.], [1870., -372., 138.], roll=-18., fov=61.)
    observation(group, 'vessel', [183., -64., -28.], [0., 0., 95.], roll=15., fov=48.)
    observation(group, 'prow', [109., -45., -62.], [0., 0., 63.], roll=21., fov=37.)
    observation(group, 'glass', [52., -19., 54.], [0., 0., 20.], roll=30., fov=35.)
    observation(group, 'forepeak', [23., -5., 88.], [10., -2., 88.], roll=2., fov=41.)
    observation(group, 'window', [35., -6., -24.], [0., 0., 12.], roll=29., fov=42.)
    observation(group, 'wing', [2370., -190., -75.], [1971., 63., 165.], roll=-19., fov=46.)
    observation(group, 'gold', [2489., 0., -3190.], [0., -50., 164.], roll=-25., fov=56.)
    observation(group, 'fleet', [8170., -544., 8543.], [5210., -188., 164.], roll=-13., fov=53.)
    observation(group, 'pilot', [212., -39., 16.], [0., 0., 105.], roll=11., fov=47.)
    observation(group, 'post', [41., -47., 101.], [0., 0., 150.], roll=13., fov=54.)
    observation(group, 'face', [1200., -2180., -2940.], [-220., -565., 164.], roll=-26., fov=54.)
    observation(group, 'front', [60., -2740., -2850.], [-380., -602., 164.], roll=-8., fov=54.)
    observation(group, 'edge', [2081., 213., -296.], [1750., -146., 151.], roll=-19., fov=46.)
    observation(group, 'aft', [139., -48., -75.], [0., 0., 76.], roll=29., fov=32.)
    return primary


def sun_and_night(scene):
    group = section('08   /   Light from home')
    scene.world = bpy.data.worlds.new('Cobalt night')
    galaxy(scene.world, scene.camera)
    scene['sun'] = [*(np.array(WEB_FROM_SET.to_3x3()) @ SUN), HALF_ANGLE]
    for name, power, color, axis in [
            ('The star', 9., (1., .763, .413), Vector(SUN).to_track_quat('Z','Y').to_euler()),
            ('The sail above the hull', 1.72, (1., .65, .43), (.17, 1.15, 0.))]:
        data = bpy.data.lights.new(name, 'SUN')
        data.color = color
        data.energy = power
        data.angle = np.radians(HALF_ANGLE)
        lamp = place(group, data)
        lamp.rotation_euler = axis
        lamp.location = [15., 0., 28.]


def set_up():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = '33   /   Every way'
    scene.unit_settings.system = 'METRIC'
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 64
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 3840
    scene.render.resolution_y = 2160
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.render.image_settings.file_format = 'PNG'
    scene.camera = cameras()
    sun_and_night(scene)
    bpy.context.view_layer.update()
    return scene


def make():
    scene = set_up()
    palette()
    objects = [*sail(), *mechanism(), *vessel(), *flotilla(scene.camera, SUN, HALF_ANGLE)]
    for obj in objects:
        obj.data['crossing'] = True
    scene.camera = bpy.data.objects['gold']
    if '--quick' not in sys.argv:
        from cathedral import cathedral
        cathedral(SUN, HALF_ANGLE)
        for area in bpy.context.screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.clip_end = 800000
                space.region_3d.view_perspective = 'CAMERA'
                space.overlay.show_overlays = False
                space.shading.color_type = 'MATERIAL'
        bpy.context.preferences.filepaths.save_version = 0
        temporary = OUTPUT.with_name(OUTPUT.stem+' - build.blend')
        bpy.ops.wm.save_as_mainfile(filepath=str(temporary), compress=True)
        temporary.replace(OUTPUT)
    for_player()


if __name__ == '__main__':
    if '--export' in sys.argv:
        bpy.ops.wm.open_mainfile(filepath=str(OUTPUT))
        for_player()
    else:
        make()

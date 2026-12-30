"""Path-traced pictures of a packet folder from several sides (Blender's own hair shading):
  blend.sh gpu sketches/tools/sets/groom/salon/cycles.py sophia out.jpg [--packets folder] [--views "0,0;90,0;180,20"] [--size 700] [--samples 16]
"""
from argparse import ArgumentParser
from pathlib import Path
import math
import sys

import bpy
from mathutils import Vector
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent.parent), str(HERE.parent.parent/'cast'), str(HERE.parent)]
import crew
import groom


def aim(obj, location, target):
    obj.location = location
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat('-Z', 'Y').to_euler()


def studio(scene, centre):
    camera = bpy.data.cameras.new('Still')
    lens = bpy.data.objects.new('Still', camera)
    scene.collection.objects.link(lens)
    camera.lens = 83.
    camera.clip_start = .001
    scene.camera = lens
    for name, warmth, xyz, watt, size in (
            ('Key', (1., .9, .8), (.5, -.6, .45), 60., .5), ('Fill', (.8, .9, 1.), (-.6, -.5, .1), 18., .7),
            ('Rim', (.6, .85, 1.), (-.35, .6, .35), 40., .3)):
        light = bpy.data.lights.new(name, 'AREA')
        ob = bpy.data.objects.new(name, light)
        scene.collection.objects.link(ob)
        aim(ob, centre+Vector(xyz), centre)
        light.shape = 'DISK'; light.size = size; light.energy = watt; light.color = warmth
    scene.world = bpy.data.worlds.new('Groom')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (.03, .045, .06, 1.)
    scene.view_settings.view_transform = 'AgX'


ap = ArgumentParser()
ap.add_argument('key'); ap.add_argument('out', type=Path)
ap.add_argument('--packets', type=Path, default=groom.ASSETS.parent/'groom-salon')
ap.add_argument('--views', default='0,0;40,0;90,0;180,15;-90,0;0,60')
ap.add_argument('--size', type=int, default=640); ap.add_argument('--samples', type=int, default=16)
args = ap.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else None)
groom.ASSETS = args.packets
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
member = crew.load(scene, args.key)
fitted = np.load(args.packets/(args.key+'-neutral.npy')).astype('f4')
member.head.data.vertices.foreach_set('co', fitted.ravel())
member.head.data.update()
groom.attach(member)
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.use_denoising = True
scene.cycles.samples = args.samples; scene.cycles.max_bounces = 4; scene.render.threads_mode = 'FIXED'; scene.render.threads = 4
scene.render.resolution_x = scene.render.resolution_y = args.size; scene.render.image_settings.file_format = 'JPEG'
centre = member.rig.data.bones['head'].head_local+Vector((0., -.01, .07))
studio(scene, centre)
pivot = bpy.data.objects.new('Lights', None); scene.collection.objects.link(pivot); pivot.location = centre
for ob in scene.objects:
    if ob.type == 'LIGHT':
        world = ob.matrix_world.copy(); ob.parent = pivot; ob.matrix_world = world
for n, view in enumerate(args.views.split(';')):
    yaw, pitch = map(float, view.split(','))
    u, p = math.radians(yaw), math.radians(pitch)
    aim(scene.camera, centre+Vector((math.sin(u)*math.cos(p), -math.cos(u)*math.cos(p), math.sin(p)))*1.05, centre)
    pivot.rotation_euler = (0, 0, u)    # the lights go round with the camera
    scene.render.filepath = str(args.out.with_suffix('.%d.jpg' % n))
    bpy.ops.render.render(write_still=True)

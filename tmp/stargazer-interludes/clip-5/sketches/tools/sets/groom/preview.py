"""A static inspection light for the full-density groom, using the supplied neutral rig."""
from argparse import ArgumentParser
from pathlib import Path
import math
import sys

import bpy
from mathutils import Vector, Matrix
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent),str(HERE.parent / 'cast')]
import crew
import groom
from conform import inspection_fit


def aim(obj,location,target):
    obj.location = location
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()


def studio(scene,member,yaw):
    centre = member.rig.data.bones['head'].head_local + Vector((0.,-.03,.039))
    u = math.radians(yaw)
    camera = bpy.data.cameras.new('Still')
    lens = bpy.data.objects.new('Still',camera)
    scene.collection.objects.link(lens)
    camera.lens = 83.
    camera.clip_start = .001
    length = .927 if member.key=='sophia' else 1.041
    aim(lens,centre+Vector((math.sin(u)*length,-math.cos(u)*length,.022)),centre)
    scene.camera = lens
    for name,warmth,xyz,watt,size in (
        ('Bay', (1.,.72,.49), (.355,-.392,.218), 11.4, .30),
        ('Reader', (.69,.86,1.), (-.31,-.508,.18), 4.6,.46),
        ('Reflected lamp', (1.,.42,.168), (.304,.18,.112), 16.,.166),
        ('Window', (.131,.67,1.), (-.293,.18,.15), 13.9,.19)):
        light = bpy.data.lights.new(name,'AREA')
        ob = bpy.data.objects.new(name,light)
        scene.collection.objects.link(ob)
        aim(ob,centre+Vector(xyz),centre)
        light.shape = 'DISK'
        light.size = size
        light.energy = watt
        light.color = warmth
    scene.world = bpy.data.worlds.new('Groom')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (.013,.021,.034,1.)
    scene.view_settings.view_transform = 'AgX'


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('key',choices=('sophia','mara','malik','captain'))
    parser.add_argument('--yaw',default=0,type=float)
    parser.add_argument('--size',default=640,type=int)
    parser.add_argument('--samples',default=5,type=int)
    parser.add_argument('--out',type=Path)
    args = parser.parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    member = crew.load(scene,args.key)
    inspection_fit(member)
    group = groom.attach(member)
    bpy.context.view_layer.update()
    n = sum(len(ob.data.curves) for ob in group.objects if ob.type=='CURVES')
    print(args.key,n,'editable strands in',len(group.objects),'objects',flush=True)
    for ob in group.objects:
        if not np.allclose(np.asarray(ob.matrix_world),np.eye(4),atol=.00001):
            raise ValueError('Head attachment moved in neutral pose '+str(ob.matrix_world))
    if not args.out:
        return
    studio(scene,member,args.yaw)
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.use_light_tree = False
    scene.cycles.use_denoising = True
    scene.cycles.samples = args.samples
    scene.cycles.max_bounces = 4
    scene.cycles.texture_limit_render = '2048'
    scene.render.use_simplify = True
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 4
    scene.render.resolution_x = args.size
    scene.render.resolution_y = args.size
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 97
    scene.render.filepath = str(args.out.resolve())
    bpy.ops.render.render(write_still=True)


if __name__=='__main__':
    main()

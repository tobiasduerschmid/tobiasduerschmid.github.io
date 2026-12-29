"""Render paired static neutral and 25-degree collar-and-head studies in one scene."""
from pathlib import Path
import sys
import bpy
from mathutils import Vector

sys.path.insert(0,str(Path(__file__).resolve().parent))
from cast_rig import turn,rest_arms
from cast_source import ARCHIVE, IDENTITIES


def duplicate(scene,rig):
    pose = rig.copy()
    pose.data = rig.data.copy()
    scene.collection.objects.link(pose)
    for child in rig.children:
        second = child.copy()
        second.parent = pose
        for modifier in second.modifiers:
            if modifier.type=='ARMATURE':
                modifier.object = pose
        scene.collection.objects.link(second)
    return pose


def inspect(key,wardrobe=False):
    name = IDENTITIES[key]
    bpy.ops.wm.open_mainfile(filepath=str(ARCHIVE/(name+'.blend')),load_ui=False)
    scene = bpy.context.scene
    rig = bpy.data.objects[name+' · Rig']
    rest_arms(rig)
    test = duplicate(scene,rig)
    spread = .661 if wardrobe else .29
    rig.location.x = -spread
    test.location.x = spread
    if wardrobe:
        test.rotation_euler.z = 2.61
    turn(test,25.)
    centre = rig.data.bones['head'].head_local.z
    lens = bpy.data.cameras.new('Neutral and 25 degrees')
    lens.type = 'ORTHO'
    lens.ortho_scale = 2.69 if wardrobe else 1.16
    camera = bpy.data.objects.new(lens.name,lens)
    scene.collection.objects.link(camera)
    target = Vector((0.,-.025,(centre+.148)*.5 if wardrobe else centre-.089))
    camera.location = target+Vector((0.,-2.6,.045))
    camera.rotation_euler = (target-camera.location).to_track_quat('-Z','Y').to_euler()
    scene.camera = camera
    scene.render.engine = 'BLENDER_WORKBENCH'
    settings = scene.display.shading
    settings.color_type = 'MATERIAL'
    settings.light = 'STUDIO'
    settings.studio_light = 'paint.sl'
    settings.show_shadows = True
    settings.show_cavity = True
    settings.cavity_type = 'BOTH'
    settings.show_object_outline = False
    settings.background_type = 'WORLD'
    scene.world = scene.world or bpy.data.worlds.new('Neutral studio')
    scene.world.color = (.022,.028,.047)
    scene.render.resolution_x = 1590 if wardrobe else 1440
    scene.render.resolution_y = 1170 if wardrobe else 760
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 95
    path = ARCHIVE/'checks'/(name+('-fitting.jpg' if wardrobe else '-25.jpg'))
    path.parent.mkdir(exist_ok=True,parents=True)
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True,scene=scene.name)


if __name__=='__main__':
    args = sys.argv[sys.argv.index('--')+1:]
    for key in [a for a in args if a in IDENTITIES] or IDENTITIES:
        inspect(key)
        if '--fitting' in args:
            inspect(key,True)

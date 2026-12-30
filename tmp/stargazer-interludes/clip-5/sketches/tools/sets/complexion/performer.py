"""Pack a portable, posed crew collection independently of its portrait stage."""

import bpy

from assemble import save
from cast_seated import DIRECTORY
from hand_surface import tint


def centre_stage(scene, member):
    # Calibration puts the skull at the camera mark. Transform the whole
    # scene to actor space so an appended rig stands upright at the origin.
    bpy.context.view_layer.update()
    back = member.rig.matrix_world.inverted()
    for obj in scene.objects:
        if not obj.parent:
            obj.matrix_world = back @ obj.matrix_world
    bpy.context.view_layer.update()
    for area in bpy.context.screen.areas if bpy.context.screen else ():
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.region_3d.view_perspective = 'CAMERA'
            space.overlay.show_overlays = False
            space.clip_start = .005
            space.shading.color_type = 'MATERIAL'


def prepare_asset(scene, member, path):
    centre_stage(scene, member)
    if (DIRECTORY/(member.key+'-palms.npz')).is_file():
        tint(member)
    group = member.group
    group.asset_mark()
    group.asset_data.description = (
        f'{group.name} in costume. Place the armature, pose the neck and eyes, '
        'and key the head shapes. The collection excludes the portrait lights and lens.'
    )
    for label in ('Stargazer', 'Crew', 'Rigged', 'MetaHuman'):
        group.asset_data.tags.new(label)
    group['Performer'] = member.key
    group['Control mesh'] = member.head.name
    group['Armature'] = member.rig.name
    group['Speech'] = 'Use only coefficients from this actor’s matching dialogue bank.'
    scene.name = group.name+' · Portrait'
    scene.render.threads_mode = 'AUTO'
    scene.render.image_settings.color_depth = '16'
    scene.render.filepath = '//'+group.name+'.png'
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 3
    scene.cycles.transmission_bounces = 6
    scene.cycles.transparent_max_bounces = 12
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = .007
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = member.head
    member.head.select_set(True)
    save(path.resolve())

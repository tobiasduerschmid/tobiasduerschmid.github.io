"""Blender collections are the source of the garden's models, camera, lights and placement."""
import math
from pathlib import Path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[4]
STUDIO = ROOT / "film/blender/garden"
MODEL = ROOT / "sketches/assets/models"
ORIGIN = Vector((9., -62.3, -22.2))


def place(x, y, z):
    """Local shot coordinates, Y up in the player, Z up in Blender."""
    return ORIGIN + Vector((x, -z, y))


def named_group(scene, name):
    parent = scene.collection if isinstance(scene, bpy.types.Scene) else scene
    group = bpy.data.collections.new(name)
    parent.children.link(group)
    return group


def create_scene(number, color):
    scene = bpy.data.scenes.new(str(number))
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.volume_bounces = 0
    scene.cycles.sample_clamp_indirect = 3.
    scene.render.resolution_x = 3840
    scene.render.resolution_y = 2160
    scene.render.resolution_percentage = 100
    scene.render.fps = 24
    scene.render.image_settings.file_format = 'PNG'
    scene.render.film_transparent = False
    scene.unit_settings.system = 'METRIC'
    world = bpy.data.worlds.new('Water above '+scene.name)
    scene.world = world
    world.use_nodes = True
    sky = world.node_tree.nodes.get('Background')
    sky.inputs['Color'].default_value = (*color, 1)
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.cursor.location = ORIGIN
    return scene


def lens(scene, group, eye, aim, *, fov, aperture, focus, main=True):
    name = 'Garden | '+scene.name+(' | Camera' if main else ' | Parallax check')
    data = bpy.data.cameras.new(name)
    data.sensor_fit = 'HORIZONTAL'
    data.lens = .5*data.sensor_width*(9/16)/math.tan(math.radians(fov)/2)
    data.clip_start = .025
    data.clip_end = 300.
    data.dof.use_dof = True
    data.dof.focus_distance = focus
    data.dof.aperture_fstop = max(1.35, .99/aperture)
    data['aperture'] = aperture
    cam = bpy.data.objects.new(name, data)
    cam.location = place(*eye)
    cam.rotation_euler = (place(*aim)-cam.location).to_track_quat('-Z', 'Y').to_euler()
    group.objects.link(cam)
    if main:
        scene.camera = cam
    return cam


def light(group, name, at, *, kind='POINT', target=None, tint, intensity, size=.15, falloff=40., wide=.35,
          edge=.56, shadow=0, multiplier=1.):
    data = bpy.data.lights.new(name, kind)
    data.color = tint
    factor = 1. if kind == 'SUN' else 4.*math.pi
    data.energy = intensity*factor*multiplier
    data['power_scale'] = factor*multiplier
    data['shadow_size'] = shadow
    data['reach'] = falloff
    if kind != 'SUN':
        data.shadow_soft_size = size
    else:
        data.angle = math.radians(2.5)
    if kind == 'SPOT':
        data.spot_size = 2.*wide
        data.spot_blend = edge
    obj = bpy.data.objects.new(name, data)
    obj.location = place(*at)
    if target is not None:
        obj.rotation_euler = (place(*target)-obj.location).to_track_quat('-Z', 'Y').to_euler()
    group.objects.link(obj)
    return obj


def make_material(name, *, roughness=.56, metal=0., transmission=0., bump=.06, glow=0.):
    """Pigment and mask are local to the model so every linked instance carries its structure."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    link = material.node_tree.links.new
    base = nodes.get('Principled BSDF')
    base.inputs['Roughness'].default_value = roughness
    base.inputs['Metallic'].default_value = metal
    base.inputs['IOR'].default_value = 1.42
    pigment = nodes.new('ShaderNodeVertexColor')
    pigment.layer_name = 'color'
    pigment.location = (-930, 245)
    link(pigment.outputs['Color'], base.inputs['Base Color'])
    if name=='Moon silk':
        base.inputs['Coat Weight'].default_value = .19
        base.inputs['Coat Roughness'].default_value = .28
        base.inputs['Thin Film Thickness'].default_value = 318.
        base.inputs['Thin Film IOR'].default_value = 1.29
    if glow:
        link(pigment.outputs['Color'], base.inputs['Emission Color'])
        base.inputs['Emission Strength'].default_value = glow
    if bump:
        surface_grain(nodes, link, base, bump)
    if transmission:
        scatter(nodes, link, base, pigment, transmission)
    material['roughness'] = roughness
    material['metalness'] = metal
    material['transmission'] = transmission
    material['glow'] = glow
    return material


def surface_grain(nodes, link, base, strength):
    texture = nodes.new('ShaderNodeTexNoise')
    texture.location = (-700, -190)
    texture.inputs['Scale'].default_value = 288.
    texture.inputs['Detail'].default_value = 3.2
    coords = nodes.new('ShaderNodeTexCoord')
    coords.location = (-925, -190)
    link(coords.outputs['Object'], texture.inputs['Vector'])
    normal = nodes.new('ShaderNodeBump')
    normal.location = (-414, -157)
    normal.inputs['Strength'].default_value = strength
    normal.inputs['Distance'].default_value = .0015
    link(texture.outputs['Fac'], normal.inputs['Height'])
    link(normal.outputs['Normal'], base.inputs['Normal'])


def scatter(nodes, link, base, pigment, weight):
    output = nodes.get("Material Output")
    output.location.x = 590
    thin = nodes.new('ShaderNodeBsdfTranslucent')
    thin.location = (-40, 525)
    link(pigment.outputs['Color'], thin.inputs['Color'])
    mix = nodes.new('ShaderNodeMixShader')
    mix.location = (340, 350)
    mix.inputs[0].default_value = weight
    link(base.outputs[0], mix.inputs[1])
    link(thin.outputs[0], mix.inputs[2])
    link(mix.outputs[0], output.inputs['Surface'])


class Library:
    """One mesh per archetype. Model collection is hidden, linked copies belong to editable sets."""

    def __init__(self):
        self.index = {}
        self.group = bpy.data.collections.new('Garden | Models')
        self.group.hide_render = True
        self.group.hide_viewport = True

    def add(self, name, sculpt, material, *, bundle='base'):
        obj = bpy.data.objects.new(name, sculpt.make(name, material))
        obj['bundle'] = bundle
        self.group.objects.link(obj)
        self.index[name] = obj
        return obj

    def instance(self, group, name, location, *, scale=1., rotation=(0., 0., 0.), label=None):
        mesh = self.index[name].data
        obj = bpy.data.objects.new(label or name, mesh)
        obj['garden_model'] = name
        obj.location = location
        obj.rotation_euler = rotation
        obj.scale = (scale, scale, scale) if isinstance(scale, (float, int)) else scale
        group.objects.link(obj)
        return obj

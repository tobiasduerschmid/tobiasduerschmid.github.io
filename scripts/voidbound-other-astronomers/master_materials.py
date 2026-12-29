"""Blender look development for the parts in the recording archive.

These are editable Principled materials for the artist's view of each
model. The film still uses its animated skin, optics and immersion shaders.
"""
from dataclasses import dataclass

import bpy
import numpy as np

from master_files import TEXTURES
from master_surface import smooth


@dataclass(frozen=True)
class Finish:
    color: tuple
    metal: float
    rough: float
    coat: float = 0
    emission: float = 0
    transmission: float = 0


FINISHES = {
    'brass': Finish((.824,.474,.166), .70,.23,.20),
    'bronze': Finish((.39,.157,.051), .84,.34,.12),
    'black': Finish((.008,.018,.037), .48,.32),
    'shell': Finish((.006,.117,.188), .39,.31,.70),
    'vanes': Finish((.017,.089,.226), .46,.43),
    'glass': Finish((.64,.89,.97), .01,.058,.31,transmission=.96),
    'lumens': Finish((.09,.80,1.), 0,.18,.33,emission=3.1),
    'tally': Finish((1.,.06,.009), .02,.26,.7,emission=4.6),
    'amber': Finish((1.,.46,.09), .12,.26,.2,emission=2.8),
    'builder': Finish((.024,.116,.176), .08,.41,.16),
    'suit': Finish((.062,.181,.223), .44,.27,.60),
    'stone': Finish((.053,.087,.121), .03,.68),
    'sand': Finish((.41,.32,.20), 0,.83),
    'ice': Finish((.134,.36,.46), .044,.22,.23,transmission=.27),
    'kelp': Finish((.040,.22,.118), 0,.35,.3),
    'coral': Finish((.012,.23,.24), .02,.31,.28),
    'nacre': Finish((.47,.57,.44), .21,.25,.35),
    'old nacre': Finish((.42,.36,.26), .03,.43,.15),
    'alloy': Finish((.17,.245,.287), .76,.28,.12),
    'ceramic': Finish((.48,.64,.69), .17,.21,.5),
}


def material_name(family, part, source):
    name = part.name
    if family == 'recording-camera':
        return name
    if family == 'listeners-fan' and name in ('drop', 'marks'):
        return 'amber'
    if family == 'listeners-fan' and name == 'pits':
        return 'nacre'
    if family == 'deep-ice' and name == 'harps':
        return 'glass'
    if family == 'launch-cradle' and name == 'ground':
        return 'stone'
    if family == 'glass-world':
        return 'nacre' if name == 'shell' else 'brass' if name in ('combs', 'net') else 'bronze'
    if family == 'ship':
        return source['meshes'][int(name)]['surface']
    if family in ('recording-swimmer', 'builder'):
        return 'builder'
    if family in ('glass-plate',) or name in ('panes', 'panes-clear', 'glass'):
        return 'glass'
    if name.endswith('Lens'):
        return 'lumens'
    if 'shine' in part.layers or name in ('sky', 'lamp', 'slits'):
        return 'amber'
    if family == 'reef-life':
        return 'kelp' if name.startswith(('kelp', 'tuft')) else 'stone' if name.startswith('boulder') else 'coral'
    if family == 'reef-ground':
        return 'sand' if name == 'sand' else 'stone'
    if family == 'reef-city' and name.startswith('old-'):
        return 'old nacre'
    if family == 'tide-things':
        return 'stone' if name.startswith('stone-') else 'nacre'
    if family in ('deep-ceiling', 'deep-wall') or name.startswith(('spear', 'pillar')):
        return 'ice'
    if family in ('lantern-inside', 'lantern-outside', 'reef-city', 'reef-road'):
        return 'nacre' if name.startswith(('panes-', 'seed-', 'globes')) else 'bronze'
    if family in ('builder-band', 'listeners-fan'):
        return 'brass'
    if family == 'suit':
        return 'alloy' if name in ('gear', 'cuffs') else 'suit'
    return 'alloy'


def node(tree, kind, x, y):
    result = tree.nodes.new(kind)
    result.location = x, y
    return result


def texture(tree, name, y=270, *, color=False):
    tex = node(tree, 'ShaderNodeTexImage', -870, y)
    image = bpy.data.images.load(str(TEXTURES/f'{name}.webp'), check_existing=True)
    if not color:
        image.colorspace_settings.name = 'Non-Color'
        image.alpha_mode = 'CHANNEL_PACKED'
    if not image.packed_file:
        image.pack()
        image.filepath_raw = '//textures/' + image.name
    tex.image = image
    return tex


def attribute(tree, name, y):
    layer = node(tree, 'ShaderNodeAttribute', -810, y)
    layer.attribute_name = name
    return layer


def painted(tree, bsdf, paint, surface):
    """Rebuild the film's linear albedo, metal fraction and roughness from its packed masks."""
    hue = attribute(tree, paint, 360)
    gamma = node(tree, 'ShaderNodeGamma', -430, 360)
    gamma.inputs['Gamma'].default_value = 2
    tree.links.new(hue.outputs['Color'], gamma.inputs['Color'])
    tree.links.new(gamma.outputs['Color'], bsdf.inputs['Base Color'])
    finish = attribute(tree, surface, 30)
    separate = node(tree, 'ShaderNodeSeparateColor', -430, 30)
    tree.links.new(finish.outputs['Color'], separate.inputs[0])
    if paint == 'skin':
        tree.links.new(hue.outputs['Alpha'], bsdf.inputs['Metallic'])
        tree.links.new(separate.outputs[0], bsdf.inputs['Roughness'])
    else:
        tree.links.new(separate.outputs[2], bsdf.inputs['Metallic'])
        tree.links.new(finish.outputs['Alpha'], bsdf.inputs['Roughness'])


def hull(tree, bsdf, name):
    tone = texture(tree, f'ship-{name}-colour', color=True)
    tree.links.new(tone.outputs['Color'], bsdf.inputs['Base Color'])
    finish = texture(tree, f'ship-{name}-finish', -80)
    channels = node(tree, 'ShaderNodeSeparateColor', -470, -80)
    tree.links.new(finish.outputs['Color'], channels.inputs[0])
    tree.links.new(channels.outputs[0], bsdf.inputs['Roughness'])
    tree.links.new(channels.outputs[1], bsdf.inputs['Metallic'])


def skin_tones(mesh, part):
    """Rest-space belly and fingertip masks stay attached during posing."""
    p = part.positions.copy()
    p[:, 0] = abs(p[:, 0])
    hand = p - np.array([.49138, -.38145, -.70744])
    limb = part.layers['uv'][:, 0].astype(float)
    if part.normalized['uv']:
        limb /= np.iinfo(part.layers['uv'].dtype).max
    limb = limb >= .634
    tip = limb * (hand[:, 2] < .05) * smooth(.20, .37, np.linalg.norm(hand, axis=1))
    belly = smooth(.22, -.42, part.normals[:, 1])*(1.-.72*limb)
    tones = np.empty((len(p), 4), np.float32)
    tones[:, :3] = (.24,.19,.135)
    tones[:, 3] = np.maximum(.85*belly, .58*tip)
    layer = mesh.color_attributes.new('Undercoat', 'FLOAT_COLOR', 'POINT')
    layer.data.foreach_set('color', tones.ravel())


def pigment(tree, bsdf):
    dyes = texture(tree, 'builder-pigment', 630)
    channels = node(tree, 'ShaderNodeSeparateColor', -570, 630)
    tree.links.new(dyes.outputs[0], channels.inputs[0])
    bands = node(tree, 'ShaderNodeValToRGB', -360, 630)
    ramp = bands.color_ramp
    ramp.elements[0].color = (.061,.32,.39,1)
    ramp.elements[1].color = (.002,.006,.014,1)
    ramp.elements.new(.46).color = (.011,.066,.130,1)
    tree.links.new(channels.outputs[0], bands.inputs['Fac'])
    mask = attribute(tree, 'Undercoat', 315)
    tint = node(tree, 'ShaderNodeMixRGB', -330, 315)
    tree.links.new(mask.outputs['Alpha'], tint.inputs[0])
    tree.links.new(bands.outputs[0], tint.inputs[1])
    tree.links.new(mask.outputs['Color'], tint.inputs[2])
    tree.links.new(tint.outputs[0], bsdf.inputs['Base Color'])
    skin_normals(tree, bsdf)
    bsdf.inputs['Subsurface Weight'].default_value = .09
    bsdf.inputs['Subsurface Scale'].default_value = .003
    bsdf.inputs['Thin Film Thickness'].default_value = 320
    bsdf.inputs['Thin Film IOR'].default_value = 1.34


def skin_normals(tree, bsdf):
    # The film stores red/green tangent slopes, reserving blue for pigment.
    folds = texture(tree, 'builder-relief', 0)
    cells = texture(tree, 'builder-fine', -345)
    uv = node(tree, 'ShaderNodeUVMap', -1300, -350)
    tile = node(tree, 'ShaderNodeVectorMath', -1110, -350)
    tile.operation = 'SCALE'
    tile.inputs['Scale'].default_value = 19.2
    tree.links.new(uv.outputs['UV'], tile.inputs[0])
    tree.links.new(tile.outputs['Vector'], cells.inputs['Vector'])
    mix = node(tree, 'ShaderNodeMixRGB', -575, -60)
    mix.inputs[0].default_value = .38
    tree.links.new(folds.outputs[0], mix.inputs[1])
    tree.links.new(cells.outputs[0], mix.inputs[2])
    slopes = node(tree, 'ShaderNodeSeparateColor', -580, -320)
    tree.links.new(mix.outputs[0], slopes.inputs[0])
    xyz = node(tree, 'ShaderNodeCombineColor', -360, -340)
    for axis in (0, 1):
        tree.links.new(slopes.outputs[axis], xyz.inputs[axis])
    xyz.inputs[2].default_value = 1.
    normal = node(tree, 'ShaderNodeNormalMap', -335, -70)
    normal.inputs['Strength'].default_value = 1.05
    tree.links.new(xyz.outputs[0], normal.inputs['Color'])
    tree.links.new(normal.outputs[0], bsdf.inputs['Normal'])


def grain(tree, bsdf, scale):
    noise = node(tree, 'ShaderNodeTexNoise', -805, -390)
    noise.inputs['Scale'].default_value = 248
    noise.inputs['Detail'].default_value = 4
    bump = node(tree, 'ShaderNodeBump', -370, -363)
    bump.inputs['Distance'].default_value = .00042*scale
    bump.inputs['Strength'].default_value = .15
    tree.links.new(noise.outputs['Fac'], bump.inputs['Height'])
    tree.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])


def principled(label, finish):
    material = bpy.data.materials.new(label)
    material.diffuse_color = *finish.color, 1.
    material.metallic, material.roughness = finish.metal, finish.rough
    bsdf = material.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = material.diffuse_color
    bsdf.inputs['Roughness'].default_value = finish.rough
    bsdf.inputs['Metallic'].default_value = finish.metal
    bsdf.inputs['Coat Weight'].default_value = finish.coat
    bsdf.inputs['Transmission Weight'].default_value = finish.transmission
    bsdf.inputs['Emission Color'].default_value = material.diffuse_color
    bsdf.inputs['Emission Strength'].default_value = finish.emission
    return material, bsdf


def silk():
    material, bsdf = principled('Fan membrane', Finish((.38,.21,.055), .15,.28,.37,transmission=.13))
    tree = material.node_tree
    veins = texture(tree, 'listeners-web')
    channels = node(tree, 'ShaderNodeSeparateColor', -540, 250)
    tree.links.new(veins.outputs[0], channels.inputs[0])
    nacre = node(tree, 'ShaderNodeValToRGB', -365, 250)
    nacre.color_ramp.elements[0].color = (.028,.20,.265,1)
    nacre.color_ramp.elements[1].color = (.6,.33,.108,1)
    tree.links.new(channels.outputs[2], nacre.inputs[0])
    tree.links.new(nacre.outputs[0], bsdf.inputs['Base Color'])
    bsdf.inputs['Thin Film Thickness'].default_value = 390
    bsdf.inputs['Thin Film IOR'].default_value = 1.38
    bump = node(tree, 'ShaderNodeBump', -345, -50)
    bump.inputs['Strength'].default_value = .26
    bump.inputs['Distance'].default_value = .018
    tree.links.new(channels.outputs[0], bump.inputs['Height'])
    tree.links.new(bump.outputs[0], bsdf.inputs['Normal'])
    return material


def old_nacre(tree, bsdf):
    """Use the same lip, shell and inner wall masks as the film."""
    channels = node(tree, 'ShaderNodeSeparateColor', -610, 300)
    tree.links.new(attribute(tree, 'skin', 300).outputs['Color'], channels.inputs[0])
    index = node(tree, 'ShaderNodeMath', -420, 300)
    index.operation = 'ADD'
    for i in (0, 1):
        tree.links.new(channels.outputs[i], index.inputs[i])
    glaze = node(tree, 'ShaderNodeValToRGB', -210, 300)
    tree.links.new(index.outputs[0], glaze.inputs[0])
    stops = glaze.color_ramp.elements
    stops[0].position, stops[0].color = 159/255, (.68, .50, .29, .21)
    stops[1].position, stops[1].color = 202/255, (.040, .025, .017, .86)
    stops.new(170/255).color = (.42, .36, .26, .51)
    tree.links.new(glaze.outputs['Color'], bsdf.inputs['Base Color'])
    tree.links.new(glaze.outputs['Alpha'], bsdf.inputs['Roughness'])
    bsdf.inputs['Coat Weight'].default_value = .035
    bsdf.inputs['Coat Roughness'].default_value = .43
    bsdf.inputs['Thin Film Thickness'].default_value = 450


def finish_object(obj, family, part, source):
    if family == 'solar-weaver':
        for key in ('ceramic', 'black', 'brass', 'glass', 'amber', 'lumens'):
            obj.data.materials.append(principled(key, FINISHES[key])[0])
        assignments = part.layers['surface'][part.faces[:, 0], 0].astype(np.int32)
        obj.data.polygons.foreach_set('material_index', assignments)
        return
    key = material_name(family, part, source)
    if key == 'builder':
        skin_tones(obj.data, part)
    label = f'{family} · {key}'
    if label not in bpy.data.materials:
        finish = FINISHES.get(key, FINISHES['alloy'])
        material, shader = principled(label, finish)
        configure(material.node_tree, shader, family, key, part)
    obj.data.materials.append(bpy.data.materials[label])


def configure(tree, bsdf, family, key, part):
    if key == 'builder':
        pigment(tree, bsdf)
    elif key == 'old nacre':
        old_nacre(tree, bsdf)
    elif family == 'ship-pod':
        hull(tree, bsdf, 'pod')
    elif family == 'ship' and key in ('plates', 'works', 'bronze', 'deck'):
        hull(tree, bsdf, key)
    elif 'tint' in part.layers and key not in ('glass', 'stone'):
        painted(tree, bsdf, 'tint', 'surface')
    elif 'finish' in part.layers:
        painted(tree, bsdf, 'skin', 'finish')
    if key not in ('glass', 'lumens', 'tally', 'amber', 'builder'):
        grain(tree, bsdf, float(np.ptp(part.positions, axis=0).max()))

"""Editable Blender skin, cornea and enamel for the player's neutral head."""
import bpy
import numpy as np

import blink_interaction
import body_surface
import follicles
import lid_diffusion
import neck_surface
import native_lids
import portrait_shadows
import skin_grain
import skin_response
import wrinkle_fields
from native_pigment import albedo
from closeup import refine_skin
from coordinates import layer, paint, scalar
from dental_surface import enamel_surface, measure_lips
from lid_fibres import install_lashes
from native_fields import portraits, skin_fields
from ocular_surface import install_eyes
from optics import Graph
from tissue_nodes import calibrated_pigment, scalar_field


def pigment_map(g, source, layer_name, correction):
    # The full-resolution pore and wrinkle detail stays in the UVs. Per
    # vertex gains divide out the original incident light in each exposure.
    color = g.texture(source, g.uv(layer_name), linear=False)
    return g.mix(color, g.attribute(correction), 1., 'MULTIPLY', 'Remove studio light')


def skin(member):
    key = member.key
    g = Graph(key.title()+' · Epidermis and dermis', albedo(key))
    straight, angled = portraits(key)
    front = pigment_map(g, straight, 'Features', 'Front illuminant')
    side = pigment_map(g, angled, 'Contours', 'Angled illuminant')
    detail = g.mix(front, side, scalar_field(g, 'Three quarter'), label='Malar plane and jaw')
    hue = g.mix(g.attribute('Primer'), detail, scalar_field(g, 'Coverage'),
                label='Surface reflectance')
    hue = portrait_shadows.recover(g, key, hue)
    hue, tear, blink = native_lids.surface(g, member, hue)
    hue = calibrated_pigment(g, hue)
    # Restore the red hemoglobin component lost when removing the studio
    # light. Cycles illuminates the skin and the inner lip independently.
    tint = (1.098, .935, 1.066) if key == 'sophia' else (1.084, .978, 1.047)
    flushed = g.mix(hue, tint, scalar_field(g, 'Lips'), 'MULTIPLY', 'Vermilion')
    outer = g.scale(flushed, scalar_field(g, 'Creases'))
    base = g.mix(outer, (.034, .0056, .0045), scalar_field(g, 'Palate'),
                 label='Inner lips and palate')
    oil = g.math('MULTIPLY', scalar_field(g, 'Oil'), scalar_field(g, 'Cheek reflection'))
    # Contracting muscles affect both scattering and the normal. The
    # signed section has a brighter shoulder on either side of its recess.
    folds = wrinkle_fields.contraction(g, member)
    energy = g.math('ADD', 1., g.math('MULTIPLY', -.16, folds))
    relief = g.math('MAXIMUM', .78, energy)
    lip = scalar_field(g, 'Lips')
    wet = scalar_field(g, 'Moisture')
    # Distances are metres in the neutral mesh. Unlike Generated coordinates
    # these remain attached to the same points across poses and shape keys.
    rest = g.attribute('Bind skin')
    ridges = skin_response.grain(g, rest)
    # Restore fine pigment contrast between ear cartilage and the outer
    # eyelid, where the source albedo falls back to interpolated skin.
    temple = scalar_field(g, 'Temple')
    stipple = g.math('MULTIPLY', temple, g.math('SUBTRACT', ridges, .5))
    surface = g.math('ADD', relief, g.math('MULTIPLY', .52, stipple))
    grain, neck_grain = skin_grain.grain(g, key)
    base = g.scale(base, g.math('ADD', 1., grain))
    tissue, throat = neck_surface.surface(g, member, rest, base, neck_grain)
    relaxed = skin_grain.finish(g, grain, g.bump(ridges, .000053, .26))
    expression = g.bump(g.math('MULTIPLY', -1., folds), .000114, 1., relaxed)
    relief = g.bump(throat, .001, 1., expression)
    tissue, wet, normal = follicles.complexion(g, key, rest, tissue, wet, relief)
    g.set('Base Color', g.scale(tissue, surface))
    diffuse = lid_diffusion.normal(g, neck_surface.pad_normal(g, normal), blink)
    return skin_response.finish(g, wet, ridges, normal, diffuse=diffuse, lip=lip, oil=oil,
                                tear=tear, cartilage=scalar_field(g, 'Thin cartilage'))


def surface_layers(member, packet):
    data, uv, *_ = packet
    mesh = member.head.data
    layer(mesh, 'Features', uv, data['head_tri'])
    layer(mesh, 'Contours', data['quarter'][:, :2], data['head_tri'])
    pigments, weights = skin_fields(member.key, packet)
    body_surface.install(member, data, pigments, weights)
    for name, value in pigments.items():
        paint(mesh, name, value)
    for name, value in weights.items():
        scalar(mesh, name, value)


def preserve_game_masks(head, data):
    """Keep all source vertices addressable while omitting unused face cards.

    The Unreal lash and shell masks are transparent materials. Several layers
    overlap across the eye, exceeding the default Cycles transparency depth.
    Removing faces only preserves every original point and skin attachment.
    """
    mesh = head.data
    mask_name = 'Game masks'
    mask = mesh.attributes.new(mask_name, 'BOOLEAN', 'FACE')
    discard = ~np.isin(data['head_mat'], [0, 1, 3, 4])
    mask.data.foreach_set('value', np.ascontiguousarray(discard))
    nodes = bpy.data.node_groups.new('Film · Visible tissues', 'GeometryNodeTree')
    for direction in ('INPUT', 'OUTPUT'):
        nodes.interface.new_socket(name='Geometry', in_out=direction,
                                   socket_type='NodeSocketGeometry')
    start = nodes.nodes.new('NodeGroupInput')
    end = nodes.nodes.new('NodeGroupOutput')
    selection = nodes.nodes.new('GeometryNodeInputNamedAttribute')
    selection.data_type = 'BOOLEAN'
    selection.inputs['Name'].default_value = mask_name
    remove = nodes.nodes.new('GeometryNodeDeleteGeometry')
    remove.domain = 'FACE'
    remove.mode = 'ONLY_FACE'
    start.location = (-360., 140.)
    selection.location = (-360., -50.)
    end.location = (2683., 290.)
    remove.location = (0., 290.)
    nodes.links.new(start.outputs[0], remove.inputs['Geometry'])
    nodes.links.new(selection.outputs['Attribute'], remove.inputs['Selection'])
    visible = measure_lips(nodes, remove.outputs[0])
    nodes.links.new(lid_diffusion.posed(nodes, visible), end.inputs[0])
    head.modifiers.new('Film · Keep original point IDs', 'NODES').node_group = nodes


def drive_lid_arc(keys):
    """Track the cornea at intermediate poses while preserving both endpoints."""
    motion = keys.key_blocks['lidArc'].driver_add('value').driver
    state = motion.variables.new()
    state.type = 'SINGLE_PROP'
    state.name = 'blink'
    source = state.targets[0]
    source.id_type = 'KEY'
    source.id = keys
    source.data_path = 'key_blocks["blink"].value'
    motion.expression = 'max(0, 4 * blink * (1 - blink))'


def install(member, packet):
    data, _, _, _, eyes, rings, shapes = packet
    obj, mesh = member.head, member.head.data
    p = data['head_v'].astype(float)
    mesh.vertices.foreach_set('co', np.ascontiguousarray(p, dtype='f4').ravel())
    mesh.update()
    surface_layers(member, packet)
    wrinkle_fields.bind(member, packet)
    neck_surface.bind(member, packet)
    mesh.materials[1] = enamel_surface(member, data)
    install_eyes(member, data, eyes)
    preserve_game_masks(obj, data)
    hidden = Graph('Auxiliary geometry · UE')
    hidden.thin(1.)
    invisible = hidden.finish()
    for i in (2, 5, 6, 7, 8):
        mesh.materials[i] = invisible
    mesh.normals_split_custom_set([(0.,0.,0.)]*len(mesh.loops))
    obj.shape_key_add(name='Basis')
    for name,delta in shapes.items():
        shape = obj.shape_key_add(name=name,from_mix=False)
        shape.data.foreach_set('co',np.ascontiguousarray(p+delta,dtype='f4').ravel())
        # The speech coefficients lie in [-1, 1] only at recorded samples.
        # Cubic interpolation can carry a rigid dental row past either end.
        shape.slider_min = -1.5 if name.startswith('voice') else -1.
        shape.slider_max = 1.5
        # Setting Blender's slider limits can raise the default weight.
        # Only the calibrated resting lid offset belongs at full strength.
        shape.value = 1. if name == 'restLids' else 0.
    drive_lid_arc(obj.data.shape_keys)
    blink_interaction.drive(obj.data.shape_keys)
    mesh.materials[0] = skin(member)
    install_lashes(member, rings, p)
    refine_skin(obj)
    obj['Portrait'] = 'Neutral bind with separate wet surfaces. Shape keys are in metres.'
    return eyes*.001

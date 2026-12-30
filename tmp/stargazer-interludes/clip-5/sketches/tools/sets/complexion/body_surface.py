"""Connect the 92-point neckline, the bare shoulders and the articulated hands.

Keep the existing UV tile and original nail masks. The pores use the same
three neutral fields as the face and never sample the posed coordinates.
"""
import numpy as np

import follicles
import nail_surface
import skin_response
from closeup import refine_skin
from comparison import coordinates
from coordinates import paint, scalar
from native_pigment import albedo
from optics import Graph
from reflectance import surface
from tissue_nodes import scalar_field


def surface_fields(key, data, head):
    points = coordinates(data['body_v'])
    join, boundary = data['seam'].T
    points[boundary] = coordinates(data['head_v'][join])
    normal = surface(points, data['body_tri'])[0]
    rest = points-coordinates(data['head_v'][[16958]])
    fields, _ = follicles.address(key, 1000.*rest, normal)
    fields['Bind skin'] = rest+.25
    fields['Pore response'] = np.broadcast_to(follicles.trunk_response(key), points.shape).copy()
    # Weld the projection tangent and pore amplitudes as well as position.
    for name, values in fields.items():
        values[boundary] = head[name][join]
    return fields


def palms(g, title, image):
    """Fade in the registered 1002 hand tile across its actual wrist ramp."""
    cover = scalar_field(g, 'Hand coverage')
    pigment = g.attribute(title)
    skin = g.attribute('Base tissue')
    if image is None:
        return g.mix(skin, pigment, cover), None
    tile = g.node('VectorMath', 'Palms on tile 1002', operation='MULTIPLY_ADD')
    g.link(g.uv('UVMap'), tile.inputs[0])
    g.link((1., 2., 0.), tile.inputs[1])
    g.link((-1., -1., 0.), tile.inputs[2])
    ink = g.node('TexImage', 'Hand circulation and folds', image=image, extension='EXTEND')
    g.link(tile.outputs[0], ink.inputs['Vector'])
    pigment = g.mix(pigment, ink.outputs['Color'], 1., 'MULTIPLY', 'Nail beds and vessels')
    # The zero of the relief tile is .30. Before the ramp there must be
    # neither a false step at the wrist nor a second copy on the forearm.
    fold = g.math('MULTIPLY', cover, g.math('SUBTRACT', ink.outputs['Alpha'], .30))
    pigment = g.scale(pigment, g.math('ADD', 1., g.math('MULTIPLY', .31, fold)))
    return g.mix(skin, pigment, cover), g.bump(fold, .004, 1.)


def material(key, hand=None):
    g = Graph(key.title()+' · Shoulders, arms and hands', albedo(key))
    g.material['Body tissue'] = True
    rest = g.attribute('Bind skin')
    ridges = skin_response.grain(g, rest)
    if hand is None:
        skin, structure = g.attribute('Base tissue'), None
    else:
        skin, structure = palms(g, *hand)
    normal = g.bump(ridges, .000053, .26, structure)
    tone, wet, normal = follicles.complexion(g, key, rest, skin, 0., normal, lips=False)
    nail = None
    if hand is not None:
        tone, nail, normal = nail_surface.plate(g, tone, normal)
        wet = g.math('ADD', wet, g.math('MULTIPLY', .226, nail))
    g.set('Base Color', tone)
    return skin_response.finish(g, wet, ridges, normal, nail=nail)


def install(member, data, head, weights):
    mesh = member.body.data
    count = len(mesh.vertices)
    fields = surface_fields(member.key, data, head)
    rim = data['seam'][0, 0]
    base = np.asarray(albedo(member.key))*head['Tissue balance'][rim]
    fields['Base tissue'] = np.broadcast_to(base, (count, 3))
    for label, values in fields.items():
        paint(mesh, label, values)
    scalar(mesh, 'Local sebum', np.full(count, weights['Local sebum'][rim]))
    scalar(mesh, 'Tissue grain', np.ones(count))
    mesh.materials[0] = material(member.key)


def hands(member, title, image, amount, cap, sites):
    """Install a supplied hand performance bank without a material border."""
    mesh = member.body.data
    scalar(mesh, 'Hand coverage', amount)
    scalar(mesh, 'Nail plate', cap)
    # The measured band continues over fingers up to the nail plate.
    mask = np.ascontiguousarray(1.-cap, dtype=np.float32)
    mesh.attributes['Tissue grain'].data.foreach_set('value', mask)
    paint(mesh, 'Nail coordinates', sites)
    # Do not run skin pores across the translucent nail plate.
    for name in ('Pore response', 'Skin transfer'):
        field = mesh.color_attributes[name]
        response = np.empty((len(mesh.vertices), 4), dtype=np.float32)
        field.data.foreach_get('color', response.ravel())
        response[:, :3] *= mask[:, None]
        field.data.foreach_set('color', response.ravel())
    mesh.materials[0] = material(member.key, (title, image))
    refine_skin(member.body, hands=True)

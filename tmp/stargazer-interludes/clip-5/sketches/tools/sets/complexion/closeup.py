"""Interpolate the articulated surface without moving attachment vertices.

Use Phong tessellation on the evaluated mesh. A plane through point p with
normal n contributes n dot(n, p - q) at a new point q. Interpolate nnᵀp
and the three rows of nnᵀ in the same subdivision stencil as the position.
This represents the correction with four vector fields. No position cache
or new driver is needed to follow a blink, speech or the skinning rig.
"""
import bpy


def tissue_surface(*, hands=False):
    name = 'Hands • Interpolated fingers' if hands else 'Face • Interpolated surface with shoulder weld'
    if name in bpy.data.node_groups:
        return bpy.data.node_groups[name]
    tree = bpy.data.node_groups.new(name, 'GeometryNodeTree')
    tree.is_modifier = True
    for direction in ('INPUT', 'OUTPUT'):
        tree.interface.new_socket(name='Geometry', in_out=direction, socket_type='NodeSocketGeometry')
    count = tree.interface.new_socket(name='Detail', in_out='INPUT', socket_type='NodeSocketInt')
    count.default_value, count.min_value, count.max_value = (1 if hands else 2), 0, 3
    strength = tree.interface.new_socket(name='Curvature', in_out='INPUT', socket_type='NodeSocketFloat')
    strength.default_value, strength.min_value, strength.max_value = .51, 0., 1.
    wire = tree.links.new

    def node(kind, xy, label):
        it = tree.nodes.new(kind)
        it.location = xy
        it.label = label
        return it

    def vector(mode, a, b, xy):
        it = node('ShaderNodeVectorMath', xy, mode.capitalize())
        it.operation = mode
        wire(a, it.inputs[0])
        wire(b, it.inputs['Scale'] if mode == 'SCALE' else it.inputs[1])
        return it.outputs['Value' if mode == 'DOT_PRODUCT' else 'Vector']

    start = node('NodeGroupInput', (-1060, 540), 'After expressions and skinning')
    end = node('NodeGroupOutput', (1340, 485), 'Fitted surface')
    p = node('GeometryNodeInputPosition', (-1080, 80), 'Posed point').outputs[0]
    n = node('GeometryNodeInputNormal', (-1080, -100), 'Surface normal').outputs[0]
    split = node('ShaderNodeSeparateXYZ', (-815, -191), 'Plane components')
    wire(n, split.inputs[0])
    distance = vector('DOT_PRODUCT', p, n, (-804, 97))
    plane = node('GeometryNodeCaptureAttribute', (-295, 213), 'Tangent plane')
    plane.domain = 'POINT'
    wire(start.outputs['Geometry'], plane.inputs['Geometry'])
    for i, field in enumerate(['Origin', 'X', 'Y', 'Z']):
        plane.capture_items.new('VECTOR', field)
        component = distance if not i else split.outputs[field]
        value = vector('SCALE', n, component, (-558, 137-i*207))
        wire(value, plane.inputs[field])

    refine = node('GeometryNodeSubdivideMesh', (28, 493), 'Refine triangles')
    wire(plane.outputs['Geometry'], refine.inputs['Mesh'])
    wire(start.outputs['Detail'], refine.inputs['Level'])
    project = node('ShaderNodeCombineXYZ', (316, 33), 'Interpolated projection')
    for i, axis in enumerate('XYZ'):
        dot = vector('DOT_PRODUCT', plane.outputs[axis], p, (28, 63-i*189))
        wire(dot, project.inputs[axis])
    delta = vector('SUBTRACT', plane.outputs['Origin'], project.outputs[0], (523, 192))
    # Keep both sides of the shoulder joint linear. On the body,
    # allow curvature only at the fingertips and across the palms.
    field = 'Hand coverage' if hands else 'Shoulder weld'
    mask = node('GeometryNodeInputNamedAttribute', (64, -751), field)
    mask.data_type = 'FLOAT'
    mask.inputs['Name'].default_value = field
    free = mask.outputs['Attribute']
    if not hands:
        fade = node('ShaderNodeMath', (281, -713), 'Free skin')
        fade.operation = 'SUBTRACT'
        fade.inputs[0].default_value = 1.
        wire(free, fade.inputs[1])
        free = fade.outputs[0]
    weight = node('ShaderNodeMath', (506, -668), 'Curvature at the edge')
    weight.operation = 'MULTIPLY'
    wire(free, weight.inputs[0])
    wire(start.outputs['Curvature'], weight.inputs[1])
    bend = vector('SCALE', delta, weight.outputs[0], (746, 225))
    if hands:
        # Curb the interpolation near prop contacts. If a grip creates a
        # sharp knuckle, l / sqrt(l² + d²) limits the offset to 0.10 mm
        # without a discontinuity at the limit or division at an anchor.
        length = vector('DOT_PRODUCT', bend, bend, (762, -570))
        bound = .0001
        summed = node('ShaderNodeMath', (978, -493), 'Contact radius squared')
        summed.operation = 'ADD'
        wire(length, summed.inputs[0])
        summed.inputs[1].default_value = bound**2
        reciprocal = node('ShaderNodeMath', (1168, -512), 'Inverse radius')
        reciprocal.operation = 'INVERSE_SQRT'
        wire(summed.outputs[0], reciprocal.inputs[0])
        free = node('ShaderNodeMath', (1367, -329), 'Bounded interpolation')
        free.operation = 'MULTIPLY'
        free.inputs[0].default_value = bound
        wire(reciprocal.outputs[0], free.inputs[1])
        bend = vector('SCALE', bend, free.outputs[0], (1554, -89))
        end.location = (2040, 485)
    offset = node('GeometryNodeSetPosition', (1780 if hands else 980, 485), 'Keep all control points')
    wire(refine.outputs['Mesh'], offset.inputs['Geometry'])
    wire(bend, offset.inputs['Offset'])
    wire(offset.outputs['Geometry'], end.inputs['Geometry'])
    return tree


def refine_skin(obj, *, hands=False):
    detail = obj.modifiers.new('Film • Close-up surface', 'NODES')
    detail.node_group = tissue_surface(hands=hands)
    detail.show_viewport = False
    return detail

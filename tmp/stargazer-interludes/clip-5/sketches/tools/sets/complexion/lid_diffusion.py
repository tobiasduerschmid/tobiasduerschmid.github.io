"""Diffuse light over the closed curve of the upper tarsal plate.

Measure the skull basis from three rigid occipital vertices common to the
four actors. They have no motion in any of the captured expression bases.
The resulting field follows the cranium, independently of gaze, the camera
and the cloth rig. The clear coat still sees the actual small skin folds.
"""
import numpy as np

from portrait_uv import smooth
from tissue_nodes import range_weight, scalar_field


OCCIPUT = [16658, 5443, 10709]


def fields(data, capture, site):
    d, lower, toward = site.T
    tendon = smooth(-.05, .227, toward)*smooth(1.024, .81, toward)
    plate = smooth(.46, 1.64, d)*smooth(7.71, 4.56, d)
    fold = (1.-lower)*(.41+.59*tendon)*plate
    shelf = (1.-lower)*smooth(2.54, 1.26, d)
    # In Blender local coordinates forward is negative Y and up is Z.
    side = np.sign(capture.points[:, 0])
    x = 1000.*(capture.points[:, 0]-side*abs(capture.orbits[1, 0]))
    y = 1000.*(capture.points[:, 1]-capture.orbits[1, 1])
    axis = np.c_[.031*x+.165*side, -np.ones(len(x)), .019*y-.065]
    left, right, top = data['head_v'][OCCIPUT].astype(float)
    u, v = right-left, top-left
    basis = np.array([u, v, np.cross(u, v)])
    basis /= np.linalg.norm(basis, axis=1)[:, None]
    weight = axis@np.linalg.inv(basis)
    # The transform normalizes before mixing, including outside the fold.
    # Keep a valid direction everywhere to avoid a zero-length normal.
    return weight, fold, shelf


def posed(nodes, geometry):
    """Construct the posed, object-space diffuse direction on the lid."""
    wire = nodes.links.new

    def node(kind, name, x, y):
        n = nodes.nodes.new(kind)
        n.label = name
        n.location = (x, y)
        return n

    def vector(op, left, right, x, y):
        n = node('ShaderNodeVectorMath', op.title(), x, y)
        n.operation = op
        wire(left, n.inputs[0])
        if right is not None:
            wire(right, n.inputs['Scale'] if op == 'SCALE' else n.inputs[1])
        return n.outputs['Vector']

    points = []
    position = node('GeometryNodeInputPosition', 'Posed head', 731, -990)
    for index, vertex in enumerate(OCCIPUT):
        sample = node('GeometryNodeSampleIndex', 'Occiput', 940, -190-302*index)
        sample.data_type = 'FLOAT_VECTOR'
        sample.domain = 'POINT'
        sample.inputs['Index'].default_value = vertex
        wire(geometry, sample.inputs['Geometry'])
        wire(position.outputs['Position'], sample.inputs['Value'])
        points.append(sample.outputs['Value'])
    a, b, c = points
    u = vector('SUBTRACT', b, a, 1158, -175)
    v = vector('SUBTRACT', c, a, 1158, -630)
    w = vector('CROSS_PRODUCT', u, v, 1363, -1041)
    weights = node('GeometryNodeInputNamedAttribute', 'Tarsal support', 1261, 342)
    weights.data_type = 'FLOAT_VECTOR'
    weights.inputs['Name'].default_value = 'Orbital coordinates'
    split = node('ShaderNodeSeparateXYZ', 'Local axes', 1481, 282)
    wire(weights.outputs['Attribute'], split.inputs[0])
    parts = []
    for index, direction in enumerate((u, v, w)):
        y = -155-334*index
        unit = vector('NORMALIZE', direction, None, 1565, y)
        parts.append(vector('SCALE', unit, split.outputs[index], 1777, y))
    first = vector('ADD', parts[0], parts[1], 1981, -170)
    axis = vector('ADD', first, parts[2], 2171, -452)
    save = node('GeometryNodeStoreNamedAttribute', 'Lid normal', 2374, 302)
    save.data_type = 'FLOAT_VECTOR'
    save.domain = 'POINT'
    save.inputs['Name'].default_value = 'Orbital surface'
    wire(geometry, save.inputs['Geometry'])
    wire(axis, save.inputs['Value'])
    return save.outputs['Geometry']


def normal(g, normal, blink):
    """Soften the light-facing crease while the underhang is visible."""
    open_eye = range_weight(g, blink, .93, .43, 'Upper eyelid reveal')
    support = g.math('ADD', .32, g.math('MULTIPLY', .68, open_eye))
    lobe = g.math('MULTIPLY', scalar_field(g, 'Tarsal fold'), support)
    transform = g.node('VectorTransform', 'Posed orbit', vector_type='NORMAL',
                       convert_from='OBJECT', convert_to='WORLD')
    field = g.node('Attribute', 'Corneal arc', attribute_name='Orbital surface')
    g.link(field.outputs['Vector'], transform.inputs['Vector'])
    coverage = g.math('MULTIPLY', .874, lobe)
    direction = g.mix(normal, transform.outputs[0], coverage, label='Upper lid diffusion')
    unit = g.node('VectorMath', 'Upper lid normal', operation='NORMALIZE')
    g.link(direction, unit.inputs[0])
    return unit.outputs['Vector']

"""Small node helpers shared by optical, mouth and cutaneous surfaces."""


def scalar_field(g, name):
    return g.node('Attribute', name, attribute_name=name).outputs['Fac']


def range_weight(g, value, start, end, label):
    node = g.node('MapRange', label, interpolation_type='SMOOTHSTEP')
    g.link(value, node.inputs['Value'])
    g.link(start, node.inputs['From Min'])
    g.link(end, node.inputs['From Max'])
    return node.outputs[0]


def calibrated_pigment(g, hue):
    """Interpolate measured stops in log space before returning linear colour."""
    gain = g.node('CombineXYZ', 'Linear reflectance gain')
    stops = g.separate(g.attribute('Albedo stops'))
    pad = g.math('MULTIPLY', .572, scalar_field(g, 'Mandibular pad'))
    remaining = g.math('SUBTRACT', 1., pad)
    for axis, value in enumerate(stops):
        value = g.math('MULTIPLY', remaining, value)
        g.link(g.math('POWER', 2., value), gain.inputs[axis])
    return g.mix(hue, gain.outputs[0], 1., 'MULTIPLY', 'Neutral skin calibration')


def tissue_scattering(g, cartilage):
    """Use a longer red path in the measured thin portions of the outer ear."""
    ear = 0. if cartilage is None else cartilage
    weight = g.math('ADD', .178, g.math('MULTIPLY', .548, ear))
    # Convert the three attenuation coefficients in inverse mm to distances.
    # Keep the default dermal radii everywhere outside the measured pinna.
    distances = tuple(1./c for c in (.271, .542, .771))
    skin = (1.31, 1.31*.423, 1.31*.257)
    radii = g.mix(skin, distances, ear, label='Cartilage diffusion in mm')
    g.set('Subsurface Weight', weight)
    g.set('Subsurface Radius', radii)
    g.set('Subsurface Scale', .001)

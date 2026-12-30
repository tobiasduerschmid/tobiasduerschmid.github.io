"""Moving neck relief for the same metric profiles as film-crew-neck.mjs.

The material first interpolates a physical angle, height and support field,
then evaluates the muscle and cartilage sections. No mesh displacement or
additional joint is required. The loops in the original mesh stay editable.
"""
import numpy as np

from coordinates import scalar
from portrait_uv import smooth
from tissue_nodes import range_weight, scalar_field
from wrinkle_fields import profile


# Neutral radius in mm, sternomastoid, thyroid prominence, transverse folds.
ANATOMY = {
    'sophia': (58., .69, .47, .51),
    'mara': (62., .89, .62, .68),
    'malik': (70., 1.18, 1.19, .97),
    'captain': (68., .98, .99, 1.11),
}


# Inner exposed neck in the front portrait, in the original 1254 px frame.
# Centre, top, half-width, lower edge, shoulder fall and local grain response.
STRIPS = {
    'sophia': (644., 868., 121., 1098., 32., 1.06),
    'mara': (650., 875., 135., 992., 37., 1.22),
    'malik': (644., 815., 171., 1044., 219., 1.53),
    'captain': (654., 853., 133., 986., 129., 1.34),
}


def pad(points, pinna, bloom):
    """Locate the moving edge between the malar plane and the neck in mm."""
    q = (points-points[16958])*1000.
    x, y, z = q.T
    side = abs(x)
    ridge = .0128*x*x-.126*z-4.87
    u = (y-ridge)/20.3
    v = (z+.0157*x*x+17.8)/29.2
    cheek = np.exp(-.5*(u*u+v*v))*smooth(9., 29., side)*smooth(69., 53., side)
    return cheek*smooth(.72, .23, pinna)*(.08+.92*bloom)


def pad_normal(g, normal):
    """Keep Cycles' own indirect path and soften pore slopes at the jaw only."""
    mesh = g.node('NewGeometry', 'Unperturbed tissue')
    weight = g.math('MULTIPLY', .78, scalar_field(g, 'Mandibular pad'))
    return g.mix(normal, mesh.outputs['Normal'], weight, label='Lower cheek return')


def relief_fields(key, uv):
    """Clip the photographed skin between the jaw, earpiece and cloth."""
    cx, top, half, bottom, fall, gain = STRIPS[key]
    x, y = uv[:, 0]*1254., (1.-uv[:, 1])*1254.
    side = abs(x-cx)/half
    hem = bottom-fall*smooth(.21, 1., side)
    coverage = smooth(1., .62, side)*smooth(top, top+18., y)
    coverage *= smooth(hem, hem-31., y)
    if key == 'sophia':
        coverage *= smooth(8., 19., np.hypot(x-607., y-899.))
    return gain*coverage


def bind(member, packet):
    detail = relief_fields(member.key, packet[1])
    scalar(member.head.data, 'Neck exposure', detail)


def chart(key, data, pinna):
    """Store a common support for surface relief and portrait rejection."""
    pivot = data['rest'][list(data['bones']).index('neck_01'), :3, 3]
    x, y, z = ((data['head_v']-pivot)*1000.).T
    arc = np.arctan2(x, -y+.0001)
    radius = np.hypot(x, y)/ANATOMY[key][0]
    height = z*66./max(45., z[16958])
    side = smooth(.15, 1.41, abs(arc))
    upper = smooth(48.+31.*side, 71.+37.*side, height)
    mask = smooth(-49., -29., height)*(1.-upper)
    mask *= smooth(1.99, 1.39, abs(arc))*smooth(1.54, 1.26, radius)
    # The rear cut in the polar chart falls entirely outside this support.
    # Values either side of the anterior centreline remain continuous.
    chart = np.column_stack([.5+arc/(2.*np.pi), .25+height/256., mask])
    chart[:, 2] *= smooth(.54, .08, pinna)
    return np.clip(chart, 0., 1.)


def cervical(g, member, axis, sign, title):
    """Read the cranium relative to the lower joint without moving the rig."""
    value = g.node('Value', title).outputs[0]
    driver = value.driver_add('default_value').driver
    driver.type = 'SCRIPTED'
    terms = []
    # Twice the vector part gives a stable small-angle estimate in the
    # anatomical frame. Use only the upper two joints above neck_01.
    for letter, joint in [('a', 'neck_02'), ('b', 'head')]:
        basis = member.rig.data.bones[joint].matrix_local.to_3x3().normalized()
        for column, coefficient in enumerate(basis[axis]):
            variable = driver.variables.new()
            variable.type = 'SINGLE_PROP'
            variable.name = letter+str(column)
            target = variable.targets[0]
            target.id = member.rig
            target.data_path = f'pose.bones["{joint}"].rotation_quaternion[{column+1}]'
            terms.append(f'{2.*sign*coefficient:.10g}*{variable.name}')
    driver.expression = 'sin('+'+'.join(terms)+')'
    return value


def mark(g, member, rest):
    """One small nevus at the common estimate of the two Sophia cameras."""
    pivot = np.asarray(member.rig.data.bones['neck_01'].head_local)
    chin = np.asarray(member.head.data.vertices[16958].co)
    offset = (pivot-chin)[[0, 2, 1]]*[1., 1., -1.]
    point = offset+.25+.001*np.array([-14.65296, 45.43736, 69.40024])
    local = g.node('VectorMath', 'Neck mark', operation='SUBTRACT')
    g.link(rest, local.inputs[0])
    g.link(point, local.inputs[1])
    oval = g.node('VectorMath', 'Across the skin', operation='MULTIPLY')
    g.link(local.outputs[0], oval.inputs[0])
    g.link((.92, .98, .87), oval.inputs[1])
    radius = g.node('VectorMath', 'Radius', operation='LENGTH')
    g.link(oval.outputs[0], radius.inputs[0])
    return range_weight(g, radius.outputs['Value'], .00084, .00042, 'Soft margin')


def surface(g, member, rest, base, detail):
    """Return the local colour and signed millimetres of relief."""
    radius, motor, thyroid, depth = ANATOMY[member.key]
    yaw = cervical(g, member, 2, 1., 'Turning the head')
    pitch = cervical(g, member, 0, -1., 'Raising the chin')
    horizontal, vertical, mask = g.separate(g.attribute('Throat chart'))

    def add(a, b):
        return g.math('ADD', a, b)

    def mul(a, b):
        return g.math('MULTIPLY', a, b)

    def linear(x, scale, offset=0.):
        node = g.node('Math', operation='MULTIPLY_ADD')
        for item, socket in zip((x, scale, offset), node.inputs):
            g.link(item, socket)
        return node.outputs[0]

    def blend(*parts):
        total = 0.
        for value, weight in parts:
            total = linear(value, weight, total)
        return total

    def roll(value, middle, width, name):
        offset = g.math('SUBTRACT', value, middle)
        d = g.math('DIVIDE', offset, width)
        return g.math('POWER', np.e, mul(d, mul(-1., d)), name)

    x = linear(horizontal, 2.*np.pi*radius, -np.pi*radius)
    h = linear(vertical, 256., -64.)
    a = g.math('SQRT', linear(x, x, 1.))
    t = g.math('MINIMUM', 1., g.math('MAXIMUM', 0., linear(h, 1./142., 40./142.)))
    centre = mul(radius, linear(linear(t, .702, .612), t, .107))
    width = linear(t, 6.4, 9.4)
    outer = add(centre, linear(t, -13.5, 20.1))
    length = mul(range_weight(g, h, -39., -6., 'Sternal notch'),
                 range_weight(g, h, 104., 62., 'Mastoid attachment'))

    def muscle(side):
        u = mul(side, x)
        main = roll(u, centre, width, 'Sternal head')
        branch = roll(u, outer, linear(t, 3.7, 9.4), 'Clavicular head')
        front = roll(u, linear(width, -1.22, centre), mul(width, .84), 'Carotid triangle')
        back = roll(u, add(outer, 13.), 13., 'Posterior triangle')
        contraction = linear(yaw, -.74*side, linear(pitch, .31, 1.))
        tension = g.math('MINIMUM', 1.4, g.math('MAXIMUM', .62, contraction))
        height = blend((main, 5.13), (branch, 2.8), (front, -1.78), (back, -1.21))
        tint = blend((main, .134), (branch, .039), (front, -.232), (back, -.146))
        return mul(height, tension), tint

    left, left_tint = muscle(1.)
    right, right_tint = muscle(-1.)
    sheath = range_weight(g, h, -13., 23., 'Fascia above the sternum')
    length = mul(length, linear(sheath, .46, .54))
    relief = mul(mul(length, motor), add(left, right))
    pigment = mul(mul(length, motor), add(left_tint, right_tint))

    def plate(u, y, vx, vy, title):
        return mul(roll(a, u, vx, title), roll(h, y, vy, title))

    shield = plate(0., linear(a, .34, 32.7), linear(h, .052, 10.296), 10.6, 'Thyroid plates')
    blade = plate(linear(h, .29, -3.98), 36., 3.96, 14.3, 'Anterior prominence')
    wing = plate(linear(h, .28, 3.04), 34.4, 5.74, 15.8, 'Thyroid flank')
    ring = plate(0., linear(a, .06, 19.6), 8.5, 5.7, 'Cricoid cartilage')
    band = plate(linear(h, .102, 8.6), 15., 4.1, 22., 'Infrahyoid bands')
    cleft = plate(0., 24.2, 7.5, 2.2, 'Cricothyroid ligament')
    pocket = plate(0., -23., 13.5, 11.8, 'Suprasternal notch')
    clavicle = mul(roll(h, linear(a, .28, -26.), 6.2, 'Medial clavicle'),
                   range_weight(g, a, 4., 24., 'Pair of collarbones'))
    shape = blend((shield, 4.36), (blade, 1.86), (wing, -1.14), (ring, 1.51),
                  (band, 1.13), (cleft, -.64), (pocket, -3.11), (clavicle, 1.37))
    tone = blend((shield, .124), (blade, .092), (wing, -.077), (cleft, -.188),
                 (pocket, -.22), (clavicle, .084), (band, .049))
    relief = linear(shape, .39*thyroid, mul(relief, .46))
    pigment = linear(tone, .39*thyroid, mul(pigment, .46))
    pigment = mul(pigment, .47)
    # The transverse creases are narrower than a single neck polygon.
    # Evaluate the profile after interpolation, as for the facial folds.
    section = profile()
    grain = g.noise(rest, 128., 2., .53, 'Fascia')
    warp = linear(grain, 1., -.5)
    line = linear(mul(x, x), -.0038, linear(g.math('SINE', mul(.156, x)), .68, h))
    line = linear(warp, 2.28, line)

    def crease(height, span, wave=0., amplitude=0.):
        path = line
        if wave:
            path = linear(g.math('SINE', mul(wave, x)), amplitude, path)
        distance = linear(path, 1./(16.*span), .5-height/(16.*span))
        curve = g.node('Group', 'Transverse crease', node_tree=section)
        g.link(distance, curve.inputs[0])
        return curve.outputs[0]

    folds = blend((crease(31.5, .45), .68), (crease(13., .39, .09, 1.07), .51),
                  (crease(-9., .51, .161, -1.51), .36))
    spread = range_weight(g, a, 67., 23., 'Fold taper')
    spread = mul(spread, range_weight(g, warp, -.36, .21, 'Interrupted folds'))
    folds = mul(mul(folds, spread), linear(pitch, -.61*depth, depth))
    pigment = linear(folds, -.081, pigment)
    relief = linear(folds, -.027, mul(relief, .109))
    skin = g.noise(rest, 914., 2.1, .6, 'Cervical skin')
    thread = linear(skin, depth, -.5*depth)
    # The full triplanar band continues across the throat. Retain the
    # cervical lines and the grain measured in this portrait strip.
    relief = blend((relief, 1.), (thread, .01), (detail, .016))
    pigment = blend((pigment, 1.), (warp, .039), (thread, .077), (detail, .73))
    # The measured cheek balance includes compensation for the old
    # portrait shadow. Let the surface and collar cast their own shadows.
    base = g.mix(base, g.attribute('Tissue balance'), 1., 'MULTIPLY', 'Shared tissue')
    if member.key == 'sophia':
        # The two old imprints were excluded before combining the portraits.
        # Keep the same occlusion and subsurface response across the margin.
        base = g.mix(base, (.067, .032, .025), mark(g, member, rest), 'MULTIPLY',
                       'Beauty spot beneath the jaw')
    return g.scale(base, linear(pigment, mask, 1.)), mul(relief, mask)

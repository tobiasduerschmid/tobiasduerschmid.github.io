"""Three scales of Clip 4's ripple field on the surface of a quiet tide pool."""

from coordinates import MATERIALS
from optics import Graph


def xyz(graph, *components):
    vector = graph.node('CombineXYZ')
    for socket, value in zip(vector.inputs, components):
        graph.link(value, socket)
    return vector.outputs[0]


def eddies(graph, x, z, scale, offset):
    m = graph.math
    u = m('ADD', m('MULTIPLY', x, scale), offset[0])
    v = m('SUBTRACT', 1.-offset[1], m('MULTIPLY', z, scale))
    slopes = graph.texture(MATERIALS/'listeners-ripples.webp', xyz(graph, u, v, 0.))
    return graph.separate(slopes)


def slope(graph, low, middle, small):
    m = graph.math
    broad = m('MULTIPLY', m('SUBTRACT', low, .5), .103)
    detail = m('MULTIPLY', m('SUBTRACT', middle, .5), .049)
    fine = m('MULTIPLY', m('SUBTRACT', small, .5), .020)
    return m('ADD', m('ADD', broad, detail), fine)


def smooth(g, value, start, end, label):
    step = g.node('MapRange', label, interpolation_type='SMOOTHSTEP', clamp=True)
    g.link(value, step.inputs['Value'])
    g.link(start, step.inputs['From Min'])
    g.link(end, step.inputs['From Max'])
    return step.outputs['Result']


def footprint(g, x, z):
    """Troughs around the foot of the instrument, attenuated behind the pivot."""
    m = g.math
    dx = m('ADD', x, 9.13)
    dz = m('SUBTRACT', z, .18)
    radius = m('SQRT', m('ADD', m('MULTIPLY', dx, dx), m('MULTIPLY', dz, dz)))
    disturb = eddies(g, dx, dz, .185, (0., 0.))[2]
    d = m('ADD', radius, m('MULTIPLY', .097, m('SUBTRACT', disturb, .5)))
    depression = m('SUBTRACT', d, 2.4)
    swell = m('EXPONENT', m('MULTIPLY', -.82, m('MULTIPLY', depression, depression)))
    recede = m('EXPONENT', m('MULTIPLY', -.72, d))
    outer = m('MULTIPLY', swell, m('SINE', m('MULTIPLY', d, 10.7)))
    inner = m('MULTIPLY', recede, m('COSINE', m('MULTIPLY', d, 10.)))
    crests = m('ADD', m('MULTIPLY', outer, .05), m('MULTIPLY', inner, .065))
    still = smooth(g, m('MULTIPLY', -1., dx), .46, 1.73, 'Shelter of the pivot')
    ripple = m('MULTIPLY', crests, m('SUBTRACT', 1., still))
    weight = m('DIVIDE', ripple, m('ADD', .001, radius))
    return m('MULTIPLY', weight, dx), m('MULTIPLY', weight, dz), radius, ripple


def reflection(g, ray, axis, sharpness):
    angle = g.node('VectorMath', 'Window in the ceiling', operation='DOT_PRODUCT')
    g.link(ray, angle.inputs[0])
    unit = g.node('VectorMath', operation='NORMALIZE')
    g.link(axis, unit.inputs[0])
    g.link(unit.outputs[0], angle.inputs[1])
    return g.math('POWER', g.math('MAXIMUM', angle.outputs['Value'], 0.), sharpness)


def glints(g, x, z, nx, nz, normal, radius, ripple):
    """A ring of gold, the irregular blue of the shallows and two high lights."""
    m = g.math
    ring = smooth(g, m('ABSOLUTE', ripple), .018, .076, 'Focusing ring')
    source = m('ADD', m('MULTIPLY', ring, .052), .011)
    gold = m('DIVIDE', m('MULTIPLY', source, 6.), m('ADD', 1.7, radius))
    tint = g.mix((.004, .011, .032), (1., .53, .156), gold, 'ADD')
    shore = g.node('VectorMath', 'Out to the shore', operation='LENGTH')
    g.link(xyz(g, m('MULTIPLY', x, .89), m('MULTIPLY', z, 1.11), 0.), shore.inputs[0])
    edge = smooth(g, shore.outputs['Value'], 8., 11., 'Shallows')
    slope = m('ABSOLUTE', m('ADD', nx, m('MULTIPLY', .63, nz)))
    rain = smooth(g, slope, .001, .056, 'Rain')
    blue = m('MULTIPLY', rain, m('ADD', .021, m('MULTIPLY', .14, edge)))
    tint = g.mix(tint, (.49, .65, 1.), blue, 'ADD')
    bands = smooth(g, m('ABSOLUTE', nz), .016, .043, 'Steep crests')
    tint = g.mix(tint, (.028, .069, .155), bands, 'ADD')
    ray = g.node('VectorMath', 'Grazing reflections', operation='REFLECT')
    g.link(g.scale(g.node('NewGeometry').outputs['Incoming'], -1.), ray.inputs[0])
    g.link(normal, ray.inputs[1])
    sky = reflection(g, ray.outputs[0], (-.24, .74, .68), 220.)
    light = reflection(g, ray.outputs[0], (.29, .81, .42), 310.)
    sheen = m('ADD', m('MULTIPLY', sky, .17), m('MULTIPLY', light, .35))
    flux = m('MULTIPLY', sheen, m('ADD', 1., m('MULTIPLY', bands, 10.)))
    return g.mix(tint, g.scale((.29, .46, .85), flux), 1., 'ADD')


def still_water(active=False):
    """Use the same slope spectrum and window in the pause and on the empty landing."""
    g = Graph('Still water · the old strand', (.013, .033, .096), .127, .016)
    m = g.math
    x, y, _ = g.separate(g.node('TexCoord').outputs['Object'])
    z = m('MULTIPLY', -1., y)
    large = eddies(g, x, z, .073, (0., 0.))
    middle = eddies(g, z, x, .31, (.17, .28))
    small = eddies(g, x, z, .87, (.78, .45))
    dx, dz, radius, ripple = footprint(g, x, z) if active else (0., 0., 0., 0.)
    nx = m('ADD', dx, slope(g, large[0], middle[0], small[0]))
    nz = m('ADD', dz, slope(g, large[1], middle[1], small[1]))
    normal = g.node('VectorMath', 'Surface slopes', operation='NORMALIZE')
    g.link(xyz(g, nx, m('MULTIPLY', -1., nz), 1.), normal.inputs[0])
    g.set('Normal', normal.outputs[0])
    g.set('Coat Normal', normal.outputs[0])
    g.set('Coat Weight', .72)
    g.set('Coat Roughness', .046)
    g.set('IOR', 1.115)
    g.set('Transmission Weight', .47)
    g.set('Thin Film Thickness', 127.)
    if active:
        g.illuminate(glints(g, x, z, nx, nz, normal.outputs[0], radius, ripple), .96)
        g.thin(.64, (.956, .982, 1.))
    else:
        window = g.node('VectorMath', 'High violet window', operation='DISTANCE')
        g.link(xyz(g, x, z, 0.), window.inputs[0])
        g.link((3., 5., 0.), window.inputs[1])
        d = window.outputs['Value']
        reflected = m('EXPONENT', m('MULTIPLY', -.051, m('MULTIPLY', d, d)))
        g.illuminate((.013, .014, .048), m('ADD', .11, reflected))
        g.thin(.28, (.54, .62, .84))
    return g.finish()

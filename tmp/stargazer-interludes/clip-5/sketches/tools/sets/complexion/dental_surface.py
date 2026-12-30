"""Anatomical colour and moisture of the live dental rig, stored on the mesh."""

import numpy as np

from coordinates import paint, scalar
from enamel import oral_tissues
from optics import Graph
from portrait_uv import smooth
from tissue_nodes import range_weight, scalar_field


def mix(a, b, weight):
    t = weight[:, None]
    return (1.-t)*np.asarray(a)+t*np.asarray(b)


def measure_lips(nodes, geometry):
    """A posed separation in metres on exactly the same two lip points as WebGL."""
    point = nodes.nodes.new('GeometryNodeInputPosition')
    point.location = (0, -421)
    distance = nodes.nodes.new('ShaderNodeVectorMath')
    distance.location = (459, -52)
    distance.operation = 'DISTANCE'
    distance.label = 'Current separation'
    for i, vertex in enumerate((12415, 12742)):
        sample = nodes.nodes.new('GeometryNodeSampleIndex')
        sample.location = (224, 16-305*i)
        sample.data_type = 'FLOAT_VECTOR'
        sample.domain = 'POINT'
        sample.label = ('Upper lip', 'Lower lip')[i]
        sample.inputs['Index'].default_value = vertex
        nodes.links.new(geometry, sample.inputs['Geometry'])
        nodes.links.new(point.outputs['Position'], sample.inputs['Value'])
        nodes.links.new(sample.outputs['Value'], distance.inputs[i])
    save = nodes.nodes.new('GeometryNodeStoreNamedAttribute')
    save.location = (736, 290)
    save.data_type = 'FLOAT'
    save.domain = 'POINT'
    save.inputs['Name'].default_value = 'Lip separation'
    nodes.links.new(geometry, save.inputs['Geometry'])
    nodes.links.new(distance.outputs['Value'], save.inputs['Value'])
    return save.outputs['Geometry']


def dental_layers(data):
    # The oral blend weights follow the vertices in the original rig's
    # second material slot. Separate upper and lower enamel from the tongue.
    indices = np.unique(data['head_tri'][data['head_mat'] == 1])
    jaw, soft, height, depth = oral_tissues(data).T
    if len(indices) != len(jaw):
        raise ValueError('Dental rig and tissue weights differ in size')
    upper = smooth(-.32, .36, jaw)
    tongue = smooth(.17, .69, soft)
    p = data['head_v']
    r = abs(p[indices, 0]-p[2883, 0])*1000.
    canine = smooth(13., 19., r)
    unit = 5.47+3.69*upper
    crest = abs(np.cos(np.pi*(r+.00073*r**3)/unit))**7
    length = 7.55+.69*upper-.89*canine-1.93*crest
    tooth = smooth(length+.42, length-.62, height)
    root = .71*smooth(1., 7., height)+.27*canine
    ivory = mix((.701, .658, .593), (.511, .434, .337), root)
    body = mix(ivory, (.395, .383, .366), .72*smooth(1.29, .08, height))
    seam = smooth(.84, 1., crest)*(.38+.62*smooth(2., 7., height))
    enamel = body*(1.-.101*seam[:, None])
    gum = mix((.305, .070, .0605), enamel, tooth)
    tissue = (.89+.11*smooth(.07, 1.4, r))[:, None]*np.array([.29, .0635, .0555])
    color = mix(gum, tissue, tongue)
    # The physically posed lips already shade the arches in Cycles. Apply
    # only the unresolved short-distance component of the player's falloff.
    vertical = 1.-.62*smooth(3.5, 8.6, height)*(1.-tongue)
    recess = np.exp(-.092*np.maximum(0., depth-1.3))
    side = 1.-.678*smooth(6.81, 18.42, r)
    arch = side + tongue*((1.-.71*smooth(11., 24., r))-side)
    edge = smooth(4.3, .8, height)

    def attenuation(gap):
        lower = .241+.203*gap+.17*edge
        exposure = lower+upper*(.822+.178*edge-lower)
        access = exposure+tongue*(1.-exposure)
        result = np.zeros(len(p))
        result[indices] = np.sqrt((.236+.622*gap)*access*arch*vertical*recess)
        return result

    pigment = np.zeros_like(p)
    pigment[indices] = color
    wet = np.zeros(len(p))
    wet[indices] = .353-.113*tongue
    return pigment, {'Saliva': wet, 'Closed lips': attenuation(0.),
                     'Open lips': attenuation(1.)}


def enamel_surface(member, data):
    pigment, fields = dental_layers(data)
    mesh = member.head.data
    paint(mesh, 'Oral tissues', pigment)
    for field, values in fields.items():
        scalar(mesh, field, values)
    g = Graph(member.key.title()+' · Enamel, gums and tongue', (.5, .416, .334), .3)
    opening = range_weight(g, scalar_field(g, 'Lip separation'), .00058, .0071, 'Mouth aperture')
    glow = g.mix(scalar_field(g, 'Closed lips'), scalar_field(g, 'Open lips'),
                 opening, label='Light through the lips')
    moisture = g.math('MULTIPLY', scalar_field(g, 'Saliva'), glow)
    grain = g.noise(g.attribute('Bind skin'), 990., detail=2.8, rough=.54,
                    label='Papillae and enamel grain')
    variation = g.math('ADD', .976, g.math('MULTIPLY', .048, grain))
    reflected = g.math('MULTIPLY', variation, glow)
    g.set('Base Color', g.scale(g.attribute('Oral tissues'), reflected))
    g.set('Specular IOR Level', g.math('MULTIPLY', .29, glow))
    g.set('Subsurface Weight', .15)
    g.set('Subsurface Radius', (1., .49, .29))
    g.set('Subsurface Scale', .00046)
    g.set('Coat Weight', moisture)
    g.set('Coat Roughness', .123)
    g.set('Coat IOR', 1.34)
    relief = g.bump(grain, .000032, .19)
    g.set('Normal', relief)
    g.set('Coat Normal', relief)
    return g.finish()

"""Light under the pond. Match first-light.mjs on the physical nets in the stage.

The exposed wave has measured distances along the original ray and through the
shallow water. Each switch of viewpoint samples those same rays in world space.
"""
from math import tan

import bpy
import numpy as np

from coordinates import ASSETS, scalar
from optics import Graph
from pond import smooth, xyz


def path_layers(mesh, stage, geometry):
    for name in ('arrives', 'pathMetres', 'shoreRatio'):
        scalar(mesh, name, stage.read(geometry[name]))


def current(g, info):
    u, v, _ = g.separate(g.uv('Surface'))
    uv = xyz(g, u, g.math('SUBTRACT', 1., v), 0.)

    def wave(phase):
        # Expand the two separately before interpolating their radiances.
        path = ASSETS / 'first-light/live' / f"{info['wave']:02d}{phase}.webp"
        code = g.texture(path, uv)
        code.node.extension = 'EXTEND'
        square = g.mix(code, code, 1., 'MULTIPLY')
        return g.mix(square, square, 1., 'MULTIPLY', 'Linear radiance')

    return g.mix(wave('a'), wave('b'), info['melt'], label='Change in the medium')


def envelope(g, info, colour):
    m = g.math

    def attribute(name):
        return g.node('Attribute', name, attribute_name=name).outputs['Fac']

    # The blue and gold cores lead, trailing thin light fades first.
    energy = g.node('VectorMath', 'Core', operation='DOT_PRODUCT')
    g.link(colour, energy.inputs[0])
    g.link((.3, .5, .2), energy.inputs[1])
    strong = m('MINIMUM', 1., m('MULTIPLY', energy.outputs['Value'], info['top'] * 2.5))
    arrival = m('ADD', attribute('arrives'), m('MULTIPLY', .05, m('SUBTRACT', 1., strong)))
    age = m('SUBTRACT', info['moment'], arrival, 'Age of this ray')
    flash = m('EXPONENT', m('MULTIPLY', -13., m('MAXIMUM', age, 0.)))
    grown = m('MULTIPLY', smooth(g, age, 0., .07, 'Leading edge'), m('ADD', 1., m('MULTIPLY', .9, flash)))
    travel = m('DIVIDE', attribute('pathMetres'), info['goes'])
    end = m('ADD', travel, m('MULTIPLY', .05, strong))
    since = m('SUBTRACT', info['moment']-info['stands'], end)
    gone = smooth(g, since, 0., .20, 'Trailing edge')
    bank = smooth(g, attribute('shoreRatio'), .865, .992, 'Light lost in the sand')
    lasts = m('MULTIPLY', m('SUBTRACT', 1., gone), m('SUBTRACT', 1., bank))
    share = 1. + info['number']*(info['quiet']-1.)
    return m('MULTIPLY', info['top']*info['power']*share, m('MULTIPLY', grown, lasts))


def spectrum(info):
    g = Graph(f"First light · ray {info['wave']+1:02d}")
    colour = current(g, info)
    light = g.node('Emission', 'Scattered light')
    g.link(colour, light.inputs['Color'])
    g.link(envelope(g, info, colour), light.inputs['Strength'])
    # Pure additive scattering. Nothing on a film hides the next film.
    scatter = g.node('AddShader', 'Clear water')
    g.link(g.node('BsdfTransparent').outputs[0], scatter.inputs[0])
    g.link(light.outputs[0], scatter.inputs[1])
    g.link(scatter.outputs[0], g.end.inputs['Surface'])
    return g.finish()


def projector(body, stage, density):
    """Reproject the 26-wave photon density on the hands using the real lamp."""
    source = bpy.data.images.new('Light through ripples', density['width'], density['height'])
    source.colorspace_settings.name = 'Non-Color'
    rgba = stage.read(density['rgba'], dtype='u1')
    source.pixels.foreach_set(rgba.astype(np.float32).ravel()/255.)
    source.pack()
    light = body.data
    light.use_nodes = True
    tree = light.node_tree
    emission = next(n for n in tree.nodes if n.type == 'EMISSION')
    emission.location = (980., 0.)
    next(n for n in tree.nodes if n.type == 'OUTPUT_LIGHT').location = (1240., 0.)

    def node(kind, x, y=0., **options):
        value = tree.nodes.new('ShaderNode'+kind)
        value.location = (x, y)
        for name, setting in options.items():
            setattr(value, name, setting)
        return value

    # In spot coordinates the tangent of the cone's half angle defines the
    # image plane. The centre, axis and spread follow the editable spotlight.
    link = tree.links.new
    normal = node('TexCoord', -1000.).outputs['Normal']
    component = node('SeparateXYZ', -780., -240.)
    link(normal, component.inputs[0])
    depth = node('Math', -570., -240., operation='ABSOLUTE')
    link(component.outputs['Z'], depth.inputs[0])
    scale = node('Math', -355., -240., operation='DIVIDE')
    scale.inputs[0].default_value = .5 / tan(.5 * light.spot_size)
    link(depth.outputs[0], scale.inputs[1])
    distance = node('VectorMath', -130., operation='SCALE')
    link(normal, distance.inputs[0])
    link(scale.outputs[0], distance.inputs['Scale'])
    centre = node('VectorMath', 120., operation='ADD')
    link(distance.outputs[0], centre.inputs[0])
    centre.inputs[1].default_value = (.5, .5, 0.)
    texture = node('TexImage', 410., image=source, extension='CLIP')
    link(centre.outputs[0], texture.inputs['Vector'])
    link(texture.outputs['Color'], emission.inputs['Color'])


def illuminate(workshop):
    scene = workshop.scene
    # A foreground ray can cross every layer, the meniscus and the window.
    scene.cycles.transparent_max_bounces = 36
    active = workshop.stage.key == '14'
    for ob in scene.objects:
        if ob.type != 'LIGHT':
            continue
        # The lamps stand in for light leaving the wave. Only the wave itself
        # should be visible through the glassy film or reflected back from it.
        ob.visible_transmission = False
        if ob.data.type == 'POINT':
            ob.visible_glossy = False
    for index, item in enumerate(workshop.data['items']):
        density = item.get('light', {}).get('caustic')
        if density:
            projector(workshop.objects[index], workshop.stage, density)
    for glare in scene.compositing_node_group.nodes:
        if glare.type == 'GLARE':
            glare.inputs['Threshold'].default_value = .62 if active else .22
            glare.inputs['Strength'].default_value = .56 if active else .29
            glare.inputs['Size'].default_value = .65

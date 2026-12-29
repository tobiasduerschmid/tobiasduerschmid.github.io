"""Scattered light in the water around the experiment. Lengths are metres."""

import numpy as np

from coordinates import triangles
from optics import Graph


def volume(graph, tint, intensity):
    """Clear boundaries with a field of luminous water inside."""
    graph.tree.links.remove(graph.end.inputs['Surface'].links[0])
    field = graph.node('VolumePrincipled', 'Light scattered by water')
    graph.link(0., field.inputs['Density'])
    graph.link(tint, field.inputs['Emission Color'])
    graph.link(intensity, field.inputs['Emission Strength'])
    graph.link(field.outputs[0], graph.end.inputs['Volume'])
    return graph.finish()


def frustum(name, length, narrow, broad, segments=40):
    """Close both ends and weld the cylindrical UV seam for a volume boundary."""
    step = np.arange(segments)
    angle = step * (2*np.pi/segments)
    radial = np.column_stack([np.cos(angle), np.sin(angle), np.zeros(segments)])
    half = np.array([0., 0., length*.5])
    points = np.vstack((narrow*radial-half, broad*radial+half, -half, half))
    next_step = (step+1) % segments
    end = np.full_like(step, 2*segments)
    faces = np.vstack((
        np.column_stack([step, next_step, next_step+segments]),
        np.column_stack([step, next_step+segments, step+segments]),
        np.column_stack([end, next_step, step]),
        np.column_stack([end+1, step+segments, next_step+segments])))
    return triangles(name, points, faces)


def shaft(stage, item, dimensions, label):
    """Preserve each beam axis, start, end and radii from the player."""
    points = stage.read(dimensions['position'], 3)
    height = points[:, 1]
    narrow, broad = [float(np.linalg.norm(points[i, [0, 2]]))
                     for i in [height.argmin(), height.argmax()]]
    span = float(np.ptp(height))
    shape = frustum(label, span, narrow, broad)
    graph = Graph(label, (.28, .3, .4))
    m = graph.math
    position = graph.node('TexCoord').outputs['Object']
    x, y, z = graph.separate(position)
    along = m('ADD', .5, m('DIVIDE', z, span), 'Travel along beam')
    radius = m('ADD', narrow, m('MULTIPLY', broad-narrow, along))
    squared = m('ADD', m('MULTIPLY', x, x), m('MULTIPLY', y, y))
    relative = m('DIVIDE', squared, m('MULTIPLY', radius, radius))
    gold = item['path'].startswith('s.17.')
    core = m('POWER', m('MAXIMUM', 0., m('SUBTRACT', 1., relative)), 3 if gold else 6)
    waist = m('DIVIDE', core, radius)
    decay = m('POWER', m('MAXIMUM', 0., m('SUBTRACT', 1., along)), 1.7)
    silt = graph.noise(position, 11./span, 3, .55, 'Particles in the water')
    density = m('MULTIPLY', m('ADD', .64, silt), .82 if gold else 1.62)
    strength = m('MULTIPLY', density, m('MULTIPLY', waist, decay))
    tint = stage.info['materials'][item['material']]['beam']
    shape.materials.append(volume(graph, tint, strength))
    return shape


def core_light():
    """A luminous cloud around the core, visible from every side."""
    graph = Graph('The first spark · light in the water')
    p = graph.node('TexCoord').outputs['Generated']
    radius = graph.node('VectorMath', 'Distance to spark', operation='DISTANCE')
    graph.link(p, radius.inputs[0])
    graph.link((.5, .5, .5), radius.inputs[1])
    r = graph.math('MULTIPLY', 2., radius.outputs['Value'])
    r2 = graph.math('MULTIPLY', r, r)
    core = graph.math('EXPONENT', graph.math('MULTIPLY', -27., r2))
    halo = graph.math('POWER', graph.math('MAXIMUM', 0., graph.math('SUBTRACT', 1., r2)), 3.)
    strength = graph.math('ADD', graph.math('MULTIPLY', 48., core), graph.math('MULTIPLY', .37, halo))
    return volume(graph, (1., .704, .421), strength)


def crystal():
    graph = Graph('Quartz · thread of silver', (.87, .84, 1.), .057)
    graph.set('IOR', 1.48)
    graph.set('Transmission Weight', .91)
    graph.set('Coat Weight', .55)
    graph.set('Thin Film Thickness', 331.)
    graph.illuminate((.27, .36, .76), .27)
    graph.thin(.62)
    return graph.finish()


def cavity():
    graph = Graph('White water · spark', (1., .86, .64), .036)
    graph.set('IOR', 1.41)
    graph.set('Transmission Weight', .71)
    graph.set('Coat Weight', .48)
    graph.illuminate((1., .79, .41), 7.4)
    graph.thin(.33)
    return graph.finish()


def froth(wave):
    title = 'Pressure front' if wave else 'Cavitation'
    graph = Graph(title, (.78, .83, .937), .022)
    graph.set('Transmission Weight', .85 if wave else .48)
    graph.set('IOR', 1.124 if wave else 1.32)
    graph.set('Coat Weight', .93)
    graph.set('Thin Film Thickness', 466.)
    rim = graph.node('LayerWeight', 'Grazing incidence').outputs['Fresnel']
    thin = graph.math('MULTIPLY', rim, .32 if wave else .73)
    graph.thin(graph.math('SUBTRACT', .993 if wave else .923, thin))
    if not wave:
        graph.illuminate((.28, .41, .86), graph.math('MULTIPLY', rim, 1.77))
    return graph.finish()


def jewel():
    graph = Graph('Mercury in the catch', (.31, .177, .092), .14, .67)
    graph.set('Coat Weight', .71)
    graph.set('Transmission Weight', .21)
    graph.illuminate((.58, .31, .121), .27)
    return graph.finish()

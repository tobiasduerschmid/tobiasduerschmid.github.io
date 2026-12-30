"""Sample the actor's cheek band on a fixed triangular lattice in millimetres.

Both materials instance the same projection group. Every illuminated point
gets its own interpolated tissue coordinates. A turn, neck stretch or finger
bend changes neither the projection axis nor the lattice anchor.
"""
import bpy
import numpy as np

import dermal_band as band
from optics import Graph
from tissue_nodes import scalar_field


def dot(g, point, axis):
    node = g.node('VectorMath', operation='DOT_PRODUCT')
    g.link(point, node.inputs[0])
    g.link(axis, node.inputs[1])
    return node.outputs['Value']


def combine(g, x, y, z=0.):
    node = g.node('CombineXYZ')
    for value, port in zip((x, y, z), node.inputs):
        g.link(value, port)
    return node.outputs[0]


def vector(g, op, *values):
    node = g.node('VectorMath', operation=op)
    for value, port in zip(values, node.inputs):
        g.link(value, port)
    return node.outputs[0]


class Projection(Graph):
    """One reusable triangular projection, independent of view and axis."""

    def __init__(self, title):
        self.material = self.tree = bpy.data.node_groups.new(title, 'ShaderNodeTree')
        for name in ('Site', 'Plane'):
            self.tree.interface.new_socket(name=name, in_out='INPUT', socket_type='NodeSocketVector')
        self.tree.interface.new_socket(name='Residual', in_out='OUTPUT', socket_type='NodeSocketVector')
        inputs = self.tree.nodes.new('NodeGroupInput')
        self.site, self.plane = inputs.outputs[:2]
        self.end = self.tree.nodes.new('NodeGroupOutput')
        self.coat = None

    def sample(self, origin, offset, image, sites):
        index = vector(self, 'ADD', origin, offset)
        address = vector(self, 'ADD', self.plane, index)
        uv = vector(self, 'MULTIPLY', address, (1./(3*band.SIDE), 1./band.SIDE, 0.))
        lookup = self.node('TexImage', 'Registered site', image=sites, interpolation='Closest')
        self.link(uv, lookup.inputs['Vector'])
        distribution = lookup.outputs['Color']
        # GLSL mat2(c,-s,s,c) rotates the offset clockwise about Z.
        forward = dot(self, index, (1., .5, 0.))
        height = dot(self, index, (0., .8660254, 0.))
        delta = vector(self, 'SUBTRACT', self.site, combine(self, forward, height))
        turn = self.node('VectorRotate', 'Neighbourhood', rotation_type='Z_AXIS')
        self.link(delta, turn.inputs['Vector'])
        self.link(dot(self, distribution, (0., 0., -2.*np.pi)), turn.inputs['Angle'])
        shifted = vector(self, 'MULTIPLY_ADD', distribution, (.26, .26, 0.), (.37, .37, 0.))
        coords = vector(self, 'MULTIPLY_ADD', turn.outputs[0], (.275, .275, 0.), shifted)
        tex = self.node('TexImage', 'Cheek or forehead band', image=image, extension='EXTEND')
        self.link(coords, tex.inputs['Vector'])
        return tex.outputs['Color']

    def interpolate(self, image, sites):
        p = combine(self, dot(self, self.site, (1., -.57735027, 0.)),
                    dot(self, self.site, (0., 1.15470054, 0.)))
        origin = vector(self, 'FLOOR', p)
        b = vector(self, 'SUBTRACT', p, origin)
        s = self.math('GREATER_THAN', dot(self, b, (1., 1., 0.)), 1.)
        other = self.math('SUBTRACT', 1., s)
        anchor = combine(self, s, s)
        local = vector(self, 'ABSOLUTE', vector(self, 'SUBTRACT', b, anchor))
        x, y, _ = self.separate(local)
        weights = combine(self, self.math('SUBTRACT', 1., self.math('ADD', x, y)), x, y)
        blend = vector(self, 'NORMALIZE', vector(self, 'MULTIPLY', weights, weights))
        offsets = anchor, combine(self, other, s), combine(self, s, other)
        a, b, c = [self.scale(self.sample(origin, offset, image, sites), weight)
                   for offset, weight in zip(offsets, self.separate(blend))]
        self.link(vector(self, 'ADD', a, vector(self, 'ADD', b, c)), self.end.inputs[0])
        return self.finish()


def sample(g, key, window, rest):
    name = key.title()+' • Tissue projection'
    group = bpy.data.node_groups.get(name)
    if group is None:
        image = band.packed(key.title()+' • Dermal band', lambda: band.residual(key, tuple(window)))
        sites = band.packed('Tissue • Lattice', band.placements)
        group = Projection(name).interpolate(image, sites)

    # The stored points are in metres with a .25 m offset from the jaw.
    mm = window[3]/(.55*2896.*window[2])
    coordinates = g.scale(vector(g, 'SUBTRACT', rest, (.25, .25, .25)), 1000.*mm)
    axes = g.separate(coordinates)
    weights = g.separate(vector(g, 'NORMALIZE', g.attribute('Projection')))
    fields = []
    for i, (a, b, _) in enumerate(band.PLANES):
        projection = g.node('Group', 'Dermal band • '+'XYZ'[i], node_tree=group)
        g.link(combine(g, axes[a], axes[b]), projection.inputs['Site'])
        x, y = band.OFFSETS[i]
        g.link((x+i*band.SIDE+.5, y+.5, 0.), projection.inputs['Plane'])
        fields.append(g.scale(projection.outputs[0], weights[i]))
    return vector(g, 'ADD', fields[0], vector(g, 'ADD', *fields[1:]))


def apply(g, key, window, rest, skin, oil, normal):
    colour, film, fluctuation = g.separate(g.attribute('Skin transfer'))
    detail = sample(g, key, window, rest)
    tint = vector(g, 'ADD', (1., 1., 1.), g.scale(detail, colour))
    skin = g.mix(skin, tint, 1., 'MULTIPLY', 'Borrowed cheek pigment')
    change = g.math('MULTIPLY', -.19, dot(g, detail, (.2126, .7152, .0722)))
    oil = g.math('ADD', oil, g.math('ADD', fluctuation, g.math('MULTIPLY', film, change)))
    rise = g.math('MULTIPLY', scalar_field(g, 'Tissue grain'), dot(g, detail, (.26, .58, .16)))
    return skin, oil, g.bump(rise, .000061, 1., normal)

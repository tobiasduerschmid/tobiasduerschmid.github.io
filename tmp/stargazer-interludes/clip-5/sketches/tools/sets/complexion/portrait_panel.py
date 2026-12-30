"""Flux-normalised luminous apertures on a real Cycles area light."""

from math import erf, pi, sqrt
from typing import NamedTuple


class Aperture(NamedTuple):
    center: tuple
    width: float

    def integral(self, aspect):
        """Mean intensity of a unit-peak Gaussian over a rectangular panel."""
        x, y = self.center
        return marginal(x, self.width)*marginal(y, self.width/aspect)


def marginal(center, width):
    return .5*sqrt(pi)*width*(erf((1.-center)/width)+erf(center/width))


# Relative to the width of the whole emitting face. Even at the narrow
# secondary opening, every illuminating ray originates on the fixture.
PRIMARY = Aperture((.177, .542), .065)
SECONDARY = Aperture((.915, .591), .061)
RATIO = .815


def emission_pattern(lamp, filament):
    """Partition a fixture's radiant power between its diffuser and two lamps."""
    if lamp.node_tree is None:
        lamp.use_nodes = True
    net = lamp.node_tree
    emitter = next(n for n in net.nodes if n.type == 'EMISSION')
    emitter.label = 'Calibrated radiant flux'

    def node(name, x, y, **properties):
        obj = net.nodes.new('ShaderNode'+name)
        obj.location = emitter.location.x+x, emitter.location.y+y
        for key, value in properties.items():
            setattr(obj, key, value)
        return obj

    def profile(aperture, name, row):
        x, y = aperture.center
        distance = node('VectorMath', -1520, row, operation='DISTANCE', label=name)
        net.links.new(origin.outputs[0], distance.inputs[0])
        distance.inputs[1].default_value = (x, y*aspect, 0.)
        square = node('Math', -1290, row, operation='MULTIPLY')
        for port in square.inputs[:2]:
            net.links.new(distance.outputs['Value'], port)
        falloff = node('Math', -1080, row, operation='MULTIPLY')
        net.links.new(square.outputs[0], falloff.inputs[0])
        falloff.inputs[1].default_value = -1./aperture.width**2
        gaussian = node('Math', -887, row, operation='EXPONENT')
        net.links.new(falloff.outputs[0], gaussian.inputs[0])
        return gaussian.outputs[0]

    uv = node('TexCoord', -1990, 0).outputs['UV']
    origin = node('VectorMath', -1770, 0, operation='MULTIPLY')
    net.links.new(uv, origin.inputs[0])
    aspect = lamp.size_y/lamp.size
    origin.inputs[1].default_value = (1., aspect, 1.)
    pair = node('Math', -677, -115, operation='MULTIPLY_ADD', label='Filament pair')
    net.links.new(profile(SECONDARY, 'Secondary opening', -159), pair.inputs[0])
    pair.inputs[1].default_value = RATIO
    net.links.new(profile(PRIMARY, 'Primary opening', 154), pair.inputs[2])

    # The integral includes the tails cut off at the edges of the housing.
    active = min(.971, .684*filament)
    total = PRIMARY.integral(aspect)+RATIO*SECONDARY.integral(aspect)
    diffuser = node('Math', -465, 8, operation='MULTIPLY_ADD', label='Opal diffuser')
    net.links.new(pair.outputs[0], diffuser.inputs[0])
    diffuser.inputs[1].default_value = active/total
    diffuser.inputs[2].default_value = 1.-active
    net.links.new(diffuser.outputs[0], emitter.inputs['Strength'])

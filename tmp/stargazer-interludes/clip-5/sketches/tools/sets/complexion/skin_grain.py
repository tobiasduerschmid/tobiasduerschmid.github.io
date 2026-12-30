"""Recover fine local skin contrast independently of the old key light.

Use the two original UV maps on the neutral tissue. The filter footprint
follows the image detail when a muscle compresses or stretches it. It never
follows the camera. The actual light supplies the moving specular lobe.
"""
from native_projection import portraits
from portrait_uv import smooth
from tissue_nodes import scalar_field, range_weight


# Relative contrast lost at the source resolution of each actor's cheek.
DETAIL = {'sophia': 1.19, 'mara': .28, 'captain': .41, 'malik': .54}


def support(key, capture, site, aperture, confidence):
    """Do not reprint the old lashes, lip seal, jaw shadow or hairline."""
    p = capture.points
    ao, lips, rim = capture.regions.T
    clear = smooth(.12, .47, ao)*smooth(.57, .045, lips)*smooth(.42, .06, rim)
    clear *= smooth(1.85, 6.2, site[:, 0])*(1.-capture.ear)*(1.-aperture.inside)
    throat = smooth(-.028, .009, p[:, 1]-p[16958, 1])
    brow = smooth(.075, .032, p[:, 1]-capture.orbits[1, 1])
    return DETAIL[key]*clear*throat*brow*confidence


def fine_band(g, image, layer):
    """Reject both broad illumination and sharp contours in linear light."""
    uv = g.uv(layer)
    def luminance(dx, dy):
        coordinates = uv
        if dx or dy:
            offset = g.node('VectorMath', 'Skin sampling radius', operation='ADD')
            g.link(uv, offset.inputs[0])
            # The angled image has 2.31 times as many texels in the
            # same field. Keep both filters at the same normalized radius.
            g.link((dx/1254., dy/1254., 0.), offset.inputs[1])
            coordinates = offset.outputs[0]
        paint = g.texture(image, coordinates, linear=False)
        value = g.node('VectorMath', 'Skin luminance', operation='DOT_PRODUCT')
        g.link(paint, value.inputs[0])
        g.link((.2126, .7152, .0722), value.inputs[1])
        return value.outputs['Value']

    centre = luminance(0., 0.)
    radius = 1.91
    samples = [luminance(x, y) for x, y in ((radius, 0.), (-radius, 0.), (0., radius), (0., -radius))]
    total = g.math('ADD', g.math('ADD', *samples[:2]), g.math('ADD', *samples[2:]))
    average = g.math('MULTIPLY', total, .25)
    change = g.math('SUBTRACT', centre, average)
    contrast = g.math('DIVIDE', change, g.math('ADD', .021, average))
    clear = range_weight(g, g.math('ABSOLUTE', contrast), .39, .136, 'Exclude strong contours')
    return g.math('MULTIPLY', contrast, clear)


def grain(g, key):
    straight, angled = portraits(key)
    a = fine_band(g, straight, 'Features')
    b = fine_band(g, angled, 'Contours')
    delta = g.math('MULTIPLY', scalar_field(g, 'Three quarter'), g.math('SUBTRACT', b, a))
    tissue = g.math('MULTIPLY', scalar_field(g, 'Skin grain'), g.math('ADD', a, delta))
    neck = g.math('MULTIPLY', scalar_field(g, 'Neck exposure'), a)
    return tissue, neck


def finish(g, detail, normal):
    """At 3% local contrast the relief is just over five micrometres."""
    return g.bump(detail, .000174, 1., normal)

"""Optical response shared by the neck, face and exposed body surfaces."""

from native_lids import coat
from tissue_nodes import tissue_scattering


def grain(g, rest):
    return g.noise(rest, 573., detail=2.6, rough=.56, label='Fine ridges')


def finish(g, wet, ridges, normal, *, cartilage=None, lip=0., oil=1., tear=0., nail=None, diffuse=None):
    """Keep the secondary film thin on dry tissue and clear over wet tissue."""
    tissue_scattering(g, cartilage)
    sheen = g.math('SUBTRACT', .283, g.math('MULTIPLY', .078, lip))
    g.set('Specular IOR Level', g.math('MULTIPLY', sheen, oil))
    g.set('IOR', 1.428)
    g.set('Coat IOR', 1.336)
    g.set('Sheen Weight', g.math('MULTIPLY', .026, oil))
    g.set('Sheen Roughness', .39)
    g.set('Sheen Tint', (.756, .451, .287))
    cuticle = g.math('ADD', .713, g.math('MULTIPLY', .287, lip))
    coat(g, tear, g.math('MULTIPLY', wet, cuticle))
    micro = g.math('ADD', .482, g.math('MULTIPLY', .121, ridges))
    response = g.math('ADD', .113, g.math('MULTIPLY', .048, lip))
    roughness = g.math('SUBTRACT', micro, g.math('MULTIPLY', response, wet))
    if nail is not None:
        roughness = g.math('SUBTRACT', roughness, g.math('MULTIPLY', .212, nail))
    g.set('Roughness', roughness)
    g.set('Normal', normal if diffuse is None else diffuse)
    g.set('Coat Normal', normal)
    return g.finish()

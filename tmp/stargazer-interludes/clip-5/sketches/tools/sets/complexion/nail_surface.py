"""Match the player's nail beds with a continuous moving keratin layer.

The distal bone coordinates are calibrated on each actor. Interpolate
these coordinates before measuring the cuticle so a macro shot keeps
the lunula and free edge even between sparse fingertip vertices.
"""
from tissue_nodes import range_weight


def plate(g, tissue, normal):
    u, v, facing = g.separate(g.attribute('Nail coordinates'))
    du = g.math('POWER', g.math('ABSOLUTE', u), 3.86)
    dv = g.math('POWER', g.math('ABSOLUTE', v), 2.91)
    site = g.math('ADD', du, dv)
    # The path tracer samples the footprint. Retain the narrowest
    # physical edge of the interactive shader at each sample.
    border = range_weight(g, site, 1.062, .938, 'Nail silhouette')
    surface = range_weight(g, facing, .30, .62, 'Dorsal nail plate')
    cap = g.math('MULTIPLY', border, surface)
    lateral = g.math('MULTIPLY', v, v)
    tip = g.math('SUBTRACT', u, g.math('MULTIPLY', .118, lateral))
    root = g.math('ADD', u, g.math('MULTIPLY', .328, lateral))
    free = range_weight(g, tip, .764, .878, 'Free edge')
    moon = range_weight(g, root, -.758, -.826, 'Lunula')
    sides = range_weight(g, site, .78, .99, 'Inner margin')
    sides = g.math('MULTIPLY', sides, range_weight(g, site, 1.58, 1.04, 'Outer margin'))
    margin = g.math('MULTIPLY', sides, range_weight(g, facing, .35, .66, 'Nail walls'))
    # Fine longitudinal lines follow the tip through a bend or a grasp.
    stria = g.math('SINE', g.math('MULTIPLY', 96., v))
    variation = g.math('ADD', g.math('MULTIPLY', .192, moon), g.math('MULTIPLY', .024, stria))
    colour = g.mix(tissue, (1.065, .926, .98), 1., 'MULTIPLY', 'Nail bed')
    colour = g.mix(colour, (.032, .016, .018), 1., 'ADD')
    colour = g.scale(colour, g.math('ADD', 1., variation))
    tip = g.mix(tissue, (1.16, 1.25, 1.51), 1., 'MULTIPLY', 'Keratin tip')
    tip = g.mix(tip, (.052, .051, .036), 1., 'ADD')
    tissue = g.mix(tissue, g.mix(colour, tip, free), cap, label='Natural nails')
    tissue = g.scale(tissue, g.math('SUBTRACT', 1., g.math('MULTIPLY', .18, margin)))
    height = g.math('SUBTRACT', cap, g.math('MULTIPLY', .37, margin))
    height = g.math('ADD', height, g.math('MULTIPLY', .012, g.math('MULTIPLY', cap, stria)))
    return tissue, cap, g.bump(height, .000083, .69, normal)

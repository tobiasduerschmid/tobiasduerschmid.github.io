"""Develop the moving eyelid, including the wet line on its lower edge.

Use distances to the undeformed lash roots in mm. A blink reveals the
skin hidden under those lashes in both source portraits. The real fibres
are independent geometry, so their shadow can follow any new light.
"""

import numpy as np

from native_pigment import albedo
from portrait_uv import smooth
from tissue_nodes import range_weight, scalar_field
from wrinkle_fields import driven


def margin_coordinates(capture, loops):
    """Distance, lower margin, position along the rim towards the tear duct."""
    points = capture.points*1000.
    site = np.zeros((len(points), 3))
    site[:, 0] = 8.
    inset = np.zeros(len(points))
    for side, loop in enumerate(loops[:2]):
        eye = capture.orbits[side]*1000.
        nearby = np.flatnonzero(np.linalg.norm(points[:24049]-eye, axis=1) < 25.)
        rim = points[loop]
        edges = np.roll(rim, -1, axis=0)-rim
        delta = points[nearby, None]-rim
        fraction = np.einsum('vti,ti->vt', delta, edges)/np.sum(edges**2, axis=1)
        t = np.clip(fraction, 0., 1.)
        gap = np.linalg.norm(delta-t[:, :, None]*edges, axis=2)
        segment = gap.argmin(axis=1)
        choice = np.arange(len(nearby)), segment
        along = (segment+t[choice])/(.5*len(loop))
        toward = np.abs(1.-along)
        site[nearby] = np.c_[np.minimum(8., gap[choice]), along < 1., toward if side else 1.-toward]
        # Positive inward distance behind the lash root, in millimetres.
        foot = rim[segment]+t[choice][:, None]*edges[segment]
        radial = np.linalg.norm(foot-eye, axis=1)-np.linalg.norm(points[nearby]-eye, axis=1)
        inset[nearby] = np.clip(radial, -3., 3.)
    return site, inset


def lid_tissue(key, capture, site):
    """Return open and closed pigments plus masks for the exposed tarsal plate."""
    d, lower, toward = site.T
    reference = np.asarray(capture.exposure['mid'])
    mid = np.asarray(albedo(key))
    ground = capture.base*(mid/reference)
    skin = (.35*ground+.65*mid)*(.928, .942, 1.066)
    corners = smooth(-.028, .241, toward)*smooth(1.015, .777, toward)
    fold = corners*np.exp(-((d-3.68)*.64)**2)
    shadow = smooth(3.21, 1.12, d)
    lash = smooth(1.861, .639, d)*(1.-.692*smooth(.62, 1., toward))
    fan = .826*smooth(.271, .035, toward)*smooth(2.07, .58, d)
    upright = np.maximum(fan, lash)
    opened = .606*(1.-.091*fold)*(1.-.347*shadow)
    closed = .8*(1.-.033*fold)*(1.-.132*shadow)
    root = np.array([.058, .045, .047])
    front = skin*opened[:, None]*(1.+upright[:, None]*(root-1.))
    underside = skin*closed[:, None]*(1.+lash[:, None]*(root-1.))
    a = smooth(4.56, 1.38, d)*(1.-lower)*(.635+.309*upright)
    b = smooth(7.95, 5.32, d)*(1.-lower)*(.078+.922*corners)*.943
    pigments = {'Open lid': front, 'Closed lid': underside, 'Lid site': site}
    return pigments, {'Open coverage': a, 'Closed coverage': b}


def surface(g, member, hue):
    """Lift the borrowed lash shadow from newly exposed skin during closure."""
    control = driven(g, 'Tarsal plate', member.head.data.shape_keys, 'key_blocks["blink"].value')
    closed = range_weight(g, control, .034, .94, 'Exposed lid')

    def recover(name):
        amount = scalar_field(g, name+' coverage')
        return g.mix(hue, g.attribute(name+' lid'), amount, label=name+' lid')

    lid = g.mix(recover('Open'), recover('Closed'), closed, label='Moving lid')
    distance, lower, toward = g.separate(g.attribute('Lid site'))
    # Subdivide signed distance, then evaluate the transmittance. A
    # falloff computed at vertices alone bleeds across the lash roots.
    depth = g.math('MAXIMUM', 0., g.math('SUBTRACT', scalar_field(g, 'Lid inset'), .034))
    loss = g.math('EXPONENT', g.math('MULTIPLY', -1.72, depth))
    upper = range_weight(g, lower, .71, .094, 'Upper tarsal shelf')
    span = range_weight(g, distance, 4.3, 2.74, 'Lash shadow extent')
    corner = range_weight(g, toward, .758, .948, 'Punctal recess')
    sealed = g.math('SUBTRACT', 1., g.math('MULTIPLY', .966, corner))
    zone = g.math('MULTIPLY', upper, g.math('MULTIPLY', span, sealed))
    dim = g.math('MULTIPLY', g.math('SUBTRACT', 1., loss), zone)
    lid = g.scale(lid, g.math('SUBTRACT', 1., g.math('MULTIPLY', .965, dim)))
    # The lower edge has a thin, bright wet coating over softer pink tissue.
    roll = range_weight(g, distance, 1.54, .36, 'Inferior margin')
    exposed = range_weight(g, toward, .07, .28, 'Free margin')
    contact = g.math('MULTIPLY', lower, exposed)
    mucosa = g.math('MULTIPLY', .144, g.math('MULTIPLY', contact, roll))
    rose = g.mix(g.attribute('Primer'), (1.09, .87, .819), 1., 'MULTIPLY')
    # A path tracer already integrates the pixel footprint. Keep the film
    # at its actual bind width when the camera moves away.
    wet = range_weight(g, distance, .187, .04, 'Lacrimal meniscus')
    bead = g.noise(g.attribute('Bind skin'), 693., detail=1.61, label='Broken meniscus')
    film = range_weight(g, bead, .12, .71, 'Water between creases')
    tear = g.math('MULTIPLY', g.math('MULTIPLY', contact, wet), film)
    return g.mix(lid, rose, mucosa, label='Mucosa'), tear, control


def coat(g, tear, sebum):
    """Let the wet strip return each actual luminaire at a narrower angle."""
    weight = g.math('ADD', g.math('MULTIPLY', sebum, .217), g.math('MULTIPLY', tear, .063))
    g.set('Coat Weight', weight)
    g.set('Coat Roughness', g.math('SUBTRACT', .283, g.math('MULTIPLY', tear, .184)))

"""Follow the corneal bulge as the globe rotates across the palpebral fissure.

The tarsal plate and lower lid slide by different amounts. Constrain
each displacement to the actor's socket, fading through both tendons.
This is an ocular control. It never depends on the camera.
"""
import numpy as np
from scipy.spatial import cKDTree

from portrait_uv import smooth


# Millimetre displacement of the lid crown and the softer lower border.
# Medial and lateral gaze engage different parts of the rim.
TRAVEL = {
    'sophia': (.89, .65, .32),
    'mara': (.53, .43, .23),
    'malik': (.42, .32, .19),
    'captain': (.38, .29, .16),
}


def orbital_step(out, depth, height, rise):
    delta = depth*depth - rise*(2.*height+rise)
    shift = np.sqrt(np.maximum(.01, delta))-depth
    out[:, 1] = -np.clip(shift, -.57, .41)*smooth(1.9, 8.6, depth)
    out[:, 2] = rise
    out *= .001


def horizontal_gaze(key, points, centres, rings, controls):
    opened = (points+controls['restLids'])[:24049]*1000.
    peak, temporal, roll = TRAVEL[key]
    # The first globe is the actor's right eye in the bind pose.
    for i, (center, ids) in enumerate(zip(centres, rings[:2])):
        side = 'R' if i == 0 else 'L'
        x, depth, h = ((opened-center)*[np.sign(center[0]), -1., 1.]).T
        u = (x-x[ids].min())/np.ptp(x[ids])
        high = cKDTree(opened[np.r_[ids[0], ids[:29:-1]]]).query(opened)[0]
        low = cKDTree(opened[ids[:31]]).query(opened)[0]
        top = smooth(-.83, .83, (low-high)/np.maximum(.3, low+high))
        tissue = np.exp(-.5*(np.minimum(high, low)/3.74)**2)
        tissue *= smooth(.026, .235, u)*smooth(.993, .774, u)*smooth(.3, 4.6, depth)
        nasal = np.exp(-.5*((u-.324)/.139)**2)
        outer = np.exp(-.5*((u-.741)/.171)**2)
        middle = np.exp(-.5*((u-.475)/.267)**2)
        inward = tissue*(top*(peak*nasal-.951*temporal*outer) -
                          (1.-top)*roll*(.43*middle+.25*outer))
        outward = tissue*(top*temporal*(.51*middle+.929*outer-.21*nasal) +
                           (1.-top)*roll*(1.09*middle+.36*nasal))
        for name, delta in [('lidNasal', inward), ('lidTemporal', outward)]:
            shape = np.zeros_like(points)
            orbital_step(shape[:len(h)], depth, h, delta)
            controls[name+side] = shape

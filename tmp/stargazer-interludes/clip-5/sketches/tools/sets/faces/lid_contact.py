"""Refine contact in the final fraction of the blink. Distances in mm."""
from scipy.spatial import cKDTree

import numpy as np

from lid_motion import arc_offset


def roll_margin(key,points,centres,rings,controls):
    travel = {'sophia': .074, 'mara': .147, 'malik': .472, 'captain': .062}[key]
    position = points + controls['restLids']
    closed = (position[:24049]+controls['blink'][:24049])*1000.
    for centre,loop in zip(centres, rings):
        dist = cKDTree(closed[loop]).query(closed)[0]
        front = centre[1]-closed[:,1]
        support = np.exp(-.5*(dist/3.18)**2)*np.clip((front-3.)/3.,0.,1.)
        controls['blink'][:24049,1] -= .001*travel*support
    controls['lidArc'] = arc_offset(position, controls['blink'], centres*.001)

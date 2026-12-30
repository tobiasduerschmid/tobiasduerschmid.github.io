"""Neutral mouth and nose profiles, measured on the two portrait cameras.

All adjustments operate on unposed millimetres. Displace the upper and
lower lip corners together. A shift across only one margin breaks closures.
"""
from typing import NamedTuple
import numpy as np
from portrait_uv import smooth


class Features(NamedTuple):
    corner: float       # height at the commissures
    bow: float          # vermilion peak compression
    breadth: float      # lateral reduction per side
    wing: float         # lower the alar roof
    lip: float          # roundness of the upper vermilion boundary
    crown: float        # upper central incisor adjustment


PORTRAITS = {
    'sophia': Features(1.36,.53,.58,.72,.23,.39),
    'mara': Features(.85,.49,.62,.22,.17,.45),
    'malik': Features(.68,.43,.25,.17,.28,.26),
    'captain': Features(.14,.28,.48,.21,.12,.31),
}


def roll_lip(v,design):
    x,d,h = ((v-v[[2905,2883]].mean(0))*[1.,-1.,1.]).T.copy()
    radius = abs(x[6135])
    u = abs(x)/radius
    edge = smooth(1.72,1.06,u)*smooth(-28.,-9.,d)
    edge *= smooth(17.,7.,abs(h))
    outer = smooth(.18,.94,u)
    # Same shift above and below the seam, with a short tail into the cheek.
    v[:,2] += design.corner*outer*edge
    v[:,0] -= design.breadth*edge*np.sign(x)*smooth(.0,.94,u)
    # Round the two peaks into the philtrum. Preserve the contact margin
    # and leave enough upper lip to roll against the teeth on an F or V.
    bow = np.exp(-((u-.224)/.264)**2)-.26*np.exp(-(x/2.6)**2)
    peak = bow*smooth(1.3,6.4,h)*smooth(14.,7.,h)*smooth(-1.7,3.7,d)
    v[:,2] -= design.bow*peak
    v[:,1] -= design.lip*peak


def bridge(v,design):
    x,d,h = ((v-v[17088])*[1.,-1.,1.]).T.copy()
    radius = abs(x[11424])
    # As the alar roof comes down, maintain the depth of each nostril.
    shell = smooth(radius+7.,radius-.5,abs(x))*smooth(-25.,-11.,d)
    shell *= smooth(-11.,-5.,h)*smooth(11.,-1.,h)
    v[:,2] -= design.wing*shell
    v[:,0] -= .33*design.wing*shell*np.tanh(x*.22)


def refine(key,points):
    design = PORTRAITS[key]
    skin = points[:24049]
    roll_lip(skin,design)
    bridge(skin,design)
    # Keep both dental arches and the tongue positioned as a unit.
    points[24049:28295,2] += design.crown

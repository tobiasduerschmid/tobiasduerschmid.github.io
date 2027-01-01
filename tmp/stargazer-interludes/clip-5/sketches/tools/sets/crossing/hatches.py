"""Sliding shell doors seen from the swimming channel down the middle of the ship.

Build in the unrolled metres of the room. Each metre across the hull
contracts to about half a metre at this depth when wrapped.
"""
from typing import NamedTuple

import numpy as np
from atelier import X, Z
from cabins import BACK, BLUE, BRASS, oval

SEAL = ((.005, .014, .027), .47, .12)
GOLD = ((.69, .289, .068), .26, .78, .119)
REED = ((.248, .119, .064), .38, .66, .049)
SHELL = ((.026, .092, .145), .34, .41, .111)
GUIDE = ((.45, .89, .924), .25, .29, .82)
POWER = .73


class Hatch(NamedTuple):
    x: float = 0.
    half: float = 1.14
    rise: float = 1.59
    slide: float = 0.  # fraction of the stroke into the pocket

    @property
    def centre(self):
        return self.x*X + BACK*Z

    def outline(self, angles):
        return oval(angles, (self.half, self.rise, 0.), POWER)


# Keep clear of the diagnostic arch and the stem of the fruit basket.
# The two growing chambers and the shared meal are open to passing swimmers.
FITTINGS = {
    'Healing current': Hatch(-.12, .94, 1.41),
    'Shared harvest': Hatch(1.18, .936, 1.63, .59),
    'Orchard': Hatch(half=1.19, rise=1.69, slide=.65),
    'Kelp garden': Hatch(half=1.19, rise=1.69, slide=.49),
}


def doorway(room, edge, silk, title):
    hatch = FITTINGS.get(title, Hatch())
    throat = hatch.outline(np.linspace(0., 2*np.pi, len(edge)))
    # Start the wall at the opening so there is clear water behind parted leaves.
    mouth = hatch.centre+throat
    room[silk].grid(np.stack([mouth+u*(edge-mouth) for u in np.linspace(0., 1., 18)]))
    room[BRASS].cord(mouth, .054, side=Z)
    collar(room, hatch, throat)
    leaves(room, hatch, silk)


def collar(room, hatch, throat):
    """Recessed runners, rolled bronze rim and two short guide lights."""
    profile = [(1., 0.), (1., .11), (.985, .197), (1.058, .264),
               (1.156, .236), (1.214, .098), (1.214, .0)]
    lip = [hatch.centre + throat*scale - z*Z for scale, z in profile]
    room[BLUE].grid(np.stack(lip))
    room[SEAL].cord(lip[2], .047, side=Z)
    room[GOLD].cord(lip[3], .041, side=Z)
    room[BRASS].cord(lip[5], .077, side=Z)
    # Lamps sit between the clamps that hold the ring to the pressure wall.
    step = (len(throat)-1)//12
    for i in range(0, len(throat)-1, step):
        room[BRASS].cord([lip[3][i], lip[4][i]-.023*Z, lip[5][i]], .039, side=Z, sides=6)
        room[GOLD].bead(lip[4][i]-.031*Z, .057, sides=8)
        if i//step in (2, 3, 8, 9):
            room[GUIDE].cord(lip[4][i:i+step+1]-.019*Z, .022, side=Z, sides=6)


def leaves(room, hatch, silk):
    # A straight meeting edge slides behind the curved jamb. Trim both
    # leaves where they disappear into the pockets at the sides.
    angle = np.arccos(hatch.slide**(1/POWER))
    outline = hatch.outline(np.linspace(-angle, angle, 49))
    inner = outline.copy()
    inner[:, 0] = hatch.half*hatch.slide
    panel = np.stack([inner+u*(outline-inner) for u in np.linspace(0., 1., 9)])
    for sign in (-1, 1):
        def face(points, depth):
            return hatch.centre + points*[sign, 1., 1.] - depth*Z

        room[silk].grid(face(panel, .008))
        room[SHELL].grid(face(panel, .094))
        if hatch.slide:
            room[BRASS].grid(np.stack([face(inner, .008), face(inner, .094)]))
        # When latched, the leaves meet on a single gasket.
        if hatch.slide or sign == 1:
            room[SEAL].cord(face(inner, .096), .044, side=Z)
        room[GOLD].cord(face(inner+.056*X, .11), .019, side=Z, sides=6)
        if not hatch.slide:
            flutes(room, face, outline)
        grip(room, face, hatch.half*hatch.slide)


def flutes(room, face, outline):
    # Fine shell ribs fan out of the two sockets of the grip.
    edge = outline[5:-5:2]
    t = np.linspace(-1., 1., len(edge))
    root = np.column_stack([.19+.11*(1.-t*t), .63*t, 0.*t])
    room[REED].cord(face(root, .10), .036, side=Z, sides=6)
    for u in (.29, .62, .88):
        vein = root+u*(edge-root)
        room[REED].cord(face(vein, .102), .019, side=Z, sides=5)


def grip(room, face, across):
    """Bowed handles that can be taken from either direction in the water."""
    s = np.linspace(-1., 1., 17)
    pull = np.column_stack([across+.174+.056*(1.-s*s), .63*s, -.129*(1.-s**4)])
    for foot in pull[[0, -1]]:
        room[SEAL].bead(face(foot, .10), .114, axis=Z, long=.415, sides=10)
        room[GOLD].bead(face(foot, .132), .078, axis=Z, long=.54, sides=10)
    room[GOLD].cord(face(pull, .103), .044, side=X)
    room[GUIDE].cord(face(pull[6:11], .145), .019, side=X, sides=6)

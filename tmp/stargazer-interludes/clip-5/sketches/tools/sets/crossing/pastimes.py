"""Reef life at the sail end of the ship. Dimensions in metres before wrapping.

Every instrument has a socket in the back of the compartment. A pair of
open ways at the sides leaves room to swim through, even with wings spread.
"""

import numpy as np
from atelier import X, Y, Z, unit
from cabins import BACK, BLUE, BRASS, HONEY, LENS, MINT, RIM, FRUIT, oval, rosette

VIOLET = ((.629, .307, .992), .27, .09, 2.9)
GLASS = ((.87, .726, .377), .18, .43, 1.16)


def socket(room, point, width=.066):
    point = np.asarray(point)
    foot = [*point[:2], BACK+.033]
    room[BRASS].cord([foot, point], width, sides=8)
    room[RIM].bead(foot, width*2.68, long=.57)
    room[BRASS].bead(point, width*1.82)


def harp(room):
    """The long horizontal glass strings on bowed black posts from the reef."""
    strings = []
    for side in (-1, 1):
        t = np.linspace(-1., 1., 29)
        bow = np.column_stack([side*(1.44+.3*t+.113*t*t), 1.52*t, -2.43+.22*t])
        room[BLUE].cord(bow, .123+.049*t**2, side=Z)
        room[BRASS].cord(bow+.114*Z, .047, side=X, sides=7)
        for tip in bow[[0, -1]]:
            socket(room, tip, .082)
            room[HONEY].bead(tip+.14*Z, .084)
        for i in range(4, 26, 2):
            room[BRASS].bead(bow[i], .146, axis=X, long=1.38, sides=10)
            if side == 1:
                a = bow[i]
                ends = [a*[-1., 1., 1.], a]
                room[GLASS].cord(ends, .012 if i%4 else .02, sides=5, side=Y)
                strings.extend(ends)
        room.illuminate([side*1.38, .67, -1.89], HONEY, 1.86)
    # A scalloped collector beneath the strings sends a trembling wave out
    # into the water. The little throat lights mark every other overtone.
    t = np.linspace(-1., 1., 33)
    bell = np.column_stack([1.253*t, -1.52+.36*(1.-t*t), -.218*(1.-t*t)-2.65])
    room[BRASS].cord(bell, .142, side=Z)
    for at in bell[4::4]:
        room[MINT].bead(at+.127*Z, .057)
    return np.array(strings)


def infirmary(room):
    """Twin inspection arches. The patient swims freely between opposing jets."""
    centre = np.array([-.47, .11, -2.49])
    for side in (-1, 1):
        t = np.linspace(-1.25, 1.25, 43)
        outward = np.column_stack([side*np.cos(t), np.sin(t), 0.*t])
        arch = centre+outward*[1.62, 1.73, 0.]+np.cos(t[:, None])*.64*Z
        room[BLUE].cord(arch, .126, side=Z)
        room[RIM].cord(arch+.118*Z, .061, side=Z)
        room[MINT].cord(arch-.117*outward+.06*Z, .044, side=Z)
        for point in arch[[0, 21, -1]]:
            socket(room, point, .097)
        for i in range(3, 41, 4):
            a = arch[i]
            room[RIM].bead(a, .172, axis=outward[i], long=1.28)
            room[LENS].bead(a-.194*outward[i], .117, axis=outward[i], long=.68)
        for i in (8, 34):
            room.illuminate(arch[i]-.26*outward[i]+.094*Z, MINT, 2.3)
    # A breathing trace lights the membrane next to the patient's gills.
    panel = np.array([-2.57, .03, -2.42])
    panel_edge = oval(np.linspace(0., 2*np.pi, 45), (.74, .756, 0.), .55)
    room[BLUE].grid(np.stack([panel+.001*panel_edge, panel+panel_edge]))
    room[RIM].cord(panel+panel_edge, .048, side=Z)
    for point in panel_edge[[0, 22]]:
        socket(room, panel+point)
    t = np.linspace(-1., 1., 71)
    wave = .47*np.exp(-9.*t*t)*np.sin(11.*t)
    room[MINT].cord(panel+np.column_stack([.739*t, wave, 0.*t+.013]), .033, side=Z, sides=6)
    for index in range(4):
        a = panel+np.array([-.465+.19*index, -.518, .034])
        room[HONEY].bead(a, .053, sides=9)


def light_garden(room):
    """A hydrodynamic light loom. Fine luminous plankton trace the lobes."""
    for s in (-1., 1.):
        t = np.linspace(-1., 1., 35)
        arm = np.column_stack([2.31*t, s*(1.88-1.27*t*t), -2.42+.744*t*t])
        room[BRASS].cord(arm, .056, side=Z)
        for point in arm[[0, 17, -1]]:
            socket(room, point)
        for k in range(2, 34, 3):
            room[VIOLET if k%2 else LENS].bead(arm[k], .084)
        room.illuminate([s*1.03, .73, -1.63], VIOLET, 2.07)


def nursery(room):
    """Young swimmers learn to bank through a course of reef sponge mouths."""
    rng = np.random.default_rng(7703)
    for sign in (-1., 1.):
        for i in range(6):
            x = sign*(1.06+.314*i)
            root = np.array([x, -1.33+.195*i, -3.83-.12*(i%2)])
            socket(room, root, .119)
            t = np.linspace(0., 1., 18)
            height = rng.uniform(.6, 1.)*(1.08-.132*i)
            centre = root+(height*t[:, None]*Y+.225*np.sin(np.pi*t[:, None])*sign*X+1.95*t[:, None]*Z)
            wide = .174+.049*np.cos(5.76*t)
            room[BLUE].cord(centre, wide, side=X, sides=12)
            room[BRASS].cord(centre[:-1]+sign*wide[:-1, None]*X, .027, side=X)
            pole = unit(centre[-1]-centre[-2])
            room[RIM].hoop(centre[-1], pole, wide[-1], .028, sides=7)
            room[MINT if i%2 else VIOLET].bead(centre[-1]-.085*pole, .204, axis=pole, long=.48)
        room.illuminate([sign*1.67, -.19, -1.3], MINT, 1.46)
    for index in range(3):
        pivot = np.array([(index-1)*1.46, .524+.502*(index%2), -2.87])
        room[BRASS].hoop(pivot, Z, .838, .036, segments=46)
        # The middle hoop hangs from the lintel, clear of the leaves.
        socket(room, pivot+(.838 if index == 1 else -.838)*Y)
        for angle in np.arange(8)*np.pi/4:
            point = pivot+.838*(X*np.cos(angle)+Y*np.sin(angle))
            room[HONEY].bead(point, .055, sides=8)


def feast(room):
    """Fruit and edible fronds held in shell baskets round a suspended crescent."""
    rng = np.random.default_rng(70248)
    phi = np.linspace(-1., 1., 61)
    arc = np.column_stack([2.36*phi, 1.27*phi**2-.72, .68*phi**2-2.18])
    room[BRASS].cord(arc, .089, side=Z)
    room[GLASS].cord(arc-.064*Y+.052*Z, .029, side=Z, sides=5)
    for a in arc[[0, 30, -1]]:
        socket(room, a, .122)
    for i, root in enumerate(arc[4::13]):
        axes = unit([-.53*root[0], 1., .76])
        seam = unit(np.cross(axes, X))
        normal = np.cross(seam, axes)
        t = np.linspace(0., 2*np.pi, 29)[:, None]
        base = seam*np.cos(t)+normal*np.sin(t)
        edge = .481+np.cos(10*t)*.03
        cup = np.stack([root+base*edge*k+axes*.32*k*k for k in (.025, .3, .54, .73, .9, 1.)])
        room[RIM].grid(cup)
        room[BRASS].cord(cup[-1], .036, side=axes, sides=6)
        rosette(room, rng, root+.016*Z, axes, .68)
        for angle in np.arange(6)*np.pi/3:
            place = root+.201*axes+.313*(np.sin(angle)*seam+np.cos(angle)*normal)
            room[FRUIT[i%3]].bead(place, .106, sides=10)
        room.illuminate(root+.718*axes+.454*Z, HONEY, .81)

"""External fittings on one of the twelve engines, in the vessel's Y-up frame.

The original bell, its cooling hoops, and the throat stay in vessel.py.
All local heights below are relative to the throat, positive towards the bow.
"""
from math import cos, pi, sin

AXIS, THROAT = 4.05, -42.2


def _point(radius, height, angle):
    return AXIS + radius*cos(angle), THROAT + height, radius*sin(angle)


def _lip(kit):
    """A fluted jacket ending just short of the rolled edge of the bell."""
    profile = [(.918, -2.52), (.954, -2.51), (.972, -2.46),
               (.951, -2.35), (.880, -2.30)]
    hoops = []
    for radius, height in profile:
        row = []
        for j in range(40):
            a = j*pi/20
            row.append(_point(radius + .016*cos(10*a), height, a))
        hoops.append(row)
    kit.grid('gold', hoops[:3], around=True)
    kit.grid('dark', hoops[2:], around=True)


def _gill(kit, height, reach):
    """A rolled golden lip, a nacre shield and a dark underside.

    Each half bows down over the next plate. The centre stays high, leaving
    a chevron of shadow between the plates where they cross the main rib.
    """
    def arc(level, radius):
        row = []
        for j in range(-8, 9):
            u = abs(j)/8
            sag = .19*sin(pi*u)**2
            y = height + level + .11*u - sag
            r = reach + radius + .04*cos(2*pi*u) - .10*u*u
            row.append(_point(r, y, j*(1.03-.12*level)/8))
        return row

    underside, edge, bevel = arc(.04, -.17), arc(0., -.02), arc(.07, 0.)
    shoulder, slope, back = arc(.24, -.02), arc(.53, -.115), arc(.74, -.26)
    inner, foot = arc(.48, -.26), arc(.22, -.20)
    kit.grid('gold', [underside, edge, bevel])
    kit.grid('pearl', [bevel, shoulder, slope, back])
    kit.grid('dark', [back, inner, foot, underside])

    # Bronze cheeks turn the plate back under itself on either side.
    for side in (0, -1):
        cap = [[a[side], b[side]] for a, b in ((edge, underside), (bevel, foot),
                                              (shoulder, inner), (slope, back))]
        kit.grid('bronze', cap if side == -1 else cap[::-1])

    # A single raised catch at the crest echoes the keel of the hull.
    kit.oval('bronze', shoulder[8], (.082, .19, .104), sides=8, rings=4)


def _coupling(kit, side):
    """The feed bows out of the hull into a pivot beside the gills."""
    def at(x, y, z):
        return AXIS+x, THROAT+y, side*z

    pivot = at(.47, -.08, .90)
    seat = at(.437, -2.39, .884)
    way = [kit.at(.21*side, -39.80, -.03), at(.99, 2.23, .56),
           at(1.10, 2.03, .61), at(1.13, 1.73, .65), at(1.09, 1.41, .69),
           at(.95, 1.08, .77), at(.70, .74, .87), at(.52, .45, .90),
           at(.47, .18, .90), pivot]
    kit.tube('bronze', way, [.09, .11, .12, .12, .12, .115, .11, .095, .092, .085], sides=8)
    kit.tube('jade', way[2:6], [.107, .151, .151, .109], sides=8)
    kit.tube('gold', way[5:8], [.110, .145, .088], sides=8)

    # A telescoping strut braces the fluted collar. Its two end bearings
    # meet the feed and the jacket even at the small scale of the launch.
    kit.oval('gold', pivot, (.144, .164, .142), sides=8, rings=5)
    kit.oval('bronze', seat, (.122, .143, .106), sides=8, rings=5)
    kit.tube('dark', [pivot, at(.46, -.33, .90), at(.44, -.41, .90),
                      at(.43, -1.10, .89), at(.43, -1.16, .89)],
             [.095, .097, .125, .125, .085], sides=8)
    kit.tube('gold', [at(.43, -1.13, .89), seat], .058, sides=7)
    kit.tube('bronze', [pivot, at(.27, .04, .71), at(.22, .22, .42), at(.15, .29, .26)],
             [.112, .115, .096, .083])


def _housing(kit):
    """The uppermost plate grows into the cage of the amber lens."""
    kit.oval('dark', (4.935, -41.45, 0.), (.305, .71, .37))
    for side in (-1, 1):
        kit.tube('gold', [kit.at(0., -40.44, .06), (5.04, -40.80, .21*side),
                          (5.16, -41.15, .31*side), (5.20, -41.50, .32*side),
                          (5.12, -41.86, .21*side), (4.94, -42.24, .11*side)],
                 [.045, .070, .075, .071, .055, .035])
    kit.oval('lamp', (5.202, -41.43, 0.), (.106, .333, .136), sides=8, rings=5)


def drive(kit):
    """One complete sector, copied every thirty degrees by the vessel."""
    _lip(kit)
    for height, reach in ((-2.23, 1.11), (-1.53, 1.075), (-.83, 1.045)):
        _gill(kit, height, reach)
    for side in (-1, 1):
        _coupling(kit, side)
    _housing(kit)

"""One of twelve sectors of the vessel's forward pressure shell, in metres, Y up."""
from math import cos, pi, sin, sqrt


def collar(kit, height):
    """A recessed gasket between two raised lips. The lips meet the next sector."""
    def hoop(material, profile):
        kit.grid(material, [[kit.at(i/8, height+dy, lift) for i in range(-4, 5)]
                            for dy, lift in profile])

    hoop('dark', [(-.17, -.01), (-.145, .073), (.145, .073), (.17, -.01)])
    for side in (-1, 1):
        hoop('gold', sorted([(side*.069, .074), (side*.094, .117),
                             (side*.142, .117), (side*.173, .010)]))


def sounding_head(kit):
    """The existing rose at the first joint holds a diaphragm in a bronze gland.
    The diaphragm looks along the sloping normal of the glass, a little upwards.
    """
    y = 25.4
    slope = (kit.wall(y+.1)-kit.wall(y-.1))/.2
    scale = 1/sqrt(1+slope*slope)
    base = kit.wall(y)

    def point(radius, lift, angle):
        up = radius*cos(angle)
        return (base+(lift+slope*up)*scale, y+(up-slope*lift)*scale, radius*sin(angle))

    def turn(material, profile):
        kit.grid(material, [[point(r, h, i*pi/8) for i in range(16)] for r, h in profile],
                 around=True)

    turn('bronze', [(.268, .245), (.312, .220), (.364, .128), (.375, .025)])
    turn('gold', [(.214, .232), (.239, .262), (.268, .245)])
    turn('dark', [(.171, .194), (.198, .194), (.214, .232)])
    turn('jade', [(.055, .239), (.109, .232), (.171, .194)])
    kit.oval('signal', point(0, .237, 0), (.031, .068, .068), sides=8, rings=4)
    for i in range(6):
        kit.oval('dark', point(.291, .235, (i+.5)*pi/3), (.037, .041, .041), sides=6, rings=3)


def conduits(kit):
    """Two capillaries follow the central rib and separate around the sensor.
    Between them a tapered cover carries the loads back into the canopy ring.
    """
    for side in (-1, 1):
        # Lateral distances are in metres to keep the tubes close to the rib as it narrows.
        route = [(19.30, .065, .018), (19.74, .145, .060), (20.50, .154, .064),
                 (23.55, .151, .069), (24.54, .189, .076), (24.95, .285, .087),
                 (25.22, .317, .109), (25.38, .312, .123)]
        points = [kit.at(side*z*6/(pi*kit.wall(y)), y, d) for y, z, d in route]
        kit.tube('gold', points, [.028, .041, .048, .048, .056, .069, .072, .072], sides=5)
    section = [(-1, -.03), (-.78, .095), (0, .128), (.78, .095), (1, -.03)]
    profile = [(19.24, .074), (19.68, .197), (20.23, .212), (23.90, .175),
               (24.66, .244), (25.20, .338)]
    kit.grid('bronze', [[kit.at(u*width*6/(pi*kit.wall(y)), y, d) for u, d in section]
                        for y, width in profile])
    # The pressure lines are strapped to the spar at the bend and at the foot.
    for height, reach in ((20.24, .218), (23.85, .194)):
        kit.grid('gold', [[kit.at(u*reach*6/(pi*kit.wall(height)), height+dy, offset+step)
                           for u, offset in ((-1, .031), (-.78, .119), (0, .144),
                                             (.78, .119), (1, .031))]
                          for dy, step in ((-.079, -.02), (-.054, .009),
                                           (.054, .009), (.079, -.02))])
    kit.grid('dark', [[kit.at(u, y, d) for u, d in ((-.029, .078), (0, .150), (.029, .078))]
                      for y in (23.97, 24.70)])
    kit.oval('lamp', kit.at(0, 24.34, .142), (.026, .146, .034), sides=6, rings=4)


def nose(kit):
    """Overlapping leaves sweep up the stem. Each has a rolled edge, a dark
    drain and a pale inset, leaving long open slits between the lower tips.
    """
    # Height, half-width in twelfths of a turn, rise of the central fold.
    rows = [(33.88, .024, .004), (35.4, .12, .064), (36.25, .24, .094),
            (37.40, .345, .125), (39.20, .406, .145), (40.85, .438, .160),
            (42.20, .472, .162), (43.20, .49, .158), (43.90, .49, .138),
            (44.40, .49, .111), (44.78, .49, .073)]

    def plane(material, profile):
        # As one looks out from inside the canopy, the two leaves are mirror images.
        for side in (-1, 1):
            across = profile if side > 0 else profile[::-1]
            kit.grid(material, [[kit.at(side*u*width, y, lift*fold) for u, lift in across]
                                for y, width, fold in rows])

    plane('gold', [(0, 1.34), (.12, 1.22), (.19, .81)])
    plane('dark', [(.19, .81), (.29, .75), (.34, 1.04)])
    plane('pearl', [(.34, 1.04), (.56, 1.11), (.79, .93), (.84, .67)])
    plane('bronze', [(.84, .67), (.93, .83), (1., .48), (1., -.29)])
    # The last narrow hoop folds over the ends of the leaves and seals to the glass.
    kit.grid('gold', [[kit.at(i/6, y, d) for i in range(-3, 4)]
                      for y, d in ((44.62, .026), (44.69, .133), (44.78, .121), (44.8, -.01))])

    # Three locks bridge the spine and the insets on either side.
    for height, width, fold in (rows[3], rows[4], rows[6]):
        kit.grid('bronze', [[kit.at(u*width, height+delta, fold*rise+extra)
                             for u, rise in ((-.77, 1.0), (-.30, 1.26), (0, 1.36),
                                             (.30, 1.26), (.77, 1.0))]
                            for delta, extra in ((-.104, -.018), (-.061, .039),
                                                 (.061, .039), (.104, -.018))])
        for side in (-1, 1):
            kit.oval('gold', kit.at(side*.51*width, height, fold*1.16+.038),
                     (.035, .051, .051), sides=6, rings=3)
    kit.oval('lamp', kit.at(0, 39.2, .242), (.040, .063, .067), sides=8, rings=4)


def crown(kit):
    collar(kit, 25.4)
    collar(kit, 30.8)
    conduits(kit)
    sounding_head(kit)
    nose(kit)

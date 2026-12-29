"""Shellwork to fit the two glowing tanks and pressure cabin of the swimmers."""
from math import cos, sin, pi


def belt(kit, y, wide, lift):
    """The gasket sits between lips of rolled bronze and a pale wear strip."""
    def strip(material, section):
        kit.grid(material, [[kit.at(j/12, y+d*wide, h*lift) for j in range(-6,7)]
                            for d, h in section])
    strip('dark', [(-1.,0.),(-.8,.77),(.8,.77),(1.,0.)])
    for s in (-1,1):
        strip('gold', sorted([(s*.62,.76),(s*.71,1.),(s*.92,1.),(s*1.02,.09)]))
    strip('jade', [(-.39,.76),(-.26,.88),(.26,.88),(.39,.76)])


def mantle(kit, y0, y1, spread, depth, facing):
    """A folded load-bearing cover following the rib, broadest at its shoulder."""
    course = [(0.,.15),(.07,.58),(.23,1.),(.5,.86),(.77,.63),(.94,.34),(1.,.12)]
    def along(side, rise):
        return [kit.at(side*w*spread, y0+(y1-y0)*t, .08+rise*w*depth) for t,w in course]
    kit.grid(facing, list(zip(*(along(side,rise) for side,rise in
             [(-1.,-.38),(-.84,.48),(-.31,1.),(.31,1.),(.84,.48),(1.,-.38)]))))
    for s in (-1,1):
        kit.tube('gold', along(s*.84,.53), .043, sides=5)
    kit.tube('dark', along(0.,1.), [.048,.076,.11,.13,.09,.065,.04], sides=6)


def iris(kit, y, scale):
    """A recessed pressure gauge. The narrow ring of contacts faces out of the rib."""
    def row(radius, height):
        return [(kit.wall(y)+height*scale+.14, y+scale*radius*cos(pi*i/10),
                 scale*radius*sin(pi*i/10)) for i in range(20)]
    for material, profile in [
        ('bronze',[(.59,.33),(.74,.25),(.79,-.06),(.81,-.29)]),
        ('gold',[(.51,.29),(.535,.37),(.59,.37),(.615,.31)]),
        ('dark',[(.21,.34),(.27,.25),(.43,.23),(.52,.31)]),
        ('gold',[(.18,.38),(.225,.38),(.275,.23)]),
        ('jade',[(.015,.44),(.13,.42),(.18,.37)])]:
        kit.grid(material, [row(*p) for p in profile], around=True)
    kit.oval('lamp', (kit.wall(y)+.14+.44*scale, y, 0), (.04,.10*scale,.10*scale), 8, 4)
    for k in range(6):
        phase = pi*k/3
        def arc(radius):
            return [(kit.wall(y)+.14+.27*scale,y+radius*scale*cos(phase+a),
                     radius*scale*sin(phase+a)) for a in (0,.27,.56,.82)]
        kit.grid('signal' if k<4 else 'gold', [arc(.347),arc(.413)])


def shell(kit):
    # Layered shells over the tanks. The lit crescents between them stay clear.
    for low, high, width in [(-40.2,-25.1,.24),(-24.2,-4.1,.19)]:
        mantle(kit,low,high,width,.40,'pearl')
        for s in (-1,1):
            route=[kit.at(s*u,low+(high-low)*t,h)
                   for t,u,h in [(0,.13,.04),(.14,.285,.12),(.32,.276,.19),
                                 (.64,.226,.17),(.9,.185,.16),(1.,.12,0)]]
            kit.tube('bronze', route, .088)
            kit.tube('jade', route[1:4], [.086,.129,.086])
    for y in (-36.4,-30.6,-17.6,-10.4):
        belt(kit, y, .18, .18)
        kit.oval('bronze', kit.at(0,y,.37),(.23,.33,.30),8,4)
    for y, scale in [(-24.4,1.04),(-3.2,1.2),(19.2,.71)]:
        belt(kit, y, .42*scale,.24)
        iris(kit, y, scale)
    # A pair of split risers forks around each open bay. Leave the crew at
    # y=12 visible and the pressure hull unbroken between the ribs.
    for y in (4.6,12.):
        belt(kit, y, .124, .134)
        kit.oval('gold',kit.at(0,y,.10),(.149,.24,.18),8,4)
    for s in (-1,1):
        circuit = [kit.at(s*u,y,h) for y,u,h in
                   [(-3.18,.22,.11),(-2.3,.177,.18),(-.4,.069,.11),(3.0,.056,.07),
                    (4.6,.075,.12),(6.9,.064,.12),(8.8,.110,.125),(10.8,.041,.10),
                    (12.,.045,.11),(13.3,.039,.12),(15.8,.096,.12),(17.4,.148,.19),
                    (18.5,.159,.16),(19.2,.13,.19)]]
        kit.tube('bronze',circuit,.048)
        kit.tube('jade',circuit[9:13],[.045,.069,.085,.045])
    for y in (4.6,12.):
        # Pressed shell infill over the arch's spring point. A little line of
        # lights in the lip takes the colour of the swimmer's acknowledgement.
        mantle(kit,y+.16,y+3.55,.083,.16,'jade')
        for s in (-1,1):
            kit.tube('gold',[kit.at(s*.5*(1-cos(k*pi/16)),y+.07+2.60*sin(k*pi/16),.055)
                             for k in range(9)],.049,sides=5)
            kit.tube('signal',[kit.at(s*u, y-.027, .15) for u in (.13,.17,.21,.235)],
                     [.012,.039,.037,.012],sides=5)
    # Alternating scales under the sill read as gills and catch a grazing sun.
    for i in range(5):
        y=8.43+i*.361
        w=.125-.012*i
        kit.grid('pearl',[[kit.at(w*t,y+h-.142*t*t,.22+depth*(1-t*t))
                           for t in (-1.,-.62,0.,.62,1.)]
                          for h,depth in [(-.155,.008),(-.093,.21),(-.038,.22),(.165,-.08)]])
    kit.oval('lamp',kit.at(0,10.33,.21),(.088,.139,.094),8,4)

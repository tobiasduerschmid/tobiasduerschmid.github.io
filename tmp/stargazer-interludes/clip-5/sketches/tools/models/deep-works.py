"""What holds the telescope in the deep, all of it grown in the sea: the knot, the wheels that keep the twelve cables apart, the braces to the rock, lamps, joints, the machine that climbs the lines and the basket that brings new eyes."""
import numpy as np

from deep_grown import Growth, Slice, polar
from deep_shapes import *
from pack import pack

HALF = np.pi/12


def knot(triangles):
    """One twelfth of the knot. Ten metres wide: a rose window between two heavy rims."""
    g = Slice(.70, 6.45, -1.0, 2.15, .034)
    for y in (-.56, .56): g.hoop(4.72, y, .20, .17, .16, flutes=(144, .012)); g.hoop(3.34, y*.52, .085, .11, .10)
    g.hoop(5.02, 0, .10, .34, .16, flutes=(144, .022)); g.hoop(2.2, .42, .15, .13, .12, flutes=(144, .008)); g.hoop(2.2, -.36, .15, .12, .12); g.hoop(1.05, .36, .09, .12, .12); g.hoop(1.05, -.34, .09, .12, .12)
    def rib(a):
        for s in (-1, 1): g.limb([polar(1.05, a, s*.35), polar(1.7, a, s*.50), polar(2.7, a, s*.40), polar(3.7, a, s*.42), polar(4.72, a, s*.56)], [.085, .10, .085, .10, .17], .16)
        for r in np.linspace(1.4, 4.3, 8): h = .43; g.limb([polar(r, a, -h), polar(r+.06*(-1)**int(r*3), a, 0), polar(r, a, h)], [.055, .036, .055], .13, 4)
        for t in (-1, 1):
            # Pointed arches: they leave the rib and meet those of the neighbour under the next ring.
            for y in (-.30, .30): g.limb([polar(2.25, a, y), polar(2.75, a+t*HALF*.34, y), polar(3.12, a+t*HALF*.72, y), polar(3.36, a+t*HALF, y)], [.075, .055, .055, .06], .10)
            for y in (-.44, .44): g.limb([polar(3.45, a, y), polar(3.9, a+t*HALF*.18, y), polar(4.35, a+t*HALF*.50, y), polar(4.70, a+t*HALF, y)], [.075, .055, .055, .08], .11)
            g.limb([polar(1.08, a, 0), polar(1.5, a+t*HALF*.45, .05), polar(1.9, a+t*HALF*.8, .05), polar(2.2, a+t*HALF, .02)], [.05, .035, .035, .06], .10)
            g.limb([polar(3.34, a+t*HALF, -.28), polar(3.34, a+t*HALF, .28)], .055, .12)
        # Above, the cable grows into the rose; at the rim, the great spoke grows out of it.
        g.limb([polar(2.2, a, .30), polar(2.2, a, .75), polar(2.2, a, 1.35), polar(2.2, a, 2.2)], [.27, .22, .125, .062], .30); g.limb([polar(4.75, a, 0), polar(5.2, a, 0), polar(5.75, a, .02), polar(6.6, a, .04)], [.36, .27, .19, .17], .30)
        for k in range(3): g.small_hoop(polar(2.2, a, .86+.13*k), (0, 1, 0), .185-.022*k, .020, .05); g.small_hoop(polar(5.42+.14*k, a, .01), polar(1, a, 0), .235-.018*k, .024, .05)
    g.everywhere(rib)
    def rosette(a):
        c = polar(3.92, a+HALF, 0)
        for y in (-.40, .40): g.small_hoop(c+(0, y, 0), (0, 1, 0), .27, .05, .09); g.small_hoop(c+(0, y, 0), (0, 1, 0), .12, .032, .06)
        for i in range(6):
            d = polar(1, a+HALF+i*np.pi/3, 0)
            for y in (-.40, .40): g.limb([c+d*.12+(0, y, 0), c+d*.27+(0, y, 0)], .026, .05)
            g.limb([c+d*.27+(0, -.4, 0), c+d*.27+(0, .4, 0)], .030, .08)
    g.everywhere(rosette); g.everywhere(lambda a: rosette(a-2*HALF))
    return Part().add(g.skin(triangles), BRONZE)

def heart():
    """The glass drum in the middle of the knot, in which all signals meet, in its cup of twelve ribs."""
    h = Part(); h.add(lathe([(.0001, -.95), (.30, -.94), (.50, -.86), (.62, -.70), (.655, -.50), (.655, .52), (.62, .74), (.50, .92), (.30, 1.02), (.0001, 1.04)], 48), ((1., .50, .16), .0, .12))
    g = Slice(.0, .98, -1.75, 1.25, .017)
    def rib(a): g.limb([polar(.06, a, -1.25), polar(.52, a, -.95), polar(.715, a, -.5), polar(.73, a, .05), polar(.715, a, .55), polar(.52, a, 1.0), polar(.08, a, 1.15)], [.05, .032, .030, .027, .030, .032, .05], .07); [g.limb([polar(.72, a, y), polar(.96, a, y)], [.03, .07], .10) for y in (-.34, .36)]
    g.everywhere(rib); g.limb([(0, -1.75, 0), (0, -1.45, 0), (0, -1.15, 0), (0, -.99, 0)], [.022, .055, .13, .20], .10); g.limb([(0, 1.10, 0), (0, 1.2, 0)], [.16, .07], .08)
    for y, r in ((-.34, .74), (.02, .75), (.36, .74)): g.hoop(r, y, .026, .034, .06)
    p, f = g.skin(1300); return h.around(12, lambda one: one.add((p, f), BRONZE))

def wheel(triangles):
    g = Slice(.45, 2.55, -.52, .52, .0165); g.hoop(2.2, 0, .066, .125, .06, flutes=(144, .008)); g.hoop(1.42, 0, .040, .055, .06); g.hoop(.62, 0, .050, .085, .06, flutes=(72, .006))
    def cell(a):
        for t in (-1, 1): g.limb([polar(.62, a, 0), polar(.98, a+t*HALF*.35, 0), polar(1.25, a+t*HALF*.72, 0), polar(1.42, a+t*HALF, 0)], [.040, .026, .026, .032], .07)
        g.limb([polar(1.42, a, 0), polar(1.8, a, 0), polar(2.2, a, 0)], [.040, .030, .055], .10); g.limb([polar(2.2, a, -.46), polar(2.2, a, -.22), polar(2.2, a, 0), polar(2.2, a, .22), polar(2.2, a, .46)], [.058, .088, .125, .088, .058], .12)
    g.everywhere(cell); return Part().add(g.skin(triangles), BRONZE)

def lamp(triangles, sides=28):
    """A lamp on its arm. The middle of its light is at (0, 0, 0), the arm goes to -x."""
    l = Part(); l.add(lathe([(.0001, -.125), (.05, -.12), (.085, -.085), (.10, -.03), (.10, .05), (.085, .10), (.07, .12)], sides), LAMP); g = Growth((-.74, -.26, -.17), (.17, .34, .17), .0068)
    g.limb([(0, .115, 0), (0, .16, 0), (0, .23, 0), (0, .29, 0)], [.098, .080, .040, .022], .05)
    for a in np.arange(6)*np.pi/3: g.limb([polar(.085, a, .125), polar(.116, a, .05), polar(.114, a, -.04), polar(.07, a, -.125), polar(.0, a, -.165)], [.016, .0085, .0080, .0085, .012], .03)
    g.limb([(0, -.15, 0), (0, -.24, 0)], [.020, .006], .03); g.limb([(0, .24, 0), (-.20, .25, 0), (-.42, .12, 0), (-.66, 0, 0)], [.032, .024, .027, .050], .06); g.limb([(-.68, -.17, 0), (-.68, 0, 0), (-.68, .17, 0)], [.024, .050, .024], .09)
    return l.add(g.skin(triangles), BRONZE)

def brace():
    """From a wheel to the rock, seven metres along -x. Four strands that touch and part again; at the end they spread like roots."""
    g = Growth((-7.75, -2.7, -1.15), (.15, .62, 1.15), .034); to = lambda x: -1.4*(x/-7)**1.0; knots = np.linspace(-.45, -6.3, 9)
    for s in (-1, 1):
        for h in (-1, 1):
            way = [(0, h*.20, s*.05)]
            for i, x in enumerate(knots): w = (.20 if i % 2 else .075)*(1 if 0 < i < 8 else 1.1); way.append((x, to(x)+h*(.21 if i % 2 == 0 else .10), s*w))
            way.append((-6.8, to(-6.8)+h*.10, s*.10)); g.limb(way, [.055]+[.040]*9+[.075], .10, 60)
    for x in knots[1::2]: g.limb([(x, to(x)-.10, -.2), (x, to(x)-.10, .2)], .024, .08); g.limb([(x, to(x)+.10, -.2), (x, to(x)+.10, .2)], .024, .08)
    g.limb([(-6.5, to(-6.5), 0), (-7.0, -1.42, 0)], [.10, .30], .25); r = np.random.default_rng(4)
    for a in np.arange(9)*2*np.pi/9: c, s = np.cos(a+r.normal(0, .15)), np.sin(a+r.normal(0, .15)); l = .62+.38*r.random(); g.limb([(-6.85, -1.4+.12*c, .12*s), (-7.12, -1.42+.42*l*c, .42*l*s), (-7.38, -1.42+.78*l*c, .78*l*s), (-7.72, -1.42+1.05*l*c, 1.05*l*s)], [.11, .085, .055, .020], .14)
    g.limb([(0, -.34, 0), (0, 0, 0), (0, .34, 0)], [.05, .10, .05], .12); return Part().add(g.skin(9000), BRONZE)

def rung():
    g = Growth((-.12, -.06, -.36), (.27, .06, .36), .0085); g.limb([(-.05, 0, -.27), (.13, 0, -.24), (.20, 0, -.12), (.205, 0, .0), (.20, 0, .12), (.13, 0, .24), (-.05, 0, .27)], [.062, .026, .021, .019, .021, .026, .062], .03); return Part().add(g.skin(900), BRONZE)

def hanger(triangles):
    """Where cables of the net cross and a line of eyes begins: six arms and a drop."""
    g = Growth((-.52, -.52, -.52), (.52, .24, .52), .0125)
    for a in np.arange(6)*np.pi/3: g.limb([(0, 0, 0), polar(.22, a, 0), polar(.50, a, 0)], [.105, .058, .026], .11)
    g.limb([(0, .16, 0), (0, 0, 0), (0, -.20, 0), (0, -.50, 0)], [.03, .12, .062, .020], .10); return Part().add(g.skin(triangles), BRONZE)

def climber():
    """The machine that tends the lines. It holds the line with two sleeves, and a new eye with six fingers, 0.62 m beside the line."""
    g = Growth((-.24, -.80, -.42), (1.02, .80, .42), .0115)
    for y in (-.62, .62): g.hoop(.085, y, .030, .10, .05); [g.limb([polar(.085, a, y), polar(.16, a, y*.86), polar(.15, a, y*.66)], [.026, .020, .010], .04) for a in (np.pi/2, np.pi, -np.pi/2)]
    for z in (-1, 1): g.limb([(.05, .62, z*.05), (.22, .56, z*.17), (.30, .28, z*.26), (.30, 0, z*.28), (.30, -.28, z*.26), (.22, -.56, z*.17), (.05, -.62, z*.05)], [.045, .036, .032, .044, .032, .036, .045], .08)
    g.limb([(.12, .58, 0), (.27, .38, 0), (.29, .14, 0), (.275, .0, 0), (.29, -.14, 0), (.27, -.38, 0), (.12, -.58, 0)], [.05, .060, .045, .035, .045, .060, .05], .10); g.limb([(.29, 0, -.28), (.27, 0, 0), (.29, 0, .28)], [.04, .03, .04], .10)
    for i, a in enumerate(np.arange(6)*np.pi/3+np.pi/6):
        c = lambda b: (.62-.262*np.cos(b), .262*np.sin(b)*np.sin(a), .262*np.sin(b)*np.cos(a)); g.limb([c(.35), c(.75), c(1.2), c(1.7), c(2.2)], [.040, .026, .021, .017, .012], .06)
    c = Part().add(g.skin(3000), BRONZE)
    for y in (-.40, .40): c.add(lathe([(.0001, 0), (.024, .004), (.022, .018), (.0001, .026)], 14), LAMP, at=(.335, y, 0), rotation=towards((1, 0, 0)))
    return c

def basket():
    """The craft that brings new eyes: a slender open spindle of six long ribs and five hoops, seven metres long, its axis upright here. The eyes that it carries are drawn by the scene."""
    g = Slice(.0, 1.25, -3.6, 3.6, .024, 6); shape = lambda y: 1.02*np.maximum(0, 1-(np.abs(y)/3.5)**2.3)**.8; stops = np.linspace(-3.45, 3.45, 13)
    def rib(a): g.limb([polar(max(.03, shape(y)), a, y) for y in stops], .030+.022*(np.abs(stops)/3.45)**2, .07, 48); [g.limb([polar(shape(y), a, y), polar(shape(y)*.75, a+t*.35, y+.0), polar(shape(y)*.55, a+t*np.pi/6, y)], [.03, .02, .026], .06) for y in (-1.7, 0, 1.7) for t in (-1, 1)]
    g.everywhere(rib)
    for y in (-2.6, -1.7, 0, 1.7, 2.6): g.hoop(shape(y), y, .030, .040, .07)
    for y in (-1.7, 0, 1.7): g.hoop(shape(y)*.55, y, .026, .030, .06)
    p, f = g.skin(1300); b = Part().around(6, lambda one: one.add((p, f), BRONZE))
    for s in (-1, 1): b.add(lathe([(.0001, -.10), (.055, -.06), (.07, 0), (.055, .06), (.0001, .10)], 18), LAMP, at=(0, s*3.62, 0))
    return b


# A name that ends with 0 is the same thing with fewer triangles, for far away and for slow computers.
parts = { 'knot':(knot(13000), 32, 1.2, 12), 'knot0':(knot(3600), 24, 1.2, 12), 'heart':(heart(), 24, .4, 1), 'wheel':(wheel(1700), 32, .4, 12), 'wheel0':(wheel(560), 24, .4, 12), 'lamp':(lamp(5200), 32, .12, 1), 'lamp0':(lamp(760, 12), 24, .12, 1), 'brace':(brace(), 24, .5, 1), 'rung':(rung(), 24, .1, 1), 'hanger':(hanger(420), 24, .15, 1), 'hanger0':(hanger(130), 16, .15, 1), 'climber':(climber(), 32, .3, 1), 'basket':(basket(), 16, .8, 1) }
pack('deep-works', { name:part.build(name, rays, reach, around=around) for name, (part, rays, reach, around) in parts.items() })

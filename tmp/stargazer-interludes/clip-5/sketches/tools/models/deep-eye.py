"""One eye of the telescope in the deep: a sphere of thick glass, as large as a head, with eighty-eight golden dishes inside, in its cage. Three times, for three distances."""
import numpy as np

from deep_grown import Growth, polar
from deep_shapes import *
from pack import pack

GLASS, INSIDE = .210, .188
directions = ball(3)[0]
directions = directions[np.abs(directions[:, 1]) < .965]


def eyes(part, sides, rich, where=directions):
    """Each one a golden dish round a dark lens. The dishes gather the light that would fall between two lenses."""
    for d in where:
        frame = towards(d)
        if rich:
            part.add(lathe([(.0322, .166), (.0330, .1885), (.0326, .1900), (.0317, .1898), (.0290, .1845), (.0250, .1780), (.0205, .1725), (.0176, .1705)], sides), GOLD, rotation=frame)
            part.add(lathe([(.0182, .1690), (.0180, .1728), (.0168, .1734), (.0162, .1715)], sides), DARK, rotation=frame)
            part.add(lathe([(.0164, .1700), (.0152, .1762), (.0118, .1806), (.0066, .1832), (.0001, .1840)], sides), PUPIL, rotation=frame)
        else:
            part.add(lathe([(.0330, .172), (.0318, .1900), (.0180, .1715)], sides), GOLD, rotation=frame)
            part.add(lathe([(.0180, .1716), (.0110, .1806), (.0001, .1835)], sides), PUPIL, rotation=frame)
    return part

def number(part, hours):
    """The number of the eye on the flat swelling of its band. A digit is a dot with a hand that points to one of twelve hours."""
    out, side = polar(1, .52, 0), polar(1, .52+np.pi/2, 0); p, f = ball(3)
    for k, hour in enumerate(hours):
        # The band is seen from outside, where SIDE points to the left.
        dot = out*.2318-side*(k-(len(hours)-1)/2)*.0215; tip = dot+.0150*(np.array([0, np.cos(hour*np.pi/6), 0])-side*np.sin(hour*np.pi/6)); part.add((p*.0047, f), BRIGHT, at=dot); part.add(sweep([dot, tip], pipe(.0024, 8), up=out), BRIGHT); part.add((p*.0024, f), BRIGHT, at=tip)
    return part

def inside(part, fine):
    p, f = ball(fine); part.add((p*.1690, f), FOAM); return part

def cage(step, triangles):
    """A band round the seam, six ribs and a neck at each pole that takes the cable: one piece, grown round the glass."""
    g = Growth((-.262, -.42, -.262), (.262, .42, .262), step); g.hoop(.2205, 0, .0085, .020, .012); away = np.sqrt((g.p**2).sum(0))
    for a in np.arange(6)*np.pi/3:
        t = np.linspace(-1.36, 1.36, 11); r = .229+.012*np.abs(t/1.36)**5; g.limb([polar(q*np.cos(b), a, q*np.sin(b)) for q, b in zip(r, t)], .0052+.0050*np.abs(t/1.36)**2+.0035*np.exp(-(t/.12)**2), .020, 40); g.limb([polar(.222, a-.16, 0), polar(.230, a, 0), polar(.222, a+.16, 0)], [.006, .013, .006], .02)
    for s in (-1, 1):
        g.limb([(0, s*.232, 0), (0, s*.262, 0), (0, s*.31, 0), (0, s*.42, 0)], [.060, .036, .026, .0165], .03)
        for k in range(3): g.small_hoop((0, s*(.285+.018*k), 0), (0, 1, 0), .0315-.002*k, .0042, .008)
    g.limb([polar(.219, .40, 0), polar(.219, .64, 0)], .027, .02, flat=(polar(1, .52, 0), 2.6)); g.hollow((.2118-away).astype(np.float32)*-1, .003)
    return g.skin(triangles)


HOURS = (2, 7, 11, 4, 9); dish = eyes(Part(), 24, True, [(0, 1, 0)]); dish0 = eyes(Part(), 11, True, [(0, 1, 0)]); cage0 = number(Part().add(cage(.0040, 6500), BRONZE), HOURS); neighbours = eyes(Part(), 10, False); core = inside(Part(), 5); near_cage = number(Part().add(cage(.0030, 26000), BRONZE), HOURS)
near_cage.add(lathe([(.0085, 0), (.0085, .004), (.0065, .009), (.0001, .011)], 14), LAMP, at=polar(.2275, -.52, 0), rotation=towards(polar(1, -.52, 0)))
middle = eyes(inside(Part(), 3), 6, False).add(cage(.0065, 1300), BRONZE)
far = Part(); p, f = ball(3); far.add((p*.188, f), ((.115, .058, .018), .75, .5)).add(cage(.0100, 220), BRONZE)
p, f = ball(12); shell = Part().add((p*GLASS, f), ((1, 1, 1), 0, .05))

pack('deep-eye', { 'dish':dish.build('dish', 40, .05), 'dish0':dish0.build('dish0', 32, .05), 'cage0':cage0.build('cage0', 24, .06, others=[shell]), 'core':core.build('core', 24, .05, others=[neighbours]), 'cage':near_cage.build('cage', 40, .06, others=[shell]), 'middle':middle.build('middle', 32, .06), 'far':far.build('far', 24, .08), 'glass':shell.build('glass', 0) },
    about={ 'directions':[[round(float(v), 5) for v in d] for d in directions] })

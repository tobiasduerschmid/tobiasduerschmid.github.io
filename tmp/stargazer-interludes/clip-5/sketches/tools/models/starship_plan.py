"""The plan of the Listeners' ship, in metres and degrees: what the window, the nave and everything that sits in them agree on.

The window is built like the shell of a diatom. Twelve ribs leave the lip of the clear pane, part into 24, 48 and 96 and hold round lenses between them, large at the pane and ever smaller towards the rim.
Behind the last fork the rows of lenses count 2, 3, 5, 7 and 11. At the rim eight ribs at a time become the roots of one rib of the nave.
A slice is one of twelve, from -15 to 15 degrees; its rib stands at 0. +y is the axis of the ship, y = 0 the window, and the star shines from -y."""
import numpy as np

PANE, RIM, NAVE, BEGIN, BAY, BAYS, NOSE = 5.0, 8.4, 10.4, 7.0, 8.0, 8, 130.0
rad = np.radians


def wall(y):
    """The radius of the inner side of the glass at the height Y above the window."""
    y = np.asarray(y, float); end = BEGIN+BAY*BAYS; t = np.clip(y/BEGIN, 0, 1); u = np.clip((y-end)/(NOSE-end), 0, 1)
    return np.where(y <= BEGIN, RIM+(NAVE-RIM)*(1-(1-t)**2.2), NAVE*np.sqrt(np.maximum(1-u**2.1, 0)))+np.minimum(y, 0)*0


def at(angle, r, y):
    """Places from degrees round the axis, radius and height."""
    a, r, y = np.broadcast_arrays(rad(np.asarray(angle, float)), np.asarray(r, float), np.asarray(y, float)); return np.stack([r*np.cos(a), y, r*np.sin(a)], -1)

def soft(stops, many=12):
    """A soft way through rows of numbers (Catmull and Rom), MANY steps from stop to stop."""
    p = np.asarray(stops, float); p = np.concatenate([2*p[:1]-p[1:2], p, 2*p[-1:]-p[-2:-1]]); t = np.linspace(0, 1, many, endpoint=False)[:, None]
    return np.concatenate([.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3) for a, b, c, d in zip(p, p[1:], p[2:], p[3:])]+[p[-2:-1]])

def ease(a, b, x): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)


# --- the lenses of the window: degrees, radius, size. The last row of each kind says how many of them stand round the whole window.
BIG = [(0., 5.695, .285), (15., 5.69, .385), (0., 6.43, .285), (15., 6.50, .270)]
MIDDLE = [(7.5, 6.515, .185), (0., 7.015, .165), (7.5, 7.02, .150), (15., 7.03, .165), (3.75, 7.075, .108), (11.25, 7.075, .108), (8.75, 5.395, .115), (9.15, 5.99, .098)]
COUNTED = [(7.375, 2, .080, .205), (7.560, 3, .056, .143), (7.707, 5, .0355, .0885), (7.822, 7, .0255, .0635), (7.913, 11, .0163, .0408)]      # radius, how many between two ribs, size, distance

def lenses():
    """Every lens of one slice as (degrees, radius, size). What stands on the border at 15 degrees belongs to the slice on its left."""
    out = list(BIG)
    for a, r, s in MIDDLE: out += [(a, r, s)]+([(-a, r, s)] if 0 < a < 15 else [])
    for gap in np.arange(-3, 5)*3.75:
        for r, many, size, apart in COUNTED: out += [(gap+np.degrees((i-(many-1)/2)*apart/r), r, size) for i in range(many)]
    return np.array(out)


# --- the ribs of the window: rows of degrees, radius, middle height, half width, half height, for the side of positive angles
ARMS = {
    1: [[(.55, 5.17, .19, .070, .150), (2.5, 5.285, .185, .060, .160), (4.15, 5.45, .180, .052, .165), (4.85, 5.65, .176, .048, .165), (5.35, 5.86, .172, .047, .162), (6.4, 6.04, .166, .049, .156), (7.45, 6.19, .158, .054, .148)]],
    2: [[(7.4, 6.16, .158, .046, .146), (5.95, 6.28, .148, .038, .136), (5.0, 6.44, .140, .034, .130), (4.55, 6.60, .134, .032, .124), (4.1, 6.74, .128, .033, .118), (3.75, 6.87, .120, .037, .110)],
        [(7.6, 6.16, .158, .046, .146), (9.05, 6.28, .148, .038, .136), (10.0, 6.44, .140, .034, .130), (10.45, 6.60, .134, .032, .124), (10.9, 6.74, .128, .033, .118), (11.25, 6.87, .120, .037, .110)]],
    3: [[(c+s*.1, 6.85, .118, .030, .106), (c+s*.95, 6.93, .108, .0245, .098), (c+s*1.48, 7.05, .102, .0215, .092), (c+s*1.78, 7.17, .098, .021, .088), (c+s*1.875, 7.29, .095, .0215, .086)] for c in (3.75, 11.25) for s in (-1, 1)],
}
STRANDS = np.array([1.875, 5.625, 9.375, 13.125])                  # where the 96 last ribs of the window stand
# How each strand lies in the finished rib of the nave: metres beside its middle, metres inside the glass, half thickness; and the height at which it has arrived.
PIER = [(.058, .575, .078, 3.3), (.150, .470, .080, 4.3), (.215, .325, .084, 5.3), (.235, .165, .092, 6.1)]
CORE, TWIST = (.19, .23), 1/28         # half the size of what fills the middle of that rib; turns of the furrows of its strands in a metre: a whole number of them in a bay
RING, ARCH = 6.62, (9.9, 13.62)      # heights of the first gallery, and of foot and tip of the arch in the first bay

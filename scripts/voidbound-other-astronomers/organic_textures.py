"""Seamless physical details for the close-ups in The Other Astronomers.

Each tile stores two signed slopes (RG, zero at .5), an optical property
specific to the material (B) and height (A). Keep all four linear. At grazing
angles the same mip footprint filters pigment, sheen and surface relief.
"""
from math import tau

import numpy as np


def bell(x):
    return np.exp(-x*x)


def cell(x):
    return x - np.floor(x) - .5


def weather(u, v):
    """Periodic variation in growth or tension with no common short repeat."""
    return (.52*np.sin(tau*(u*3+v*5)) + .31*np.sin(tau*(u*8-v*9))
            + .17*np.cos(tau*(u*17+v*14)))


def scales(u, v):
    """A slightly raised leading edge with fine rays under a free, scalloped lip."""
    current = weather(u, v)
    across = 48*v + .16*current
    along = 56*u + .33*weather(v, u)
    # Each row is offset half a plate. The exposed arc runs into its
    # neighbours instead of ending with a straight seam between rows.
    ridge = np.zeros_like(current)
    rays = np.zeros_like(current)
    for offset in (0., .5):
        x = cell(across+offset)
        arc = cell(.5*along+offset+.63*x*x+.008*current)
        feather = .5+.5*np.cos(tau*(13*x+6*x*arc))
        edge = bell(arc*22)
        ridge += edge-.55*bell((arc+.049)*29)
        rays += bell((arc-.114)*7)*feather
    height = .40+.38*ridge+.10*rays+.08*current
    pearlescence = .27+.49*ridge+.22*rays+.064*current
    return height, pearlescence


def weave(u, v):
    """A 2/2 twill under the suit finish, with twisted yarn and exposed fibres."""
    x = u*80+.12*weather(u, v)
    y = v*80+.11*weather(v, u)
    # At each successive row the high strand moves one place across.
    turn = np.tanh(5*np.cos(tau*(x-y)/4))
    warp = np.sqrt(np.maximum(0, 1-4.35*cell(x)**2))
    weft = np.sqrt(np.maximum(0, 1-4.35*cell(y)**2))
    over = .5+.5*turn
    lengthwise = warp*(.66+.34*turn)
    crosswise = weft*(.66-.34*turn)
    twist = (np.cos(tau*(6*x-.75*y))*over*warp
             + np.cos(tau*(6*y+1.25*x))*(1-over)*weft)
    yarn = np.maximum(lengthwise, crosswise)
    return .09+.78*yarn+.026*twist, .12+.73*yarn+.12*twist


def tablets(u, v):
    """Thin nacre platelets with irregular edges and mineral inclusions."""
    drift = weather(u, v)
    x = 58*u+.48*drift+.078*np.cos(tau*(v*57+u*26))
    y = 90*v+.38*weather(v, u)+.071*np.sin(tau*(u*53-v*11))
    row = np.floor(y)
    # A slight difference in thickness between neighbours colours each tablet.
    col = x+.5*np.mod(row, 2)
    path = np.cos(tau*(np.floor(col)*19/58+row*23/90))
    face = np.maximum(abs(cell(col)), abs(cell(y)))
    gap = bell((face-.5)*17)
    silk = np.sin(tau*(x+6*y))
    glaze = (1-gap)*(.57+.25*path+.091*drift+.048*silk)
    return .18+.75*glaze, .13+.84*glaze


def polyps(u, v):
    """Coral calices. Short radial septa lead to a thin lip and a dark pore."""
    drift = weather(u, v)
    x = 34*u+.54*drift
    y = 40*v+.46*weather(v, u)
    row = np.floor(y)
    col = x+.5*np.mod(row, 2)
    seed = tau*(np.floor(col)*7/34+row*13/40)
    dx = cell(col)-.049*np.cos(seed)
    dy = cell(y)-.051*np.sin(seed)
    radius = np.hypot(dx, dy)
    angle = np.arctan2(dy, dx)
    ribs = .5+.5*np.cos(12*angle+seed+3*radius)
    size = .225+.038*np.sin(seed)+.022*ribs
    lip = bell((radius-size)*24)
    hollow = bell(radius*8.4)
    wall = bell((radius-.25)*8)
    # The light belongs to the outside of each cup. Its centre stays dark.
    height = .28+.38*lip+.25*ribs*wall-.235*hollow+.037*drift
    return height, .22+.50*lip+.22*ribs*wall-.18*hollow


def tile(side, design):
    """Evaluate bands with a one-sample apron for wrap-safe central differences."""
    axis = (np.arange(side, dtype=np.float32)+.5)/side
    pixels = np.empty((side, side, 4), dtype=np.uint8)
    for start in range(0, side, 96):
        stop = min(start+96, side)
        indices = np.arange(start-1, stop+1) % side
        height, pigment = design(axis[None, :], axis[indices, None])
        inner = height[1:-1]
        across = np.roll(inner, 1, axis=1)-np.roll(inner, -1, axis=1)
        along = height[:-2]-height[2:]
        scale = side/3276.8
        channels = [.5+scale*across, .5+scale*along, pigment[1:-1], inner]
        for channel, values in enumerate(channels):
            pixels[start:stop, :, channel] = np.rint(np.clip(values, 0, 1)*255)
    return pixels


def generate(folder, side):
    folder.mkdir(exist_ok=True, parents=True)
    for name, design in [('swimmer-scales', scales), ('woven-suit', weave),
                         ('shell-tablets', tablets), ('reef-polyps', polyps)]:
        tile(side, design).tofile(folder / (name+'.rgba'))

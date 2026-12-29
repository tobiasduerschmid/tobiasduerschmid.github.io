"""The shape of the Stargazer, and how things are laid on it. Metres: x runs along the keel from the stern to the bow, y up, z to starboard, where the hangar is.

A place on the hull is (s, v, h): s along the keel, v around it from 0 on the spine to 1 on the keel, and the height h over the skin.
SIDE is 1 for starboard and -1 for port."""
import numpy as np

from ship_mesh import TILE, unit

LENGTH = 1655.
# Along the keel: the top, the bottom and half the width. Measured on the model of the earlier films, a little slimmer before the hangar, as in the paintings.
FRAMES = np.array([(30, 66, -46, 48), (58, 82, -62, 78), (115, 88, -73, 91), (177, 89, -76, 101), (283, 89, -74, 102), (362, 88, -68, 99), (483, 85, -51, 92), (600, 83, -38, 87), (680, 82, -29, 84),
    (746, 81, -15, 76), (893, 80, 0, 64), (1048, 80, 14, 54), (1224, 79, 31, 40), (1397, 78, 48, 25), (1540, 78, 63, 13), (1655, 78, 76, 1.2)], float)
# Half a cross-section: z and y between -1 and 1, from the spine round to the keel. Flat courses with blunt corners between them, as armour is built.
_SECTION = np.array([(0, 1), (.30, .985), (.62, .80), (.86, .50), (.975, .20), (1, -.06), (.94, -.42), (.72, -.77), (.32, -.975), (0, -1)], float)
MIDSHIP = 200.                          # metres from the spine to the keel where the hangar is


def _rounded(points, cut=.15, fine=5):
    """Blunts each corner with a small curve."""
    out = [points[0]]
    for i in range(1, len(points)-1):
        a, b, c = points[i-1:i+2]; p, q = b+(a-b)*cut, b+(c-b)*cut; t = np.linspace(0, 1, fine)[:, None]; out += list((1-t)**2*p+2*t*(1-t)*b+t*t*q)
    return np.array([*out, points[-1]])

_curve = _rounded(_SECTION); _reference = _curve*(87, 61); _way = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(_reference, axis=0), axis=1))]); GIRTH = _way[-1]; _way = _way/GIRTH
_slope = np.gradient(_curve, _way, axis=0)
_soft = np.linspace(30, LENGTH, 400); _frames = np.stack([np.interp(_soft, FRAMES[:, 0], FRAMES[:, k]) for k in (1, 2, 3)], 1)
for _ in range(16): _frames[1:-1] = .25*_frames[:-2]+.5*_frames[1:-1]+.25*_frames[2:]


def measures(s): return tuple(np.interp(s, _soft, _frames[:, k]) for k in range(3))

def scale(s):
    """How many metres one step of v is long, for all of the hull at s."""
    top, bottom, wide = measures(s); return GIRTH*(.5*(top-bottom)/61+wide/87)/2

def at(s, v, h=0., side=1):
    """Places and normals."""
    s, v, h = np.broadcast_arrays(np.asarray(s, float), np.asarray(v, float), np.asarray(h, float)); top, bottom, wide = measures(s); high = .5*(top-bottom)
    z, y = np.interp(v, _way, _curve[:, 0])*wide, np.interp(v, _way, _curve[:, 1])*high+.5*(top+bottom)
    along = np.stack([np.interp(v, _way, _slope[:, 0])*wide, np.interp(v, _way, _slope[:, 1])*high], -1); normal = unit(np.stack([np.zeros_like(z), along[..., 0], -along[..., 1]], -1))
    step = 1.; t2, b2, w2 = measures(s+step); lean = -((np.interp(v, _way, _curve[:, 0])*(w2-wide))*normal[..., 2]+(np.interp(v, _way, _curve[:, 1])*(.5*(t2-b2)-high)+.5*(t2+b2-top-bottom))*normal[..., 1])/step
    normal = unit(np.stack([lean, normal[..., 1], normal[..., 2]], -1)); places = np.stack([s, y, z], -1)+normal*h[..., None]; flip = np.array([1, 1, side]); return places*flip, normal*flip

def frame(s, v, h=0., side=1):
    """For small things: where they stand, and the directions along the ship, up its side and out of it."""
    p, out = at(s, v, h, side); along = unit(np.array([1., 0, 0])-out*out[..., :1]); up = np.cross(out, along)*side; return p, along, up, out

def v_at(s, y):
    """Which v lies at the height Y on the flank."""
    v = np.linspace(.12, .8, 300); return float(np.interp(-y, -at(np.full_like(v, s), v)[0][:, 1], v))


def panel(yard, surface, s0, s1, v0, v1, foot, rise, side=1, tone=.5, bevel=.18, fore=0., aft=0., grime=.1, step=5., lean=0., dent=0.):
    """A plate of armour that follows the hull. FORE and AFT cut the corners of its ends (metres), LEAN shifts the lower ends along the ship, both alike or (aft, fore). The wear lies on its rounded edge."""
    wide, tall = s1-s0, (v1-v0)*scale(.5*(s0+s1))
    if wide < 1 or tall < .5: return
    cut = lambda amount: min(abs(amount), .45*tall, .45*wide); a, f = cut(aft), cut(fore); stops = [0, wide]
    if a: stops.append(a)
    if f: stops.append(wide-f)
    if dent: stops += [wide*.38, wide*.38+dent, wide*.68, wide*.68+dent]
    stops = np.unique(np.round(stops, 3)); columns = np.unique(np.concatenate([np.linspace(p, q, max(1, int(np.ceil((q-p)/step)))+1) for p, q in zip(stops, stops[1:])])); rows = max(1, int(np.ceil(tall/step)))+1
    trim = np.zeros_like(columns)
    if a: trim = np.maximum(trim, a-columns)
    if f: trim = np.maximum(trim, columns-(wide-f))
    low = trim if aft >= 0 else 0*trim; high = tall-(trim if fore >= 0 else 0*trim)
    if dent: high = high-dent*np.interp(columns, [0, wide*.38, wide*.38+dent, wide*.68, wide*.68+dent, wide], [0, 0, 1, 1, 0, 0])
    lean = lean if isinstance(lean, tuple) else (lean, lean); place = lambda x, y, h: at(s0+x+(lean[0]*(1-x/wide)+lean[1]*x/wide)*y/tall, v0+y/tall*(v1-v0), foot+h, side); seed = yard.rnd.random(3)
    x = np.clip(columns, bevel, wide-bevel); r = np.linspace(0, 1, rows)[:, None]; y = (low+bevel)*(1-r)+(high-bevel)*r; x = np.broadcast_to(x, y.shape); p, n = place(x, y, rise)
    yard.grid(surface, p, n, np.stack([x, tall-y], -1)/TILE+seed[:2], (tone, .0, grime, seed[2]))
    # The rounded edge and the wall below it, side by side around the plate.
    for (x, y), way in (((columns, low), (0, -1)), ((columns, high), (0, 1)), ((np.full(rows, 0.), low[0]+(high[0]-low[0])*r[:, 0]), (-1, 0)), ((np.full(rows, wide), low[-1]+(high[-1]-low[-1])*r[:, 0]), (1, 0))):
        inner = np.clip(x, bevel, wide-bevel), y+(-way[1]*bevel if way[1] else np.linspace(bevel, -bevel, len(y)))
        top, out = place(*inner, rise); edge, _ = place(x, y, rise-bevel); base, _ = place(x, y, -.2); _, along, up, _ = frame(s0+x, v0+y/tall*(v1-v0), 0., side); wall = unit(along*way[0]-up*way[1])
        flat = np.stack([(x if way[1] else y), 0*x], -1)/TILE+seed[:2]; shift = lambda k: flat+np.array([0, k/TILE])
        marks = np.empty((3, len(x), 4)); marks[...] = (tone, .9, grime, seed[2]); marks[2, :, 1:3] = (.0, .85)
        yard.grid(surface, np.stack([top, edge]), np.stack([out, wall]), np.stack([shift(0), shift(bevel)]), marks[:2]); yard.grid(surface, np.stack([edge, base]), np.stack([wall, wall]), np.stack([shift(bevel), shift(rise)]), marks[1:])


def sheet(yard, surface, s0, s1, v0, v1, h, side=1, tone=.5, step=8., grime=.5, seed=None):
    """A piece of skin without edges."""
    columns, rows = max(1, int(np.ceil((s1-s0)/step)))+1, max(1, int(np.ceil((v1-v0)*scale(s0)/step)))+1; s, v = np.meshgrid(np.linspace(s0, s1, columns), np.linspace(v0, v1, rows)); p, n = at(s, v, h, side)
    yard.grid(surface, p, n, np.stack([s, v*GIRTH], -1)/TILE, (tone, 0., grime, yard.rnd.random() if seed is None else seed))

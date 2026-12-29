"""The body of a builder as one continuous solid: a function that is negative inside the flesh and positive in the water.

Half a wing span is 1. x points to the side, y up, z backwards, so the head lies at -z, as in js/swimmer.mjs.
The animal is symmetric, so everything here is about its right half, x >= 0.
The arm is modelled half unfolded: elbow down and out, forearm forward. From there it bends as far to one side as to the other."""
import numpy as np
from numba import njit, prange
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d

# ---- the arm -------------------------------------------------------------------------------------------------------
def unit(v): v = np.asarray(v, float); return v/np.linalg.norm(v)

UPPER, FORE, PALM, KNUCKLE = .39, .38, .078, .054
SHOULDER = np.array([.225, -.030, -.275])
FINGERS = [ # direction in the plane of the hand, length, first bend
    (-1.10, .262, .07), (-.67, .284, .02), (-.23, .300, -.02), (.21, .303, .00), (.65, .288, .03), (1.08, .266, .08)]
PHALANGES = (.42, .32, .26)
CURL = (-.10, .17, .22)        # how far each phalanx points down from the one before


def frame(along, back):
    """Axes of a bone: across, back of the hand, along."""
    along = unit(along); back = unit(np.asarray(back) - along*np.dot(back, along))
    return np.stack([np.cross(back, along), back, along], 1)


def skeleton():
    """All bones of the right arm in the pose of the model: name, parent, origin, axes, length."""
    m = unit([.60, -.74, -.14]); toward = unit(np.array([-.10, .06, -1.]) - m*np.dot(m, [-.10, .06, -1.]))
    f = unit(np.cos(1.28)*m + np.sin(1.28)*toward)
    elbow = SHOULDER + UPPER*m; wrist = elbow + FORE*f
    up = np.array([.12, 1., 0.]); hand = unit([.0, -.03, -1.])
    bones = [('upper', -1, SHOULDER, frame(m, np.cross(np.cross(m, toward), m)), UPPER),
             ('fore', 0, elbow, frame(f, up), FORE), ('hand', 1, wrist, frame(hand, up), PALM)]
    axes = bones[2][3]; centre = wrist + PALM*axes[:, 2]
    for i, (angle, length, bend) in enumerate(FINGERS):
        out = np.cos(angle)*axes[:, 2] + np.sin(angle)*axes[:, 0]; at = centre + KNUCKLE*out; down = bend*.5; parent = 2
        for j, part in enumerate(PHALANGES):
            down += CURL[j]; along = np.cos(down)*out - np.sin(down)*axes[:, 1]
            back = np.sin(down)*out + np.cos(down)*axes[:, 1]
            bones.append((f'finger{i}{j}', parent, at.copy(), frame(along, back), length*part)); parent = len(bones) - 1; at = at + along*length*part
    return bones

BONES = skeleton()
_place = np.array([b[2] for b in BONES]); _axes = np.array([b[3] for b in BONES]); _long = np.array([b[4] for b in BONES])

# ---- the trunk: half widths and heights along z ----------------------------------------------------------------------
Z0, Z1, ROWS = -1.10, 2.82, 4096
def _table(points, smooth=26):
    z = np.linspace(Z0, Z1, ROWS); at, value = np.array(points).T
    line = PchipInterpolator(at, value, extrapolate=True)(np.clip(z, at[0], at[-1]))
    return gaussian_filter1d(line, smooth, mode='nearest')

_tip = lambda z: np.sqrt(np.clip(1 - ((np.maximum(-.90 - z, 0))/.158)**2, 0, 1))   # the snout closes like an ellipsoid
_z = np.linspace(Z0, Z1, ROWS)
_end = np.sqrt(np.clip((2.76 - _z)/.02, 0, 1))
WIDE = _table([(-1.1,.066),(-.98,.070),(-.88,.079),(-.76,.088),(-.62,.090),(-.50,.098),(-.35,.120),(-.15,.138),(.10,.130),(.35,.104),(.60,.076),(.85,.056),(1.1,.042),(1.5,.028),(2.0,.0165),(2.5,.0092),(2.82,.0055)])*_tip(_z)*_end
HIGH = _table([(-1.1,.046),(-.98,.050),(-.88,.057),(-.76,.066),(-.62,.072),(-.50,.082),(-.35,.102),(-.15,.116),(.10,.106),(.35,.083),(.60,.063),(.85,.048),(1.1,.038),(1.5,.027),(2.0,.0165),(2.5,.0092),(2.82,.0055)])*_tip(_z)*_end
DEEP = _table([(-1.1,.036),(-.98,.040),(-.88,.046),(-.76,.052),(-.62,.057),(-.50,.066),(-.35,.080),(-.15,.088),(.10,.080),(.35,.064),(.60,.051),(.85,.041),(1.1,.033),(1.5,.024),(2.0,.015),(2.5,.0088),(2.82,.0055)])*_tip(_z)*_end
AXIS = _table([(-1.1,-.026),(-.9,-.018),(-.6,-.004),(-.2,.0),(.5,.004),(1.2,.0),(2.82,0)], 60)
SLOPE = np.gradient(WIDE, _z)
for t in (WIDE, HIGH, DEEP): t[:] = np.maximum(t, 1e-4)
STRENGTH = np.array([.50, 1., .66, .42, .95, .58, .84, .46, .70])            # no two are equally strong
RAYS = np.array([.055, .15, .25, .355, .46, .565, .67, .775, .875])   # where the cartilage rays lie, from the rear edge to the front


@njit(fastmath=True, cache=True)
def row(t, z):
    s = (z - Z0)/(Z1 - Z0)*(ROWS - 1); s = min(max(s, 0.), ROWS - 1.001); i = int(s); f = s - i
    return t[i]*(1 - f) + t[i + 1]*f

@njit(fastmath=True, cache=True)
def step(a, b, t): t = min(max((t - a)/(b - a), 0.), 1.); return t*t*(3 - 2*t)

@njit(fastmath=True, cache=True)
def join(a, b, k):
    """Union with a soft fillet of width k."""
    h = max(k - abs(a - b), 0.)/k; return min(a, b) - h*h*h*k/6.

@njit(fastmath=True, cache=True)
def lead(u): return -.713 + 1.581*max(u, 0.)**1.45 + .022*np.sin(3.1*u)*(1 - u)

@njit(fastmath=True, cache=True)
def trail(u): return .713 + .155*u - .4185*np.sin(np.pi*min(u, 1.)) + .010*np.sin(23*u + .6)*step(.12, .4, u)*(1 - u) + .006*np.sin(41*u)*step(.2, .5, u)*(1 - u)

@njit(fastmath=True, cache=True)
def chord(x, z):
    """Where a point lies between the rear edge (0) and the front edge (1)."""
    u = min(max(x, 0.), .9995); a = lead(u); b = trail(u); return (b - z)/max(b - a, 1e-4)

@njit(fastmath=True, cache=True)
def ray_of(u, v):
    """Height of the nearest cartilage ray, 0 to 1. The rays meet at the tip, a little unevenly, like bones and not like a ruled fan."""
    best = 0.
    for i in range(9):
        c = RAYS[i] + .012*np.sin(5.2*u + 1.9*i) + .030*np.sin(np.pi*u)*(RAYS[i] - .35)
        d = (v - c)/(.017 + .010*(1 - u))
        best = max(best, np.exp(-d*d)*STRENGTH[i]*(.72 + .28*np.sin(4.6*u + 2.3*i))*(1 - step(.45 + .45*STRENGTH[i], .70 + .45*STRENGTH[i], u)))
    return best

@njit(fastmath=True, cache=True)
def middle(u, v):
    """Height of the wing's middle surface at rest: a shallow arch, the rear edge hanging in loose waves."""
    rim = (1 - min(max(v, 0.), 1.))
    wave = .011*np.sin(17*u + .7) + .006*np.sin(31*u + 2.1)
    return .012 + .050*np.sin(np.pi*min(u, 1.)**.8)*(.35 + .65*np.sin(np.pi*min(max(v, 0.), 1.)**.75)) - .030*u*u + wave*rim**4*step(.15, .4, u)*(1 - .7*u)

@njit(fastmath=True, cache=True)
def flesh(u, v):
    """Half the thickness of the wing away from its edges."""
    root = max(1 - u/.66, 0.)
    w = min(max(v, 0.), 1.); profile = (np.sin(np.pi*w**.82))**.8 if 0 < w < 1 else 0.
    muscle = .070*root**1.7*(.28 + .72*profile)
    # The muscle comes in bundles that follow the rays.
    bundle = .0042*(.55 + .45*np.sin(9.*w + 5*u))*np.cos(2*np.pi*(8.7*w + .22*np.sin(4*u) + .16*np.sin(11*w)))*step(.12, .26, u)*(1 - step(.42, .70, u))*profile
    rod = .0048*np.exp(-((u - .185 - .05*(w - .5) - .012*np.sin(7*w))/.030)**2)*step(.03, .22, w)*(1 - step(.86, .99, w))
    front = .016*(1 - .72*u)*np.exp(-((w - .955)/.055)**2)
    ray = ray_of(u, w)*.0052*step(.17, .36, u)*(1 - step(.55, .88, u))
    return .0034 + .0045*(1 - u)*(.35 + .65*w) + muscle + bundle + rod + front + ray

@njit(fastmath=True, cache=True)
def wing(x, y, z):
    u = min(max(x, 0.), .9995); a = lead(u); b = trail(u); v = (b - z)/max(b - a, 1e-4)
    da = (lead(min(u + .002, 1.)) - lead(max(u - .002, 0.)))/.004; db = (trail(min(u + .002, 1.)) - trail(max(u - .002, 0.)))/.004
    front = (z - a)/np.sqrt(1 + da*da); rear = (b - z)/np.sqrt(1 + db*db)
    inside = join(front, rear, .012); inside = min(inside, 1.0 - x)
    h = flesh(u, v); off = abs(y - middle(u, v))
    # A slab with a round rim: at the edge the distance is measured from the middle of the rounding.
    if inside < h: return (np.sqrt((h - inside)**2 + off*off) - h)*.93
    return (off - h)*.93

@njit(fastmath=True, cache=True)
def trunk(x, y, z):
    w = row(WIDE, z); y = y - row(AXIS, z); h = row(HIGH, z) if y > 0 else row(DEEP, z)
    a = np.arctan2(x, y)/np.pi                       # 0 on the back, 1 on the belly
    back = step(-.62, -.35, z)*(1 - step(.75, 1.5, z)); head = 1 - step(-.72, -.58, z)
    swell = back*(.085*np.exp(-((a - .20)/.10)**2) - .055*np.exp(-(a/.055)**2)) + .030*np.exp(-(a/.03)**2)*(1 - step(1.5, 2.3, z))
    swell += back*(.05*np.exp(-((a - .80)/.09)**2) - .035*np.exp(-((a - 1)/.07)**2))
    # The head: a flat crown, a soft ridge at each side in which the row of pits lies, a hollow under it.
    swell += head*(.055*np.exp(-((a - .36)/.07)**2) - .055*np.exp(-((a - .55)/.06)**2) + .03*np.exp(-((a - .74)/.09)**2))
    w *= 1 + swell; h *= 1 + swell
    p = x/w; q = y/h; k = np.sqrt(p*p + q*q)
    if k < 1e-6: return -min(w, h)
    g = np.sqrt((p/w)**2 + (q/h)**2)/k
    return (k - 1)/max(g, 1e-6)/np.sqrt(1 + min(row(SLOPE, z)**2, 40.))

@njit(fastmath=True, cache=True)
def cone(p, a, b, ra, rb):
    """Two balls and what lies between them."""
    ab = b - a; ap = p - a; l2 = ab[0]**2 + ab[1]**2 + ab[2]**2; t = (ap[0]*ab[0] + ap[1]*ab[1] + ap[2]*ab[2])/l2; t = min(max(t, 0.), 1.)
    d = ap - ab*t; return np.sqrt(d[0]**2 + d[1]**2 + d[2]**2) - (ra + (rb - ra)*t)

@njit(fastmath=True, cache=True)
def egg(p, c, axes, r):
    d = p - c; k = 0.; g = 0.
    for i in range(3): e = (d[0]*axes[0, i] + d[1]*axes[1, i] + d[2]*axes[2, i])/r[i]; k += e*e; g += (e/r[i])**2
    k = np.sqrt(k); g = np.sqrt(g); return k*(k - 1)/max(g, 1e-6) if k > 1e-6 else -r.min()

@njit(fastmath=True, cache=True)
def arm(p, place, axes, long):
    S = place[0]; m = axes[0][:, 2]; g = axes[0][:, 1]; E = place[1]; f = axes[1][:, 2]; W = place[2]; H = axes[2]
    d = cone(p, S - .05*m, S + .15*m, .066, .047)
    d = join(d, cone(p, S + .10*m, E, .045, .0325), .03)
    d = join(d, cone(p, S + .13*m - .012*g, S + .27*m - .014*g, .034, .031), .045)     # the muscle that stretches the elbow
    d = join(d, cone(p, S + .15*m + .012*g, S + .30*m + .010*g, .032, .027), .045)     # the muscle that bends it
    d = join(d, cone(p, E - .016*g - .010*m, E - .010*g, .0215, .0215), .035)            # the elbow
    b = axes[1][:, 1]; a = axes[1][:, 0]
    low = cone(p, E, E + .13*f, .034, .036); low = join(low, cone(p, E + .13*f, W, .035, .0205), .03)
    low = join(low, cone(p, E + .05*f + .012*a, E + .19*f + .009*a, .027, .022), .02)
    low = join(low, cone(p, W - .010*a, W + .010*a, .0185, .0185), .026)
    d = join(d, low, .040)
    q = p - W; along = q[0]*H[0, 2] + q[1]*H[1, 2] + q[2]*H[2, 2]
    if along < -.08: return d
    C = W + PALM*H[:, 2]; hand = egg(p, C - .004*H[:, 2], H, np.array([.066, .029, .074]))
    hand = join(hand, cone(p, W, C, .022, .026), .03)
    # Pads under the palm.
    hand = join(hand, egg(p, C + .036*H[:, 0] - .014*H[:, 2] - .012*H[:, 1], H, np.array([.026, .020, .036])), .014)
    hand = join(hand, egg(p, C - .036*H[:, 0] - .014*H[:, 2] - .012*H[:, 1], H, np.array([.026, .020, .036])), .014)
    q = p - C; qa = q[0]*H[0, 0] + q[1]*H[1, 0] + q[2]*H[2, 0]; qb = q[0]*H[0, 1] + q[1]*H[1, 1] + q[2]*H[2, 1]; ql = q[0]*H[0, 2] + q[1]*H[1, 2] + q[2]*H[2, 2]
    r = np.sqrt(qa*qa + ql*ql); angle = np.arctan2(qa, ql)
    for i in range(6):
        n = 3 + 3*i; A = place[n]; B = place[n + 1]; D = place[n + 2]; e = axes[n + 2][:, 2]; T = D + long[n + 2]*e; under = axes[n + 2][:, 1]
        u0 = axes[n][:, 1]; u1 = axes[n + 1][:, 1]
        # Slender, and soft all the way: the joints hardly swell, the pads lie under the last two bones.
        finger = cone(p, A - .012*axes[n][:, 2], B, .0162, .0118)
        finger = join(finger, cone(p, A + .002*u0, A + .002*u0 + .008*axes[n][:, 2], .0168, .0160), .018)
        finger = join(finger, cone(p, B, D, .0118, .0093), .020)
        finger = join(finger, cone(p, B - .22*(B - A) - .0016*u0, B - .74*(B - A) - .0020*u0, .0122, .0142), .016)
        finger = join(finger, cone(p, D - .22*(D - B) - .0014*u1, D - .74*(D - B) - .0018*u1, .0098, .0110), .014)
        finger = join(finger, cone(p, D, T - .007*e, .0093, .0054), .018)
        finger = join(finger, cone(p, T - .044*e - .0020*under, T - .016*e - .0010*under, .0090, .0070), .014)
        hand = join(hand, finger, .016)
        # The tendon on the back of the hand, from the wrist to the knuckle.
        hand = join(hand, cone(p, W + .006*H[:, 1] + (i - 2.5)*.004*H[:, 0], A + .0105*u0, .0080, .0062), .014)
    if r < .20 and -1.12 < angle < 1.1:
        # Skin between the roots of the fingers.
        s = (angle + 1.095)/(2.18/5); t = s - np.floor(s); reach = KNUCKLE + .036 + .050*(2*t - 1)**2
        height = -.0035 - .18*max(r - KNUCKLE, 0.)**1.35 + .02*max(r - KNUCKLE, 0.)
        sheet = max(abs(qb - height) - .0042, (r - reach)*.9); hand = join(hand, sheet, .012)
    return join(d, hand, .016)

@njit(fastmath=True, cache=True)
def solid(x, y, z, place, axes, long):
    x = abs(x); d = join(trunk(x, y, z), wing(x, y, z), .085)
    if y < .12 and -1.35 < z < .2:
        p = np.array([x, y, z]); b = min(max((x - .10)/.9, 0), 1)
        e = arm(p, place, axes, long)
        if e < .4: d = join(d, e, .055 if y > -.12 else .02)
    return d

@njit(parallel=True, fastmath=True, cache=True)
def _field(points, place, axes, long):
    out = np.empty(len(points))
    for i in prange(len(points)): out[i] = solid(points[i, 0], points[i, 1], points[i, 2], place, axes, long)
    return out

@njit(parallel=True, fastmath=True, cache=True)
def _slope(points, place, axes, long, e):
    out = np.empty(points.shape)
    for i in prange(len(points)):
        x, y, z = points[i]
        a = solid(x + e, y - e, z - e, place, axes, long); b = solid(x - e, y - e, z + e, place, axes, long)
        c = solid(x - e, y + e, z - e, place, axes, long); d = solid(x + e, y + e, z + e, place, axes, long)
        g = np.array([a - b - c + d, -a - b + c + d, -a + b - c + d]); out[i] = g/max(np.sqrt(g[0]**2 + g[1]**2 + g[2]**2), 1e-12)
    return out

def field(points): return _field(np.asarray(points, float), _place, _axes, _long)
def normal(points, e=.0015): return _slope(np.asarray(points, float), _place, _axes, _long, e)
def settle(points, times=4):
    """Moves points onto the skin."""
    for _ in range(times):
        d = field(points); points = points - normal(points)*np.clip(d, -.01, .01)[:, None]*.9
    return points

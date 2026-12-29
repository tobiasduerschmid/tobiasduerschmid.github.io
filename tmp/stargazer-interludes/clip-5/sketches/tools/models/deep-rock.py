"""The wall of the trench, three hundred metres high, with ledges and overhangs, the places where something lives or is fastened on it, and the maps of its stone and of the builders' metal."""
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates

from deep_noise import cells, clouds, hollow, ramp, save_relief
from deep_grid import leaning, pack_grid

rng = np.random.default_rng(12)
FIRST, APART, WHEELS = -18., 20., 15           # the same numbers as in js/detector-light.mjs
STEP = .29
z = np.concatenate([np.linspace(-34, -11, 40, endpoint=False), np.arange(-11, 10, STEP), np.linspace(10, 26, 30)]); y = np.arange(6, -306, -STEP); Z, Y = np.meshgrid(z, y)


def field(low, high, seed, slope=1.5, stretch=(1., 1.)):
    """Noise in metres, read from a square of 320 m."""
    big = clouds((2048, 2048), low*320, high*320, slope, seed, stretch); return map_coordinates(big, [(6-Y)/320*2048, (Z+40)/320*2048], order=1, mode='wrap')

def strata(level, thick, seed):
    """Beds of stone: how far each one stands out, broken into blocks by upright joints, worn along the seams."""
    r = np.random.default_rng(seed); edge = np.cumsum(np.concatenate([[-20], thick*r.lognormal(-.12, .55, 1600)])); bed = np.clip(np.searchsorted(edge, level)-1, 0, len(edge)-2); inside = (level-edge[bed])/(edge[bed+1]-edge[bed]); high = edge[bed+1]-edge[bed]
    out = r.normal(0, 1, len(edge))[bed]; wide = (1.2+2.6*r.random(len(edge)))[bed]*np.sqrt(high/thick); place = Z/wide+r.random(len(edge))[bed]*50+.25*wander; block = np.floor(place); across = place-block
    jut = np.sin(block*127.1+bed*311.7)*43758.5453; jut = jut-np.floor(jut)-.5
    seam = np.minimum(inside, 1-inside)*high; joint = np.minimum(across, 1-across)*wide
    return out, jut, np.exp(-seam/.10), np.exp(-joint/.07), inside

wander = field(.05, .4, 3); depth = -Y; tilt = depth+.16*Z+2.2*field(.012, .08, 4)+.35*field(.08, .6, 5)
out, jut, seam, joint, inside = strata(tilt+25, 1.5, 1); out2, jut2, seam2, joint2, _ = strata(tilt*1.0+25, .38, 2)
h = 2.3*field(.010, .06, 6)+.70*out+.85*jut+.17*out2+.20*jut2-.50*seam-.45*joint-.13*seam2-.12*joint2+.22*field(.3, 1.9, 7, 1.0)
# Great ledges: they grow slowly downwards and break off below, so that they hang over.
great = np.cumsum(9+9*rng.random(40))
for i, g in enumerate(great):
    t = tilt-g-1.4*np.sin(Z*.21+i*2.1); h += (1.2+2.0*rng.random())*np.exp(-np.maximum(t, 0)/.5)*np.exp(-np.maximum(-t, 0)/2.6)*np.clip(.55+.8*np.sin(Z*.13+i*1.7), 0, 1)

far = np.maximum(0, -238-Y); x = -12.2+.016*np.maximum(0, Z-3)**2+.006*np.maximum(0, -Z-8)**2+h-(far/9.5)**1.75
feet = [(FIRST-APART*k-1.4, 0.) for k in range(0, 11, 2)]
for fy, fz in feet: d = np.hypot(Y-fy, Z-fz)+.5*wander; near = 1-ramp(.8, 5.2, d); x = x*(1-near)+near*(-9.40+.30*(h-h.mean())*ramp(.3, 1.5, d))
open_ = 1-np.clip(sum(np.maximum(0, gaussian_filter(x, s/STEP)-x)*k for s, k in ((.45, 1.3), (1.4, .55), (4., .2))), 0, .88)
soft = gaussian_filter(x, 1.1/STEP); low = Y-.42*(x-gaussian_filter(x, 5/STEP))

rows, columns = x.shape; points = np.stack([x, low, Z], -1); normal = leaning(points, (1, 0, 0))

def shadows():
    """How much of its two nearest lamps each corner sees: first the lamp with an even number, then the odd one. Lamps do not move, so their shadows can be kept."""
    even_z = np.arange(-34, 26.01, .25); flat = np.stack([np.interp(even_z, z, row) for row in x]); seen = np.ones((2, *x.shape))
    def height(a, b): return map_coordinates(flat, [(y[0]-a)/STEP, (b+34)/.25], order=1, mode='nearest')
    here = np.floor((FIRST-Y)/APART); begin = points+normal*.10
    for parity in (0, 1):
        k = np.where((here % 2) == parity, here, here+1).clip(0, WHEELS-1); a = 2.55+.7*np.sin(k*2.1); lamp = np.stack([2.92*np.cos(a), FIRST-APART*k, 2.92*np.sin(a)], -1); shut = np.ones_like(x)
        for t in np.linspace(.004, .75, 90)**1.4:
            q = begin+(lamp-begin)*t; far_ = np.linalg.norm(lamp-begin, axis=-1)*t; shut = np.minimum(shut, 1+(q[..., 0]-height(q[..., 1], q[..., 2]))/(.10+.07*far_))
        seen[parity] = ramp(0, 1, shut)
    return seen
even, odd = shadows()
tone = np.clip(.5+.28*out+.12*out2, 0, 1)

def spot(i, j): return [round(float(v), 3) for v in (*points[i, j], *normal[i, j])]
# Life settles on the upper side of ledges that stand out, in families.
sill = (normal[..., 1] > .35) & (open_ > .72) & (Z > -12) & (Z < 11) & (Y < -14) & (Y > -262); choice = np.argwhere(sill); homes = []
for i, j in choice[rng.choice(len(choice), 150, replace=False)]:
    for _ in range(int(rng.integers(3, 9))):
        a, b = i+int(rng.normal(0, 1.6)), j+int(rng.normal(0, 2.4))
        if 0 <= a < rows and 0 <= b < columns and normal[a, b, 1] > .05: homes.append(spot(a, b))
rungs = []
for fy, fz in feet:
    for d in np.arange(-6.4, 6.5, .8):
        if abs(d) > 1: i, j = np.abs(y-(fy+d)).argmin(), np.abs(z-1.5).argmin(); rungs.append(spot(i, j))
pack_grid('deep-wall', (1, y), (2, z), { 0:x, 1:low-Y }, normal, np.stack([open_, tone, even, odd], -1), about={ 'homes':homes, 'rungs':rungs })

n = 1024
near_, second, which = cells(n, 70, 5, (1.5, 1.)); crack = np.exp(-(second-near_)/.045); fine_, second_, _ = cells(n, 900, 6, (1.7, 1.)); chip = np.exp(-(second_-fine_)/.10)
height = .075*clouds((n, n), 1, 90, 1.35, 11, (1.6, 1.))+.030*np.abs(clouds((n, n), 3, 200, 1.1, 14, (1.5, 1.)))+.012*clouds((n, n), 40, 500, .7, 12)+.035*(np.random.default_rng(3).random(70)[which]-.5)-.045*crack*(clouds((n, n), 1, 6, 1., 13) > -.1)-.008*chip
height = gaussian_filter(height, .7, mode='wrap'); save_relief('deep-rock', height, 4., hollow(height, 2, 7, 22), quality=76)
# The metal. It settled out of sea water layer on layer, so fine growth lines run over it, close where it grew slowly, and wander round every hollow. The third channel is the crust that old pieces wear.
slow = clouds((n, n), 1, 9, 1.5, 31)+.10*clouds((n, n), 8, 40, 1.2, 33); lines = np.sin(slow*2*np.pi*17); fine = np.sin(slow*2*np.pi*71+1.3*clouds((n, n), 2, 30, 1., 34))
crust = ramp(-.15, .75, clouds((n, n), 2, 90, 1.25, 21)+.35*clouds((n, n), 60, 480, .6, 22)); height = .00042*lines+.00012*fine+.0008*clouds((n, n), 2, 24, 1.3, 23)+.0010*crust*(1+.5*clouds((n, n), 90, 500, .5, 26))
save_relief('deep-metal', gaussian_filter(height, .6, mode='wrap'), .8, crust, quality=74)

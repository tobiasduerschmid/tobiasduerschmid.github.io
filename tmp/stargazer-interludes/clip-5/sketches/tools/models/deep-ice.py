"""The ice of the pole seen from below, and the instrument that hangs from it: six harps of glass round a bowl of dark still liquid."""
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates, minimum_filter

from deep_grid import leaning, pack_grid
from deep_noise import cells, clouds, hollow, ramp, save_relief
from deep_grown import Slice, polar
from deep_shapes import *
from pack import pack

# This tribe grows a paler metal, with much tin in it, and loves the turn of a snail's shell where the people of the reef love the rose.
BRONZE = ((.56, .53, .46), .96, .24)

rng = np.random.default_rng(31); WIDE = 160.; N = 1024; HALF = WIDE/2
g = (np.arange(N)+.5)/N*WIDE-HALF; X, Z = np.meshgrid(g, g); R = np.hypot(X, Z)
noise = lambda low, high, seed, slope=1.5: clouds((N, N), low*WIDE, high*WIDE, slope, seed)

# How far the ice reaches down below the mean, in metres.
low_ = noise(.012, .06, 1); bend = noise(.03, .2, 2); down = 1.5+1.3*low_+.25*bend
near, second, which = cells(N, 1500, 3); near2, second2, _ = cells(N, 9000, 4)
def warped(a, by): return map_coordinates(a, [np.mgrid[0:N, 0:N][0]+by*9, np.mgrid[0:N, 0:N][1]+np.roll(by, 211, 0)*9], order=1, mode='wrap')
down += .85*(1-np.minimum(warped(near, bend), 1.1)**2)+.16*(1-np.minimum(warped(near2, bend), 1.1)**2)
# Pressure ridges: where floes were pushed over each other, blocks hang down like mountains.
line = np.abs(noise(.012, .05, 7, 1.2)+.12*bend); ridge = np.exp(-(line/.10)**1.3)*ramp(9, 22, R)
_, _, block = cells(N, 7000, 8, (1.3, 1.)); tilt = np.random.default_rng(9).random((7000, 3)); jag = gaussian_filter(tilt[block, 0], 1.6, mode='wrap')
down += ridge*(3.4+2.6*jag+1.2*noise(.1, .8, 10))
# Pillars grew where brine ran down. They are models of their own; here the ice only flows down to their necks. (x, z, radius of the neck, length)
pillars = [(-10.5, 5.5, 1.0, 5.6), (-15, -5, 1.5, 8.0), (11.5, -9, 1.2, 6.4), (-7.5, -19, 1.6, 8.4), (18, -20, 1.9, 9.2), (3, -26, 1.5, 7.), (-23, -15, 2.1, 10.), (-19, 8, 1.2, 6.4), (27, -8, 1.7, 8.), (-31, -28, 2.6, 11.), (-13, -31, 2.2, 9.)]
for x, z, r, long_ in pillars: down += 2.3*np.exp(-(np.hypot(X-x, Z-z)/(1.35*r))**2)
# Over the instrument generations have kept a wide dome clear, smooth from being tended.
cleared = 1-np.minimum(ramp(6.5, 12.5, R+.8*bend), ramp(4.5, 9., np.hypot(X-10, Z-10)+.8*bend)); down = down*(1-cleared)+cleared*(.55+.20*low_+.10*bend+1.6*np.exp(-(R/1.6)**2)); down += .08*noise(.6, 3., 13, .9)
spears = [(x+r*(1.5+.6*k)*np.cos(x*1.9+k*2.4), z+r*(1.5+.6*k)*np.sin(x*1.9+k*2.4), .7+1.7*abs(np.sin(x*3.7+k*5.1))**2) for x, z, r, _ in pillars for k in range(4)]
# Cracks: the sun stands in them.
c1 = np.abs(noise(.012, .30, 21, 1.7)); c2 = np.abs(noise(.02, .5, 22, 1.7)); crack = np.maximum(np.exp(-(c1/.030)**1.2), .55*np.exp(-(c2/.016)**1.2)*ramp(.3, -.1, low_))*(1-.8*np.exp(-(R/3.)**2)); # One wide seam where the ice broke last winter and froze again: straight, clear, and thinner than the rest.
seam = np.abs((X+9)*.50+(Z+13)*.866+1.3*bend+.35*noise(.1, 1., 27)); lead = ramp(1.25, .85, seam); down = down*(1-.75*lead)+.25*lead; crack = np.maximum(crack, .8*np.exp(-((seam-1.05)/.10)**2)); down -= .7*gaussian_filter(crack, 1.)
# Snow lies on the ice in drifts, and under it the ice is dark. Over the instrument the wind has swept it clean.
snow = ramp(-.35, .75, noise(.010, .05, 15, 1.3)+.35*noise(.05, .3, 16)+.045*(np.hypot(X+5, Z+7)-17)); local = down-gaussian_filter(down, 11, mode='wrap'); thick = gaussian_filter(np.maximum(down, 0), 2.2)
light = (.62+.38*ramp(-.6, .7, noise(.02, .09, 41, 1.4)))*np.exp(-.30*np.maximum(thick-.4, 0))*np.maximum(1-.93*snow, .8*lead)*np.exp(-.75*np.clip(local, -1.2, 2))
open_ = 1-np.clip(sum(np.maximum(0, gaussian_filter(down, s)-down)*k for s, k in ((4, .55), (12, .28))), 0, .85)

# Close steps where the camera looks, wide ones far away.
u = np.linspace(-1, 1, 400); s = np.sign(u)*(np.abs(u)*20+58*np.abs(u)**3.2); GX, GZ = np.meshgrid(s, s); at = [(GZ+HALF)/WIDE*N-.5, (GX+HALF)/WIDE*N-.5]; read = lambda a: map_coordinates(a, at, order=1, mode='nearest')
D = read(down); pack_grid('deep-ceiling', (2, s), (0, s), { 1:-D }, leaning(np.stack([GX, -D, GZ], -1), (0, -1, 0)), np.stack([read(open_), read(light), read(gaussian_filter(crack, .8)), np.clip(read(thick)/12, 0, 1)], -1))
# Air gathers in the domes.
dome = np.argwhere((minimum_filter(down, 9) == down) & (R < 45) & (R > 3) & (crack < .2)); air = []
for i, j in dome[rng.permutation(len(dome))[:260]]:
    for _ in range(int(rng.integers(1, 6))):
        a, b = i+rng.normal(0, 3), j+rng.normal(0, 3); a, b = int(np.clip(a, 0, N-1)), int(np.clip(b, 0, N-1)); air.append([round(float(v), 3) for v in (X[a, b], -down[a, b], Z[a, b], .05+.42*rng.random()**3)])


SIXTH = np.pi/3
LEVEL, BOWL = -7.6, 1.95                       # height of the liquid and size of the bowl; the same numbers stand in js/detector-ice.mjs
SPINE = [(.55, -2.75), (1.5, -2.35), (3.1, -2.75), (4.55, -4.35), (5.25, -6.5), (5.85, -8.4), (6.9, -9.7)]
SPREAD = [.10, .42, .95, 1.36, 1.24, .70, .0]

def twisted(g, radius, low, high, thick, deep, turn_, soft=.05):
    """A stem with twelve strands that turn round it as in the shell of a snail. RADIUS is a function of the height."""
    r, a, y = np.hypot(g.p[0], g.p[2]), np.arctan2(g.p[2], g.p[0]), g.p[1]; d = r-radius(y)*(1+deep*np.cos(12*(a-turn_*y))); d = np.maximum(d, np.maximum(low-y, y-high)); return g.join(np.maximum(d, -(d+thick)).astype(np.float32)*.8, soft)

def petal(t, v):
    """A place on one of the six petals: T from the foot to the tip, V from one edge (-1) to the other (1). It is hollow like a hand."""
    way = curve([(r, y, 0) for r, y in SPINE], 120); i = np.asarray(t)*(len(way)-1); r, y = np.interp(i, np.arange(len(way)), way[:, 0]), np.interp(i, np.arange(len(way)), way[:, 1])
    w = np.interp(np.asarray(t), np.linspace(0, 1, 200), gaussian_filter(np.interp(np.linspace(0, 1, 200), np.linspace(0, 1, len(SPREAD)), SPREAD), 14, mode='nearest')); w = w*np.clip((1-np.asarray(t))/.10, 0, 1)**.6; q = r-.30*w*np.asarray(v)**2; x = w*np.asarray(v); return np.stack([np.sqrt(np.maximum(q*q-.6*x*x, 0)), y+.10*w*np.asarray(v)**2, x], -1)

def bloom():
    """One sixth of the metal: the stem with its root, the calyx from which the petals grow, their pale tips, and the rods that carry the bowl."""
    g = Slice(.0, 7.35, -10.3, 1.2, .034, 6)
    twisted(g, lambda y: .20+.36*np.exp(-((y+2.65)/.42)**2)+.95*ramp(-1.2, .9, y)**1.5+.10*np.exp(-((y+1.55)/.12)**2), -3.5, 1.1, .8, .075, 1.6)
    g.limb([(0, -3.0, 0), (0, -3.6, 0), (0, -4.3, 0)], [.24, .10, .012], .16)
    def one(a):
        spin = turn((0, 1, 0), -a).T
        for v in (-1, 1): foot = petal(np.linspace(0, .30, 8), v)@spin; g.limb(foot, [.105, .085, .070, .060, .052, .045, .036, .018], .16, 24); tip = petal(np.linspace(.90, 1, 5), v)@spin; g.limb(tip, [.045, .050, .050, .045, .030], .08, 14)
        end = petal(1., 0.)@spin; g.limb([end, end+polar(.42, a, -.34)], [.045, .006], .08)
        g.limb([polar(.26, a, -2.9), polar(.80, a, -3.9), polar(1.55, a, -5.6), polar(BOWL+.02, a, LEVEL+.28)], [.060, .024, .020, .050], .12, 18)
    g.everywhere(one); g.hoop(BOWL+.015, LEVEL+.24, .060, .085, .07, flutes=(72, .010)); g.hoop(.62, -9.42, .035, .05, .05)
    g.everywhere(lambda a: g.limb([polar((BOWL+.03)*np.cos(q), a, LEVEL+.24+(BOWL+.03)*np.sin(q)*.98) for q in np.linspace(0, -1.52, 9)], np.linspace(.036, .016, 9), .08, 18)); g.limb([(0, -9.28, 0), (0, -9.55, 0), (0, -10.2, 0)], [.10, .05, .006], .10)
    return Part().add(g.skin(10000), BRONZE)

def harps():
    """One sixth of the glass: two clear edges and thirty-six strings between them. The surface says for the shader how far along a string a corner lies, and which string it is."""
    h = Part(); t = np.linspace(.08, .955, 60); marks = []
    def tube(way, radius, sides, number, scale=None):
        p, f = sweep(way, pipe(radius, sides), scale=scale); h.add((p, f), ((1, 1, 1), 0, .05)); n = len(way); marks.append(np.stack([np.concatenate([np.repeat(np.linspace(0, 1, n), sides), [0, 1]]), np.full(len(p), number)], 1))
    for v in (-1, 1): tube(petal(t, v), .066, 14, 0, 1-.45*t)
    for i, s in enumerate(np.linspace(.13, .93, 36)): v = np.linspace(-1, 1, 15); tube(petal(np.full(15, s)+.045*(1-v*v), v), .0125, 6, (i+1)/37)
    ob = h.build('harps', 0); marks = np.concatenate(marks); kind = np.c_[marks, np.zeros((len(marks), 2))]; ob.data.color_attributes['surface'].data.foreach_set('color', kind.astype(np.float32).ravel()); return ob

p, f = lathe([(.0001, -BOWL*.98), *[(BOWL*np.sin(q), -BOWL*.98*np.cos(q)) for q in np.linspace(.06, np.pi/2, 26)], (BOWL, .22)], 96); vessel = Part().add((p, f), ((1, 1, 1), 0, .05))
def pillar(seed):
    """A hanging pillar, one metre at the neck and one metre long before the scene stretches it: rings of growth, runnels, a tip where the brine still leaves."""
    r = np.random.default_rng(seed); n, m = 84, 44; t = np.linspace(0, 1, n); a = np.arange(m)*2*np.pi/m; soft = lambda v, *by: (lambda w: w/w.std())(gaussian_filter(v, by, mode=('nearest', 'wrap')))
    radius = (1.0*(.72+.10*ramp(0, .25, t))*(1-t)**.85*(1-.25*np.sin(t*7+seed)*t)+.03)[:, None]*(1+.12*soft(r.normal(0, 1, (n, m)), 15, 4)+.02*soft(r.normal(0, 1, (n, m)), 2, 2)+.075*soft(r.normal(0, 1, (n, m)), 17, 1.1)+.03*soft(r.normal(0, 1, (n, m)), 9, .6)); lean = np.stack([np.cumsum(gaussian_filter(r.normal(0, .05, n), 7)), np.cumsum(gaussian_filter(r.normal(0, .05, n), 7))], 1)
    points = np.stack([lean[:, :1]*.9+radius*np.cos(a), np.repeat(-t[:, None], m, 1), lean[:, 1:]*.9+radius*np.sin(a)], -1); return Part().add((points.reshape(-1, 3), grid(points)), ((1, 1, 1), 0, .4))

def spear(seed):
    """Ice that grew round a thread of sinking brine: a crooked tube with knots."""
    r = np.random.default_rng(seed); n, m = 40, 9; t = np.linspace(0, 1, n); way = np.stack([np.cumsum(r.normal(0, .012, n)), -t, np.cumsum(r.normal(0, .012, n))], 1); a = np.arange(m)*2*np.pi/m; radius = (.075*(1-t)**.7+.016)*(1+.35*gaussian_filter(r.normal(0, 1, (m, n)), (1, 1.2), mode='wrap'))
    points = way[:, None]+np.stack([np.cos(a), 0*a, np.sin(a)], 1)[None]*radius.T[..., None]; return Part().add((points.reshape(-1, 3), grid(points)), ((1, 1, 1), 0, .4))

pack('deep-ice', { 'flower':bloom().build('flower', 28, .8, around=6), 'harps':harps(), 'vessel':vessel.build('vessel', 0), **{ f'spear{i}':spear(i).build(f'spear{i}', 0) for i in range(3) }, **{ f'pillar{i}':pillar(i).build(f'pillar{i}', 0) for i in range(3) } }, about={ 'air':air, 'spears':[[round(x, 3), round(float(-down[int((z+HALF)/WIDE*N), int((x+HALF)/WIDE*N)]), 3), round(z, 3), round(t, 3), round(float(light[int((z+HALF)/WIDE*N), int((x+HALF)/WIDE*N)]), 3)] for x, z, t in spears], 'pillars':[[x, round(float(-down[int((z+HALF)/WIDE*N), int((x+HALF)/WIDE*N)]), 3), z, r, long_, round(float(light[int((z+HALF)/WIDE*N), int((x+HALF)/WIDE*N)]), 3)] for x, z, r, long_ in pillars] })
n = 1024
# Plates of new ice, each leaning its own way, with grooves between, and small bubbles.
near, second, which = cells(n, 900, 5, (1., 1.)); lean = np.random.default_rng(6).normal(0, 1, (900, 2)); yy, xx = np.mgrid[0:n, 0:n]/n; facet = .010*(lean[which, 0]*np.sin(2*np.pi*xx*9+lean[which, 1]*6)+lean[which, 1]*np.cos(2*np.pi*yy*9+lean[which, 0]*6)); groove = np.exp(-(second-near)/.08)
near2, _, _ = cells(n, 5000, 15); height = .075*clouds((n, n), 1, 10, 1.8, 17)+.25*facet-.003*groove+.0016*clouds((n, n), 30, 420, .7, 18)-.006*np.exp(-(near2/.25)**2)
save_relief('deep-ice', gaussian_filter(height, .8, mode='wrap'), 6., np.clip(.45+.40*clouds((n, n), 1, 60, 1.6, 19)-.08*groove+.35*np.exp(-(near2/.2)**2)*(clouds((n, n), 2, 12, 1., 20) > .3), 0, 1))

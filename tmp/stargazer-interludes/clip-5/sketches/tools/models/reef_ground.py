"""The ground of the builders' home: a basin of pale sand between walls of basalt columns, an arch, and the edge of the trench.

    tools/models/blend.sh light tools/models/reef_ground.py

Rock is a crowd of columns, each with its own upper end, and under the arch with its own lower end, too. Sand lies between them.
reef_place.py asks the same heights where things can grow."""
import math

import numba as nb
import numpy as np

from scipy.spatial import Voronoi

from reef_kit import Shape, chance, fast, fbm, fbm_at, joined, light, many, noise, sheet, smooth
from reef_plan import ARCH, RISE, ROUTE, gardens, towers

LOW, HIGH, SIZE, DEEPEST = (-62., -20.), (60., 86.), 1.32, -56.
# Rocks that stand free in the basin: x, z, radius, height of the top. The towers stand on them.
STACKS = np.array([(t['x'], t['z'], *t['stack']) for t in towers() if t.get('stack')])
BEDS = np.array(gardens())


@fast
def rise(low, high, x):
    t = min(1., max(0., (x-low)/(high-low))); return t*t*(3-2*t)

@fast
def rim(x):
    """Where the basin ends and the trench begins. The lantern hangs in a corner of the trench: there is ground behind it and at its left."""
    return 6.8-21.*rise(3.8, 7.6, -x)-.0045*x*x*rise(0., 1., x)+2.2*noise(x/9., .5, 0., 11)*rise(3., 14., abs(x))

@fast
def rock_height(x, z):
    """The height of the rock before it breaks into columns."""
    h = -29.+3.4*max(0., fbm(x/13., z/13., 3., 3, 31))
    wall = x-(31.+6.*noise(z/15., 1., 0., 41)+2.*noise(z/5., 2., 0., 42)-7.*rise(48., 62., z))
    h += 9.*rise(-1.5, 1., wall)+8.*rise(5., 7.5, wall)+9.*rise(10., 13., wall)+9.*rise(17., 20., wall)
    left = -x-(43.+6.*noise(z/14., 5., 0., 43)); h += 7.*rise(-2., 1., left)+7.*rise(5., 8., left)+6.*rise(12., 15., left)
    back = z-(74.+5.*noise(x/12., 3., 0., 44)); h += 8.*rise(-2., 1., back)+8.*rise(4., 7., back)
    for i in range(len(STACKS)):
        d = math.hypot(x-STACKS[i, 0], z-STACKS[i, 1])/STACKS[i, 2]
        if d < 2.2: h = max(h, STACKS[i, 3]-(STACKS[i, 3]+28)*rise(.72, 1.7, d+.22*noise(x/2.6, z/2.6, i*3., 45))**.8)
    h += (3.1+1.9*max(0., noise(x/4., z/7., 0., 46)))*rise(-4.5, -1.5, rim(x)-z)     # the edge itself is bare rock
    over = rim(x)-z                                          # past the edge the rock goes down in great steps
    return h-(8.*rise(-.6, .8, over)+9.*rise(1.5, 3., over)+13.*rise(4., 6.5, over)+30.*rise(9., 14., over))

@fast
def sand_height(x, z):
    """The bed of sand, and how it climbs a little where it leans against rock."""
    h = -26.+.05*max(0., z-9)+1.1*fbm(x/19., z/19., 0., 3, 21)+1.6*rise(18., 34., x)+1.4*rise(26., 44., -x)+.05*noise(x/1.7, z/1.1, 0., 5)
    for i in range(len(BEDS)):                                  # the terraces of the gardens
        d = math.hypot(x-BEDS[i, 0], z-BEDS[i, 1]); wide = BEDS[i, 3]
        for k in range(int(BEDS[i, 4])): h += RISE*rise(-.18, .18, BEDS[i, 2]+k*wide-d)
    return h+.7*rise(-3.5, 1., rock_height(x, z)-h)

@fast
def arch(x, z):
    """Between which heights the arch is solid here. The lower one is above the upper one where there is no arch."""
    low, high = 1e3, -1e3
    for i in range(len(ARCH)-1):
        for k in range(12):
            t = k/12.; r = ARCH[i, 3]+t*(ARCH[i+1, 3]-ARCH[i, 3]); dx, dz = x-ARCH[i, 0]-t*(ARCH[i+1, 0]-ARCH[i, 0]), z-ARCH[i, 2]-t*(ARCH[i+1, 2]-ARCH[i, 2]); d = (dx*dx+dz*dz)/(r*r)
            if d < 1: y, h = ARCH[i, 1]+t*(ARCH[i+1, 1]-ARCH[i, 1]), math.sqrt(1-d)*r; low, high = min(low, y-.75*h), max(high, y+1.05*h)
    return low, high

@many
def heights(p):
    """For places (x, z): rock, sand, and the lower and upper side of the arch."""
    out = np.empty((len(p), 4))
    for i in nb.prange(len(p)): out[i, 0] = rock_height(p[i, 0], p[i, 1]); out[i, 1] = sand_height(p[i, 0], p[i, 1]) if p[i, 1] > rim(p[i, 0])-.5 else -999.; out[i, 2], out[i, 3] = arch(p[i, 0], p[i, 1])
    return out

def from_route(p):
    """Metres to the way of the camera. Near it the rock keeps its detail."""
    best = np.full(len(p), 1e9)
    for a, b in zip(ROUTE[:-1], ROUTE[1:]):
        d = b-a; t = np.clip(((p-a)@d)/(d@d), 0, 1); best = np.minimum(best, np.linalg.norm(p-a-t[:, None]*d, axis=1))
    return best

def leaning(p):
    """Columns are not quite upright. They lean together, a little more here than there."""
    out = p.copy(); out[:, 0] += (p[:, 1]+20)*.075*fbm_at(p*(1, .4, 1), 23., 2, 51); out[:, 2] += (p[:, 1]+20)*.075*fbm_at(p*(1, .4, 1), 23., 2, 52)
    return out+.04*np.c_[fbm_at(p, 1.1, 3, 53), .5*fbm_at(p, 1.1, 2, 54), fbm_at(p, 1.1, 3, 55)]


class Columns:
    """Where the columns stand and how far each reaches."""
    def __init__(self, dice):
        nx, nz = (int((HIGH[k]-LOW[k])/SIZE) for k in (0, 1)); i, j = np.meshgrid(np.arange(nx), np.arange(nz), indexing='ij')
        # Rows of sixes, as they crack in even stone, with every one pushed a little from its place.
        at = np.stack([LOW[0]+(i+.5*(j % 2))*SIZE, LOW[1]+j*SIZE*.88], -1).reshape(-1, 2)+dice.normal(size=(nx*nz, 2))*.17*SIZE
        self.at, self.cells = at, Voronoi(at); self.chance = dice.random(len(at)); own = heights(at); clumps = fbm_at(np.c_[at[:, 0], 0*at[:, 0], at[:, 1]], 4.5, 2, 81)
        broken = dice.random(len(at)) < .16; self.top = own[:, 0]+2.3*(self.chance-.6)+1.9*clumps-np.where(broken, 1.2+2.2*dice.random(len(at)), 0); self.sand = own[:, 1]; hung = own[:, 3] > own[:, 2]
        self.bottom = np.full(len(at), -999.); under = own[:, 2]-1.5*dice.random(len(at))**2+.7*clumps; over = own[:, 3]+1.3*(self.chance-.5)+.8*clumps
        self.hanging = hung & (under > np.maximum(self.top, self.sand)+.6); joins = hung & ~self.hanging
        self.top = np.where(joins, np.maximum(self.top, over), self.top); self.under, self.over = under, over
        near = [[] for _ in at]
        for a, b in self.cells.ridge_points: near[a].append(b); near[b].append(a)
        self.near = near
    def outline(self, k):
        region = self.cells.regions[self.cells.point_region[k]]
        if -1 in region or len(region) < 4: return None
        p = self.cells.vertices[region]; middle = p.mean(0)
        if np.linalg.norm(p-middle, axis=1).max() > 1.3*SIZE: return None
        return p[np.argsort(np.arctan2(*(p-middle).T))]
    def spans(self):
        """Every piece of a column that one could see: which column, from where to where, how deep its hidden part goes; None if its lower end is free."""
        for k in range(len(self.at)):
            if self.outline(k) is None: continue
            top, sand = self.top[k], self.sand[k]
            if top > max(sand-.3, DEEPEST):
                low = max(min([self.top[n] for n in self.near[k]]+[top]), sand)-.7
                # Farther down one sees it only through the cracks between those in front of it.
                deep = max(min([self.top[m] for n in self.near[k] for m in self.near[n]]+[top]), sand)-1.5; yield k, max(low, DEEPEST-4), top, max(min(low, deep), DEEPEST-6)
            if self.hanging[k]: yield k, self.under[k], self.over[k], None

def column(outline, low, high, deep, near, dice):
    """One column as rings from its top to its foot: segments that sit on each other with a worn joint between them, and narrow gaps to the neighbours.
    The first ring is drawn in a little, for the worn edge. Returns the rings (rows, corners, 3) and how far the upright edges are worn round."""
    free = deep is None; middle = outline.mean(0); gap = .02+.045*dice.random()**2; p = outline-middle; far = np.linalg.norm(p, axis=1, keepdims=True); p = p*(1-gap/far); wear = .04+.07*dice.random()
    last = (0., 0.); edge = 1-.1/SIZE; rows = [(high-.01, edge, last), (high-.05, 1., last)]; joint = 1.+1.9*dice.random()**2; y = high-joint*(.4+.9*dice.random())
    while y > low+.3 and near < 45:
        now = tuple(dice.normal(size=2)*.022); soft = .012+.03*dice.random(); size = 1-.045*dice.random()**2
        rows += [(y+soft, 1., last), (y, .982, last), (y-soft, size, now)] if near < 28 else [(y+.02, 1., last), (y-.02, size, now)]; last = now; y -= joint*(.75+.5*dice.random())
    rows += [(low+.05, 1., last), (low+.01, edge, last)] if free else [(low, 1., last), (deep, 1., last)]
    lot = dice.random(); a = dice.random()*2*math.pi; tilt = dice.normal(size=2)*.12 if lot < .52 else np.array([math.cos(a), math.sin(a)])*(dice.uniform(.25, .55) if lot < .84 else dice.uniform(.7, 1.25)); net = []
    for y, size, off in rows: q = p*size+off; net.append(np.c_[middle[0]+q[:, 0], np.maximum(y+((q@tilt)-.35*np.abs(q@tilt))*(y > high-.2), min(y, low+.1)), middle[1]+q[:, 1]])
    return np.array(net), wear

BED = (LOW[0]+1, LOW[1]+1, .42)          # where the net of the sand begins, and how wide its meshes are

def bed():
    """The sand as a net of heights. Returns the net (columns, rows, 3) and where it can be seen."""
    x, z = np.arange(BED[0], HIGH[0]-1, BED[2]), np.arange(BED[1], HIGH[1]-1, BED[2]); gx, gz = np.meshgrid(x, z, indexing='ij'); own = heights(np.c_[gx.ravel(), gz.ravel()]); rock, sand = own[:, 0], own[:, 1]
    return np.stack([gx, np.where(sand > -900, sand, -40.).reshape(gx.shape), gz], -1), ((sand > rock-2.6) & (sand > -900)).reshape(gx.shape)

def tidy(shape):
    used = np.unique(shape.t); place = np.zeros(len(shape.p), int); place[used] = np.arange(len(used)); return Shape(shape.p[used], place[shape.t])


def build(rays=64):
    """The rock and the sand as shapes with light, for whoever wants to stand on them, and as rings and net, as they are stored."""
    dice = np.random.default_rng(12); crowd = Columns(dice); rings = []
    for k, low, high, deep in crowd.spans():
        at = np.array([[crowd.at[k, 0], high, crowd.at[k, 1]], [crowd.at[k, 0], low, crowd.at[k, 1]]]); near = from_route(at).min(); net, wear = column(crowd.outline(k), low, high, deep, near, dice); rings.append((net, wear, deep is None, near))
    flat = leaning(np.concatenate([net.reshape(-1, 3) for net, *_ in rings])); at = 0
    for i, (net, *rest) in enumerate(rings): many = net.shape[0]*net.shape[1]; rings[i] = (flat[at:at+many].reshape(net.shape), *rest); at += many
    middle = lambda ring: np.broadcast_to(ring.mean(0), (1, *ring.shape)); parts = [sheet(np.concatenate([middle(net[0]), net]+([middle(net[-1])] if free else [])), round_v=True) for net, _, free, _ in rings]
    rock = joined(parts); net, seen = bed(); sand = sheet(net[::-1]); keep = seen[::-1].ravel(); sand.t = sand.t[keep[sand.t].all(1)]; print(len(rings), 'columns', len(rock.t), 'triangles, sand', len(sand.t), flush=True)
    for shape, other, own in ((rock, sand, 0.), (sand, rock, 1.)):
        got = light(shape, [other], rays=rays, reach=14., lift=.03); shape.painted('light', np.c_[got[:, 0], got[:, 1].clip(0, 1), np.full(len(shape.p), own), np.ones(len(shape.p))])
    return rock, sand, rings, (net, seen)


def write(rock, sand, rings, bed_):
    """js/reef-ground.mjs builds the columns from their rings, with as many points as the computer can bear."""
    file, low, size = Store(), np.array([-70., -70., -30.]), 160.; whole = lambda p: np.round((p-low)/size*65535).astype(np.uint16); shade = np.round(rock.paint['light'][:, :2]*255).astype(np.uint8); at = 0; heads, places, lights = [], [], []
    for net, wear, free, near in rings:
        rows, corners = net.shape[:2]; heads.append((corners, rows, int(free), round(wear*1000), min(255, round(near)))); q = whole(net).astype(np.int32); d = q.copy(); d[1:] -= q[:-1]; d[0, 1:] -= q[0, :-1]; places.append(d.reshape(-1, 3))
        # The middle of the top comes first, that of a free lower end last. In a shape made by sheet() they are whole rings.
        lights.append(np.concatenate([shade[at:at+1], shade[at+corners:at+corners+rows*corners]])); at += corners*(rows+1+int(free))
    places = np.concatenate(places); file.add('heads', np.array(heads, np.uint8))
    for k, axis in enumerate('xyz'): file.add(axis, places[:, k].astype(np.uint16))
    file.add('light', np.concatenate(lights), True)
    net, seen = bed_; many = net.shape[:2]; y = np.where(seen, whole(net)[..., 1], 0).astype(np.uint16); file.add('sand', y, True); file.add('sand light', np.round(sand.paint['light'][:, :2].reshape(*many, 2)[::-1]*255).astype(np.uint8), True)
    file.write('reef-ground', { 'low':low.tolist(), 'size':size, 'bed':{ 'x':BED[0], 'z':BED[1], 'step':BED[2], 'many':many } })


if __name__ == '__main__':
    from reef_store import Store
    write(*build())

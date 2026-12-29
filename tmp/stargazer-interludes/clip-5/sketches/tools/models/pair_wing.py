"""What the light meets on its way through a wing, and how its skin stands out over it.

    nice uv run --offline --no-project --python 3.13 --with numpy --with scipy --with pillow --with numba python pair_wing.py [width, 4096] [folder, assets/textures]

4096 makes the maps of the live version in less than a minute; 8192 makes pair-wing-master and pair-wing-form-master, which js/pair-skin.mjs asks for when the recorder draws (film.ultra).

The pictures lie over (u, v): u from U0 at the body to 1 at the tip, v from the rear edge (0, below) to the front edge (1, above).
Everything grows along the same stream lines w: they leave the body side by side; two thirds of them meet at the tip, the others end one after the other at the rear edge.

pair-wing       red: flesh, square root of its thickness, 0 to THICK millimetres on an animal with half a wing span of 1.25 m; green: blood (arteries beside the rays, branches between them, the finest net);
                blue: cartilage, rays that part twice, in links; alpha: 1 without pigment
pair-wing-form  how the skin leans: red along x (outwards), green along z (to the rear), slopes of -LEANS to LEANS; blue: hollows"""
import sys
import time
from pathlib import Path

import numpy as np
from numba import njit, prange
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import Voronoi, cKDTree

HERE = Path(__file__).resolve().parent
import builder_form as form

WIDTH = int(sys.argv[1]) if len(sys.argv) > 1 and __name__ == '__main__' else 4096
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 and __name__ == '__main__' else HERE.parents[1]/'assets/textures'
U0, MARGIN, THICK, LEANS = .06, .015, 42., .9
MM = 1/1250.                                  # one millimetre on a grown one, in half wing spans
rng = np.random.default_rng(7)
step = lambda a, b, t: (lambda t: t*t*(3 - 2*t))(np.clip((t - a)/(b - a), 0, 1))
f32 = lambda a: np.asarray(a, np.float32)

# ---- where things are ------------------------------------------------------------------------------------------------
_u = np.linspace(0, 1, 4097)
LEAD, TRAIL = (f32([f(min(u, .9995)) for u in _u]) for f in (form.lead, form.trail))
lead, trail = lambda u: np.interp(u, _u, LEAD), lambda u: np.interp(u, _u, TRAIL)
chord = lambda u: np.maximum(trail(u) - lead(u), 1e-6)
drift = lambda u: 1 + .62*np.clip((np.asarray(u) - .10)/.90, 0, 1)**1.6          # towards the tip a stream line drifts to the rear edge
v_of = lambda u, w: 1 - (1 - np.asarray(w))*drift(u)
w_of = lambda u, v: 1 - (1 - np.asarray(v))/drift(u)
z_of = lambda u, v: trail(u) - v*chord(u)
def place_of(u, v): return (np.asarray(u) - U0)/(1 - U0), (np.asarray(v) + MARGIN)/(1 + 2*MARGIN)      # on the picture, from its lower left corner

class Sheet:
    """The points of the picture."""
    def __init__(s, width):
        s.wide, s.high = width, width//2; s.columns = (np.arange(s.wide) + .5)/s.wide*(1 - U0) + U0; s.rows = 1 + MARGIN - (np.arange(s.high) + .5)/s.high*(1 + 2*MARGIN)
        s.x, s.v = np.meshgrid(f32(s.columns), f32(s.rows)); s.w = f32(w_of(s.x, s.v)); s.chord = f32(chord(s.columns)); s.z = f32(trail(s.columns)) - s.v*s.chord
        slope = lambda f: np.gradient(f(s.columns), s.columns); s.front = (1 - s.v)*s.chord/f32(np.sqrt(1 + slope(lead)**2)); s.rear = s.v*s.chord/f32(np.sqrt(1 + slope(trail)**2)); s.rim = np.minimum(s.front, s.rear)

# ---- noises ----------------------------------------------------------------------------------------------------------
@njit(fastmath=True, cache=True)
def _lot(i, j, k):
    h = (i*374761393 + j*668265263 + k*1274126177) & 0xffffffff; h = ((h ^ (h >> 13))*1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffffff)/16777216.

@njit(parallel=True, fastmath=True, cache=True)
def _clouds(a, b, kind):
    c = np.empty(len(a), np.float32)
    for n in prange(len(a)):
        i, j = int(np.floor(a[n])), int(np.floor(b[n])); u, v = a[n] - i, b[n] - j; s = 0.
        fu, fv = u*u*u*(u*(6*u - 15) + 10), v*v*v*(v*(6*v - 15) + 10)
        for di in (0, 1):
            for dj in (0, 1):
                t = 6.2831853*_lot(i + di, j + dj, kind); s += (np.cos(t)*(u - di) + np.sin(t)*(v - dj))*(fu if di else 1 - fu)*(fv if dj else 1 - fv)
        c[n] = 1.5*s
    return c
def clouds(x, y, kind):
    """Soft noise, -1 to 1, one period in one unit."""
    x, y = np.broadcast_arrays(f32(x), f32(y)); return _clouds(x.ravel(), y.ravel(), kind).reshape(x.shape)
def heap(x, y, kind, layers=4): return sum(clouds(x*2.03**i, y*2.03**i, kind + i)*.55**i for i in range(layers))
ridge = lambda q: 1 - np.abs(q)

# ---- drawing lines in the wing itself, not in the picture ------------------------------------------------------------
@njit(fastmath=True, cache=True)
def _strokes(out, segments, columns, chord, trail, margin, soft):
    """Each segment: x0 z0 x1 z1, radius at both ends, way along the line at both ends, strength, length of a link (0: no links), hollow.
    What is written is the way of the light through a round string, 0 to 1 of its full diameter."""
    high, wide = out.shape; du = columns[1] - columns[0]
    for n in range(len(segments)):
        x0, z0, x1, z1, r0, r1, s0, s1, strong, link, hollow = segments[n]
        r = max(r0, r1)*1.35 + soft; dx, dz = x1 - x0, z1 - z0; l2 = dx*dx + dz*dz + 1e-18
        a = max(int((min(x0, x1) - r - columns[0])/du), 0); b = min(int((max(x0, x1) + r - columns[0])/du) + 1, wide - 1)
        for i in range(a, b + 1):
            c = chord[i]
            if c < 1e-5: continue
            top = (trail[i] - (min(z0, z1) - r))/c; low = (trail[i] - (max(z0, z1) + r))/c
            j0 = max(int((1 + margin - top)/(1 + 2*margin)*high - .5), 0); j1 = min(int((1 + margin - low)/(1 + 2*margin)*high - .5) + 1, high - 1)
            for j in range(j0, j1 + 1):
                v = 1 + margin - (j + .5)/high*(1 + 2*margin); z = trail[i] - v*c; px, pz = columns[i] - x0, z - z0
                t = (px*dx + pz*dz)/l2; t = min(max(t, 0.), 1.); d = np.sqrt((px - t*dx)**2 + (pz - t*dz)**2); rr = r0 + (r1 - r0)*t; k = 1.
                if link > 0:
                    # A link swells towards both ends; between two of them lies a thin gap of softer stuff.
                    s = (s0 + (s1 - s0)*t)/link; f = abs(s - np.floor(s) - .5)*2; gap = (1. - f)*.5*link; rr *= .80 + .40*f**8; k = 1. - .90*max(0., 1. - gap/(.16*rr + .00035))
                if d >= rr + soft: continue
                q = d/(rr + soft); full = np.sqrt(max(1. - q*q, 0.))          # soft edges, because nothing in flesh ends sharply
                if hollow > 0: inner = np.sqrt(max(1. - (q/.66)**2, 0.))*.66; full = min(1., (full - hollow*inner)*1.25)
                value = strong*k*full*rr/(rr + soft)
                if value > out[j, i]: out[j, i] = value

def strokes(sheet, segments, soft=.00022):
    out = np.zeros((sheet.high, sheet.wide), np.float32)
    if len(segments): _strokes(out, np.asarray(segments, np.float64), sheet.columns, sheet.chord.astype(np.float64), trail(sheet.columns).astype(np.float64), MARGIN, soft)
    return out

def along(points, radius, strong=1., link=0., hollow=0.):
    """The segments of one line through points (x, z). RADIUS: one for each point."""
    p = np.asarray(points); way = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; r = np.broadcast_to(radius, len(p)); n = len(p) - 1
    return np.column_stack([p[:-1], p[1:], r[:-1], r[1:], way[:-1], way[1:], np.full(n, strong), np.full(n, link), np.full(n, hollow)])

# ---- the rays --------------------------------------------------------------------------------------------------------
MAIN = np.array([.045, .125, .205, .290, .375, .465, .555, .645, .735, .825, .905])
room = lambda u: chord(u)*.086*drift(u)                    # way from one of them to the next
def rays():
    """Eleven rays; each parts in two and these once more. One after the other: points in (u, w), radius at each, length of a link, order."""
    lot = np.random.default_rng(23); lines = []
    def line(a, w, order, end):
        full = [4.3, 2.7, 1.7][order]*MM; r = np.minimum(full*(1 - .35*(a - .1)), room(a)*[.115, .080, .060][order]); fade = np.clip((end - a)/.03, .12, 1) if end < .97 else 1.; lines.append((np.column_stack([a, w]), r*fade, [.034, .024, .0165][order]*lot.uniform(.9, 1.15), order))
    for i, w0 in enumerate(MAIN):
        bend = lambda u, k=i: .0045*np.sin(6.1*u + 1.9*k) + .0022*np.sin(15*u + 2.7*k)
        first = lot.uniform(.27, .38) + .06*(w0 > .6); second = first + lot.uniform(.20, .29); gap = .5*np.gradient(MAIN)[i]
        a = np.linspace(.10, first, 120); line(a, w0 + bend(a), 0, 1.)
        for side in (-1, 1):
            away = lambda u, s=side: s*gap*.47*step(first - .02, first + .26, u); cut = second + lot.uniform(-.03, .03)
            b = np.linspace(first, cut, 160); line(b, w0 + bend(b) + away(b), 1, 1.)
            for sub in (-1, 1):
                more = lambda u, s=sub: s*gap*.235*step(cut - .02, cut + .22, u); end = min(.985, cut + lot.uniform(.30, .60)); c = np.linspace(cut, end, 200); line(c, w0 + bend(c) + away(c) + more(c), 2, end)
    return lines
def placed(line, radius):
    """From (u, w) to the wing. What lies beyond the rear edge is cut off."""
    u, w = line.T; v = v_of(u, w); keep = v*chord(u) > 2*MM; return np.column_stack([u, z_of(u, v)])[keep], radius[keep]

# ---- the vessels -----------------------------------------------------------------------------------------------------
def within(p, edge=.004):
    u = p[:, 0]; c = chord(u); v = (trail(u) - p[:, 1])/c; return (u > .10) & (u < .985) & (v*c > edge) & ((1 - v)*c > edge*1.8)
def scattered(gap):
    """Places all over the wing, none closer to another than about GAP."""
    side = gap*.80; x, z = np.meshgrid(np.arange(.10, .99, side), np.arange(-.72, .88, side)); p = np.column_stack([x.ravel(), z.ravel()]) + rng.uniform(-.46, .46, (x.size, 2))*side; return p[within(p)]
def flow(p):
    """The way of the stream lines at places on the wing."""
    u = p[:, 0]; v = (trail(u) - p[:, 1])/chord(u); w = w_of(u, v); e = .004; b = np.minimum(u + e, 1); d = np.column_stack([np.full(len(p), e), z_of(b, v_of(b, w)) - p[:, 1]]); return d/np.linalg.norm(d, axis=1, keepdims=True)

class Tree:
    """Vessels as a tree of small steps. They grow towards the places that have none yet, as the veins of a leaf do."""
    def __init__(self): self.at, self.parent, self.main = np.zeros((0, 2)), np.zeros(0, int), 0
    def line(self, points):
        n = len(self.at); self.at = np.concatenate([self.at, points]); self.parent = np.r_[self.parent, -1, np.arange(n, n + len(points) - 1)]; self.main = len(self.at)
    def grow(self, wants, pace, sees, near, times=320, pull=.35, shake=.25):
        free = np.ones(len(wants), bool); free[cKDTree(self.at).query(wants, distance_upper_bound=near)[0] < near] = False
        for _ in range(times):
            left = np.flatnonzero(free)
            if not len(left): break
            d, to = cKDTree(self.at).query(wants[left], distance_upper_bound=sees); ok = np.isfinite(d)
            if not ok.any(): break
            left, to, d = left[ok], to[ok], d[ok]; way = (wants[left] - self.at[to])/d[:, None]; nodes, back = np.unique(to, return_inverse=True); sum_ = np.zeros((len(nodes), 2)); np.add.at(sum_, back, way)
            sum_ /= np.linalg.norm(sum_, axis=1, keepdims=True) + 1e-9; sum_ += pull*flow(self.at[nodes]) + rng.normal(0, shake, sum_.shape); sum_ /= np.linalg.norm(sum_, axis=1, keepdims=True) + 1e-9
            new = self.at[nodes] + pace*sum_; good = within(new, .002); new, nodes = new[good], nodes[good]
            if not len(new): break
            self.at = np.concatenate([self.at, new]); self.parent = np.r_[self.parent, nodes]; free &= ~(cKDTree(new).query(wants, distance_upper_bound=near)[0] < near)
            if len(self.at) > 600000: break
        return self
    def carried(self):
        """How many ends each step feeds."""
        ends = np.ones(len(self.at)); child = np.zeros(len(self.at), bool); child[self.parent[self.parent >= 0]] = True; ends[child] = 0
        for i in range(len(self.at) - 1, -1, -1):
            if self.parent[i] >= 0: ends[self.parent[i]] += ends[i]
        return ends, ~child
    def segments(self, thin, most, power):
        ends, tips = self.carried(); has = np.flatnonzero((self.parent >= 0) & (np.arange(len(self.at)) >= self.main)); up = self.parent[has]; r = np.minimum(thin*np.maximum(ends, 1)**power, np.minimum(most, room(self.at[:, 0])*.05)); n = len(has); zero = np.zeros(n)
        return np.column_stack([self.at[up], self.at[has], np.minimum(np.where(up >= self.main, r[up], r[has]), r[has]*1.2), r[has], zero, zero, np.clip(.38 + r[has]/(2.2*MM), 0, 1), zero, zero]), self.at[tips]

def vessels(sheet, lines):
    tree, mains, lot = Tree(), [], np.random.default_rng(5)
    for points, radius, _, order in lines:
        if order > 1: continue
        p, r = placed(points, radius)
        if len(p) < 6: continue
        x = np.arange(p[0, 0], p[-1, 0], .0028); z, r = np.interp(x, p[:, 0], p[:, 1]), np.interp(x, p[:, 0], r); s = np.cumsum(np.hypot(np.gradient(x), np.gradient(z))); k = lot.uniform(0, 6, 4)
        for side in ((-1, 1) if order == 0 else (lot.choice([-1, 1]),)):
            # An artery on one side of a ray and a vein on the other, never quite straight.
            wide = np.minimum([2.6, 1.7][order]*(1.15 if side < 0 else .85)*MM*(1.1 - .6*x), room(x)*.045); away = side*(r*1.25 + wide*1.5) + np.minimum(1.6*MM, wide)*(np.sin(s*70 + k[0]) + .6*np.sin(s*163 + k[1])); keep = within(np.column_stack([x, z + away]), .003)
            if keep.sum() > 5: line = np.column_stack([x, z + away])[keep]; tree.line(line); mains.append((line, wide[keep], side))
    began = len(tree.at); tree.grow(scattered(.0165), .0024, .060, .0070, pull=.60, shake=.28); print('   branches', len(tree.at) - began, flush=True)
    began = len(tree.at); tree.grow(scattered(.0066), .0013, .021, .0031, pull=.20, shake=.36); print('   twigs', len(tree.at) - began, flush=True)
    drawn, tips = tree.segments(.30*MM, 1.9*MM, .44); out = strokes(sheet, drawn, .15*MM)
    for line, wide, side in mains: out = np.maximum(out, strokes(sheet, along(line, wide, .95 if side < 0 else .82), .45*MM))
    # One runs along the rear edge and gathers what comes back from the net.
    x = np.arange(.16, .97, .002); inner = np.minimum(5.2*MM, chord(x)*.10)*(1 + .25*np.sin(x*61) + .15*np.sin(x*143)); out = np.maximum(out, strokes(sheet, along(np.column_stack([x, trail(x) - inner]), np.minimum(1.0*MM, chord(x)*.02), .70), .35*MM))
    return out

def net(sheet, gap, thin):
    """The finest vessels close into a net, long along the stream lines."""
    p = scattered(gap); squeeze = np.array([.72, 1]); cells = Voronoi(p*squeeze); at = cells.vertices/squeeze; e = np.array([r for r in cells.ridge_vertices if r[0] >= 0 and r[1] >= 0]); a, b = at[e[:, 0]], at[e[:, 1]]
    ok = within(a, .001) & within(b, .001) & (np.hypot(*(a - b).T) < gap*3); a, b = a[ok], b[ok]; mid = (a + b)/2; there = np.clip(.60 + .75*heap(mid[:, 0]*17, mid[:, 1]*17, 640, 3), .15, 1)*rng.uniform(.6, 1, len(mid)); n = len(a); zero = np.zeros(n)
    # A ridge is no ruler line: bend it once in its middle.
    side = np.column_stack([-(b - a)[:, 1], (b - a)[:, 0]]); mid = mid + side*rng.normal(0, .10, (n, 1)); r = np.minimum(rng.uniform(.7, 1.3, n)*thin, room(mid[:, 0])*.03); seg = lambda p, q: np.column_stack([p, q, r, r, zero, zero, there, zero, zero])
    return strokes(sheet, np.concatenate([seg(a, mid), seg(mid, b)]), .13*MM)

# ---- flesh and skin --------------------------------------------------------------------------------------------------
class Tissue:
    """Everything soft. Kept apart from the drawing, so that the sculptor of the body (body.py) can ask for the plain form alone."""
    def __init__(s, sheet):
        s.sheet = sheet; x, w, v, z = sheet.x, sheet.w, sheet.v, sheet.z
        # Muscle comes off the body in bundles that lie between the rays, each with its own length, and runs out in threads.
        edges = np.concatenate([[0], (MAIN[1:] + MAIN[:-1])/2, [1]]); reach = np.array([.27, .33, .38, .40, .43, .42, .47, .45, .52, .50, .57]); own = np.array([.7, 1.1, .85, 1.0, 1.15, .8, 1.05, .9, 1.1, .85, 1.])
        middles = (edges[1:] + edges[:-1])/2; s.reach = f32(np.interp(w, middles, reach)); s.strong = f32(np.interp(w, middles, own)); pane = np.clip(np.searchsorted(MAIN, w), 0, 11); s.pane = f32(np.array([.1, -.35, .25, -.1, .4, -.3, .15, -.2, .35, -.25, .2, 0]))[pane]
    def broad(s):
        """Thickness in millimetres without anything fine: membrane, muscle, the bar of the front edge."""
        q = s.sheet; x, w = q.x, q.w; bundle = np.cos(2*np.pi*(np.interp(w, MAIN, np.arange(11)) + .5)); muscle = np.clip(1 - (x - .09)/np.maximum(s.reach + .02*bundle - .09, .02), 0, 1)
        wide = 38*MM*(1 - .82*x) + 2.5*MM; bar = np.sqrt(np.clip(1 - ((q.front - wide*.85)/wide)**2, 0, 1))*(24*np.maximum(1 - x, 0)**.85 + 5.5); s.muscle = muscle
        return np.maximum(3.0 + 3.2*(1 - step(.15, .95, x)) + 52*muscle**1.7*(s.strong + .16*bundle), bar + 1.5)
    def hem(s): return .30 + .70*np.sqrt(np.clip(s.sheet.rim/(9*MM), 0, 1))
    def flesh(s, cartilage, blood):
        """Thickness in millimetres with everything in it."""
        q = s.sheet; x, z, w, v = q.x, q.z, q.w, q.v; soft = heap(x*5 + 3, z*5, 600, 4); t = s.broad(); fibre = heap(w*88, x*3.6, 610, 4); coarse = clouds(w*25 + .4, x*2.2, 615); there = step(.0, .22, s.muscle)
        t = t*(1 + there*(.30*fibre + .20*coarse)); t = t + (1 - there)*(.9*soft + 1.15*s.pane*step(.2, .4, x)*(1 - .6*step(.7, .95, x)))
        # Threads of muscle go on into the membrane, finer and finer.
        t = t + 5.5*np.clip(clouds(w*140, x*5.0, 617) - .15, 0, 1)*step(1.45, .75, x/np.maximum(s.reach, .1))*step(.6, 1.0, x/np.maximum(s.reach, .1) + .25)
        fold, stitch = s.folds(); t = t*(1 + .30*fold) + .85*stitch
        # The skin draws a little thicker over what runs in it, and closes round the edge.
        k = q.wide/4096; t = t + 2.4*nd.gaussian_filter(cartilage, 5*k) + .9*nd.gaussian_filter(blood, 3*k); return np.clip(t*s.hem(), .25, THICK)
    def folds(s):
        """Fine pleats across the rays, where the wing gives with every stroke, -1 to 1, and the threads of elastic stuff that cross from ray to ray, 0 to 1."""
        if hasattr(s, 'fold'): return s.fold, s.stitch
        q = s.sheet; x, z, w = q.x, q.z, q.w; soft = clouds(x*5 + 3, z*5, 600); lean = x + .030*heap(x*6, z*6, 630, 3)
        pleat = 1.1*ridge(clouds(lean*58, w*8, 631))**3 + .75*ridge(clouds(lean*131, w*19, 632))**4 - .62; fold = pleat*step(.17, .32, x)*(1 - .55*step(.75, 1, x))
        fold += .9*(ridge(clouds(lean*27, z*2.8, 633))**2 - .45)*step(.37, .20, x)                                          # loose skin where the wing leaves the body
        fold += 1.0*ridge(clouds(x*50 + 2*soft, q.rear*18, 634))**3*np.exp(-q.rear/.030)*step(.12, .25, x)                    # small gathers along the rear edge
        thread = np.abs(np.sin(np.pi*(lean*205 + 1.7*np.sin(np.pi*2*w*5.5) + 1.3*clouds(x*23, w*31, 640)))); s.stitch = (1 - step(.0, .36, thread))*np.clip(.35 + 1.1*clouds(x*12, w*14, 641), 0, 1)*step(.22, .36, x)*(1 - step(.86, .97, x)); s.fold = fold
        return fold, s.stitch
    def height(s, cartilage, blood):
        """How far the skin stands out in millimetres. The rays lie close under it."""
        k = s.sheet.wide/4096; fold, stitch = s.folds(); x = s.sheet.x; round_ = nd.gaussian_filter(np.minimum(cartilage*1.6, 1), 2.2*k)
        h = 1.25*round_*step(.10, .24, x)*(1 - .5*step(.7, 1, x)) - .35*nd.gaussian_filter(round_, 9*k) + .30*nd.gaussian_filter(np.minimum(blood*1.3, 1), 1.6*k) + .55*fold + .16*stitch + .55*heap(s.sheet.w*88, x*3.6, 610, 3)*step(.0, .3, s.muscle)
        return h*np.clip(s.sheet.rim/(6*MM), 0, 1)

def pigment(sheet):
    """Cells of colour: very many small ones, some that have opened, in drifts that thin out towards the tip; and a soft marbling."""
    x, z = sheet.x, sheet.z; crowd = lambda a, b, v: np.clip(.34 + .40*step(.60, .18, a) + .30*step(.76, .98, v) + .80*heap(a*4.4 + 20, b*4.4, 650, 3), 0, 1); out = np.zeros_like(x)
    for gap, small, large, share in ((.0105, .45, 1.7, .5), (.0052, .28, .80, .6), (.0030, .20, .42, .5)):
        p = scattered(gap); who = rng.random(len(p)); v = (trail(p[:, 0]) - p[:, 1])/chord(p[:, 0]); p = p[who < crowd(p[:, 0], p[:, 1], v)*share]; n = len(p); r = np.minimum((small + (large - small)*rng.random(n)**3)*MM, room(p[:, 0])*.05); e = rng.normal(0, .35, (n, 2))*r[:, None]; zero = np.zeros(n)
        out = np.maximum(out, strokes(sheet, np.column_stack([p - e, p + e, r, r*rng.uniform(.7, 1, n), zero, zero, rng.uniform(.35, 1, n), zero, zero]), .22*MM))
    shade = np.clip(.5 + .55*heap(x*7.5, z*7.5, 660, 5) + .22*heap(x*31, z*31, 665, 3), 0, 1)*crowd(x, z, sheet.v); return np.clip(.80*out + .36*shade, 0, 1)

def paint():
    began = time.time(); say = lambda what: print(f'{time.time() - began:5.1f} s', what, flush=True); sheet = Sheet(WIDTH); lines = rays(); cartilage = np.zeros_like(sheet.x)
    for points, radius, link, order in lines:
        p, r = placed(points, radius)
        if len(p) > 3: cartilage = np.maximum(cartilage, strokes(sheet, along(p, r, [1., .80, .60][order], link, .50), .35*MM))
    cartilage *= step(.09, .20, sheet.x); say('rays'); blood = vessels(sheet, lines); say('vessels')
    blood = np.maximum(blood, np.maximum(.46*net(sheet, .0064, .27*MM), .30*net(sheet, .0034, .19*MM))*step(.14, .30, sheet.x)); say('net')
    tissue = Tissue(sheet); thick = tissue.flesh(cartilage, blood); high = tissue.height(cartilage, blood); say('flesh'); dark = pigment(sheet); say('pigment'); OUT.mkdir(parents=True, exist_ok=True)
    flat = lambda a: np.round(np.clip(a, 0, 1)*255).astype(np.uint8); more = '-master' if WIDTH > 4096 else ''
    inside = np.dstack([flat(np.sqrt(thick/THICK)), flat(blood), flat(cartilage), flat(1 - dark)]); Image.fromarray(inside, 'RGBA').save(OUT/f'pair-wing{more}.webp', method=6, quality=88, alpha_quality=88, exact=True, use_sharp_yuv=True)
    # Slopes in the wing itself. Along u the picture follows lines of equal v, which run aslant: that part is taken off again.
    du = (1 - U0)/sheet.wide/MM; dv = (1 + 2*MARGIN)/sheet.high*np.maximum(sheet.chord, .004)/MM; to_rear = np.gradient(high, axis=0)/dv; out = np.gradient(high, axis=1)/du - to_rear*np.gradient(sheet.z, axis=1)/(du*MM)
    Image.fromarray(np.dstack([flat(out/LEANS*.5 + .5), flat(to_rear/LEANS*.5 + .5), flat(.5 - high/2.4)]), 'RGB').save(OUT/f'pair-wing-form{more}.webp', method=6, quality=86, use_sharp_yuv=True); say('written ' + ', '.join(f'{p.name} {p.stat().st_size/1e6:.2f} MB' for p in sorted(OUT.glob('pair-wing*'))))

if __name__ == '__main__': paint()

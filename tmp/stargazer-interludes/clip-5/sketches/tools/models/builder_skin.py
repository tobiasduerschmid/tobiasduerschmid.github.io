"""Paints the skin of a builder: three pictures on the square of builder_charts.py and a small one that repeats.

    blend.sh light builder_skin.py relief|flesh|pigment|fine [size, 4096]

Each takes less than a minute. flesh needs the hollows of relief, so relief comes first.

builder-relief   red and green: which way the skin faces, beside the triangles of the model; blue: hollows, folds and the pits that see
builder-flesh    red: light that comes through from behind; green: blood vessels and cartilage inside; blue: open to the water, or in shade
builder-pigment  three layers of pigment that every animal mixes in its own way
builder-fine     skin seen with a magnifying glass: red and green as above, blue: single cells of pigment"""
import json
import sys
from pathlib import Path

import numpy as np
from numba import njit, prange
from PIL import Image, ImageDraw
from scipy import ndimage as nd

import builder_charts as charts
import builder_form as form

ASSETS = Path(__file__).resolve().parents[2]/'assets'
WHAT, SIZE = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 4096
rng = np.random.default_rng(12); vessel_lot = np.random.default_rng(31)
f32 = lambda v: np.asarray(v, np.float32)
step = lambda a, b, t: (lambda t: t*t*(3 - 2*t))(np.clip((t - a)/(b - a), 0, 1))
gauss = lambda t: np.exp(-t*t)

# ---- noises ------------------------------------------------------------------------------------------------------------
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

@njit(parallel=True, fastmath=True, cache=True)
def _cells(a, b, kind, loose):
    out = np.empty((3, len(a)), np.float32)
    for n in prange(len(a)):
        i, j = int(np.floor(a[n])), int(np.floor(b[n])); one = two = 9.; who = 0.
        for di in range(-1, 2):
            for dj in range(-1, 2):
                sx = i + di + .5 + loose*(_lot(i + di, j + dj, kind) - .5); sy = j + dj + .5 + loose*(_lot(i + di, j + dj, kind + 71) - .5); d = np.sqrt((sx - a[n])**2 + (sy - b[n])**2)
                if d < one: two = one; one = d; who = _lot(i + di, j + dj, kind + 143)
                elif d < two: two = d
        out[0, n] = one; out[1, n] = two - one; out[2, n] = who
    return out
def cells(x, y, kind, loose=.85):
    """Distance to the nearest seed, to the border between seeds, and a number for each seed."""
    x, y = np.broadcast_arrays(f32(x), f32(y)); return _cells(x.ravel(), y.ravel(), kind, loose).reshape((3,) + x.shape)

# ---- from the model to the square ----------------------------------------------------------------------------------------
def right_half():
    about = json.loads((ASSETS/'models/builder.json').read_text()); data = (ASSETS/'models/builder.bin').read_bytes(); near = about['meshes'][0]
    kinds = dict(float32=np.float32, uint16=np.uint16, uint32=np.uint32, int8=np.int8, uint8=np.uint8)
    read = lambda a, many: np.frombuffer(data, kinds[a['type']], a['count']*many, a['offset']).reshape(-1, many)
    part = near['attributes']; p, n, uv = read(part['position'], 3).astype(float), read(part['normal'], 4)[:, :3]/127., read(part['uv'], 2)/65535.
    f = read(near['index'], 1).reshape(-1, 3); return p, n, uv, f[(p[f][:, :, 0] >= 0).all(1)]

@njit(cache=True)
def _drawn(size, uv, faces, values):
    out = np.zeros((size, size, values.shape[1]), np.float32); inside = np.zeros((size, size), np.uint8)
    for f in faces:
        x = uv[f, 0]*size - .5; y = (1 - uv[f, 1])*size - .5; area = (x[1] - x[0])*(y[2] - y[0]) - (x[2] - x[0])*(y[1] - y[0])
        if abs(area) < 1e-9: continue
        for j in range(max(int(np.ceil(y.min() - .6)), 0), min(int(y.max() + .6), size - 1) + 1):
            for i in range(max(int(np.ceil(x.min() - .6)), 0), min(int(x.max() + .6), size - 1) + 1):
                a = ((x[1] - i)*(y[2] - j) - (x[2] - i)*(y[1] - j))/area; b = ((x[2] - i)*(y[0] - j) - (x[0] - i)*(y[2] - j))/area; c = 1 - a - b
                if min(a, b, c) > -.02: inside[j, i] = 1; out[j, i] = a*values[f[0]] + b*values[f[1]] + c*values[f[2]]
    return out, inside

def spread(picture, inside):
    """Carries the colours at the border of each sheet outwards, so that nothing foreign bleeds in from afar."""
    at = nd.distance_transform_edt(inside == 0, return_distances=False, return_indices=True); return picture[at[0], at[1]]

rows = lambda table, z: f32(np.interp(z, np.linspace(form.Z0, form.Z1, form.ROWS), table))

@njit(parallel=True, fastmath=True, cache=True)
def _wing_places(a, b):
    out = np.empty((3, len(a)), np.float32)
    for n in prange(len(a)):
        u = min(max(a[n], 0.), .9995); v = form.chord(u, b[n]); slant = (form.lead(min(u + .01, 1.)) - form.lead(max(u - .01, 0.)))/.02
        out[0, n] = v; out[1, n] = form.ray_of(u, min(max(v, 0.), 1.)); out[2, n] = (b[n] - form.lead(u))/np.sqrt(1 + slant*slant)
    return out

class Skin:
    """Everything that one can ask about the points of the square. Only those that carry skin are kept, in one long row, unless WHOLE."""
    def __init__(self, size, whole=False):
        self.size, self.unit = size, size/charts.SIDE; p, n, uv, f = right_half(); drawn, self.inside = _drawn(size, uv, f, np.concatenate([p, n], 1)); keep = self.inside > 0; pick = (lambda a: a) if whole else lambda a: a[keep]; drawn = pick(drawn)
        self.at, self.facing = drawn[..., :3], drawn[..., 3:]/(np.linalg.norm(drawn[..., 3:], axis=-1, keepdims=True) + 1e-9); self.x, self.y, self.z = x, y, z = np.moveaxis(self.at, -1, 0)
        self.sheet_x, self.sheet_y = (pick(f32(q)) for q in np.meshgrid((np.arange(size) + .5)/self.unit, (np.arange(size) + .5)/self.unit)); column, row = self.sheet_x, self.sheet_y
        self.limb = f32(column > 1.46); self.hand = self.limb*(row > .36); self.arm = self.limb - self.hand; self.palm = self.hand*(row > .96); self.tail = f32((column > 1.30) & (column <= 1.46))
        trunk = 1 - self.limb; self.above = trunk*step(-.25, .25, self.facing[..., 1]); self.below = trunk - self.above
        self.v, ray, self.front = _wing_places(x.ravel(), z.ravel()).reshape((3,) + x.shape); self.wide = rows(form.WIDE, z); axis = rows(form.AXIS, z)
        self.wing = trunk*step(.02, .16, x - self.wide*.8)*(z < .95); self.membrane = self.wing*step(.16, .42, x); self.ray = ray*self.wing*step(.16, .30, x)*(1 - step(.80, .97, x))
        self.up = y > axis; self.around = np.arctan2(x/np.maximum(self.wide, 1e-3), (y - axis)/np.maximum(np.where(self.up, rows(form.HIGH, z), rows(form.DEEP, z)), 1e-3))/np.pi
        q = self.at - f32(charts.C); self.palm_x, self.palm_z = q@f32(charts.H[:, 0]), q@f32(charts.H[:, 2]); self.soft = heap(x*3.1 + 9, z*3.1, 300, 3)

    def square(self, values):
        """A row of values back in its places."""
        out = np.zeros(self.inside.shape, np.float32); out[self.inside > 0] = values; return out
    def picture(self, *layers):
        near = nd.distance_transform_edt(self.inside == 0, return_distances=False, return_indices=True); return [self.square(l)[near[0], near[1]] for l in layers]
    def read(self, picture): return picture[self.inside > 0]

# ---- vessels -------------------------------------------------------------------------------------------------------------
def vessels(size=3072):
    """Branching vessels of the wing, drawn over (way outwards, way from the rear edge to the front)."""
    sheet = Image.new('L', (size, size)); draw = ImageDraw.Draw(sheet); often, pace = (.15, .17, .15, .11), .0065
    def grow(u, v, heading, width, left, depth):
        path = [(u, v)]
        while left > 0 and .02 < u < .985 and .012 < v < .988:
            heading += vessel_lot.normal(0, .10) - .05*(heading + .12); u += pace*np.cos(heading); v += pace*np.sin(heading); left -= pace; path.append((u, v))
            if depth < 4 and vessel_lot.random() < often[depth]:
                grow(u, v, heading + vessel_lot.choice([-1, 1])*vessel_lot.uniform(.45, .95), width*vessel_lot.uniform(.52, .72), min(left, .30)*vessel_lot.uniform(.35, .85), depth + 1); width *= .955
        for i, (a, b) in enumerate(zip(path, path[1:])):
            w = max(width*(1 - .75*i/len(path)), .55); draw.line([a[0]*size, a[1]*size, b[0]*size, b[1]*size], fill=int(255*min(1, .30 + .10*w)), width=max(round(w), 1))
    for v in (np.concatenate([[0], form.RAYS]) + np.concatenate([form.RAYS, [1]]))/2: grow(.10, v, 0, 9, .95, 0); grow(.16, v + .022, .1, 5, .6, 1)
    return nd.gaussian_filter(f32(sheet)/255, .8)
def on_wing(table, s): return nd.map_coordinates(table, [np.clip(s.v, 0, 1)*(len(table) - 1), np.clip(s.x, 0, 1)*(len(table) - 1)], order=1)*s.wing

# ---- relief ----------------------------------------------------------------------------------------------------------------
def on_trunk(part, z):
    """A point of the trunk at PART of the way from the back (0) to the belly (1)."""
    wide, high, deep, axis = (rows(t, z) for t in (form.WIDE, form.HIGH, form.DEEP, form.AXIS)); a = part*np.pi
    return np.array([wide*np.sin(a), axis + (high if part < .5 else deep)*np.cos(a), z])

def feeling(s):
    """Two rows of pits along each side of the head, the largest in front. With these the animal feels the water. Distance to them in parts of their size."""
    t = np.linspace(0, 1, 17); w = np.linspace(0, 1, 9)
    pits = [(on_trunk(.385 + .02*np.sin(5*a), -1.035 + .50*a**1.08), .0072 - .0034*a) for a in t] + [(on_trunk(.60 - .03*a, -1.02 + .27*a), .0056 - .0022*a) for a in w]
    best = np.full(s.x.shape, 9., np.float32)
    for c, (_, r) in zip(form.settle(np.array([p for p, _ in pits]), 6), pits): best = np.minimum(best, np.linalg.norm(s.at - f32(c), axis=-1)/r)
    return best

def seeing(s):
    """Thousands of tiny pits that take in light, in flowing rows: dense along the front edge of the wings, on the crown and in the palms, and fewer farther off."""
    x, z = s.x, s.z; sway = .3*clouds(x*9, z*9, 370)
    def field(along, across, crowd, kind):
        d, _, who = cells(along/.0098, across/.0088 + sway, kind, .38); return np.clip(1 - (d/(.17 + .06*who))**2, 0, 1)**.6*(who < crowd)
    edge = field(x*1.35, s.front, s.wing*step(.10, .22, x)*(1 - step(.93, .99, x))*1.05*np.exp(-np.maximum(s.front - .008, 0)/.050)*(s.front > .003), 371)
    crown = field(z, s.around*np.pi*s.wide, (1 - s.limb)*(1 - step(-.62, -.46, z))*step(-1.055, -1.03, z)*1.1*np.exp(-(s.around/.27)**4)*step(.03, .07, s.around), 372)
    inner = field(s.sheet_x, s.sheet_y, s.palm*.95*np.exp(-(np.hypot(s.palm_x, s.palm_z)/.17)**4), 373)
    return np.maximum(np.maximum(edge, crown), inner)

def gills(s):
    """Five slits on each side of the breast. A lid of skin lies over each and rises towards it."""
    height, slits = np.zeros_like(s.x), np.zeros_like(s.x)
    for i in range(5):
        across = s.z - (-.545 + .056*i + 4.4*(s.x - .075)**2 + .004*np.sin(60*s.x + i)); there = np.exp(-((s.x - .078 + .002*i)/(.036 - .002*abs(i - 2)))**6)*s.below
        slit = gauss(across/.0036)*there; height += there*.0042*np.exp(np.minimum(across, 0)/.020)*(across < 0) - .0060*slit; slits = np.maximum(slits, slit)
    return height, slits

def creases(s):
    x, z = s.x, s.z; ridge = lambda t: 1 - np.abs(t)
    # The membrane lies in fine creases across the rays, where it folds with every stroke. They run together and end.
    lean = x + .05*heap(x*5, z*5, 310, 3); coarse, fine = ridge(clouds(lean*62, s.v*7 + 3, 320)), ridge(clouds(lean*148, s.v*17, 321))
    h = s.membrane*(1 - s.ray)*(.0013*coarse**3*step(-.5, .5, s.soft) + .00055*fine**3)*(1 - step(.75, 1, x))
    # On the thick root and the body they follow the muscles, along the body, and are shallow.
    return h + (1 - s.limb)*(1 - s.membrane)*.00060*ridge(clouds(x*70 + 2*s.soft, z*9, 322))**4*step(-.7, .3, s.soft)

def warts(s):
    """Soft papillae in several sizes, close together on the back, along the front edges and on the head."""
    crowd = np.clip(gauss(s.around/.22)*(1 - s.wing) + .8*gauss((s.v - .95)/.05)*s.wing + .30 + .45*s.soft, 0, 1)*s.above; h = 0
    for size, tall, kind in ((.021, .0016, 330), (.0105, .0010, 331), (.0058, .00055, 332)):
        d, _, who = cells(s.sheet_x/size, s.sheet_y/size, kind); h = h + tall*step(1 - .85*crowd, 1.15 - .85*crowd, who + .12)*np.clip(1 - (d/(.20 + .26*who))**2, 0, 1)**1.5
    return h

def spine(s):
    """The ridge along the back and the tail carries a row of low knobs, none like the next. Faint rings run round the tail."""
    turn = s.z/.036; index = np.floor(turn); own = f32([_lot(i, 3, 7) for i in range(150)])[np.clip(index + 60, 0, 149).astype(int)]
    line = gauss(s.x/(.0085*np.clip(s.wide/.05, .35, 1)))*s.up*(1 - s.limb)*step(-.85, -.4, s.z)*(1 - step(2.0, 2.6, s.z))
    return line*(.0012 + .0034*own*np.clip(np.sin(np.pi*(turn - index)), 0, 1)**1.5) + s.tail*.00042*(1 - np.abs(np.sin(np.pi*s.z/.0145 + .8*s.soft)))**2*step(.8, 1.1, s.z)

def limbs(s):
    along = (s.sheet_x - 1.47)/(charts.DENSE[charts.ARM]*.86) - .10; wave = .004*s.soft + .003*clouds(s.sheet_y*22, along*30, 340)
    folds = lambda at, wide, thick: gauss((along - at)/wide)*(1 - np.abs(np.sin(np.pi*(along + wave)/thick)))**2
    return s.arm*(-.0008*folds(form.UPPER, .036, .0125) - .0005*folds(form.UPPER + form.FORE - .01, .014, .0085))

def hands(s):
    """Smooth skin with a few fine folds over each joint, and lines in the palm."""
    h = np.zeros_like(s.x); back = s.hand - s.palm
    for i in range(18):
        _, _, at, axes, long = form.BONES[3 + i]; q = (s.at - f32(at))@f32(axes); a, l = q[..., 0], q[..., 2]; near = s.hand*step(.030, .022, np.hypot(a, q[..., 1]))
        h += near*(i % 3 > 0)*(-.00045*back*gauss(l/.0062)*(1 - np.abs(np.sin(np.pi*(l/.0036 + .25*clouds(a*70, l*70, 360))))) - .0009*s.palm*gauss(l/.0024))
    a, l = s.palm_x, s.palm_z; inner = s.palm*gauss((a*a + l*l)/.0055)
    for start, turn, bow in ((.020, .35, 12), (-.004, -.10, 10), (-.030, -.55, 8)): h += -.0013*inner*gauss((l - start - turn*a - a*a*bow*.8 + .002*np.sin(90*a))/.0024)
    return h

def relief(s):
    """Height of the skin above the smooth form, in units of the body, and the hollows alone."""
    feel = feeling(s); pit = np.clip(1 - feel*feel, 0, 1)**.7; see = seeing(s); lids, slits = gills(s); _, border, _ = cells(s.sheet_x/.0040 + .3*s.soft, s.sheet_y/.0040, 350)
    h = creases(s) + warts(s)*(1 - see)*(1 - s.limb) + spine(s) + limbs(s) + hands(s) + lids + .00055*s.vessel*s.membrane + .00030*np.clip(border*2.2, 0, 1)*(1 - .4*s.wing)*(1 - .8*s.limb)
    return h - .0052*pit + .0011*gauss((feel - 1.25)/.32) - .0013*see, np.maximum(np.maximum(pit, slits), see)

def tangent(s, h):
    """How the skin faces beside the smooth normal of the model, seen along the two edges of the square."""
    dense = s.unit*(1 + .16*s.hand); edge = s.read(nd.binary_erosion(s.inside, iterations=2)); flat = s.square(h); along, down = (s.read(nd.sobel(flat, i))/8*dense*edge for i in (1, 0))
    # The large forms that the triangles are too coarse for: rays, bundles of muscle, tendons.
    small = Skin(1024, whole=True); n = small.facing; fine = f32(form.normal(small.at.reshape(-1, 3), .002)).reshape(n.shape); dot = lambda a, b: (a*b).sum(-1, keepdims=True); short = lambda a: a/(np.linalg.norm(a, axis=-1, keepdims=True) + 1e-9)
    px, py = np.gradient(small.at, axis=1), -np.gradient(small.at, axis=0); t = short(px - n*dot(px, n)); b = py - n*dot(py, n); b = short(b - t*dot(b, t)); whole = nd.binary_erosion(small.inside, iterations=2)
    coarse = [enlarged(np.where(whole, np.clip(dot(fine, q)[..., 0], -.5, .5), 0), s.size) for q in (t, b)]
    return s.read(coarse[0]) - along, s.read(coarse[1]) + down
def enlarged(a, size): return np.asarray(Image.fromarray(f32(a)).resize((size, size), Image.BICUBIC))

# ---- pigment ---------------------------------------------------------------------------------------------------------------
def marbling(size=900):
    """Patches as skin makes them: every cell darkens its neighbours and pales those farther off, until spots and winding bands stand still.
    Drawn over the plan of the right half; the bands lie along the rays."""
    out = []
    for near, far, bias in ((8, 14, .05), (19, 33, .02)):
        f = nd.gaussian_filter(rng.normal(0, 1, (2*size, size)), 4); f /= f.std()
        for _ in range(16): f = np.tanh(7.7*(nd.gaussian_filter(f, (near*1.25, near)) - nd.gaussian_filter(f, (far*1.25, far))*1.02 + bias))
        out.append(nd.gaussian_filter(f, near*.55))
    return out

def pigment(s):
    """First layer: large soft shades that follow the body. Second: winding marbling. Third: a net with pale middles, and freckles."""
    x, z, v = s.x, s.z, s.v; lx, lz = x + .6*s.y, z - .8*s.y; drift = .05*heap(x*3 + 4, z*3, 400, 3); px, pz = x + drift, z + .05*heap(x*3 + 40, z*3, 410, 3); free = 1 - s.limb
    blot = lambda a, b, wide, long_, lean=0.: gauss(((px - a) + lean*(pz - b))/wide)*gauss((pz - b)/long_)
    mantle = gauss(px/.13)*step(-1.2, -.7, z)*(1 - .5*step(.8, 1.8, z)); front, rear = gauss((v - 1)/.16)*s.wing, gauss(v/.13)*s.wing
    shade = .50 + .30*mantle + .26*front - .14*rear - .34*blot(.36, -.12, .13, .17, .5) - .20*blot(.60, .25, .11, .10, .6) + .18*blot(.42, .22, .12, .12) - .16*blot(0, -.78, .06, .16) + .16*step(.55, 1, x)
    shade += .10*heap(x*4.3, z*4.3, 420, 4) - .10*s.ray + s.tail*(.10 + .12*np.sin(z*9.5 + 24*drift)*step(.7, 1.1, z)*(1 - step(1.9, 2.4, z)))
    shade = shade*free + s.limb*(.60 + .34*heap(lx*4.2, lz*4.2, 430, 2) - s.hand*.34*step(.13, .36, np.hypot(s.palm_x, s.palm_z)))
    fine, large = marbling(); down, side = np.clip((z + .012*heap(x*9, z*9, 440, 2) + 1.1)/2.2, 0, 1)*1799, np.clip((x + .012*heap(x*9, z*9, 450, 2))/1.05, 0, 1)*899
    size = step(-.25, .35, heap(x*2.2, z*2.2, 460, 2) + .8*(x - .4)); plan = lambda t: nd.map_coordinates(t, [down, side], order=1)
    there = step(-.45, .55, heap(x*2.6 + 7, z*2.6, 465, 3)); marble = (.5 + .5*(plan(large)*size + plan(fine)*(1 - size))*there + .22*(1 - there)*heap(x*11, z*11, 466, 3))*free + s.limb*(.5 + .22*heap(lx*13, lz*13, 470, 2))
    bent = lambda k: .35*heap(s.sheet_x*20 + k, s.sheet_y*20, 480, 2); _, border, own = cells(s.sheet_x/.040 + bent(0), s.sheet_y/.040 + bent(5), 500); d, _, who = cells(s.sheet_x/.0085, s.sheet_y/.0085, 510)
    freckle = (1 - step(.10 + .14*who, .22 + .18*who, d))*(who > .35); return shade, marble, .75*step(.02, .34, border)*(.55 + .45*own) + .25 - .55*freckle*(1 - .7*s.limb)

# ---- light -----------------------------------------------------------------------------------------------------------------
@njit(parallel=True, fastmath=True, cache=True)
def _light(at, facing, inside, place, axes, long):
    size = at.shape[0]; out = np.zeros((2, size, size), np.float32)
    for j in prange(size):
        for i in range(size):
            if not inside[j, i]: continue
            p, n = at[j, i], facing[j, i]; t = .004
            for _ in range(14):
                d = form.solid(p[0] - n[0]*t, p[1] - n[1]*t, p[2] - n[2]*t, place, axes, long)
                if d > -.0004 or t > .16: break
                t += max(-d*1.1, .0012)
            open_ = 1.; share = .55
            for h in (.008, .02, .045, .09, .16): open_ -= share*max(h - form.solid(p[0] + n[0]*h, p[1] + n[1]*h, p[2] + n[2]*h, place, axes, long), 0.)/h; share *= .62
            out[0, j, i] = t; out[1, j, i] = min(max(open_, 0.), 1.)
    return out
def light(s):
    """How far it is through the flesh behind each point, and how much water lies open before it."""
    return [spread(a, s.inside) for a in _light(s.at.astype(float), s.facing.astype(float), s.inside, form._place, form._axes, form._long)]

# ---- under the magnifying glass --------------------------------------------------------------------------------------------
def repeating(x, y, many, loose=.8):
    seeds = rng.random((many, many, 3)); i, j = np.floor(x*many).astype(int), np.floor(y*many).astype(int); one, two, who = np.full(x.shape, 9.), np.full(x.shape, 9.), np.zeros(x.shape)
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            s = seeds[(j + dj) % many, (i + di) % many]; d = np.hypot(i + di + .5 + loose*(s[..., 0] - .5) - x*many, j + dj + .5 + loose*(s[..., 1] - .5) - y*many); nearer = d < one
            two = np.where(nearer, one, np.minimum(two, d)); who = np.where(nearer, s[..., 2], who); one = np.where(nearer, d, one)
    return one, two - one, who
def magnified(size=1024):
    """A piece of skin 0.12 units wide that repeats: a net of tiny cushions, pores, and cells of pigment in three sizes."""
    x, y = np.meshgrid(np.arange(size)/size, np.arange(size)/size); _, border, who = repeating(x, y, 46); _, wide, _ = repeating(x, y, 19); pore, _, some = repeating(x, y, 31)
    h = np.clip(border*2.4, 0, 1)**.7*(.75 + .5*who) + .9*np.clip(wide*3, 0, 1)**.6 - 1.4*np.clip(1 - (pore/.13)**2, 0, 1)*(some > .55); spots = np.zeros_like(x)
    for many, high in ((26, .34), (47, .36), (83, .40)): d, _, who = repeating(x, y, many); r = .10 + (high - .10)*who**2; spots = np.maximum(spots, (1 - step(r*.75, r*1.1, d))*(.45 + .55*who))
    return .5 - (np.roll(h, -1, 1) - np.roll(h, 1, 1))*.55, .5 + (np.roll(h, -1, 0) - np.roll(h, 1, 0))*.55, spots

def keep(name, *layers, quality):
    picture = np.stack([np.round(np.clip(l, 0, 1)*255).astype(np.uint8) for l in layers], -1); path = ASSETS/f'textures/{name}.webp'; path.parent.mkdir(exist_ok=True)
    Image.fromarray(picture).save(path, method=4, quality=quality); print(name, len(picture), f'{path.stat().st_size/1e6:.2f} MB', flush=True)

def paint_relief():
    s = Skin(SIZE); s.vessel = on_wing(vessels(), s); height, hollow = relief(s); faces = tangent(s, height)
    folds = s.read(nd.gaussian_filter(s.square(height), 6*SIZE/4096)) - height; hollow = np.maximum(hollow, np.clip(folds*420, 0, 1)*.6)
    keep('builder-relief', *s.picture(.5 + .5*faces[0], .5 + .5*faces[1], hollow), quality=91)
def paint_flesh():
    s = Skin(SIZE//2); vessel = on_wing(vessels(), s); deep, bare = (s.read(enlarged(a, SIZE//2)) for a in light(Skin(1024, whole=True))); hollow = s.read(f32(Image.open(ASSETS/'textures/builder-relief.webp').resize((SIZE//2, SIZE//2)))[..., 2])/255
    keep('builder-flesh', *s.picture(np.exp(-np.maximum(deep - .004, 0)*38), .85*vessel + .5*s.ray*s.membrane, bare*(1 - .55*hollow)), quality=88)
def paint_pigment():
    s = Skin(SIZE//2); keep('builder-pigment', *s.picture(*pigment(s)), quality=88)

if __name__ == '__main__':
    { 'relief':paint_relief, 'flesh':paint_flesh, 'pigment':paint_pigment, 'fine':lambda: keep('builder-fine', *magnified(), quality=93) }[WHAT]()

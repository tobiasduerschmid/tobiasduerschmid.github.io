"""Hairs that are painted one by one before the skin: fringe, tendrils, loose hairs at the temple and the neck.

A thin dark line is a ridge of darkness. Each is followed in its painting from its strongest place both ways, turned so
that it starts at the hair, and laid in space a few millimetres over the skin it is painted on.
"""
import cv2
import numpy as np
from numba import njit
from scipy.ndimage import distance_transform_edt, gaussian_filter, gaussian_filter1d, map_coordinates

from drape import hang
from surface import smooth, unit
from views import N, form

# Where such hairs are looked for (start: a line must have its strongest place here) and how far they may be followed
# (walk), in pixels of the painting at 1254. Read off by eye: not over eyes, brows, lips, collar.
WHERE = {
    'sophia': {
        'front': dict(start=[[(436, 470), (452, 420), (500, 350), (560, 285), (640, 228), (700, 216), (760, 240), (820, 310), (850, 395), (820, 395),
                              (700, 402), (640, 402), (560, 395), (500, 405), (470, 470), (440, 520)]],
                      walk=[[(400, 540), (430, 440), (500, 330), (640, 215), (700, 205), (780, 240), (850, 330), (900, 470), (930, 620), (870, 640),
                             (862, 500), (840, 440), (720, 470), (650, 475), (560, 440), (490, 470), (460, 540), (470, 740), (530, 900), (520, 1010),
                             (460, 1010), (420, 800), (400, 660)]]),
        'left': dict(start=[[(385, 225), (440, 260), (500, 370), (545, 460), (600, 490), (612, 600), (600, 760), (640, 940), (590, 940), (545, 760),
                             (530, 560), (470, 460), (400, 370), (370, 300)],
                            [(700, 600), (755, 560), (775, 700), (800, 740), (790, 830), (720, 760)]],
                     walk=[[(350, 210), (440, 240), (560, 460), (640, 450), (640, 700), (660, 960), (580, 960), (520, 700), (500, 520), (380, 400), (340, 300)],
                           [(680, 560), (760, 520), (810, 740), (800, 850), (690, 800)]]),
        'right': dict(start=[[(940, 230), (900, 240), (850, 330), (800, 420), (770, 500), (700, 520), (690, 640), (720, 800), (640, 950), (690, 950),
                              (760, 740), (800, 540), (860, 440), (930, 340)],
                             [(535, 540), (560, 580), (680, 740), (690, 860), (600, 820), (500, 750), (525, 640)]],
                      walk=[[(960, 210), (890, 220), (760, 480), (670, 480), (660, 700), (690, 820), (620, 960), (700, 960), (790, 760), (830, 560), (900, 440), (960, 360)],
                            [(520, 500), (570, 560), (700, 740), (700, 870), (590, 850), (480, 750)]]),
    },
    'mara': {
        'front': dict(start=[[(440, 420), (500, 400), (500, 560), (470, 720), (440, 700), (430, 560)], [(835, 440), (860, 440), (880, 600), (860, 620), (832, 540)],
                             [(530, 330), (640, 270), (760, 280), (830, 370), (820, 400), (740, 320), (640, 310), (560, 350), (530, 400)]],
                      walk=[[(420, 400), (520, 300), (700, 250), (860, 350), (880, 480), (900, 620), (850, 640), (820, 420), (740, 345), (640, 330),
                             (560, 380), (510, 440), (505, 580), (480, 740), (430, 740)]]),
        'left': dict(start=[[(440, 350), (500, 360), (540, 480), (610, 560), (600, 760), (580, 860), (540, 860), (520, 760), (470, 620), (440, 480)],
                            [(640, 700), (720, 640), (755, 700), (750, 850), (680, 800)]],
                     walk=[[(420, 300), (520, 360), (620, 560), (620, 780), (600, 970), (530, 970), (500, 760), (440, 620), (425, 450)],
                           [(620, 700), (740, 600), (770, 860), (660, 820)]]),
        'right': dict(start=[[(800, 240), (850, 230), (840, 440), (790, 640), (730, 840), (700, 760), (740, 540), (770, 380)],
                             [(620, 550), (720, 540), (700, 760), (695, 840), (645, 840), (600, 760), (520, 700), (530, 620), (610, 650)]],
                      walk=[[(770, 220), (880, 200), (860, 460), (800, 660), (730, 860), (690, 760), (720, 520)],
                            [(600, 540), (730, 520), (720, 920), (640, 950), (580, 780), (490, 760), (510, 640)]]),
    },
}


def region(rings):
    m = np.zeros((N, N), 'u1')
    for r in rings:
        cv2.fillPoly(m, [np.array(r, 'i4')], 1)
    return m.astype(bool)


def ridges(view, scales=(1.1, 1.7, 2.6)):
    lum = np.log2(np.clip(view.rgb/255, 0, 1)**2.2@np.array([.25, .62, .13])+.004)
    best, angle, wide = np.zeros((N, N)), np.zeros((N, N)), np.zeros((N, N))
    for s in scales:
        xx, yy, xy = (gaussian_filter(lum, s, order=o)*s**1.6 for o in ((0, 2), (2, 0), (1, 1)))
        half = np.sqrt((.5*(xx-yy))**2+xy*xy)
        top = .5*(xx+yy)+half
        a = .5*np.arctan2(2*xy, xx-yy)+np.pi/2                  # across is the strongest bend, along is square to it
        better = top > best
        best, angle, wide = np.where(better, top, best), np.where(better, a, angle), np.where(better, s, wide)
    return best, angle, wide


@njit(cache=False)
def _read(a, x, y):
    n = a.shape[0]
    x, y = min(max(x, 0.), n-1.01), min(max(y, 0.), n-1.01)
    i, j = int(y), int(x)
    f, g = y-i, x-j
    return (a[i, j]*(1-g)+a[i, j+1]*g)*(1-f)+(a[i+1, j]*(1-g)+a[i+1, j+1]*g)*f


@njit(cache=False)
def arm(x, y, way, dark, cos, sin, allowed, edge, least, step=1.5, longest=700, deep=7.):
    """One way along a dark line from (x, y): it keeps its direction over short gaps and stays on the crest."""
    n = dark.shape[0]
    out = np.zeros((longest+1, 2))
    a = .5*np.arctan2(_read(sin, x, y), _read(cos, x, y))
    dx, dy = np.cos(a)*way, np.sin(a)*way
    out[0] = x, y
    k, miss = 0, 0
    while k < longest:
        px, py = x+dx*step, y+dy*step
        if not (3 < px < n-4 and 3 < py < n-4) or not allowed[int(py), int(px)]:
            break
        a = .5*np.arctan2(_read(sin, px, py), _read(cos, px, py))
        vx, vy = np.cos(a), np.sin(a)
        c = vx*dx+vy*dy
        if c < 0:
            vx, vy, c = -vx, -vy, -c
        here = _read(dark, px, py)
        miss = miss+1 if (here < least*.35 or c < .6) else 0
        if c > .6 and here > least*.3:
            dx, dy = dx*.75+vx*.25, dy*.75+vy*.25
            q = np.hypot(dx, dy)
            dx, dy = dx/q, dy/q
        l, m, r = _read(dark, px+dy, py-dx), here, _read(dark, px-dy, py+dx)
        if max(l, m, r) > least*.35:
            if l > m and l >= r:
                px, py = px+dy*.35, py-dx*.35
            elif r > m:
                px, py = px-dy*.35, py+dx*.35
        x, y = px, py
        k += 1
        out[k] = x, y
        if miss > 9 or edge[int(y), int(x)] > deep:
            break
    return out[:k+1-miss] if miss < k else out[:1]


def lines(view, where, least=.16, shortest=34, most=400, upright=.3, deep=7.):
    """Followed lines: list of (points m×2 from the hair outwards, mean darkness, width in pixels)."""
    dark, angle, wide = ridges(view)
    start, walk = region(where['start']), region(where['walk'])
    hair = view.mask
    out = []
    free = np.ones((N, N), bool)
    taken = free.view('u1')
    order = np.argsort(-np.where(start & ~cv2.erode(hair.astype('u1'), np.ones((5, 5), 'u1')).astype(bool), dark, 0).ravel())

    cos, sin = np.cos(2*angle), np.sin(2*angle)
    edge = distance_transform_edt(hair)-distance_transform_edt(~hair)
    for k in order[:60000]:
        y, x = divmod(int(k), N)
        if dark[y, x] < least or len(out) >= most:
            break
        if not free[y, x]:
            continue
        arms = []
        for way in (1., -1.):
            arms.append(list(arm(float(x), float(y), way, dark, cos, sin, walk | hair, edge, least, 1.5, 700, deep)))
        line = np.array(arms[1][::-1]+arms[0][1:])
        if len(line)*1.5 < shortest:
            cv2.circle(taken, (x, y), 2, 0, -1)
            continue
        ij = np.round(line).astype(int)
        if (~free[ij[:, 1], ij[:, 0]]).mean() > .45:
            continue
        run = np.abs(line[-1]-line[0])
        if (~walk[ij[:, 1], ij[:, 0]]).mean() > .3 or run[1] < (.55 if view.name == 'front' else upright)*run[0] or (view_inside(view, line[0]) < -45 and len(line)*1.5 < 110):
            continue                                            # the rim of an ear; a brow
        for q in ij:
            cv2.circle(taken, (int(q[0]), int(q[1])), 2, 0, -1)
        depth = np.array([view_inside(view, q) for q in (line[0], line[-1])])
        turn = depth[1] > depth[0]+3 or (abs(depth[1]-depth[0]) <= 3 and line[-1, 1] < line[0, 1])
        line = line[::-1] if turn else line
        tone = map_coordinates(dark, [line[:, 1], line[:, 0]], order=1)
        out.append((line, float(tone.mean()), float(np.median(wide[ij[:, 1], ij[:, 0]]))))
    return out


def trimmed(line, below):
    """A hair of the front painting ends where that painting can no longer say where it lies: beside the face it is seen along
    the skin (the side paintings show it from there), and before the nose it would hang over the eyes when the head turns."""
    under = np.where(line[:, 0] < 652, below-34, below)                  # her right brow: a hair that ends in it looks like a part of it
    line = line[:max(2, int((np.cumsum(line[:, 1] > under) < 1).sum()))]
    step = np.abs(np.gradient(gaussian_filter1d(line, 4, axis=0, mode='nearest'), axis=0))
    flat = np.flatnonzero((step[:, 1] < .45*step[:, 0]) & (np.arange(len(line)) > .4*len(line)))
    line = line[:flat[0]] if len(flat) else line
    return line if len(line) > 20 else None


def view_inside(view, p):
    if not hasattr(view, 'edge'):
        view.edge = distance_transform_edt(view.mask)-distance_transform_edt(~view.mask)
    return view.edge[int(np.clip(p[1], 0, N-1)), int(np.clip(p[0], 0, N-1))]


def lay(view, shell, line, m, off=(.0035, .002), lead=.016, free=False, calm=40):
    """A painted line in space: over the skin it is painted on, begun a little behind the hairline at the scalp."""
    if not hasattr(view, 'skin'):
        z = shell.depth_map(view, shell.head, shell.tri)
        bad = z > 1e7
        i = distance_transform_edt(bad, return_distances=False, return_indices=True)
        view.skin = gaussian_filter(z[tuple(i)], 1.2)
    scale = view.camera['lens']*N/np.median(view.skin[N//3:N//2, N//3:2*N//3])          # pixels per metre
    # On from the first point back into the hair, the way the line comes.
    d = unit(line[0]-line[min(8, len(line)-1)])
    up = np.array([0, -1.])
    d = unit(d+.35*up)
    extra = int(lead*scale/1.5)
    head = line[0]+d*(np.arange(extra, 0, -1)*1.5)[:, None]
    p = np.vstack((head, line))
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    u = np.linspace(0, s[-1], m)
    p = np.stack([np.interp(u, s, p[:, k]) for k in (0, 1)], 1)
    p = gaussian_filter1d(p, m/calm, axis=0, mode='nearest')
    z = map_coordinates(view.skin, [p[:, 1], p[:, 0]], order=1, mode='nearest')
    z = gaussian_filter1d(z, m/18, mode='nearest')
    t = np.linspace(0, 1, m)
    along = u/scale
    h = (off[0]*np.sin(np.pi*np.clip(t*1.1, 0, 1))**.8*(1-.4*t)+off[1])*smooth(along/lead)-.0008*(along < 1e-6)
    z = z-h
    if free:
        z = gaussian_filter1d(hang(z, p, scale), m/18, mode='nearest')
    f = view.camera['lens']
    seen = np.stack(((p[:, 0]/N-.5)*z/f, -(p[:, 1]/N-.5)*z/f, -z), 1)
    q = np.asarray(view.camera['rotation'], float)*[-1, -1, -1, 1]
    return form.turned(q, seen-np.asarray(view.camera['shift'], float))+np.asarray(view.camera['center'], float), along[-1]


def picture(view, found):
    p = view.rgb.astype('u1').copy()
    rng = np.random.default_rng(1)
    for line, tone, wide in found:
        c = tuple(int(v) for v in rng.integers(90, 255, 3))
        cv2.polylines(p, [np.round(line).astype('i4')], False, c, 1, cv2.LINE_AA)
        cv2.circle(p, tuple(np.round(line[0]).astype(int).tolist()), 3, (255, 0, 0), 1)
    return p


if __name__ == '__main__':
    import sys
    from PIL import Image
    from views import CLIP, View
    key = sys.argv[1]
    cells = []
    for name, where in WHERE[key].items():
        v = View(key, name)
        got = lines(v, where)
        print(name, len(got), 'lines')
        cells.append(np.hstack((v.rgb.astype('u1'), picture(v, got)))[:1050])
    Image.fromarray(np.vstack(cells)).save(CLIP/f'film/crew-check/rounds/hair-4/work/{key}-traced.jpg', quality=90)

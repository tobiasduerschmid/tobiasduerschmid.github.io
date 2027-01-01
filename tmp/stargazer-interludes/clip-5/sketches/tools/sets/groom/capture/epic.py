"""Epic's grooms on her head. `run.sh epic.py`: untouched but for the root, which is set back into the skin -> sophia-epic.npz (a comparison, not the hair she wears)."""
import numpy as np

from detail import Book, M, resample, smooth, unit
from views import CLIP

GROOMS = CLIP/'film/metahuman/export/sophia/groom'


def load(name, m=M):
    """Strands of one groom at M equal steps on a rounded line through Epic's points, their thickness along the way, their group."""
    z = np.load(GROOMS/f'{name}.npz')
    counts, points, width = z['counts'], z['points'].astype(float), z['width'].astype(float)
    start = np.r_[0, np.cumsum(counts)[:-1]]
    keep = counts > 1
    if 'guide' in z.files:
        keep &= z['guide'] == 0
    out, girth = np.empty((len(counts), m, 3)), np.empty((len(counts), m))
    for k in np.unique(counts[keep]):
        i = np.flatnonzero(keep & (counts == k))
        at = start[i][:, None]+np.arange(k)
        fine = rounded(points[at], 6)
        q, a, f = resample(fine, m)
        w = width[at]
        g = np.repeat(w[:, :-1, None], 6, 2)*(1-np.arange(6)/6)+np.repeat(w[:, 1:, None], 6, 2)*(np.arange(6)/6)
        g = np.concatenate((g.reshape(len(i), -1), w[:, -1:]), 1)
        out[i], girth[i] = q, np.take_along_axis(g, a, 1)*(1-f)+np.take_along_axis(g, a+1, 1)*f
    return out[keep], np.maximum(girth[keep], 0), z['group'][keep] if z['group'].size else np.zeros(int(keep.sum()), int)


def rounded(p, k):
    """Catmull-Rom through the points: K pieces between two of them."""
    a = np.concatenate((2*p[:, :1]-p[:, 1:2], p, 2*p[:, -1:]-p[:, -2:-1]), 1)
    p0, p1, p2, p3 = a[:, :-3, None], a[:, 1:-2, None], a[:, 2:-1, None], a[:, 3:, None]
    t = (np.arange(k)/k)[None, None, :, None]
    q = .5*(2*p1+(p2-p0)*t+(2*p0-5*p1+4*p2-p3)*t*t+(3*p1-p0-3*p2+p3)*t**3)
    return np.concatenate((q.reshape(len(p), -1, 3), p[:, -1:]), 1)


def seated(skin, p, reach=.35, sink=.0003):
    """The first part of every hair moved so that its root stands in the skin; the rest keeps its place. REACH 0: the whole hair moves."""
    tri, w, foot, nrm = skin.foot(p[:, 0])
    u = np.linspace(0, 1, p.shape[1])[None]
    move = foot-nrm*sink-p[:, 0]
    return p+move[:, None]*(1-smooth(u/reach) if reach else np.ones_like(u))[..., None], (tri, w), np.linalg.norm(move, axis=1), nrm


def lock(book, name, p, thick, tone, **more):
    book.add(name, p, (50e-6, 50e-6), tone, thick=thick/100e-6, **more)


if __name__ == '__main__':
    import sys
    from detail import LOOK, STORE, Skin
    rng = np.random.default_rng(5)
    skin, book = Skin('sophia'), Book(rng, LOOK['sophia'])
    hair, brow = sys.argv[1:3]
    p, g, group = load(hair)
    p, _, off, _ = seated(skin, p, .12)
    print('roots off the skin, mm', np.percentile(off*1e3, [10, 50, 90]).round(2))
    lock(book, 'Waves', p, g, rng.normal(0, .3, (len(p), 1)), tolerance=90e-6, thin=False)
    p, g, _ = load(brow)
    p, anchor, _, _ = seated(skin, p, 0)
    lock(book, 'Brows', p, g, rng.normal(0, .2, (len(p), 1)), one=True, most=12, anchor=anchor, dye=(.0270, .0200, .0175))
    p, g, _ = load('peachfuzz-Peachfuzz_M_Thin')
    p, anchor, _, _ = seated(skin, p, 0)
    lock(book, 'Vellus', p, g, 0., one=True, most=5, least=4, anchor=anchor)
    book.save(STORE/sys.argv[3])

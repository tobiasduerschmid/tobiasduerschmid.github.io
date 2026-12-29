"""How gravity draws an almost even mist into the cosmic web: a particle mesh simulation of 128 cubed particles.

Writes assets/models/cosmos-web.bin: for each kept particle its place at a few moments of growth, three times ten bits in one
number (the radius of the glass is 1), and how dense it is around it then, a byte for each moment, as a logarithm. The same particles with hardly any growth are the
other calculation, in which nothing ever happens.

    tools/models/blend.sh heavy tools/models/cosmos_web.py [folder for test pictures]"""
import json
import sys
import time
from pathlib import Path

import numpy as np
from numba import njit, prange
from scipy import fft
from scipy.spatial import cKDTree

SIDE, MESH, SEED = 128, 256, 11
FIRST, KEYS, STEPS = .04, (.16, .36, .66), 72
HOLDS = Path(__file__).resolve().parents[2]/'assets/models'
began = time.time()
say = lambda *words: print(f'{time.time()-began:5.0f} s', *words, flush=True)


@njit(parallel=False, fastmath=True)
def strewn(x, n):
    """The matter of the particles on the mesh, each shared between its eight nearest points."""
    field = np.zeros((n, n, n), np.float32)
    for i in range(len(x)):
        cell = [int(np.floor(x[i, k])) for k in range(3)]; part = [x[i, k]-cell[k] for k in range(3)]
        for a in range(2):
            for b in range(2):
                for c in range(2):
                    much = (part[0] if a else 1-part[0])*(part[1] if b else 1-part[1])*(part[2] if c else 1-part[2])
                    field[(cell[0]+a) % n, (cell[1]+b) % n, (cell[2]+c) % n] += much
    return field


@njit(parallel=True, fastmath=True)
def read(x, field):
    n = field.shape[0]; out = np.empty(len(x), np.float32)
    for i in prange(len(x)):
        cx, cy, cz = int(np.floor(x[i, 0])), int(np.floor(x[i, 1])), int(np.floor(x[i, 2])); u, v, w = x[i, 0]-cx, x[i, 1]-cy, x[i, 2]-cz
        total = 0.
        for a in range(2):
            for b in range(2):
                for c in range(2): total += (u if a else 1-u)*(v if b else 1-v)*(w if c else 1-w)*field[(cx+a) % n, (cy+b) % n, (cz+c) % n]
        out[i] = total
    return out


def waves(n):
    k = np.fft.fftfreq(n).astype(np.float32)*2*np.pi; kz = np.fft.rfftfreq(n).astype(np.float32)*2*np.pi
    return k[:, None, None], k[None, :, None], kz[None, None, :]


KX, KY, KZ = waves(MESH); SQUARE = KX**2+KY**2+KZ**2; SQUARE[0, 0, 0] = 1


def pull(x):
    """Minus the slope of the potential whose curvature is the contrast of the density."""
    contrast = strewn(x, MESH)*(MESH**3/len(x))-1; far = fft.rfftn(contrast, workers=4)/-SQUARE; far[0, 0, 0] = 0
    return np.stack([read(x, fft.irfftn(-1j*k*far, workers=4).astype(np.float32)) for k in (KX, KY, KZ)], 1)


def even_mist():
    """Particles as evenly spread as in a glass, without the lines that a lattice would show. They push each other apart for a while."""
    x = np.random.default_rng(SEED).uniform(0, MESH, (SIDE**3, 3)).astype(np.float32); speed = np.zeros_like(x)
    for _ in range(44):
        speed = .72*speed-.5*pull(x); x = (x+speed) % MESH
    return x


def ripples():
    """The slope of the ripples of the early universe: what cold dark matter leaves of an even noise, in a box 90 megaparsecs wide."""
    random = np.random.default_rng(SEED+1); noise = fft.rfftn(random.standard_normal((MESH,)*3).astype(np.float32), workers=4)
    k = np.sqrt(SQUARE)*MESH/90; q = k/.21; left = np.log(1+2.34*q)/(2.34*q)*(1+3.89*q+(16.1*q)**2+(5.46*q)**3+(6.71*q)**4)**-.25
    # What is smaller than two particles apart would only be grain.
    field = noise*np.sqrt(k)*left*np.exp(-SQUARE*(MESH/SIDE*.75)**2/2); field[0, 0, 0] = 0
    slopes = [fft.irfftn(1j*axis/SQUARE*field, workers=4).astype(np.float32) for axis in (KX, KY, KZ)]
    size = np.sqrt(np.mean([s**2 for s in slopes])*3); return [s/size*MESH*.072 for s in slopes]


def grown(start):
    """The places at the moments KEYS, in an expanding universe that is filled with matter."""
    slope = np.stack([read(start, s) for s in ripples()], 1); a = FIRST; x = start+a*slope; p = a**1.5*slope; times = np.linspace(FIRST**.5, KEYS[-1]**.5, STEPS+1)**2
    for key in KEYS: times[np.argmin(abs(times-key))] = key
    kept = []
    for now, then in zip(times, times[1:]):
        step = then-now; middle = (now+then)/2
        x = x+step/2*p*now**-1.5; p = p+step*middle**.5*1.5/middle*pull(x % MESH); x = x+step/2*p*then**-1.5
        if then in KEYS: kept.append(x.copy()); say('grown to', then)
    return kept


def main():
    start = even_mist(); say('even mist'); moments = [start, *grown(start)]; last = moments[-1] % MESH
    # The heaviest knot comes a little beside the middle of the glass.
    lumps = fft.irfftn(fft.rfftn(strewn(last, MESH), workers=4)*np.exp(-SQUARE*3.**2/2), workers=4); knot = np.array(np.unravel_index(np.argmax(lumps), lumps.shape), np.float32)
    middle = knot; radius = MESH*.46
    home = (last-middle+MESH/2) % MESH-MESH/2; moved = home-moments[-1]; places = [(m+moved)/radius for m in moments]
    near = np.min([np.linalg.norm(m, axis=1) for m in places], 0) < 1; chosen = np.flatnonzero(near)
    random = np.random.default_rng(SEED+2); random.shuffle(chosen); chosen = chosen[:240000]
    dense = [np.full(len(chosen), 48, np.uint8)]
    for m in moments[1:]:
        tree = cKDTree(m % MESH, boxsize=MESH); far, _ = tree.query(m[chosen] % MESH, k=[20], workers=6); many = 20/(4.19*far[:, 0]**3)*(MESH/SIDE)**3
        dense.append(np.clip(np.round(32*np.log2(many)+48), 0, 255).astype(np.uint8)); say('density', np.percentile(many, [1, 25, 50, 75, 99]).round(2))
    # Ten bits for each direction are finer than a particle is wide.
    packed = lambda m: (np.round((np.clip(m/1.6, -1, 1)+1)*511.5).astype(np.uint32) << np.array([0, 10, 20], np.uint32)).sum(1).astype(np.uint32)
    blocks, about, offset = [], { 'count':len(chosen), 'keys':[0, *KEYS], 'places':[], 'densities':[], 'reach':1.6, 'far':float(np.cbrt(near.sum()/len(chosen))) }, 0
    def keep(array, name):
        nonlocal offset
        data = array.tobytes(); data += b'\0'*(-len(data) % 4); about[name].append(offset); blocks.append(data); offset += len(data)
    for m in places: keep(packed(m[chosen]), 'places')
    keep(np.stack(dense, 1), 'densities')
    (HOLDS/'cosmos-web.bin').write_bytes(b''.join(blocks)); (HOLDS/'cosmos-web.json').write_text(json.dumps(about)+'\n'); say(f'{offset/1e6:.1f} MB')
    if len(sys.argv) > 1: pictures([m[near] for m in places], Path(sys.argv[1]))


def pictures(moments, folder):
    from PIL import Image
    for i, m in enumerate(moments):
        inside = m[(np.linalg.norm(m, axis=1) < 1) & (abs(m[:, 2]) < .35)]; h = np.histogram2d(inside[:, 1], inside[:, 0], 700, [[-1, 1]]*2)[0]
        Image.fromarray((255*np.clip(np.log1p(h)/np.log1p(np.percentile(h, 99.8)), 0, 1)).astype(np.uint8)).save(folder/f'web-{i}.png')


main()

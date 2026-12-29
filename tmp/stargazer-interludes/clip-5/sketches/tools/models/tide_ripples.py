"""Lets ripples grow out of nearly flat sand: assets/models/tide-ripples.bin and .json.

    tools/models/blend.sh heavy tools/models/tide_ripples.py [cells] [picture.png]

After Nishimori and Ouchi (1993): with every swing of the water grains leave the ground and come down a little farther on, the farther the
lower the ground is on which they come down; what lies too steep rolls down. Nothing in these rules says how wide a ridge is or where it
stands. The square repeats without a seam. The moments that are kept lie so close together that a ridge moves only by a small part of
its width from one to the next."""
import json
import sys
import zlib
from pathlib import Path

import numpy as np
from numba import njit, prange

MODELS = Path(__file__).resolve().parents[2]/'assets/models'
CELL = 8/1024          # metres
STEPS, SWING = 9600, 40
KEPT = 26
# Heights are stored as waves of five sizes, in steps of so many metres: the smallest waves first, which matter least.
FINE = [8e-4, 5e-4, 4e-4, 3e-4, 3e-4]
UPRIGHT = .74          # the rules make slopes a little steeper than wet sand can stand


@njit(parallel=True, fastmath=True)
def jump(h, come, gone, short, lower, middle, way, amount):
    """To every cell come grains from a place farther up the water in the same row. How far they have flown depends on where they come down."""
    n = h.shape[0]
    for y in prange(n):
        gone[y] = 0
        for x in range(n):
            rise = (h[y, (x + way) % n] - h[y, (x - way) % n])*.5
            many = amount*max(0., min(2.5, 1 + .6*rise))
            come[y, x] = many
            start = x - way*max(1., min(60., short + lower*(middle - h[y, x])))
            cell = int(np.floor(start)); part = start - cell
            gone[y, cell % n] += many*(1 - part)
            gone[y, (cell + 1) % n] += many*part


@njit(parallel=True, fastmath=True)
def roll(h, come, gone, out, along, across, steep):
    """The water does not take them from one point, all creep towards lower places, and slopes that are too steep give way."""
    n = h.shape[0]
    for y in prange(n):
        a, b = (y - 1) % n, (y + 1) % n
        for x in range(n):
            l, r, here = (x - 1) % n, (x + 1) % n, h[y, x]
            value = here + come[y, x] - .5*gone[y, x] - .25*(gone[a, x] + gone[b, x])
            value += along*(h[y, l] + h[y, r] - 2*here) + across*(h[a, x] + h[b, x] - 2*here)
            for other in (h[y, l], h[y, r], h[a, x], h[b, x]):
                drop = other - here
                if abs(drop) > steep: value += .2*(abs(drop) - steep)*(1 if drop > 0 else -1)
            out[y, x] = value


def nearly_flat(n):
    """Low irregular heaps, no two alike, and the marks of whatever has crept over them. In cells."""
    random = np.random.default_rng(3)
    k = np.hypot(np.fft.fftfreq(n)[None]*n, np.fft.fftfreq(n)[:, None]*n)
    def cloud(fall, low, high):
        z = np.fft.ifft2(np.fft.fft2(random.normal(size=(n, n)))*np.exp(-(k/high)**2)*(k > low)*(k + 1.)**-fall).real
        return z/z.std()
    return .55*cloud(1.4, 5, n/9) + .20*cloud(.3, 20, n/5) + .10*cloud(0, 1, n/2.5)


def grow(n):
    """Moments of height, always after a whole swing to and fro."""
    h = nearly_flat(n); out, come, gone = h.copy(), np.zeros_like(h), np.zeros_like(h); moments = [h.copy()]
    for step in range(STEPS):
        # The tide comes in: the water swings farther, and grains fly farther with it.
        short = 6 + 14*min(1, step/STEPS/.7)
        jump(h, come, gone, short, 3., h.mean(), 1 if step//SWING % 2 else -1, .03)
        roll(h, come, gone, out, .08, .05, .45)
        h, out = out, h
        if (step + 1) % (2*SWING) == 0: moments.append(h.copy())
    return np.array(moments, np.float32)


def evenly(moments):
    """KEPT moments with the same amount of change between each and the next, most of them on the way from one computed moment to its neighbour."""
    change = [np.sqrt(((b - a)**2).mean())/b.std() for a, b in zip(moments, moments[1:])]
    way = np.concatenate([[0], np.cumsum(change)]); wanted = np.interp(np.linspace(0, way[-1], KEPT), way, np.arange(len(way)))
    low = np.minimum(wanted.astype(int), len(moments) - 2); part = (wanted - low)[:, None, None].astype(np.float32)
    print('change from one to the next', round(way[-1]/KEPT, 3))
    return moments[low]*(1 - part) + moments[low + 1]*part


def halved(x):
    """One step of the wavelet of Cohen, Daubechies and Feauveau (9/7) down the columns of a field that repeats: wide waves above, fine ones below."""
    even, odd = x[0::2].copy(), x[1::2].copy()
    odd -= 1.586134342*(even + np.roll(even, -1, 0)); even -= .05298011854*(odd + np.roll(odd, 1, 0))
    odd += .8829110762*(even + np.roll(even, -1, 0)); even += .4435068522*(odd + np.roll(odd, 1, 0))
    return np.concatenate([even*1.149604398, odd/1.149604398])


def deflated(whole):
    """Whole numbers with their sign in the last bit, low bytes and high bytes apart."""
    folded = (whole << 1 ^ whole >> 15).astype(np.uint16)
    return folded.view(np.uint8).reshape(-1, 2).T.tobytes()


def packed(moments):
    """For each moment one block: the widest waves, then from size to size those along x, along y and along both."""
    blocks = []
    for h in moments:
        field = ((h - h.mean())*CELL*UPRIGHT).astype(np.float64); bands = []
        for fine in FINE:
            field = halved(halved(field).T).T; half = len(field)//2
            waves = [field[:half, half:], field[half:, :half], field[half:, half:]]; field = field[:half, :half]
            bands[:0] = [(np.sign(w)*np.floor(abs(w)/fine + .35)).astype(np.int16) for w in waves]
        bands.insert(0, np.round(field/FINE[-1]).astype(np.int16))
        blocks.append(zlib.compress(b''.join(deflated(np.ascontiguousarray(band).ravel()) for band in bands), 9))
    return blocks


def shaded(h):
    gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1))/2, (np.roll(h, -1, 0) - np.roll(h, 1, 0))/2
    return np.clip(217*(.5 - .8*gx + .25*gy)/np.sqrt(1 + gx**2 + gy**2), 0, 255).astype(np.uint8)


cells = int(sys.argv[1]) if len(sys.argv) > 1 else 1024
moments = evenly(grow(cells))
if len(sys.argv) > 2:
    from PIL import Image
    Image.fromarray(np.vstack([np.hstack([shaded(h[:512, :512]) for h in moments[row:row + 4]]) for row in range(0, len(moments) - 3, 4)])).save(sys.argv[2])
blocks = packed(moments)
(MODELS/'tide-ripples.bin').write_bytes(b''.join(blocks))
(MODELS/'tide-ripples.json').write_text(json.dumps({ 'cells':cells, 'metres':cells*CELL, 'fine':FINE, 'sizes':[len(b) for b in blocks] }) + '\n')
print(len(blocks), 'moments,', round(sum(map(len, blocks))/1e6, 1), 'MB, highest', round(float(abs(moments[-1]).max()*CELL*UPRIGHT), 3), 'm')

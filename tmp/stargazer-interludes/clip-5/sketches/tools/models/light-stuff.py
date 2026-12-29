"""The surfaces of js/materials.mjs: bronze, shell, rock and sand, 1024 x 1024 and without a seam.
Three pictures each in assets/textures: <name>-color, <name>-normal, and <name>-kind with roughness, a second measure and height:
bronze: how much of the metal is covered; nacre: thickness; rock: how much life grows there; sand: shine of a grain.

    tools/models/blend.sh light tools/models/light-stuff.py [bronze nacre rock sand]"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

FOLDER = Path(__file__).resolve().parents[2]/'assets/textures'
N = 2048
Y, X = np.mgrid[0:N, 0:N].astype(np.float32)
frequency = np.hypot(*np.meshgrid(np.fft.fftfreq(N, 1/N), np.fft.rfftfreq(N, 1/N), indexing='ij'))


def cloud(seed, low, high, fall=2.0):
    """Noise without a seam, with structure from LOW to HIGH waves across the tile, 0 to 1 with even shares."""
    random = np.random.default_rng(seed)
    spectrum = np.fft.rfft2(random.standard_normal((N, N)))
    band = np.where((frequency >= low) & (frequency <= high), np.maximum(frequency, 1)**(-fall/2 - .5), 0)
    value = np.fft.irfft2(spectrum*band, (N, N)); value /= value.std()
    return (.5 + .5*np.tanh(value*.75)).astype(np.float32)


def bent(picture, dx, dy): return map_coordinates(picture, [Y + dy, X + dx], order=1, mode='grid-wrap')
def soft(picture, size): return gaussian_filter(picture, size, mode='wrap')
def step(a, b, x): t = np.clip((x - a)/(b - a), 0, 1); return t*t*(3 - 2*t)
def blend(a, b, t): return a + (np.asarray(b, np.float32) - a)*t[..., None]


def cells(seed, count, neighbours=2):
    """Distances to the nearest points of a scatter, in pixels, and the number of the nearest one."""
    points = np.random.default_rng(seed).random((count, 2))*N
    tree = cKDTree(points, boxsize=N)
    distance, index = tree.query(np.stack([X.ravel(), Y.ravel()], 1), k=neighbours, workers=4)
    return distance.reshape(N, N, -1).astype(np.float32), index.reshape(N, N, -1)


def spots(seed, count, smallest, largest, power=2.5, where=None):
    """Round pits or bumps of many sizes: 1 in the middle, 0 at the rim."""
    random = np.random.default_rng(seed); out = np.zeros((N, N), np.float32)
    places = random.random((count, 2))*N; sizes = smallest*(1 - random.random(count)*(1 - (smallest/largest)**power))**(-1/power)
    for (x, y), size in zip(places, sizes):
        if where is not None and random.random() > where[int(y), int(x)]: continue
        r = int(size + 2); ys = np.arange(int(y) - r, int(y) + r + 1); xs = np.arange(int(x) - r, int(x) + r + 1)
        turn, stretch = random.random()*3.14, 1 + .7*random.random()
        dx, dy = xs[None] - x, ys[:, None] - y; u = np.cos(turn)*dx + np.sin(turn)*dy; v = (np.cos(turn)*dy - np.sin(turn)*dx)*stretch
        shape = np.clip(1 - (u*u + v*v)/size**2, 0, 1)
        at = np.ix_(ys % N, xs % N); out[at] = np.maximum(out[at], shape*min(1, .4 + size/largest))
    return out


def scratches(seed, count, longest):
    random = np.random.default_rng(seed); out = np.zeros((N, N), np.float32)
    for _ in range(count):
        x, y = random.random(2)*N; a = random.normal(.4, .8); length = longest*random.random()**2 + 8; bend = random.normal(0, .0015); depth = random.random()**2
        t = np.arange(0, length, .6); a = a + bend*t; xs = (x + np.cumsum(np.cos(a))*.6) % N; ys = (y + np.cumsum(np.sin(a))*.6) % N
        out[ys.astype(int), xs.astype(int)] = np.maximum(out[ys.astype(int), xs.astype(int)], depth*np.sin(np.pi*t/length))
    return soft(out, .6)


def save(name, colour, rough, second, height, metres, deep):
    """HEIGHT from 0 to 1 is DEEP metres; the tile is METRES wide."""
    height = height.astype(np.float32); slope = deep/metres*N
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1))*.5*slope; dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0))*.5*slope
    long = np.sqrt(dx*dx + dy*dy + 1)
    normal = np.stack([-dx/long, dy/long, 1/long], -1)*.5 + .5
    low, high = np.percentile(height, [.2, 99.8]); flat = np.clip((height - low)/(high - low), 0, 1)
    srgb = np.where(colour <= .0031308, colour*12.92, 1.055*np.maximum(colour, 1e-6)**(1/2.4) - .055)
    for part, picture, quality in (('color', srgb, 84), ('normal', normal, 88), ('kind', np.stack([rough, second, flat], -1), 82)):
        image = Image.fromarray(np.round(picture.clip(0, 1)*255).astype(np.uint8))
        # Made at 2048 and kept at half of it: a millimetre to a point, a quarter of the memory on small cards, and less to send.
        image = image.resize((N//2, N//2), Image.BOX)
        image.save(FOLDER/f'stuff-{name}-{part}.webp', quality=quality, method=4, use_sharp_yuv=True)
    # Half of the preview shows the colours, half the relief in light from the side.
    lit = np.clip(.5 + (normal[..., 0] - .5)*-1.4 + (normal[..., 1] - .5)*1.4, 0, 1)[..., None]*srgb*1.6
    Image.fromarray((np.concatenate([srgb[:1024, :1024], lit[:1024, :1024]], 1).clip(0, 1)*255).astype(np.uint8)).save(f'/private/tmp/claude-501/s/779586580073/scratchpad/film/light/stuff-{name}.jpg', quality=90)
    print(name, 'colour', colour.mean((0, 1)).round(3), 'rough', rough.mean().round(2), 'second', second.mean().round(2), flush=True)


def bronze():
    """1.2 m wide. No fire made it: a weak current let it grow in the sea, layer on layer, like bone. Fingers polished it, salt ate it."""
    wide, middle, fine = cloud(1, 1, 9), cloud(2, 5, 60), cloud(3, 60, 700, 1.2)
    # Every layer ends in a fine line. The lines run along the form, crowd together, part, and are never quite even.
    warp = soft(cloud(4, 1, 4, 3), 24)*130 + soft(cloud(5, 2, 9), 9)*34 + middle*3; lines_ = np.zeros((N, N), np.float32)
    for many, share, seed in ((47, .26, 1), (131, .38, 2), (307, .36, 3)):
        phase = (Y + warp)/N*many + .3*np.sin(X/N*2*np.pi*seed + seed); number = np.floor(phase) % many; wave = phase - np.floor(phase)
        lines_ += share*wave**1.5*(1 - step(.90, 1, wave))*(.35 + .65*np.random.default_rng(seed).random(many)[number.astype(int)].astype(np.float32))
    grown = soft(lines_, .7); ridge = step(.18, .55, grown); swell = cloud(9, 2, 12, 3)
    eaten = step(.52, .8, .55*wide + .3*middle + .22*fine)
    pits = spots(6, 9000, 1.6, 9, where=np.clip(eaten*.9 + .05, 0, 1)); lines = scratches(7, 420, 120)
    crust = eaten*(.55 + .45*step(.3, .7, fine)); height = grown*.24 + .60*swell + .10*wide + .035*fine - pits*.45 - lines*.10 + crust*.16
    cavity = np.clip(soft(height, 9) - height, 0, None)*6
    metal = np.stack([np.full((N, N), v, np.float32) for v in (.27, .185, .078)], -1)*(.55 + .4*middle + .15*fine + .10*ridge)[..., None]
    brown = np.stack([np.full((N, N), v, np.float32) for v in (.022, .026, .035)], -1)*(.6 + .8*fine)[..., None]
    green = np.stack([np.full((N, N), v, np.float32) for v in (.040, .068, .078)], -1)*(.5 + .9*fine)[..., None]
    tarnish = np.clip(step(.28, .72, .6*middle + .4*wide)*.8 + cavity*.5 + .10*(1 - ridge) - .06, 0, 1)
    colour = blend(metal, brown, tarnish*.85); cover = np.clip(crust*step(.35, .75, cloud(8, 3, 40)) + cavity*.35 + pits*.5, 0, 1)
    colour = blend(colour, green, cover*.85); colour *= (1 - np.clip(cavity, 0, .6)*.7)[..., None]; colour += (lines*.10*(1 - cover))[..., None]*np.array([1, .72, .42], np.float32)
    save('bronze', colour, np.clip(.30 + .16*middle + .12*fine + .22*tarnish + .3*cover - lines*.05, 0, 1), np.clip(tarnish*.35 + cover*.8, 0, 1), height, 1.2, .0045)


def nacre():
    """.8 m wide. Shell grew line by line; every line is a little thicker or thinner than the last."""
    wide, middle, fine = cloud(11, 1, 5, 3), cloud(12, 4, 30), cloud(13, 100, 900, .8)
    warp = soft(wide, 20)*330 + middle*26; along = X/N*2*np.pi; across = (Y + warp)/N
    lines = np.zeros((N, N), np.float32)
    for many, share, seed in ((23, .5, 1), (61, .3, 2), (147, .2, 3)):
        phase = across*many + .35*np.sin(along*2 + seed); wave = phase - np.floor(phase); lines += share*(wave**2*(1 - step(.94, 1, wave)))*(.5 + .5*np.sin(np.floor(phase) % many*2.4 + seed*1.7))
    height = lines*.6 + middle*.35 + fine*.05; thick = np.clip(.30 + .55*lines + .45*(wide - .5) + .22*(middle - .5), 0, 1)
    ivory = np.stack([np.full((N, N), v, np.float32) for v in (.60, .52, .40)], -1)*(.78 + .30*middle + .06*fine)[..., None]
    colour = blend(ivory, (.36, .27, .17), step(.30, .85, thick)*.7); specks = spots(14, 700, 1.5, 9); colour = blend(colour, (.20, .14, .085), specks*.55)
    save('nacre', colour, np.clip(.20 + .22*middle + .15*lines + .3*specks, 0, 1), np.clip(thick + specks*.3, 0, 1), height, .8, .0016)


def rock():
    """3 m wide. Lava that froze under water, with bubbles, cracks and the thin living film that covers everything in the sea."""
    wide, middle, fine, dust = cloud(21, 1, 8), cloud(22, 6, 70), cloud(23, 50, 500, 1.3), cloud(24, 300, 1024, .5)
    near, _ = cells(25, 46, 2); bend = bent(near[..., 1] - near[..., 0], (middle - .5)*46 + (fine - .5)*16, (cloud(26, 6, 70) - .5)*46 + (dust - .5)*7)
    open_ = step(.42, .66, cloud(31, 2, 14)); crack = (1 - step(0, 1 + 8*open_, bend))*open_; block = soft(np.minimum(bend, 60)/60, 5)*open_
    ridged = 1 - np.abs(2*bent(middle, (wide - .5)*80, (fine - .5)*14) - 1)
    bubbles = spots(27, 9000, 1.8, 15, 2.2, where=step(.3, .7, wide)*.9 + .1)
    height = .42*wide + .26*block + .24*ridged + .11*fine + .02*dust - .30*bubbles - .35*crack
    cavity = np.clip(soft(height, 14) - height, 0, None)*5
    stone = np.stack([np.full((N, N), v, np.float32) for v in (.066, .068, .066)], -1)*(.45 + .6*fine + .45*middle)[..., None]
    turf = step(.46, .70, .5*cloud(28, 3, 50) + .3*fine + .25*height); crust = step(.60, .72, .7*cloud(29, 4, 40) + .3*middle)*(1 - turf*.7); pale = step(.70, .78, .75*cloud(30, 8, 120) + .25*fine)*(1 - crust)
    colour = blend(stone, (.060, .068, .030), turf*(.45 + .5*dust)); colour = blend(colour, (.150, .098, .088), crust*(.25 + .4*fine)); colour = blend(colour, (.21, .20, .155), pale*.35*(.2 + .9*dust))
    colour *= (1 - np.clip(cavity, 0, .8))[..., None]*(1 - .7*crack)[..., None]*(1 - .55*bubbles)[..., None]
    height = height + turf*(.05 + .10*dust) + crust*.05*(1 + fine)
    save('rock', colour, np.clip(.74 + .2*fine - .22*crust, 0, 1), np.clip(turf + crust*.6, 0, 1), height, 3., .075)


def sand():
    """1 m wide. Every grain is there; most are pale, a few dark, some shine."""
    random = np.random.default_rng(31); count = 1500000; near, which = cells(32, count, 2)
    tone = random.random(count).astype(np.float32); own = tone[which[..., 0]]; dome = np.clip(1 - (near[..., 0]/1.5)**2, 0, 1)
    wide, middle, fine = cloud(33, 1, 7), cloud(34, 5, 50), cloud(35, 40, 300, 1.4)
    pale = np.stack([np.full((N, N), v, np.float32) for v in (.46, .37, .25)], -1)*(.62 + .55*own)[..., None]
    colour = blend(pale, (.30, .19, .10), step(.68, .8, own)*.7); colour = blend(colour, (.045, .042, .040), step(.978, .98, own)*.8); colour = blend(colour, (.66, .59, .47), step(.93, .935, own)*(1 - step(.978, .979, own))*.7)
    shells = spots(36, 110, 3, 11, 2); shard = step(.35, .5, shells); colour = blend(colour, (.56, .49, .39), shard*.7)
    colour *= (.80 + .22*middle + .16*(wide - .5) + .10*dome)[..., None]
    height = .5*wide + .30*middle + .10*fine + .075*dome*(.5 + own) + .08*shells
    save('sand', colour, np.clip(.86 - .3*step(.90, .905, own), 0, 1), step(.965, .97, own) + shard*.3, height, 1., .014)


for name in sys.argv[1:] or ('bronze', 'nacre', 'rock', 'sand'): globals()[name]()

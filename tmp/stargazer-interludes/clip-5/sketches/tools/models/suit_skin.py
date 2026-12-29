"""Paints what grows on the clear skin of the suit: assets/textures/suit-veins.webp and suit-touched.webp. blend.sh light tools/models/suit_skin.py

suit-veins lies on the suit from above: x from -1.15 to 1.15, z from -1.15 (ahead) to 1.25. Red: the ribs, like the veins of a leaf. Green: the
fine net between them. Blue: where ferns of frost grow when a place is cold.
suit-touched is a tile of .5: red scratches, green dirt and old drops, blue soft waves of the skin."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

OUT = Path(__file__).resolve().parents[2]/'assets/textures'; WIDE, HIGH = 2048, 2136; fine = 2; chance = np.random.default_rng(5)
to = lambda x, z: ((x/2.30 + .5)*WIDE*fine, (z + 1.15)/2.40*HIGH*fine)
front = lambda u: -.713 + 1.581*u**1.45; rear = lambda u: .713 + .155*u - .4185*np.sin(np.pi*u)


def drawn(lines):
    image = Image.new('L', (WIDE*fine, HIGH*fine)); pen = ImageDraw.Draw(image)
    for line, wide in lines:
        for (a, b), w in zip(zip(line[:-1], line[1:]), np.broadcast_to(wide, len(line) - 1)): pen.line([to(*a), to(*b)], fill=255, width=max(1, int(round(w*fine))));  x, y = to(*b); r = w*fine/2; pen.ellipse([x - r, y - r, x + r, y + r], fill=255)
    return np.asarray(image.resize((WIDE, HIGH), Image.LANCZOS), np.float32)/255


def wing(side):
    """Twelve ribs from the root to the rim of a wing, and from each of them branches that run together with those of its neighbour."""
    ribs, branches = [], []; t = np.linspace(0, 1, 60)
    for k in range(12):
        share = (k + .5)/12 + chance.uniform(-.012, .012); root = np.array([.15, -.40 + .98*share]); u = 1.10 - .62*abs(share - .16)**.8 - .16*share; ahead = share**.82
        end = np.array([u, (1 - ahead)*(front(min(u, 1)) - .04) + ahead*(rear(min(u, 1)) + .10)]); bend = root*.45 + end*.55 + np.array([.05, (share - .5)*.20 - .05]); ribs.append(((1 - t)**2)[:, None]*root + (2*t*(1 - t))[:, None]*bend + (t**2)[:, None]*end + np.stack([np.sin(t*9 + k), np.cos(t*7 + 2*k)], 1)*.004*t[:, None])
    for a, b in zip(ribs[:-1], ribs[1:]):
        for n, s in enumerate(np.linspace(.08, .97, 13)):
            i, j = (np.array([s + chance.uniform(-.012, .012), s + .055 + chance.uniform(-.012, .012)]).clip(0, .999)*59).astype(int); p, q = (a[i], b[j]) if n % 2 else (b[i], a[j]); m = (p + q)/2 + (a[min(59, i + 3)] - a[i])*.8; v = np.linspace(0, 1, 14)[:, None]; branches.append((1 - v)**2*p + 2*v*(1 - v)*m + v**2*q)
    flip = np.array([side, 1]); return [r*flip for r in ribs], [b*flip for b in branches]


def main():
    main_, small = [], []
    for side in (-1, 1): ribs, branches = wing(side); main_ += [(r, np.linspace(5.0, 2.0, 59)) for r in ribs]; small += [(b, 1.5) for b in branches]
    # Round the body run hoops, a hand apart, and between the two rings of bronze none, for there lies the pack.
    for z in [*np.arange(-1.10, -.50, .072), *np.arange(.66, 1.25, .066)]: x = np.linspace(-.34, .34, 40); main_.append((np.stack([x, z + .10*(np.abs(x)/.34)**2 + chance.uniform(-.004, .004)], 1), 2.6))
    strong, weak = drawn(main_), drawn(small); ribs = np.clip(gaussian_filter(strong, 1.6)*1.25 + .45*gaussian_filter(weak, 1.1)*1.5, 0, 1)
    # The net: borders between cells that are smaller the farther out they lie.
    x, z = np.meshgrid(np.linspace(-1.15, 1.15, WIDE), np.linspace(-1.15, 1.25, HIGH)); seeds = chance.uniform([-1.15, -1.15], [1.15, 1.25], (9000, 2)); far, _ = cKDTree(seeds).query(np.stack([x.ravel(), z.ravel()], 1), k=2, workers=4); net = np.exp(-(((far[:, 1] - far[:, 0])/.0016)**2)).reshape(x.shape); net = gaussian_filter(net, .7)
    Image.fromarray((np.stack([ribs, net, ferns(x.shape)], -1)*255).clip(0, 255).astype(np.uint8)).save(OUT/'suit-veins.webp', quality=90, method=6)
    touched().save(OUT/'suit-touched.webp', quality=88, method=6); print('done')


def ferns(shape):
    """Frost: from many seeds long needles grow, and from each needle smaller ones at sixty degrees."""
    image = Image.new('L', (shape[1]*2, shape[0]*2)); pen = ImageDraw.Draw(image)
    def grow(p, angle, long, depth):
        a = angle; q = p.copy(); n = max(3, int(long/9))
        for i in range(n):
            a += chance.normal(0, .035); r = q + 9*np.array([np.cos(a), np.sin(a)]); pen.line([*q, *r], fill=int(255*(1 - .55*i/n)*(.9 if depth == 0 else .75)), width=max(1, 3 - depth))
            if depth < 2 and i > 0:
                for s in (-1, 1): grow(r, a + s*1.05, long*(.42 if depth == 0 else .34)*(1 - i/n)*chance.uniform(.6, 1.1), depth + 1)
            q = r
    for _ in range(330): p = chance.uniform([0, 0], [shape[1]*2, shape[0]*2]); a = chance.uniform(0, 6.28); [grow(p.copy(), a + k*1.05 + chance.normal(0, .15), chance.uniform(120, 330), 0) for k in range(chance.integers(1, 4))]
    out = np.asarray(image.resize(shape[::-1], Image.LANCZOS), np.float32)/255; return np.clip(out + .30*gaussian_filter(out, 5), 0, 1)


def touched(n=1024):
    image = Image.new('L', (n*2, n*2)); pen = ImageDraw.Draw(image)
    for _ in range(420):
        p, a, long = chance.uniform(0, n*2, 2), chance.normal(.4, .8), chance.exponential(110); q = p + long*np.array([np.cos(a), np.sin(a)]); tone = int(chance.uniform(40, 255))
        for dx in (-2*n, 0, 2*n):
            for dy in (-2*n, 0, 2*n): pen.line([p[0] + dx, p[1] + dy, q[0] + dx, q[1] + dy], fill=tone, width=1 if chance.random() < .85 else 2)
    scratches = np.asarray(image.resize((n, n), Image.LANCZOS), np.float32)/255; noise = lambda s: (lambda g: (g - g.min())/np.ptp(g))(gaussian_filter(chance.standard_normal((n, n)), s, mode='wrap')); dirt = np.clip((noise(3)*.5 + noise(14)*.8 - .78)*4, 0, 1)*noise(1.2)
    return Image.fromarray((np.stack([scratches, dirt, noise(38)], -1)*255).astype(np.uint8))


main()

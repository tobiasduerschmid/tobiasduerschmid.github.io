# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "pillow"]
# ///
"""Run uv run scripts/voidbound-textures/passage.py to make the passage textures.

passage-walls.webp is quilted from the gas in rift.webp, without its bright
mouth, so that it repeats along the course and around it. passage-net.webp is
computed: a net of light like the one on the floor of a pool.
"""
from pathlib import Path

import numpy as np
from PIL import Image

ASSETS = Path(__file__).resolve().parents[2] / 'assets/voidbound'
WIDTH, HEIGHT = 2048, 1536
PATCH, OVERLAP = 512, 190
STEP = PATCH - OVERLAP
CANDIDATES = 700
LUMA = np.array([.3, .55, .15], np.float32)


def cooled(gas):
    """Turn the gold of the mouth into crimson and violet."""
    red, green, blue = gas[..., 0], gas[..., 1], gas[..., 2]
    gold = np.clip(3.5 * (green - blue) / np.maximum(red, .05), 0, 1)[..., None]
    luma = (gas @ LUMA)[..., None]
    light = np.clip(luma * 1.5, 0, 1)
    cold = luma * ((1 - light) * np.array([1.7, .36, 1.]) + light * np.array([1.15, .72, 1.45]))
    return gas * (1 - gold) + cold.astype(np.float32) * gold


def load_sources():
    """Two regions of the painting at several sizes, so motifs do not repeat."""
    rift = Image.open(ASSETS / 'rift.webp').convert('RGB')
    left = rift.crop((0, 0, 1010, 941))
    low = rift.crop((880, 395, 1672, 941)).transpose(Image.FLIP_LEFT_RIGHT)
    sources = []
    for part, scale in ((left, .8), (left, 1.), (left, 1.25), (low, 1.), (low, 1.3)):
        resized = part.resize((round(part.width * scale), round(part.height * scale)), Image.LANCZOS)
        gas = np.asarray(resized).astype(np.float32) / 255
        gas = cooled(gas) if part is low else gas * .55 + cooled(gas) * .45
        sources.append((gas, gas @ LUMA, part is low, scale))
    return sources


def distance(start, steps):
    """How far each pixel lies from the nearest zero, by repeated relaxation."""
    field = start
    for _ in range(steps):
        p = np.pad(field, 1, mode='edge')
        near = np.minimum.reduce([p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]]) + 1
        closer = np.minimum(near, field)
        if (closer == field).all():
            break
        field = closer
    return field


def distance_to_rim(size):
    """Distance to the outside of a square patch."""
    index = np.arange(size)
    side = np.minimum(index, size - 1 - index) + 1
    return np.minimum(side[:, None], side[None, :]).astype(np.float32)


def enlarged(field):
    return np.asarray(Image.fromarray(field.astype(np.float32), mode='F').resize((PATCH, PATCH), Image.BICUBIC))


def blur(field, reach):
    kernel = np.hanning(2 * reach + 3)[1:-1]
    kernel /= kernel.sum()
    for axis in (0, 1):
        padding = [(reach, reach) if i == axis else (0, 0) for i in range(field.ndim)]
        moved = np.moveaxis(np.pad(field, padding, mode='edge'), axis, 0)
        flat = moved.reshape(moved.shape[0], -1)
        total = np.zeros((moved.shape[0] - 2 * reach, flat.shape[1]), np.float32)
        for i, weight in enumerate(kernel):
            total += weight * flat[i:i + total.shape[0]]
        field = np.moveaxis(total.reshape((-1,) + moved.shape[1:]), 0, axis)
    return field


def choose(rng, sources, old, have, place, used):
    """The patch that continues its neighbours and does not repeat one nearby."""
    best = None
    for _ in range(CANDIDATES):
        gas, luma, is_low, scale = sources[int(rng.integers(len(sources)))]
        if gas.shape[0] <= PATCH or gas.shape[1] <= PATCH:
            continue
        y = int(rng.integers(0, gas.shape[0] - PATCH))
        x = int(rng.integers(0, gas.shape[1] - PATCH))
        patch = gas[y:y + PATCH, x:x + PATCH]
        home = ((x + PATCH / 2) / scale, (y + PATCH / 2) / scale)
        cost = 0
        for low, other, (px, py) in used:
            if low != is_low:
                continue
            same = max(0, 1 - np.hypot(other[0] - home[0], other[1] - home[1]) / 300)
            dx, dy = abs(px - place[0]), abs(py - place[1])
            gap = np.hypot(min(dx, WIDTH - dx), min(dy, HEIGHT - dy))
            cost += .03 * same * (1 + 2 * max(0, 1 - gap / 900))
        if have.any():
            cost += ((patch - old)[::4, ::4] ** 2).sum(-1)[have[::4, ::4]].mean()
        # Avoid patches that are almost black.
        cost += .5 * max(0, .12 - luma[y:y + PATCH:4, x:x + PATCH:4].mean())
        if best is None or cost < best[0]:
            best = (cost, patch, is_low, home)
    return best[1:]


def join(old, patch, have):
    """Blend fine detail in a narrow seam and broad light in a wide one."""
    rim = distance_to_rim(PATCH // 4)
    owned = distance(np.where(have[::4, ::4], 1e4, 0).astype(np.float32), 200)
    if have.all():
        share = enlarged(np.clip(rim / 40, 0, 1))
    else:
        share = enlarged(rim / (rim + np.minimum(owned, 1e3) + .01))
    # The brighter cloud overlaps the darker one.
    lead = np.clip(blur(patch.sum(-1), 5) - blur(old.sum(-1), 5), -.6, .6)
    inside = np.clip(share, 0, 1)
    mask = (share + 1.4 * lead * inside * (1 - inside) > .5).astype(np.float32)
    mask[~have] = 1
    known = have[..., None]
    edge = np.where(known, np.clip(enlarged(rim) / 10, 0, 1)[..., None], 1)
    fine = np.where(known, blur(mask, 5)[..., None], 1) * edge
    wide = np.where(known, blur(mask, 40)[..., None], 1) * edge
    filled = np.where(known, old, patch)
    old_light, new_light = blur(filled, 24), blur(patch, 24)
    light = old_light * (1 - wide) + new_light * wide
    detail = (filled - old_light) * (1 - fine) + (patch - new_light) * fine
    return np.where(known, light + detail, patch)


def quilt(seed):
    rng = np.random.default_rng(seed)
    sources = load_sources()
    walls = np.zeros((HEIGHT, WIDTH, 3), np.float32)
    done = np.zeros((HEIGHT, WIDTH), bool)
    used = []
    columns, rows = round(WIDTH / STEP), round(HEIGHT / STEP)
    for row in range(rows):
        for column in range(columns):
            y0 = round(row * HEIGHT / rows)
            x0 = (round(column * WIDTH / columns) + (row % 2) * STEP // 2) % WIDTH
            place = np.ix_((np.arange(PATCH) + y0) % HEIGHT, (np.arange(PATCH) + x0) % WIDTH)
            old, have = walls[place], done[place]
            patch, is_low, home = choose(rng, sources, old, have, (x0, y0), used)
            used.append((is_low, home, (x0, y0)))
            walls[place] = join(old, patch, have)
            done[place] = True
    return walls.clip(0, 1)


def evened(walls):
    """The same broad brightness all along the course.

    Otherwise a dark or bright stretch of paint passing by would work against
    the light that builds up during the count.
    """
    luma = walls @ LUMA
    around, along = np.fft.fftfreq(HEIGHT)[:, None], np.fft.fftfreq(WIDTH)[None]
    # Gaussian blur, wide around the course and narrower along it, periodic.
    soften = np.exp(-2 * np.pi ** 2 * ((around * 350) ** 2 + (along * 110) ** 2))
    broad = np.fft.ifft2(np.fft.fft2(luma) * soften).real
    return (walls * (luma.mean() / broad)[..., None]).clip(0, 1).astype(np.float32)


def wave(cells, seed, x, y):
    """Smooth noise that repeats after one picture."""
    grid = np.random.default_rng(seed).random((cells, cells))
    x, y = x * cells, y * cells
    ix, iy = np.floor(x).astype(int), np.floor(y).astype(int)
    u, v = x - ix, y - iy
    u, v = (t ** 3 * (t * (6 * t - 15) + 10) for t in (u, v))
    at = lambda dy, dx: grid[(iy + dy) % cells, (ix + dx) % cells]
    return (at(0, 0) * (1 - u) + at(0, 1) * u) * (1 - v) + (at(1, 0) * (1 - u) + at(1, 1) * u) * v


def cell_edge(count, seed, x, y):
    """Zero on the borders of irregular cells, which form the threads."""
    points = np.random.default_rng(seed).random((count, count, 2))
    gx, gy = x * count, y * count
    ix, iy = np.floor(gx).astype(int), np.floor(gy).astype(int)
    gaps = []
    for j in range(-2, 3):
        for i in range(-2, 3):
            point = points[(iy + j) % count, (ix + i) % count]
            gaps.append(np.hypot(ix + i + point[..., 0] - gx, iy + j + point[..., 1] - gy))
    nearest = np.sort(np.array(gaps), 0)
    return nearest[1] - nearest[0]


def light_net(size=512):
    y, x = np.mgrid[0:size, 0:size] / size
    noise = lambda cells, seed: wave(cells, seed, x, y)
    bent_x = x + .16 * (noise(4, 1) - .5) + .045 * (noise(9, 5) - .5)
    bent_y = y + .16 * (noise(4, 2) - .5) + .045 * (noise(9, 6) - .5)
    coarse, fine = cell_edge(7, 11, bent_x, bent_y), cell_edge(15, 12, bent_x, bent_y)
    net = .85 * np.exp(-coarse / .055) + .35 * np.exp(-coarse / .22)
    net += .35 * np.exp(-fine / .09) * np.exp(-coarse / .5)
    return np.clip(net * (.45 + 1.1 * noise(5, 9)), 0, 1)


def save(picture, name, quality):
    Image.fromarray((picture * 255).astype(np.uint8)).save(ASSETS / name, quality=quality, method=6)


if __name__ == '__main__':
    save(evened(quilt(seed=7)), 'passage-walls.webp', 80)
    save(light_net(), 'passage-net.webp', 80)

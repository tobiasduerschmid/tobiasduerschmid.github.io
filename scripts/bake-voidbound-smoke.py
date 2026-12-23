"""Let smoke rise from a leak and keep one plume as a loop of small pictures.

The engine bay needs smoke that billows, curls and thins out like real smoke, at any
moment of the film and in light that changes. So this solves the motion of hot air in a
box once, and looks at the smoke in it under two lights. The film then only has to colour
and add them.

Writes assets/voidbound/smoke.webp: COLUMNS x ROWS pictures in the order of time, the last
one leading back to the first. Red is the light that comes from behind on the right, green
the same from the left, blue how much the smoke hides, all three as square roots.
Needs numpy and Pillow; run it from the repository root:
  python3 scripts/bake-voidbound-smoke.py
"""
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

COLUMNS, ROWS = 16, 8
CELL = 120, 200
FRAMES = COLUMNS*ROWS
# Pictures at the end of the loop that dissolve into what came before it.
OVERLAP = 14


# In each picture: how strongly heat lifts the air and a draft leans the plume, in
# widths of the box, and the shares by which smoke thins out and heat is lost.
LIFT, DRAFT, THIN, COOL = .0083, .00008, .018, .048
# How much of the small curls to keep alive that carrying smooths away.
CURL = .06


class Air:
    """Hot smoke in a box of SHAPE cells: across, up and towards the camera."""

    def __init__(self, shape, seed):
        self.shape = shape
        # Steps in each picture, so that nothing crosses more than two cells at once.
        self.steps = max(1, round(shape[0]/24))
        self.random = np.random.default_rng(seed)
        self.speed = [np.zeros(shape, 'float32') for _ in range(3)]
        self.smoke = np.zeros(shape, 'float32')
        self.heat = np.zeros(shape, 'float32')
        self.at = np.meshgrid(*(np.arange(n, dtype='float32') for n in shape), indexing='ij')
        waves = [np.fft.fftfreq(n)*2*np.pi for n in shape[:2]]+[np.fft.rfftfreq(shape[2])*2*np.pi]
        self.waves = [k.astype('float32') for k in np.meshgrid(*waves, indexing='ij')]
        self.length = sum(k*k for k in self.waves)
        self.length[0, 0, 0] = 1
        self.size = shape[0]
        self.pool = ThreadPoolExecutor(6)
        # The box is closed by air that comes to rest, so nothing returns through its walls.
        across, up, deep = (a/(n-1) for a, n in zip(self.at, shape))
        wall = np.minimum.reduce([across, 1-across, deep, 1-deep, (1-up)*1.4, up*3+.02])
        self.calm = np.clip(wall/.09, 0, 1)**.5
        # Smoke that comes near them has left the picture.
        edge = np.minimum.reduce([across, 1-across, deep, 1-deep, (1-up)*.75])/.24
        self.leaves = 1-np.clip(edge, 0, 1)**.7
        self.time = 0.
        self.phases = self.random.uniform(0, 2*np.pi, (9, 4))

    def carried(self, field, back):
        """FIELD at the places BACK, given as cells and shares."""
        (x, y, z), (X, Y, Z), (fx, fy, fz) = back
        near = (1-fz)*((1-fy)*((1-fx)*field[x, y, z]+fx*field[X, y, z])+fy*((1-fx)*field[x, Y, z]+fx*field[X, Y, z]))
        return near+fz*((1-fy)*((1-fx)*field[x, y, Z]+fx*field[X, y, Z])+fy*((1-fx)*field[x, Y, Z]+fx*field[X, Y, Z]))

    def places(self, sign):
        cells, following, shares = [], [], []
        for at, speed, n in zip(self.at, self.speed, self.shape):
            place = np.clip(at-sign*speed, 0, n-1.001)
            low = place.astype('int32')
            cells.append(low)
            following.append(low+1)
            shares.append(place-low)
        return cells, following, shares

    def sharply(self, field, back, forth):
        """Carry FIELD and give back what one step of carrying blurs."""
        once = self.carried(field, back)
        fixed = once+.5*(field-self.carried(once, forth))
        (x, y, z), (X, Y, Z), _ = back
        corners = [field[a, b, c] for a in (x, X) for b in (y, Y) for c in (z, Z)]
        return np.clip(fixed, np.minimum.reduce(corners), np.maximum.reduce(corners))

    def source(self):
        n = self.size
        t = self.time
        # The leak breathes: it sways, and spits now here and now there.
        x = .5+.035*np.sin(.031*t+self.phases[0, 0])+.02*np.sin(.083*t+self.phases[0, 1])
        out = np.zeros(self.shape, 'float32')
        for i, (a, b, c, d) in enumerate(self.phases[1:]):
            strength = .5+.5*np.sin((.035+.013*i)*t+a)
            spot = (x+.075*np.sin(b+.021*t*(1+.3*i)))*n, (.09+.02*np.sin(c))*n, self.shape[2]/2+.075*n*np.sin(d+.017*t)
            away = sum((at-s)**2 for at, s in zip(self.at, spot))
            out += strength**2*np.exp(-away/(.042*n)**2)
        return np.minimum(out, 1.3)

    def step(self):
        source = self.source()
        self.smoke += .32/self.steps*source*(1.4-self.smoke).clip(0)
        self.heat += .4/self.steps*source*(1.2-self.heat).clip(0)
        u, v, w = self.speed
        v += LIFT*self.size/self.steps**2*self.heat
        u += DRAFT*self.size/self.steps**2*self.smoke
        d = lambda f, axis: .5*(np.roll(f, -1, axis)-np.roll(f, 1, axis))
        curl = d(w, 1)-d(v, 2), d(u, 2)-d(w, 0), d(v, 0)-d(u, 1)
        strength = np.sqrt(sum(c*c for c in curl))
        slope = [d(strength, axis) for axis in range(3)]
        steep = np.sqrt(sum(s*s for s in slope))+1e-5
        n = [s/steep for s in slope]
        self.speed = [u+CURL*(n[1]*curl[2]-n[2]*curl[1]), v+CURL*(n[2]*curl[0]-n[0]*curl[2]),
                      w+CURL*(n[0]*curl[1]-n[1]*curl[0])]
        self.speed = [s*self.calm for s in self.speed]
        # Air cannot be squeezed: take out the part of the motion that would.
        parts = list(self.pool.map(np.fft.rfftn, self.speed))
        squeezed = sum(k*p for k, p in zip(self.waves, parts))/self.length
        self.speed = list(self.pool.map(lambda kp: np.fft.irfftn(kp[1]-kp[0]*squeezed, self.shape, (0, 1, 2)).astype('float32'), zip(self.waves, parts)))
        back, forth = self.places(1), self.places(-1)
        jobs = [self.pool.submit(self.carried, s, back) for s in self.speed]
        jobs += [self.pool.submit(self.sharply, f, back, forth) for f in (self.smoke, self.heat)]
        *self.speed, self.smoke, self.heat = [job.result() for job in jobs]
        self.smoke *= 1-(THIN+.28*self.leaves)/self.steps
        self.heat *= 1-COOL/self.steps
        self.time += 4/self.steps


def shifted(a, by):
    """A picture moved by a share of a cell along both of its sides."""
    for axis, s in enumerate(by):
        whole = int(np.floor(s))
        a = (1-(s-whole))*np.roll(a, whole, axis)+(s-whole)*np.roll(a, whole+1, axis)
    return a


def lit(smoke, towards, thick):
    """How much light from the direction TOWARDS reaches each cell."""
    side = np.sign(towards[0])
    order = range(smoke.shape[0]) if side < 0 else range(smoke.shape[0]-1, -1, -1)
    slant = [-t/abs(towards[0]) for t in towards[1:]]
    stride = np.linalg.norm(towards)/abs(towards[0])
    depth = np.zeros(smoke.shape[1:], 'float32')
    light = np.empty_like(smoke)
    for i in order:
        depth = shifted(depth, slant)+.5*thick*stride*smoke[i]
        light[i] = np.exp(-depth)
        depth = depth+.5*thick*stride*smoke[i]
    return light


def seen(smoke, unit):
    """What the camera sees: both lights and how much the smoke hides."""
    thick = 17*unit
    lights = [lit(smoke, towards, 1.75*thick) for towards in ((.72, .5, -.55), (-.72, .5, -.55))]
    clear = np.ones(smoke.shape[:2], 'float32')
    sent = [np.zeros_like(clear) for _ in lights]
    for k in range(smoke.shape[2]-1, -1, -1):
        hides = 1-np.exp(-thick*smoke[..., k])
        for picture, light in zip(sent, lights):
            picture += clear*hides*light[..., k]
        clear *= 1-hides
    return np.stack([*sent, 1-clear], -1)


def framed(picture):
    """The picture upright, at the size of a cell, fading out before its border."""
    channels = [Image.fromarray(picture[..., i].T[::-1]).resize(CELL, Image.BICUBIC) for i in range(3)]
    small = np.clip(np.stack([np.asarray(c) for c in channels], -1), 0, 1)
    across = np.abs(np.linspace(-1, 1, CELL[0]))[None, :, None]
    down = np.linspace(0, 1, CELL[1])[:, None, None]
    return small*np.clip((1-across)/.14, 0, 1)*np.clip(down/.16, 0, 1)*np.clip((.96-down)/.07, 0, 1)


def bake(across, seed, warm):
    shape = across, across*CELL[1]//CELL[0], across*2//3
    air, pictures = Air(shape, seed), []
    for i in range(warm+FRAMES+OVERLAP):
        for _ in range(air.steps):
            air.step()
        if i >= warm:
            pictures.append(framed(seen(air.smoke, 1/across)))
        if i % 20 == 0:
            print(i, 'fastest', round(float(max(np.abs(s).max() for s in air.speed)), 2), 'smoke', round(float(air.smoke.sum())), flush=True)
    # What follows the loop dissolves into its beginning.
    loop = pictures[OVERLAP:]
    for i in range(OVERLAP):
        share = (i+.5)/OVERLAP
        share = share*share*(3-2*share)
        loop[FRAMES-OVERLAP+i] = (1-share)*loop[FRAMES-OVERLAP+i]+share*pictures[i]
    return loop


def atlas(loop):
    # Where air shears, carrying leaves stripes as fine as the cells. Even them out.
    loop = [.25*np.roll(a, 1, 1)+.5*a+.25*np.roll(a, -1, 1) for a in loop]
    rows = [np.concatenate(loop[r*COLUMNS:(r+1)*COLUMNS], 1) for r in range(ROWS)]
    return Image.fromarray(np.round(255*np.sqrt(np.concatenate(rows))).astype('uint8'))


if __name__ == '__main__':
    fine = int(sys.argv[1]) if len(sys.argv) > 1 else 96
    out = sys.argv[2] if len(sys.argv) > 2 else 'assets/voidbound/smoke.webp'
    loop = bake(fine, 7, 90)
    if len(sys.argv) > 3: np.save(sys.argv[3], np.stack(loop))
    atlas(loop).save(out, quality=84, method=6)

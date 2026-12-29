# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "pillow"]
# ///
"""Lay mist, glowing threads, dust and a few stars over each other: the sky behind Stargazer's star.

The second of two steps, after paint.mjs has written the layers to a folder. Run it from the repository root:
  uv run scripts/voidbound-veil/compose.py /tmp/veil
It writes assets/voidbound/space.webp, or the file named after the folder. The same layers give the same
picture to the byte. Lengths in settings.json and here that are not places are pixels of a picture 1760 wide.
For layers made with --fine append --fine here too. This writes retina/space.webp.

settings.json holds for each front, beside what paint.mjs needs:
  blur, amount    how far it is out of focus, and how bright it is
  beforeDust      whether it stands before the far dust
and in "look" the colours of oxygen, hydrogen and sulfur, those of the mist, how much mist and dust there is,
the lane of thick dust along the band, and the bloom as pairs of radius and strength.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ASSET = HERE.parents[1] / 'assets/voidbound/space.webp'
DRAWN_AT = 1760


def colour(*parts):
    return np.array(parts, np.float32)


def shrink(picture, k):
    """The average of each k by k pixels."""
    rows, columns = picture.shape[0] // k, picture.shape[1] // k
    return picture.reshape(rows, k, columns, k, -1).mean((1, 3))


def box_blur(picture, reach, axis):
    size = 2 * reach + 1
    padded = np.pad(picture, [(reach + 1, reach) if i == axis else (0, 0) for i in range(3)], mode='edge')
    total = np.cumsum(padded, axis, dtype=np.float64)
    last = total.shape[axis]
    return ((np.take(total, np.arange(size, last), axis) - np.take(total, np.arange(0, last - size), axis)) / size).astype(np.float32)


def blur(picture, radius):
    """Three box blurs, which come close to a Gaussian. Wide ones work on a smaller copy."""
    if picture.ndim == 2:
        return blur(picture[..., None], radius)[..., 0]
    height, width = picture.shape[:2]
    k = max(1, int(radius // 8))
    small = shrink(np.pad(picture, ((0, -height % k), (0, -width % k), (0, 0)), mode='edge'), k) if k > 1 else picture
    reach = max(1, int(round(radius / k * .62)))
    for _ in range(3):
        for axis in (0, 1):
            small = box_blur(small, reach, axis)
    if k == 1:
        return small
    full = (small.shape[1] * k, small.shape[0] * k)
    channels = [np.asarray(Image.fromarray(small[..., i]).resize(full, Image.BICUBIC)) for i in range(small.shape[2])]
    return np.stack(channels, -1)[:height, :width]


class Veil:
    """The layers of one folder, and the places of their pixels."""

    def __init__(self, folder, settings):
        self.folder, self.settings, self.look = folder, settings, settings['look']
        self.width, self.height = settings['size']
        self.unit = self.width / DRAWN_AT
        y, x = np.mgrid[0:self.height, 0:self.width].astype(np.float32)
        self.x, self.y = x / self.width * settings['extent'][0], 1 - y / self.height
        star = settings['star']
        self.from_star = np.hypot(self.x - star[0], (self.y - star[1]) * 1.15)

    def layer(self, name):
        """The graphics card starts at the lowest row, a picture at the highest."""
        return np.fromfile(self.folder / name, np.float32).reshape(self.height, self.width, 4)[::-1].copy()

    def threads(self):
        """The light of the fronts behind the far dust, that of those before it, and how much gas glows anywhere."""
        behind, before = np.zeros((2, self.height, self.width, 3), np.float32)
        total = np.zeros((self.height, self.width), np.float32)
        colours = np.array(self.look['gasColours'], np.float32) * self.look['threads']
        for i, front in enumerate(self.settings['fronts'], 1):
            light = self.layer(f'front-{i}.f32')[..., :3]
            # Out of focus, with a halo.
            radius = front['blur'] * self.unit * self.settings.get('blur', 1)
            light = blur(light, radius) * .62 + blur(light, radius * 3.2) * .38
            # As on film, faint threads stay visible beside the bright ones.
            light = np.arcsinh(light * 1.1) / np.arcsinh(7.7)
            into = before if front['beforeDust'] else behind
            into += np.einsum('hwk,kj->hwj', light, colours) * front['amount']
            total += light.sum(-1) * front['amount']
        return behind, before, total

    def haze(self, mist, other, passed):
        """The mist glows where the fronts have passed, and around the star."""
        look = self.look
        hot = np.exp(-(self.from_star / .50) ** 2)
        body = np.clip(mist / np.percentile(mist, 55), 0, 4) ** look['billow']
        glow = np.clip(.80 * passed + .50 * hot + look['mistEverywhere'], 0, 1.6) * body
        teal, violet, rose = [colour(*look['mistColours'][name]) for name in ('teal', 'violet', 'rose')]
        hot, rosy = hot[..., None], np.clip(.5 + 1.1 * other, 0, 1)[..., None]
        tone = teal * (.30 + .70 * hot) + violet * (1 - .8 * hot) * (1 - rosy) + rose * rosy * (1 - .85 * hot)
        return glow[..., None] * tone * look['mist']

    def dust(self, near, far, other, passed):
        """How thick the near and the far dust are. The star has blown its surroundings clear."""
        lane = self.look['lane']
        thick = np.exp(-((self.y - lane['height'] - lane['slope'] * self.x - .12 * other) / lane['width']) ** 2)
        clear = 1 - np.exp(-(self.from_star / .20) ** 2) * .85
        near = (near / np.percentile(near, 75)) ** .9 * self.look['nearDust'] * (.22 + thick) * clear
        far = (far / np.percentile(far, 75)) ** .9 * self.look['farDust'] * (.45 + .55 * np.clip(passed, 0, 1)) * clear
        return near, far

    def scene(self):
        """All the light that reaches us, before it is exposed."""
        near, far, mist, other = np.moveaxis(self.layer('mist.f32'), -1, 0)
        behind, before, total = self.threads()
        passed = blur(total, 48 * self.unit)
        passed = passed / np.percentile(passed, 97)
        haze = self.haze(mist, other, passed)
        near, far = self.dust(near, far, other, passed)
        # The lower left corner stays dark.
        corner = (1 - .6 * np.exp(-(self.x / .34) ** 2 - (self.y / .36) ** 2))[..., None]
        behind, before, haze = behind * corner, before * corner, haze * corner
        # Dust swallows blue light first.
        swallowed = colour(.74, 1, 1.28)
        through_near, through_far = [np.exp(-thick[..., None] * swallowed) for thick in (near, far)]
        light = (behind * (.25 + .75 * through_far) + haze * through_far) * through_near
        light = light + before * (.30 + .70 * through_near) + colour(.0045, .006, .014)
        # The skin of a dust cloud glows where light reaches it.
        skin = (near * np.exp(-1.5 * near))[..., None]
        return light + skin * np.clip(blur(light, 22 * self.unit), 0, 1) * colour(1.5, .75, .42)

    def expose(self, light):
        bloom = self.look['bloom']
        wide = sum(blur(light, radius * self.unit) * strength for radius, strength in bloom)
        light = (light * (1 - sum(strength for _, strength in bloom) * .5) + wide) * self.look['exposure']
        # The brightest channel sets the exposure of all three, so that the colours last.
        # Only what is far too bright burns out towards white.
        peak = light.max(-1, keepdims=True)
        light = light * (1 - np.exp(-peak)) / np.maximum(peak, 1e-5)
        light = light + (light.max(-1, keepdims=True) - light) * np.clip((peak - 1.2) * .3, 0, .5)
        return np.clip(light, 0, 1)


def star_light(dx, dy, bright):
    """A core, a halo and the four spikes of a telescope, slightly turned."""
    away = np.hypot(dx, dy)
    along, across = dx * .993 + dy * .12, -dx * .12 + dy * .993
    disc = np.exp(-(away / .75) ** 2) * 1.7 + .22 * np.exp(-away / 2.1) + .045 * np.exp(-away / (7 * bright + 2))
    reach = 7.5 * bright + 1
    spikes = np.exp(-(across / .46) ** 2 - abs(along) / reach) + np.exp(-(along / .46) ** 2 - abs(across) / reach)
    return bright * disc + bright * .26 * spikes


def star_tint(kind):
    if kind < .26:
        return np.array([1, .74, .54])
    return np.array([.68, .81, 1]) if kind > .66 else np.array([1, .94, .88])


def add_stars(picture, settings, rng):
    """The brightest stars. The game draws the countless faint ones itself, as fine as the screen."""
    height, width = picture.shape[:2]
    unit = width / DRAWN_AT
    left = settings['stars']['count']
    while left:
        x, y = rng.uniform(0, width), rng.uniform(0, height * .93)
        kind = rng.uniform()
        # Many are faint and few are bright.
        bright = .30 * (1.9 / .30) ** (rng.uniform() ** 2.3)
        # None stands beside our own star.
        if np.hypot(x / width * settings['extent'][0] - settings['star'][0], 1 - y / height - settings['star'][1]) < .16:
            continue
        left -= 1
        reach = int((10 + 42 * bright) * unit) + 2
        x0, x1 = max(0, int(x) - reach), min(width, int(x) + reach + 1)
        y0, y1 = max(0, int(y) - reach), min(height, int(y) + reach + 1)
        rows, columns = np.mgrid[y0:y1, x0:x1].astype(np.float32)
        light = star_light((columns - x) / unit, (rows - y) / unit, bright)[..., None]
        glow = light * (star_tint(kind) * .8 + .2 + np.clip(light - 1, 0, 1))
        patch = picture[y0:y1, x0:x1]
        picture[y0:y1, x0:x1] = 1 - (1 - patch) * np.exp(-1.5 * glow)


def eight_bits(picture, grain):
    """Grain finer than one step hides the steps in the dark parts."""
    return np.clip(picture * 255 + grain, 0, 255).astype(np.uint8)


def main():
    files = [arg for arg in sys.argv[1:] if arg != '--fine']
    if not 1 <= len(files) <= 2:
        sys.exit(__doc__)
    settings = json.loads((HERE / 'settings.json').read_text())
    target = ASSET
    if '--fine' in sys.argv:
        fine = settings['fine']
        settings = {**settings, **fine, 'look': {**settings['look'], **fine['look']}}
        target = ASSET.parent / 'retina' / ASSET.name
    if len(files) == 2:
        target = Path(files[1])
    veil = Veil(Path(files[0]), settings)
    gas = veil.expose(veil.scene())
    grain = np.random.default_rng(1).random((veil.height, veil.width, 1), dtype=np.float32) - .5
    # The stars go onto the finished 8-bit gas. That keeps the asset the same to the byte.
    picture = eight_bits(gas, .5 + grain * .9).astype(np.float32) / 255
    rng = np.random.default_rng(settings['stars']['seed'])
    add_stars(picture, settings, rng)
    Image.fromarray(eight_bits(picture, rng.random((veil.height, veil.width, 1)) * .98)).save(target, quality=settings['quality'], method=6)
    print(f'{target}: {veil.width} × {veil.height}, {target.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()

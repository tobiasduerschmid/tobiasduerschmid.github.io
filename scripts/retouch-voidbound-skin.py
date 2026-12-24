# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "pillow"]
# ///
"""Take the curls out of the skin in the sheet of portraits.

The generator that painted the crew drew a few small whorls on bare skin, like
fingerprints: on a chin, between the brows, beside a nose. In a close-up they
read as damage. Each spot below keeps its light and its colour and gets the
pores of a clean patch of the same face, as strong as they are around the spot.

    uv run scripts/retouch-voidbound-skin.py --input painted.png --output assets/voidbound/crew.webp

Run it on the sheet as it was painted, or the edges of the spots wear out.
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image

SHEET = Path(__file__).resolve().parents[1] / 'assets/voidbound/crew.webp'

# Every spot is an ellipse [x, y, width, height, turned by degrees] in pixels of
# the sheet, half the size. A clean patch is [left, top, right, bottom].
FACES = {
    'Mara': {'clean': [334, 344, 394, 402], 'spots': [
        [482, 403, 26, 17, 0], [514, 303, 15, 11, 20], [389, 252, 13, 10, -25],
        [437, 166, 24, 15, 0], [446, 189, 8, 11, 0]]},
    'Malik': {'clean': [1790, 226, 1844, 280], 'spots': [
        [1951, 409, 21, 17, 0], [1912, 166, 20, 15, 0], [1868, 246, 11, 11, 0]]},
}
# Coarser than this is light, finer is skin. Pixels.
FINE = 3.6
# A spot melts into its surroundings over this many pixels.
MELT = 6.


def blurred(image, sigma):
    reach = int(np.ceil(3 * sigma))
    brush = np.exp(-np.arange(-reach, reach + 1) ** 2 / (2 * sigma * sigma))
    brush /= brush.sum()
    for axis in (0, 1):
        pad = [(0, 0)] * image.ndim
        pad[axis] = (reach, reach)
        image = np.apply_along_axis(lambda line: np.convolve(line, brush, 'valid'), axis, np.pad(image, pad, 'edge'))
    return image


def pores(patch, size, turns):
    """The fine structure of a patch with its middle in the middle of a square."""
    fine = np.rot90(patch / blurred(patch, FINE) - 1, turns)
    # The patch is as large as the largest spot. Outside it nothing shows, but
    # the numbers have to go on, so mirror them.
    def fold(count):
        i = np.arange(size) - size // 2 + count // 2
        return np.where((i // count) % 2 == 0, i % count, count - 1 - i % count)
    return fine[np.ix_(fold(fine.shape[0]), fold(fine.shape[1]))]


def retouch(sheet, clean, spots):
    left, top, right, bottom = clean
    patch = sheet[top:bottom, left:right].copy()
    for number, (x, y, across, down, degrees) in enumerate(spots):
        reach = int(max(across, down) + 4 * MELT)
        area = (slice(y - reach, y + reach), slice(x - reach, x + reach))
        there = sheet[area]
        v, u = np.mgrid[-reach:reach, -reach:reach].astype(float)
        angle = np.radians(degrees)
        a, b = u * np.cos(angle) + v * np.sin(angle), v * np.cos(angle) - u * np.sin(angle)
        # Distance from the rim of the ellipse in pixels, about.
        inside = (1 - np.hypot(a / across, b / down)) * min(across, down)
        cover = np.clip(inside / MELT + .5, 0, 1)
        cover = (cover * cover * (3 - 2 * cover))[..., None]
        light = blurred(there, FINE)
        structure = pores(patch, 2 * reach, number)
        around = (inside < -MELT) & (inside > -3 * MELT)
        fine = there.mean(2) / np.maximum(light.mean(2), 1) - 1
        # Freckles and hairs around the spot do not count, so take the middle half.
        spread = lambda values: np.subtract(*np.percentile(values, [75, 25]))
        strength = min(1., .9 * spread(fine[around]) / spread(structure.mean(2)))
        sheet[area] = there * (1 - cover) + light * (1 + strength * structure) * cover
    return sheet


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--input', type=Path, required=True)
    parser.add_argument('--output', type=Path, default=SHEET)
    args = parser.parse_args()
    sheet = np.asarray(Image.open(args.input).convert('RGB')).astype(float)
    for face in FACES.values():
        sheet = retouch(sheet, face['clean'], face['spots'])
    options = {'quality': 98, 'method': 6} if args.output.suffix == '.webp' else {}
    Image.fromarray(np.clip(np.rint(sheet), 0, 255).astype('uint8')).save(args.output, **options)


if __name__ == '__main__':
    main()

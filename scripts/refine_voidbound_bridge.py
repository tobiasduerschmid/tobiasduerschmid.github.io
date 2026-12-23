"""Make the large edition of the painted bridge for wide screens.

Reads assets/voidbound/bridge.webp, 1672 x 941, and writes assets/voidbound/retina/bridge-plate.webp,
twice as wide and high. Edges are sharpened from the painting itself. Lamps, keys, small screens,
screws, the stitched leather of the captain's seat and the wear of metal and floor are drawn over
it, see scripts/voidbound-bridge. Both editions show the same picture in the same places, and the
window has the outline that js/voidbound/bridge-glass.mjs gives.
The result is the same on every run. Needs numpy and Pillow; run it from the repository root:
  python3 scripts/refine_voidbound_bridge.py [file for a lossless copy]
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent / 'voidbound-bridge'))
import details  # noqa: E402
import glazing  # noqa: E402
from enlarge import enlarge  # noqa: E402

ART = Path('assets/voidbound')


def main(lossless=None):
    source = Image.open(ART / 'bridge.webp')
    painting = np.asarray(source.convert('RGB'), np.float32) / 255
    height = painting.shape[0]
    # The enlargement works on pairs of rows.
    even = np.concatenate([painting, painting[-1:]]) if height % 2 else painting
    fine = details.draw(enlarge(even)[:2 * height], painting)
    fine = glazing.clear(fine, glazing.outline(Path('js/voidbound/bridge-glass.mjs').read_text()))
    picture = Image.fromarray((255 * np.clip(fine, 0, 1) + .5).astype(np.uint8))
    picture.save(ART / 'retina/bridge-plate.webp', quality=94, method=6,
                 icc_profile=source.info.get('icc_profile'))
    if lossless:
        picture.save(lossless)


if __name__ == '__main__':
    main(*sys.argv[1:])

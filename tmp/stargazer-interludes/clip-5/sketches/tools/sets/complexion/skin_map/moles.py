"""The clear spots of a person (moles, large freckles) as the front painting shows them: place in the painting (u, v upwards), radius in pixels of
that painting, darkness (natural logarithm). Two paintings never agree on a spot's place to the millimetre, so a map mixed from both had each mole
twice, half as dark. own.py takes the mixed ones out and stamps these. `python3 moles.py <key> <out.jpg>` marks them on the painting."""
import sys
from pathlib import Path
import numpy as np
from scipy import ndimage as nd
from PIL import Image, ImageDraw
sys.path.insert(0, str(Path(__file__).resolve().parent))
FRONT = {'sophia': 'clean/sophia-front-clean.png', 'mara': 'clean/mara-front-clean.png', 'malik': 'pilot-master.png', 'captain': 'captain-master.png'}
LEAST = {'sophia': .5, 'mara': .24, 'malik': .34, 'captain': .9}     # darkness from which a spot counts
# Places (u, row, radius) that look like spots and are none: nostrils, lashes, brow tips, stubble, stud, mouth corners.
NOT = [(.5, .42, .055, .035), (.5, .56, .105, .05), (.43, .385, .065, .03), (.61, .385, .065, .03)]


SIDE_LEAST = {'captain': .3, 'malik': .3}
CHEEK = {'captain': ((-.018, -.02), [(0.299, 0.155), (0.42, 0.148), (0.382, 0.269), (0.412, 0.344), (0.45, 0.472), (0.367, 0.533), (0.292, 0.487), (0.254, 0.397), (0.269, 0.359), (0.375, 0.329), (0.352, 0.261), (0.299, 0.246)]),
         'malik': ((0., 0.), [(0.299, 0.163), (0.412, 0.155), (0.405, 0.231), (0.443, 0.329), (0.427, 0.404), (0.352, 0.412), (0.284, 0.412), (0.269, 0.374), (0.299, 0.344), (0.382, 0.329), (0.412, 0.284), (0.337, 0.238), (0.284, 0.231)])}


def spots(key, view='front'):
    from sources import SOURCES
    from regions import drawn
    side = view != 'front'
    p = Image.open(SOURCES/(FRONT[key] if not side else f'side/{key}-facing-{view}.png')).convert('RGB'); n = p.width
    a = np.asarray(p, np.float32)/255; a = np.where(a <= .04045, a/12.92, ((a + .055)/1.055)**2.4)
    level = np.log(a@np.array([.2126, .7152, .0722]) + .004)
    if side:
        # The cheek and temple beside the hair, drawn on the view that faces left; the other view is its mirror image but for a small shift.
        (du, dr), outline = CHEEK[key]; mask = Image.new('L', (n, n), 0)
        ImageDraw.Draw(mask).polygon([((u if view == 'left' else 1 - u + du)*n, (r + (dr if view == 'right' else 0))*n) for u, r in outline], fill=255); face = np.asarray(mask, np.float32)/255
    else:
        face = drawn(FRONT[key], 'face'); face = np.asarray(Image.fromarray((np.squeeze(face)*255).astype(np.uint8)).resize((n, n)), np.float32)/255
    face = nd.minimum_filter(face, 15) > .8
    best, size = np.zeros((n, n)), np.zeros((n, n))
    for s in (1., 1.4, 2., 2.8):
        blob = s*s*nd.gaussian_laplace(level, s)                                   # positive at dark spots
        yy, xx, xy = (nd.gaussian_filter(level, s, order=o)*s*s for o in ((2, 0), (0, 2), (1, 1)))
        half = np.sqrt(((yy - xx)/2)**2 + xy**2); round_ = ((yy + xx)/2 - half)/np.maximum((yy + xx)/2 + half, 1e-6)      # 1 a round spot, 0 a line
        value = np.where(round_ > .5, blob, 0); better = value > best
        best, size = np.where(better, value, best), np.where(better, s, size)
    peak = (nd.maximum_filter(best, 9) == best) & face & (best > .12); found = []
    y, x = np.nonzero(peak); g = np.mgrid[-12:13, -12:13]; far = np.hypot(*g)
    for r, c in zip(y, x):
        u, row = (c + .5)/n, (r + .5)/n
        if not side and any(((u - a0)/ru)**2 + ((row - b0)/rr)**2 < 1 for a0, b0, ru, rr in NOT): continue
        if min(r, c) < 12 or side and size[r, c] < 1.4: continue
        patch = level[r - 12:r + 13, c - 12:c + 13]; around = np.median(patch[(far > 6) & (far < 12)]); dark = around - patch[far < 1.5].mean()
        # a spot stands alone: the ring round it is even
        if dark > (SIDE_LEAST[key] if side else LEAST[key]) and patch[(far > 5) & (far < 9)].min() > around - .75*dark: found.append((u, 1 - row, float(size[r, c])*1.25, float(dark)))
    return found


if __name__ == '__main__':
    from sources import SOURCES
    key = sys.argv[1]; view = sys.argv[3] if len(sys.argv) > 3 else 'front'
    p = Image.open(SOURCES/(FRONT[key] if view == 'front' else f'side/{key}-facing-{view}.png')).convert('RGB'); n = p.width; d = ImageDraw.Draw(p); found = spots(key, view)
    for u, v, r, dark in found: x, y = u*n, (1 - v)*n; d.ellipse((x - 9, y - 9, x + 9, y + 9), outline=(0, 255, 90))
    p.resize((1254, 1254)).save(sys.argv[2]); print(key, view, len(found), sorted(round(f[3], 2) for f in found)[::-1])

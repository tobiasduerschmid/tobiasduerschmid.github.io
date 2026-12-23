"""Take the person out of the two close-ups, so that a moving figure uncovers the room and
not a second, painted head.

Reads assets/voidbound/signal.webp and blackout.webp and writes signal-empty.webp and
blackout-empty.webp. In the engine bay the painted sparks and smoke go as well, because the
film has its own. Both rooms lie out of focus, so what the picture does not show continues
what surrounds it without a visible edge.
Needs numpy and Pillow; run it from the repository root:
  python3 scripts/empty-voidbound-rooms.py [signal] [blackout]
"""
import re
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ART = 'assets/voidbound/'
CODE = 'js/voidbound/'
# The outlines of a figure count from the left edge of the close-up.
CLOSE_UP = 752
# Single hairs stand up to this far away from the outlines, in pixels.
FLYAWAY = 5
SPARKS = 'M764 60 L850 60 L872 108 L860 170 L858 235 L842 262 L836 312 L796 312 L790 240 L762 222 L758 196 L776 160 L782 128 Z'
SMOKE = '''M538 284 L612 278 L640 300 L640 372 L628 378 L652 408 L652 450 L420 460 L500 400 L500 350 L520 320 Z
  M812 398 L880 372 L906 380 L1000 420 L1000 690 L890 690 L905 632 L833 449 L811 434 Z
  M440 470 L500 462 L530 560 L500 600 L470 560 Z
  M1340 490 L1400 500 L1460 640 L1460 678 L1386 678 L1348 622 L1336 600 Z'''
# The desk in front of Minho, with a strip of his uniform above it. There the drawn
# uniform fades into this picture and no longer moves.
DESK = 'M692 640 L732 642 L752 631 L852 644 L1002 659 L1172 671 L1392 682 L1672 690 V941 H692 Z'
# The loose end of a strap that hangs from Mara's belt.
STRAP = 'M1352 512 L1382 512 L1382 562 L1350 562 Z'


def corners(path):
    """The corners of an SVG path of M, L, H, V, Q, C and Z, one list for each closed part."""
    parts, at = [], np.zeros(2)
    for command, numbers in re.findall(r'([MLHVQCZ])([^MLHVQCZ]*)', path):
        values = [float(n) for n in re.findall(r'-?[\d.]+', numbers)]
        if command == 'Z':
            continue
        if command == 'M':
            parts.append([])
        if command in 'HV':
            values = [n for v in values for n in ((v, at[1]) if command == 'H' else (at[0], v))]
        for points in np.reshape(values, (-1, {'Q': 2, 'C': 3}.get(command, 1), 2)):
            for t in np.linspace(0, 1, 9)[1:] if len(points) > 1 else [1]:
                curve = [at, *points]
                while len(curve) > 1:
                    curve = [(1-t)*a+t*b for a, b in zip(curve, curve[1:])]
                parts[-1].append(tuple(curve[0]))
            at = points[-1]
    return parts


def share(path, size, left=0):
    """How much of each pixel the closed parts of PATH cover, from 0 to 1."""
    fine = Image.new('L', (4*size[0], 4*size[1]), 0)
    for part in corners(path):
        ImageDraw.Draw(fine).polygon([(4*(x+left), 4*y) for x, y in part], fill=255)
    return np.asarray(fine.resize(size, Image.BOX)).astype('float32')/255


def covered(path, size, left=0):
    return share(path, size, left) > .5


def grown(area, pixels):
    picture = Image.fromarray(area.astype('uint8')*255)
    for _ in range(abs(pixels)):
        picture = picture.filter(ImageFilter.MaxFilter(3) if pixels > 0 else ImageFilter.MinFilter(3))
    return np.asarray(picture) > 127


def paths_of(module, name):
    source = open(CODE+module).read().split(f'const {name} = ')[1].split('\n};')[0]
    return {key: path for key, _, path in re.findall(r"(\w+): ([`'])(M[^`']*)\2", source)}


def halve(a):
    h, w = a.shape[0]//2*2, a.shape[1]//2*2
    return (a[:h:2, :w:2]+a[1:h:2, :w:2]+a[:h:2, 1:w:2]+a[1:h:2, 1:w:2])/4


def enlarge(a, shape):
    return np.stack([np.asarray(Image.fromarray(a[..., i]).resize(shape[::-1], Image.BILINEAR)) for i in range(3)], -1)


def smoothed(a):
    p = np.pad(a, ((1, 1), (1, 1), (0, 0)), 'edge')
    return (p[:-2, 1:-1]+p[2:, 1:-1]+p[1:-1, :-2]+p[1:-1, 2:])/4


def continued(picture, known):
    """Replace what is not KNOWN by the smoothest surface through its rim."""
    weight = known[..., None].astype('float32')
    if min(known.shape) > 6 and not known.all():
        colour, part = halve(picture*weight), halve(weight)
        coarse = continued(colour/np.maximum(part, 1e-6), part[..., 0] > 0)
        filled = np.where(known[..., None], picture, enlarge(coarse, known.shape))
    else:
        filled = np.where(known[..., None], picture, (picture*weight).sum((0, 1))/max(weight.sum(), 1))
    for _ in range(24):
        filled = np.where(known[..., None], picture, smoothed(filled))
    return filled


def emptied(scene):
    painting = Image.open(ART+scene+'.webp').convert('RGB')
    size = painting.size
    # A square root gives the dark parts of a room as many steps as the light.
    room = np.sqrt(np.asarray(painting)/255).astype('float32')
    shapes = paths_of('receiver-surfaces.mjs', {'signal': 'minho', 'blackout': 'mara'}[scene])
    # Close the slits between arm and body. Hardly a pixel of the room shows in them.
    solid = ' '.join(path for part, path in shapes.items() if part != 'strays')
    figure = grown(grown(covered(solid, size, CLOSE_UP), 8), -4)
    around = grown(covered(shapes['hair']+shapes['strays'], size, CLOSE_UP), FLYAWAY)
    near = share(DESK if scene == 'signal' else paths_of('bay-outlines.mjs', 'bayOutlines')['near'], size)
    if scene == 'blackout':
        glowing = covered(SPARKS, size) & (room[..., 0] > .92*room[..., 2])
        figure = figure | covered(SMOKE+STRAP, size) | grown(glowing, 4)
    # What stands in front must not run into the room behind it.
    source = ~grown(near > 0, 3) & ~figure
    wall = np.zeros_like(figure)
    # Between the curls the picture shows the room itself. Keep what looks like it.
    for _ in range(3):
        empty = continued(room, source & (~around | wall))
        wall = np.abs(room-empty).max(2) < .035
    behind = calm(empty) if scene == 'blackout' else empty
    return (behind+(room-behind)*near[..., None])**2


def calm(picture):
    """Even out the blocks that compression left in the dark, but no edge."""
    soft = picture
    for _ in range(30):
        soft = smoothed(soft)
    edge = np.abs(picture-soft).max(2, keepdims=True)
    return soft+(picture-soft)*np.clip((edge-.012)/.03, 0, 1)


for scene in sys.argv[1:] or ['signal', 'blackout']:
    picture = Image.fromarray(np.round(255*np.clip(emptied(scene), 0, 1)).astype('uint8'))
    picture.save(f'{ART}{scene}-empty.webp', quality=92, method=6)

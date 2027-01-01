#!/usr/bin/env python3
"""The rule of round 3, as pictures and numbers: at the paintings' own cameras the skin map is never worse than the old projection.

  cd tmp/stargazer-interludes/clip-5
  python3 sketches/tools/sets/complexion/skin_map/cuts.py <out folder> [--port 4796] [--live] [--only sophia,captain] [--views front,turn] [--extra '&lit=lamp'] [--try]

--try draws the maps in faces/skin-try/ (a bake not yet installed) as `new`.
For every person and both painting cameras it draws the head twice at 3456 wide (the map, and `&skin=old`), and cuts the same five
places out of painting, old and new at the same scale: eye band, mouth, cheek, forehead, neck. Where each place lies in the painting
comes from the head's own points (their chart positions pick the place, their stored painting positions say where the camera saw it).
Writes cuts-<key>-<view>.jpg (rows = places; columns = painting, old projection, new map) and prints for every cut, relative to the old
projection: fine contrast (below 3 px), line contrast (3 to 12 px), colour depth (spread of hue and saturation from 12 to 60 px);
then how much brighter the cut is than old and painting (stops) and how much warmer (ratio of red over blue, 1 = the same).
A number below about 0.9 means the map lost something the old projection showed there.
NumPy and Pillow only; pictures come from the picture server.
"""
import json, sys, urllib.parse, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import Head, View, camera, SKIN_POINTS, CLIP

SOURCES = CLIP/'film/assets/faces/sources'
PAINTINGS = {'sophia': ('clean/sophia-front-clean.png', 'clean/sophia-three-quarter-clean.png'),
             'mara': ('clean/mara-front-clean.png', 'clean/mara-three-quarter-clean.png'),
             'malik': ('pilot-master.png', 'malik-turn.png'), 'captain': ('captain-master.png', 'captain-turn.png')}
# The sharpest painting of the turned view (2896 px), shown beside the clean one where they differ.
SHARP_TURN = {'sophia': 'sophia-turn.png', 'mara': 'mara-turn.png'}
# Places in the chart: centre u, centre row, radius u, radius row; `both` takes the mirrored place too, else the half the camera sees better.
CUTS = {'eyes': (.376, .372, .10, .05, True), 'mouth': (.5, .59, .10, .05, False), 'cheek': (.34, .50, .075, .06, False),
        'forehead': (.5, .255, .12, .04, False), 'neck': (.5, .80, .13, .06, False)}
SIDE = 1944
REHEARSAL = '/lab/clip5.html?script=/assets/clip5/rehearsal.json'


def still(port, page, out):
    url = f'http://127.0.0.1:{port}/still?' + urllib.parse.urlencode(dict(page=page, at=13.8, fine=2, w=3456, out=str(out)))
    with urllib.request.urlopen(url, timeout=900) as answer: got = json.load(answer)
    if 'failed' in got: raise RuntimeError(got['failed'])
    # A shader that does not compile leaves the skin undrawn and the page says so: never measure such a picture.
    if any('Shader Error' in line or 'not valid' in line for line in got.get('said', [])): raise RuntimeError('\n'.join(got['said'])[:1500])
    picture = Image.open(out); w, h = picture.size
    return picture.crop((w//2 - h//2, 0, w//2 + h//2, h)).resize((SIDE, SIDE), Image.LANCZOS)


def painting(name):
    p = Image.open(SOURCES/name).convert('RGBA'); ground = Image.new('RGBA', p.size, (8, 22, 30, 255)); ground.alpha_composite(p)
    return ground.convert('RGB').resize((SIDE, SIDE), Image.LANCZOS)


def boxes(key, view):
    """Where each cut lies in the painting of this view, in pixels of the compared square."""
    head = Head(key)
    a, _, _ = head.point_uv_sets()
    uv, trust = (head.front_uv, head.features[:, 0]) if view == 'front' else (head.turning[:, :2], head.turning[:, 2])
    points = head.position[:SKIN_POINTS]
    P, _ = camera(points, uv[:SKIN_POINTS], trust[:SKIN_POINTS])
    sight = View(P, points, head.triangles)
    seen = (sight.behind(points) < .004) & (sight.cosine(points, head.normal[:SKIN_POINTS]) > .35)
    out = {}
    for name, (u, row, ru, rr, both) in CUTS.items():
        inside = lambda centre: (((a[:, 0] - centre)/ru)**2 + ((1 - a[:, 1] - row)/rr)**2 < 1) & seen
        halves = [inside(u), inside(1 - u)]
        chosen = halves[0] | halves[1] if both or u == .5 else max(halves, key=lambda m: m.sum())
        if chosen.sum() < 20: continue
        place = uv[:SKIN_POINTS][chosen]
        x0, x1 = np.percentile(place[:, 0], [2, 98])*SIDE; y1, y0 = (1 - np.percentile(place[:, 1], [2, 98]))*SIDE
        out[name] = tuple(int(round(v)) for v in (x0, y0, x1, y1))
    return out


def light(picture):
    steps = np.asarray(picture, np.float32)/255
    return np.where(steps <= .04045, steps/12.92, ((steps + .055)/1.055)**2.4)


def measures(picture):
    """Fine contrast, line contrast and colour depth of a cut."""
    blurred = lambda sigma: np.log(light(picture.filter(ImageFilter.GaussianBlur(sigma))) + .01)
    whole, a, b, c, d = np.log(light(picture) + .01), blurred(1.3), blurred(5), blurred(5), blurred(25)
    luma = lambda x: x@np.array([.2126, .7152, .0722], np.float32)
    inner = (slice(12, -12), slice(12, -12))
    fine = luma(whole - a)[inner].std(); lines = luma(a - b)[inner].std()
    hue = (c - d) - luma(c - d)[..., None]
    middle = np.median(whole[inner].reshape(-1, 3), 0)
    return fine, lines, np.sqrt((hue[inner]**2).sum(-1).mean()), float(luma(middle))/np.log(2), float(middle[0] - middle[2])


def main():
    args = [x for x in sys.argv[1:] if not x.startswith('--')]
    flag = lambda name, default=None: sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default
    if not args: sys.exit(__doc__)
    out = Path(args[0]).resolve(); (out/'raw').mkdir(parents=True, exist_ok=True)
    port, master = flag('--port', '4796'), '' if '--live' in sys.argv else '&master=4'
    extra = flag('--extra', '')
    cast = [k for k in PAINTINGS if not flag('--only') or k in flag('--only').split(',')]
    views = flag('--views', 'front,turn').split(',')
    table = []
    for key in cast:
        for n, view in enumerate(('front', 'turn')):
            if view not in views: continue
            page = f'{REHEARSAL}&actor={key}&compare={view}&clean{extra}{master}'
            new = still(port, page + ('&skin=try' if '--try' in sys.argv else ''), out/f'raw/{key}-{view}-new.jpg')
            old = still(port, page + '&skin=old', out/f'raw/{key}-{view}-old.jpg')
            painted = [painting(PAINTINGS[key][n])]
            if view == 'turn' and key in SHARP_TURN: painted.insert(0, painting(SHARP_TURN[key]))
            cells = boxes(key, view)
            columns = painted + [old, new]; words = ['painting (worn, 2896)']*(len(painted) - 1) + ['painting', 'old projection', 'new map']
            width = max(x1 - x0 for x0, y0, x1, y1 in cells.values())
            sheet = Image.new('RGB', (width*len(columns), sum(y1 - y0 for x0, y0, x1, y1 in cells.values())), (8, 22, 30))
            top = 0
            for name, box in cells.items():
                cut = [c.crop(box) for c in columns]
                for i, (c, word) in enumerate(zip(cut, words)):
                    sheet.paste(c, (i*width, top))
                    pen = ImageDraw.Draw(sheet); pen.rectangle((i*width, top, i*width + 9 + 7*len(word + name), top + 18), fill=(0, 0, 0))
                    pen.text((i*width + 5, top + 3), f'{name}: {word}', fill=(255, 255, 90))
                m = [measures(c) for c in cut]
                table.append((key, view, name, *(m[-1][i]/max(m[-2][i], 1e-6) for i in range(3)), *(m[-1][i]/max(m[-3][i], 1e-6) for i in range(3)),
                              m[-1][3] - m[-2][3], m[-1][3] - m[-3][3], m[-1][4]/max(m[-2][4], 1e-6), m[-1][4]/max(m[-3][4], 1e-6)))
                top += box[3] - box[1]
            sheet.save(out/f'cuts-{key}-{view}.jpg', quality=93); print(out/f'cuts-{key}-{view}.jpg', flush=True)
    lines = ['person   view   cut        new/old: fine  lines colour | new/painting: fine  lines colour | brightness in stops against old, painting | warmth (red over blue) against old, painting']
    for key, view, name, *numbers in table:
        lines.append(f'{key:8} {view:6} {name:9}          {numbers[0]:5.2f} {numbers[1]:5.2f} {numbers[2]:5.2f}  |              {numbers[3]:5.2f} {numbers[4]:5.2f} {numbers[5]:5.2f}  |  {numbers[6]:+5.2f} {numbers[7]:+5.2f}  |  {numbers[8]:5.2f} {numbers[9]:5.2f}')
    (out/'cuts.txt').write_text('\n'.join(lines) + '\n'); print('\n'.join(lines))


if __name__ == '__main__': main()

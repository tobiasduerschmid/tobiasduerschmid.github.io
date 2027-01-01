#!/usr/bin/env python3
"""Each painting beside the head from the painting's own camera, for one person, with enlarged cuts.

  python3 sketches/tools/sets/groom/salon/beside.py <out folder> <key> [--hair groom-salon] [--live] [--views front,turn,left,right] [--w 2880] [--extra "&lit=lamp"]

Writes <out>/<key>-<view>.jpg (painting | 3D, 1400 px cells), and <out>/<key>-all.jpg (all views, reduced).
Uses the picture server on port 4798 (one request at a time). Run from the clip-5 folder.
"""
import json, os, subprocess, sys, urllib.error, urllib.parse, urllib.request
from pathlib import Path
from PIL import Image

CLIP = Path(__file__).resolve().parents[5]
SOURCES = CLIP/'film/assets/faces/sources'
FRONT = {'sophia': ('clean/sophia-front-clean.png', 'clean/sophia-three-quarter-clean.png'),
         'mara': ('clean/mara-front-clean.png', 'clean/mara-three-quarter-clean.png'),
         'malik': ('pilot-master.png', 'malik-turn.png'), 'captain': ('captain-master.png', 'captain-turn.png')}
flag = lambda name, default=None: (sys.argv[sys.argv.index(name)+1] if name in sys.argv else default)
args = [a for i, a in enumerate(sys.argv[1:]) if not a.startswith('--') and not sys.argv[i].startswith('--') or a in FRONT]
out, key = Path(sys.argv[1]).resolve(), sys.argv[2]
out.mkdir(parents=True, exist_ok=True)
hair, live, w = flag('--hair'), '--live' in sys.argv, int(flag('--w', '2880'))
views = flag('--views', 'front,turn,left,right').split(',')
extra = flag('--extra', '')
cameras = json.loads((SOURCES/'side/views.json').read_text())
SIDE = 1400
PORT = os.environ.get('PICTURES', '4798')      # another picture server, if the browser of this one has lost the graphics card (black pictures)


def painting(name):
    p = Image.open(SOURCES/name).convert('RGBA')
    ground = Image.new('RGBA', p.size, (8, 22, 30, 255))
    ground.alpha_composite(p)
    return ground.convert('RGB').resize((SIDE, SIDE), Image.LANCZOS)


def still(view):
    page = f'/lab/clip5.html?script=/assets/clip5/rehearsal.json&actor={key}&compare={view}&clean' + ('' if live else '&master=4') + (f'&hair={hair}' if hair else '') + extra
    raw = out/'raw'/f'{key}-{view}.jpg'
    raw.parent.mkdir(exist_ok=True)
    url = 'http://127.0.0.1:' + PORT + '/still?' + urllib.parse.urlencode(dict(page=page, at=13.8, fine=2, w=w, out=str(raw)))
    for turn in range(6):       # a busy computer can take longer than the server's patience, or lose the graphics card
        try:
            with urllib.request.urlopen(url, timeout=900) as answer:
                got = json.load(answer)
            r, g, b = Image.open(raw).convert('RGB').resize((1, 1)).getpixel((0, 0))
            if r+g+b > 6 and not (r > 150 and g < 60):
                break
            print('  lost picture, drawing it again')
            if RESTART:
                subprocess.run([RESTART])
        except (urllib.error.URLError, OSError) as error:
            print('  ', getattr(error, 'read', lambda: str(error))()[:200])
            if turn == 5:
                raise
    if 'failed' in got:
        raise RuntimeError(got['failed'])
    if got.get('said'):
        print(got['said'])
    p = Image.open(raw)
    W, H = p.size
    return p.crop((W//2-H//2, 0, W//2+H//2, H)).resize((SIDE, SIDE), Image.LANCZOS)


RESTART = os.environ.get('RESTART')       # a command that starts that server anew
cells = []
for view in views:
    if view in ('front', 'turn'):
        source = FRONT[key][view == 'turn']
    else:
        source = cameras[key][view]['painting']
    a, b = painting(source), still(view)
    page = Image.new('RGB', (2*SIDE, SIDE))
    page.paste(a, (0, 0)); page.paste(b, (SIDE, 0))
    page.save(out/f'{key}-{view}.jpg', quality=92)
    cells.append(page)
sheet = Image.new('RGB', (2*SIDE, SIDE*len(cells)))
for i, c in enumerate(cells):
    sheet.paste(c, (0, i*SIDE))
k = min(1., 2000/sheet.size[1], 2000/sheet.size[0])
sheet.resize((int(sheet.size[0]*k), int(sheet.size[1]*k)), Image.LANCZOS).save(out/f'{key}-all.jpg', quality=90)
print(out/f'{key}-all.jpg')

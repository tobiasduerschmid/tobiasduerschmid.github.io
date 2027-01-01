#!/usr/bin/env python3
"""Closes the loop on her tone in white light: the bench's re-shoot of the flat-lit pictures against those pictures.
  uv run -q --with scipy --with numpy --with pillow python …/tone.py <bench out folder> [--write]
There no coloured lamp stands between pigment and picture, so what remains is the map's. Reads table.csv (L-free: a*, b*) for the report and the drawn pictures for the factor;
--write adds the factor (natural logarithm, red green blue, for the skin and for each lip) to film/crew-check/skin-match/tone-sophia.json, which pigment.py applies."""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'skin_map')); from sources import CLIP, undeveloped
# patches of bare skin in thousandths of the picture: (in the flat-lit picture, in the re-shoot when it differs), centre x, y, half size
B = json.loads((CLIP/'film/crew-check/bench/regions.json').read_text()) if False else None
sys.path.insert(0, str(CLIP/'film/crew-check/bench')); import measure as M
lin = lambda a: (lambda v: np.where(v <= .04045, v/12.92, ((v + .055)/1.055)**2.4))(np.asarray(a, np.float32)/255)
P = dict(cheek_r=(400, 480, 14), cheek_l=(615, 480, 14), nose=(518, 440, 9), forehead=(518, 285, 20), chin=(518, 645, 14)); L = dict(upper=(518, 571, 4), lower=(518, 594, 7))
out = Path(sys.argv[1]); true = Image.open(CLIP/'film/assets/faces/sources/scan/sophia-scan-front.png').convert('RGB'); im = Image.open(out/'drawn/scan_front.jpg').convert('RGB'); w, h = im.size; im = im.crop((w//2 - h//2, 0, w//2 + h//2, h)); got = {}
for k, (x, y, r) in {**P, **L}.items():
    v = [np.log(undeveloped(lin(p.crop([int(q*p.width/1000) for q in (x - r, y - r, x + r, y + r)]))).reshape(-1, 3) + .003) for p in (true, im)]; got[k] = np.median(v[0], 0) - np.median(v[1], 0); print(f'{k:9s} picture over re-shoot (natural log, r g b)', got[k].round(3))
skin = np.median([got[k] for k in P], 0); add = dict(skin=skin, upper=got['upper'], lower=got['lower']); print('skin', skin.round(3))
if '--write' in sys.argv:
    f = CLIP/'film/crew-check/skin-match/tone-sophia.json'; old = json.loads(f.read_text()) if f.exists() else {}; f.write_text(json.dumps({k: [round(float(a + b), 4) for a, b in zip(old.get(k, [0, 0, 0]), v)] for k, v in add.items()})); print(f.read_text())
    s = Image.new('RGB', (1600, 800)); s.paste(true.resize((800, 800)), (0, 0)); s.paste(im.resize((800, 800)), (800, 0)); s.save(out/'tone.jpg', quality=92)

#!/usr/bin/env python3
"""Epic's wrinkle maps for one person, laid together into one tilt map that the acting's own values fade in (skin round 5).

  uv run -q --with scipy --with numpy --with pillow python sketches/tools/sets/complexion/skin_map/expression.py [sophia mara malik captain]      from the clip-5 folder

Reads film/metahuman/export/<key>/skin/hires/face_normal_animated_wm1 (raised brows), wm2 (frown) and wm3 (smile and squint): differences of
a normal around 127, green down the picture. The three lie in different places, so one picture holds them: the forehead from wm1, the strip
between the brows from wm2, eyes, cheeks and mouth from wm3. The Captain has no wm2 (Epic's file lacks it): his strip is Malik's.
Writes faces/skin-try/<key>-skin-lines.png (2048; R, G = tilt along u and v upwards, 0.5 = none, full range = RANGE) and lists it in the json.
Shader: `skinNormal` in film-complexion.mjs; the values come from film-crew-folds.mjs (folds, furrow, forehead, crow, left and right).
"""
import json, sys
from pathlib import Path
import numpy as np
from scipy import ndimage as nd
from PIL import Image
CLIP = Path(__file__).resolve().parents[5]; FACES = CLIP/'sketches/assets/clip5/faces/skin-try'
SIZE, RANGE = 2048, .5
step = lambda x, a, b: (lambda t: t*t*(3 - 2*t))(np.clip((x - a)/(b - a), 0, 1))

def tilt(key, n):
    path = CLIP/f'film/metahuman/export/{key}/skin/hires/face_normal_animated_wm{n}.png'
    if not path.exists(): path = CLIP/f'film/metahuman/export/malik/skin/hires/face_normal_animated_wm{n}.png'
    p = np.asarray(Image.open(path).convert('RGB').resize((SIZE, SIZE), Image.BOX), np.float32)
    return np.stack([p[..., 0] - 127, 127 - p[..., 1]], -1)/127.5

for key in sys.argv[1:] or ['sophia', 'mara', 'malik', 'captain']:
    row, col = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32)/SIZE
    below = step(row, .325, .35); strip = (1 - step(np.abs(col - .5), .035, .06))*step(row, .24, .27)*(1 - step(row, .375, .395))
    out = tilt(key, 1)*((1 - below)*(1 - strip))[..., None] + tilt(key, 2)*strip[..., None] + tilt(key, 3)*(below*(1 - strip))[..., None]
    picture = np.concatenate([np.clip(.5 + .5*out/RANGE, 0, 1), np.full((SIZE, SIZE, 1), .5, np.float32)], -1)
    Image.fromarray((picture*255 + .5).astype(np.uint8)).save(FACES/f'{key}-skin-lines.png')
    listed = FACES/f'{key}-skin.json'; files = json.loads(listed.read_text()); files['lines'] = f'{key}-skin-lines.png'; listed.write_text(json.dumps(files, indent=1))
    print(key, 'spread', float(out.std().round(4)), 'most', float(np.abs(out).max().round(2)))

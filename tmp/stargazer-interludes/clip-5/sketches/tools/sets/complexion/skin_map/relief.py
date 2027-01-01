#!/usr/bin/env python3
"""The fine relief of each person's skin, from Epic's 4096 px MetaHuman maps (film/metahuman/export/<key>/skin/hires/).

  cd tmp/stargazer-interludes/clip-5
  python3 film/crew-check/heavy.py 3 skin -- uv run -q --with scipy --with numpy --with pillow python sketches/tools/sets/complexion/skin_map/relief.py [sophia mara malik captain]

Writes sketches/assets/clip5/faces/<key>-skin-relief.png (2048, the head's chart, row 0 = v 1): R and G are the tilt of the surface
along u and along v (v upwards; 0.5 = level, full range = RANGE), B is Epic's cavity (dark in pores and lines).
Only what is narrower than WIDEST_MM stays: pores, fine lines, the lips' furrows. Wider folds are each person's own and come from the
paintings (the colour map and its fine height); Epic's synthetic face has its folds in other places.
Epic stores normals with green pointing down the picture ("DirectX"). Checked against the cavity map: the divergence of (red, green
down the picture) follows cavity channel 1 with a correlation of +0.6, and nothing follows it with green up.
"""
import sys
from pathlib import Path
import numpy as np
from scipy import ndimage as nd
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
CLIP = Path(__file__).resolve().parents[5]
FACES = CLIP/'sketches/assets/clip5/faces/skin-try'; FACES.mkdir(exist_ok=True)
MM = .0048           # one millimetre on the face as a part of the map's width (as in bake.py)
WIDEST_MM = 2.5
RANGE = .5           # a stored 0 or 1 is this much tilt (x or y of the unit normal)
SIZE = 2048


def relief(key):
    folder = CLIP/f'film/metahuman/export/{key}/skin/hires'
    normal = np.asarray(Image.open(folder/'face_normal.png').convert('RGB'), np.float32)/127.5 - 1
    full = normal.shape[0]
    tilt = np.stack([normal[..., 0], -normal[..., 1]], -1)        # along u, along v upwards
    del normal
    tilt -= nd.gaussian_filter(tilt, (WIDEST_MM*MM*full, WIDEST_MM*MM*full, 0), mode='nearest')
    by = full//SIZE
    tilt = tilt.reshape(SIZE, by, SIZE, by, 2).mean((1, 3))
    cavity = np.asarray(Image.open(folder/'face_cavity.png').convert('RGB'), np.float32)[..., 1]/255
    cavity = cavity.reshape(SIZE, by, SIZE, by).mean((1, 3))
    # Relative to its own neighbourhood, so that only pores and lines darken, not whole regions.
    cavity = np.clip(.75 + (cavity - nd.gaussian_filter(cavity, WIDEST_MM*MM*SIZE, mode='nearest')), 0, 1)
    picture = np.concatenate([np.clip(.5 + .5*tilt/RANGE, 0, 1), cavity[..., None]], -1)
    Image.fromarray((picture*255 + .5).astype(np.uint8)).save(FACES/f'{key}-skin-relief.png')
    listed = FACES/f'{key}-skin.json'
    if listed.exists():
        import json
        files = json.loads(listed.read_text()); files['relief'] = f'{key}-skin-relief.png'
        listed.write_text(json.dumps(files, indent=1))
    print(key, 'tilt spread', float(tilt.std()), 'clipped', float((np.abs(tilt) > RANGE).mean()), flush=True)


if __name__ == '__main__':
    for who in [a for a in sys.argv[1:]] or ['sophia', 'mara', 'malik', 'captain']: relief(who)

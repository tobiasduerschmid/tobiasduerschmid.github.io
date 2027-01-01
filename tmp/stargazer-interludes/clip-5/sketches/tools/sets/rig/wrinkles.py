#!/usr/bin/env python3
"""Epic's animated maps for the browser: where each of the rig's 82 map outputs acts, and what it adds to the skin there.

  python3 film/crew-check/heavy.py 3 rig -- uv run -q --with numpy --with pillow python sketches/tools/sets/rig/wrinkles.py sophia

masks (everybody): faces/rig/wrinkle-masks.bin.gz, ten layers of 512 x 512 x RGBA (Epic's masks, reduced); wrinkle-masks.json names the output each
channel belongs to. The 41 outputs named *_normal and the 41 named *_color have the same tables, so one strength serves both.
per person, three pictures over each other, bottom row first in each (so v points up): rig/<key>-wrinkle.png, 3 x 2048, red and green = tilt along u and v
upwards around .5, from face_normal_animated_wm1…3 (green turned from Unreal's down to up); rig/<key>-flow.png, 3 x 1024, what the blood flow and the folds
add to the base colour around .5, from face_basecolor_animated_cm1…3.
The tilt is as Epic stores it, only reduced in size. The colour is a difference to *Epic's* base colour, and the film's skin map is another picture: where
Epic's holds a dark crease at rest (over the lids), the difference takes it away again, and on a map without that crease it paints a light patch (gold on
Malik's shut lids). So fine lightening (under about 5 mm) goes only as far as the film's map is darker than the skin around it. On Epic's own map this
changes nothing. **Run it again when a skin map changes.**
"""
import gzip, json, sys
from pathlib import Path
import numpy as np
from PIL import Image
CLIP = Path(__file__).resolve().parents[4]; OUT = CLIP/'sketches/assets/clip5/faces/rig'; EX = CLIP/'film/metahuman/export'; Image.MAX_IMAGE_PIXELS = None
# File -> the features in its channel pairs (R, G) and (B, A); left or right follows from where the mask lies (the person's left has u > .5).
FILES = [('wm1_msk_01', ('wm1_blink', 'wm1_browsRaiseInner')), ('wm1_msk_02', ('wm1_browsRaiseOuter', 'wm1_chinRaise')), ('wm1_msk_03', None), ('wm1_msk_04', None), ('wm13_msk_01', ('wm13_lips_D', 'wm13_lips_U')),
         ('wm2_msk_01', ('wm2_browsDown', 'wm2_browsLateral')), ('wm2_msk_02', ('wm2_mouthStretch', 'wm2_neckStretch')), ('wm2_msk_03', ('wm2_noseWrinkler', None)),
         ('wm3_msk_01', ('wm3_cheekRaiseInner', 'wm3_cheekRaiseOuter')), ('wm3_msk_02', ('wm3_cheekRaiseUpper', 'wm3_smile'))]
ODD = {'wm1_msk_03': ['wm1_jawOpen', 'wm1_purse_D', 'wm1_purse_D', 'wm1_purse_U'], 'wm1_msk_04': ['wm1_purse_U', 'wm1_squintInner', 'wm1_squintInner', None]}
def masks():
    layers, names = [], []
    for file, pairs in FILES:
        im = np.asarray(Image.open(EX/f'shared/skin/Skin_Animated/T_head_{file}.png').convert('RGBA')); feature = ODD.get(file) or [pairs[0], pairs[0], pairs[1], pairs[1]]
        layer = np.zeros((512, 512, 4), 'u1'); row = []
        for c in range(4):
            if feature[c] is None: row.append(None); continue
            m = np.asarray(Image.fromarray(im[..., c]).resize((512, 512), Image.BOX)); layer[..., c] = m[::-1]
            u = (m.sum(0)*np.arange(512)).sum()/m.sum()/512; side = 'L' if u > .5 else 'R'; f = feature[c]
            row.append('head_'+(f if f.endswith('jawOpen') else f+side if f[-2:] in ('_U', '_D') else f+'_'+side))
        layers.append(layer); names.append(row)
    flat = [n for r in names for n in r if n]; assert len(flat) == len(set(flat)) == 37, (len(flat), flat)
    (OUT/'wrinkle-masks.bin.gz').write_bytes(gzip.compress(np.stack(layers).tobytes(), 9)); (OUT/'wrinkle-masks.json').write_text(json.dumps(dict(size=512, layers=names))); print(names)
def broad(x, s=8):
    k = np.exp(-.5*(np.arange(-3*s, 3*s+1)/s)**2); k /= k.sum()
    for ax in (0, 1): x = np.apply_along_axis(lambda v: np.convolve(np.pad(v, 3*s, 'edge'), k, 'valid'), ax, x)
    return x
def fitted(p, film):
    d = p.astype('f4')-127; wide = broad(d); fine = d-wide; dark = np.maximum(0, broad(film)-film)
    return np.clip(np.rint(127+wide+np.minimum(fine, np.maximum(dark, 0))), 0, 255).astype('u1')
def maps(key):
    hires = EX/key/'skin/hires'
    for kind, out, size in (('face_normal_animated_wm', 'wrinkle', 2048), ('face_basecolor_animated_cm', 'flow', 1024)):
        stack = []; film = np.asarray(Image.open(CLIP/f'sketches/assets/clip5/faces/{key}-skin.jpg').convert('RGB').resize((size, size), Image.BOX))[::-1].astype('f4')
        for n in (1, 2, 3):
            f = hires/f'{kind}{n}.png'
            if not f.exists(): print(key, f.name, 'missing: Malik\'s instead, as in skin_map/expression.py'); f = EX/'malik/skin/hires'/f.name
            p = np.asarray(Image.open(f).convert('RGB').resize((size, size), Image.BOX))[::-1].copy()
            if out == 'wrinkle': p[..., 1] = 254-np.minimum(p[..., 1], 254); p[..., 2] = 127
            if out == 'flow': p = fitted(p, film)
            stack.append(p)
        Image.fromarray(np.concatenate(stack)).save(OUT/f'{key}-{out}.png'); print(key, out, (OUT/f'{key}-{out}.png').stat().st_size/1e6, 'MB')
masks()
for k in sys.argv[1:]: maps(k)

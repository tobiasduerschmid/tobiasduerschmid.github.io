#!/usr/bin/env python3
"""Epic's tiling pores for crew/skin-layers.mjs: python3 sketches/tools/sets/complexion/skin_layers/tile.py (clip-5 folder)
T_SkinMicro3_N at the material's strength .7, stored as value - .5 = half the x and y (up) of the normal: faces/skin-pores.png. The skin repeats it 44 times over the chart, as Epic does."""
from pathlib import Path
import numpy as np
from PIL import Image
CLIP = Path(__file__).resolve().parents[5]
n = np.asarray(Image.open(CLIP/'film/metahuman/export/shared/skin/T_SkinMicro3_N.png').convert('RGB'), float)/127.5 - 1
n = n - n.mean((0, 1)); t = .7*np.stack([n[..., 0], -n[..., 1]], -1); print('variance of one slope', (t**2).mean((0, 1)))
for l in range(7): print(l, (t**2).mean().round(5)); t2 = t if l == 0 else t2; t = t.reshape(t.shape[0]//2, 2, t.shape[1]//2, 2, 2).mean((1, 3))
Image.fromarray(np.uint8(np.clip(np.concatenate([.5 + .5*t2, np.full(t2.shape[:2] + (1,), .5)], -1), 0, 1)*255 + .5)).save(CLIP/'sketches/assets/clip5/faces/skin-pores.png')

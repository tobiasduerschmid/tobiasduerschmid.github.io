#!/usr/bin/env python3
"""Makes the tiling pore height the player lays over the skin map at close range, from MetaHuman's own micro normal tile.

  python3 sketches/tools/sets/complexion/skin_map/micro.py        (from the clip-5 folder; NumPy and Pillow)

Reads film/metahuman/export/shared/skin/T_SkinMicroNormal.png (tangent-space normals, DirectX green) and writes
sketches/assets/clip5/faces/skin-micro.png: one channel, 0.5 = level, pores are pits. The slopes are integrated in the frequency
domain (Frankot and Chellappa), which keeps the tile seamless. Epic repeats this tile 44 times across the head's chart; so does the player.
"""
from pathlib import Path
import numpy as np
from PIL import Image

CLIP = Path(__file__).resolve().parents[5]
tile = np.asarray(Image.open(CLIP/'film/metahuman/export/shared/skin/T_SkinMicroNormal.png').convert('RGB')).astype(np.float64)/127.5 - 1
nz = np.maximum(tile[..., 2], .2)
slope_x, slope_y = -tile[..., 0]/nz, tile[..., 1]/nz          # DirectX green points down the picture
fy, fx = np.meshgrid(np.fft.fftfreq(tile.shape[0]), np.fft.fftfreq(tile.shape[1]), indexing='ij')
power = fx*fx + fy*fy; power[0, 0] = 1
height = np.fft.ifft2((-1j*fx*np.fft.fft2(slope_x) - 1j*fy*np.fft.fft2(slope_y))/(2*np.pi*power)).real
height -= height.mean(); height /= height.std()
if ((height**3).mean()) > 0: height = -height                  # pores are pits: the long tail of the distribution points down
picture = np.clip(.5 + .16*height, 0, 1)
Image.fromarray((picture*255 + .5).astype(np.uint8)).save(CLIP/'sketches/assets/clip5/faces/skin-micro.png')
print('skin-micro.png', picture.shape, 'skew', float((height**3).mean()))

# The body's colour pattern (MetaHuman body UV, one tile): Epic's scan-based variation of skin colour over torso, arms and hands
# (redder knuckles and palms, veins, paler inner arms). Epic draws colour = bias + gain x pattern; with its gain a little over a quarter
# of the bias for all four people, the pattern becomes a factor around 1 on the person's own tone. Stored as half the factor (0.5 = 1).
pattern = np.asarray(Image.open(CLIP/'film/metahuman/export/shared/body/T_Skin_V1_Body_BC.png').convert('RGB')).astype(np.float64)
empty = pattern.std(2) < 1.5                                   # the grey blocks outside the body's islands
wave = (pattern - pattern[~empty].mean(0))/(2.5*pattern[~empty].std(0))
factor = np.clip(1 + .27*np.clip(wave, -1.5, 1.5), .3, 1.9)**2.2  # from screen steps to light
factor[empty] = 1
Image.fromarray((np.clip(.5*factor, 0, 1)*255 + .5).astype(np.uint8)).save(CLIP/'sketches/assets/clip5/faces/body-tone.png')
print('body-tone.png', factor.shape, factor[~empty].min(), factor[~empty].max())

#!/usr/bin/env python3
"""The scanned relief of hands and forearms (Epic's 4096 body normal), one picture for all four people: Epic gave them the same scanned body.

  uv run -q --with scipy --with numpy --with pillow python sketches/tools/sets/complexion/skin_map/hands.py       (clip-5 folder; under 2 GB)

Writes faces/hand-scan.png: the left half of the body's chart from its top down to row TALL (both hands and arms lie there, the right half is its
mirror image). R, G: tilt along u and v upwards (.5 level, full range .5). B: how deep a place lies in the skin's lines (.5 level, dark in a
crease, light on a ridge), worked out from the same tilt so that colour and relief are always one.
"""
from pathlib import Path
import numpy as np
from scipy import ndimage as nd
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
CLIP = Path(__file__).resolve().parents[5]
TALL = .4375

n = np.asarray(Image.open(CLIP/'film/metahuman/export/captain/skin/hires/body_normal.png').convert('RGB').crop((0, 0, 2048, int(4096*TALL))), np.float32)/127.5 - 1
right, down = n[..., 0], n[..., 1]          # green points down the picture in Epic's files
# Height from the tilt: a surface falls the way its normal leans. Solved in the frequency domain; only lines narrower than about 2 mm are kept.
h, w = right.shape; big = (2*h, 2*w)
fy, fx = np.meshgrid(np.fft.fftfreq(big[0])*2*np.pi, np.fft.rfftfreq(big[1])*2*np.pi, indexing='ij')
square = fx**2 + fy**2; square[0, 0] = 1
spectrum = -1j*(fx*np.fft.rfft2(-right, big) + fy*np.fft.rfft2(-down, big))/square; spectrum[0, 0] = 0
height = np.fft.irfft2(spectrum, big)[:h, :w].astype(np.float32)
fine = nd.gaussian_filter(height, .8) - nd.gaussian_filter(height, 4)
deep = .5 + .5*np.tanh(fine/(2.2*np.percentile(np.abs(fine), 95)))
picture = np.stack([np.clip(.5 + right, 0, 1), np.clip(.5 - down, 0, 1), deep], -1)
Image.fromarray((picture*255 + .5).astype(np.uint8)).save(CLIP/'sketches/assets/clip5/faces/hand-scan.png')
print('tilt spread', float(right.std()), 'line depth 1, 99 %', np.percentile(deep, [1, 99]).round(2))

"""Chart the painted nebula so that the film can draw it at any size.

Reads assets/voidbound/nebula.webp and writes assets/voidbound/space.webp,
its colours without a star, one texel every 2 pixels. js/voidbound/deep-space.mjs
adds everything finer. Needs numpy and Pillow; run it from the repository root:
  python3 scripts/chart-voidbound-space.py
"""
import numpy as np
from PIL import Image, ImageFilter

ART = 'assets/voidbound/'
CELL = 2

painting = Image.open(ART+'nebula.webp').convert('RGB')
# A star is smaller than half of this window, so the middle value skips it.
clear = np.asarray(painting.filter(ImageFilter.MedianFilter(5))).astype(float)/255
width, height = painting.size
rows, columns = height//CELL+2, width//CELL+2
reach = np.arange(-9, 10)
weight = np.exp(-(reach/1.1)**2)
weight /= weight.sum()
padded = np.pad(clear, ((9, 9), (9, 9), (0, 0)), 'edge')
soft = sum(w*np.roll(padded, -k, 0) for k, w in zip(reach, weight))
soft = sum(w*np.roll(soft, -k, 1) for k, w in zip(reach, weight))[9:-9, 9:-9]
y = np.minimum(np.arange(rows)*CELL, height-1)
x = np.minimum(np.arange(columns)*CELL, width-1)
# A square root leaves enough steps for the black between the clouds.
pixels = np.round(255*np.sqrt(np.clip(soft[y][:, x], 0, 1))).astype('uint8')
Image.fromarray(pixels).save(ART+'space.webp', quality=92, method=6)

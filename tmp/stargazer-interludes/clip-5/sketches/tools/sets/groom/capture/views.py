"""The paintings of one person as measurements: hair mask, strand direction, tone, camera.

Everything is held at 1254 × 1254 (0.3 mm a pixel in the side views). Points are in the player's
space (metres, y up, face towards +z) on the corrected head of `likeness/form.py`.
"""
import hashlib
import json
import sys
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

HERE = Path(__file__).resolve().parent
CLIP = HERE.parents[4]
sys.path[:0] = [str(HERE), str(CLIP/'sketches/tools/sets/likeness')]
import form                                             # noqa: E402
from outlines import HAIR                               # noqa: E402

SOURCES = CLIP/'film/assets/faces/sources'
FRONT = {'sophia': ('clean/sophia-front-clean.png', 'clean/sophia-three-quarter-clean.png'),
         'mara': ('clean/mara-front-clean.png', 'clean/mara-three-quarter-clean.png'),
         'malik': ('pilot-master.png', 'malik-turn.png'), 'captain': ('captain-master.png', 'captain-turn.png')}
N = 1254
NAMES = ('front', 'turn', 'left', 'right')


def path(key, view):
    if view in ('front', 'turn'):
        return SOURCES/FRONT[key][view == 'turn']
    return SOURCES/json.loads((SOURCES/'side/views.json').read_text())[key][view]['painting']


def light(rgb):
    return rgb@np.array([.25, .62, .13])


class View:
    def __init__(self, key, name):
        self.key, self.name = key, name
        self.camera = form.views(key)[name]
        image = Image.open(path(key, name)).convert('RGBA')
        if image.size[0] != N:
            image = image.resize((N, N), Image.LANCZOS)
        a = np.asarray(image).astype('f4')
        self.rgb, self.alpha = a[..., :3], a[..., 3]/255
        self.mask = self.hair()

    def hair(self, band=26):
        """The hand-drawn region with its edge moved to the painted edge."""
        store = CLIP/'film/crew-check/rounds/hair-4/work'/f'{self.key}-{self.name}-mask.png'
        guess = np.zeros((N, N), 'u1')
        for ring in HAIR[self.key][self.name]:
            cv2.fillPoly(guess, [np.round(np.array(ring)).astype('i4')], 1)
        stamp = hashlib.md5((('13' if self.key == 'malik' else '')+str(HAIR[self.key][self.name])+str(path(self.key, self.name).stat().st_mtime)).encode()).hexdigest()[:10]
        store = store.with_name(store.stem+'-'+stamp+'.png')
        if store.exists():
            return np.asarray(Image.open(store)) > 127
        band = {'malik': 13}.get(self.key, band)            # his hair is a narrow strip over the forehead from the side
        k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (band, band))
        sure, never = cv2.erode(guess, k, borderValue=1), 1-cv2.dilate(guess, k)
        trimap = np.where(guess > 0, cv2.GC_PR_FGD, cv2.GC_PR_BGD).astype('u1')
        trimap[sure > 0], trimap[never > 0] = cv2.GC_FGD, cv2.GC_BGD
        if self.alpha.min() < .5:
            trimap[self.alpha < .35] = cv2.GC_BGD
        pic = cv2.cvtColor(self.rgb.astype('u1'), cv2.COLOR_RGB2LAB)
        cv2.setRNGSeed(1)
        cv2.grabCut(pic, trimap, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
        out = np.isin(trimap, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype('u1')
        out = cv2.morphologyEx(out, cv2.MORPH_CLOSE, np.ones((7, 7), 'u1'))
        out = cv2.morphologyEx(out, cv2.MORPH_OPEN, np.ones((5, 5), 'u1'))
        Image.fromarray(out*255).save(store)
        return out.astype(bool)

    def project(self, points):
        """Pixels (x, y) and distance from the lens."""
        seen = form.in_camera(points, self.camera)
        uv = .5+self.camera['lens']*seen[..., :2]*[1., -1.]/-seen[..., 2:3]
        return uv*N, -seen[..., 2]

    @property
    def eye(self):
        """The lens in head space."""
        q = np.asarray(self.camera['rotation'], float)*[-1, -1, -1, 1]
        return form.turned(q, -np.asarray(self.camera['shift'], float))+np.asarray(self.camera['center'], float)


def views(key):
    return {name: View(key, name) for name in NAMES}


def outline_picture(view, drawn=None):
    """The painting with the hair mask's edge in green and (optional) another mask's edge in red."""
    p = view.rgb.astype('u1').copy()
    for m, c in ((view.mask, (0, 255, 0)), (drawn, (255, 40, 40))):
        if m is None:
            continue
        cs, _ = cv2.findContours(m.astype('u1'), cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
        cv2.drawContours(p, cs, -1, c, 1)
    return p

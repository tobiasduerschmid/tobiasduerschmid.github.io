"""The fitted neutral head each hair style is cut on, and the packets as they are stored.

Blender space: metres, Z up, the face looks towards -Y, the person's own left is +X.
"""
from functools import lru_cache
from pathlib import Path
import json
import sys

import numpy as np

HERE = Path(__file__).resolve().parent
GROOM = HERE.parent
CLIP = HERE.parents[4]
ASSETS = CLIP/'sketches/assets/clip5/groom'
sys.path[:0] = [str(GROOM), str(GROOM.parent), str(GROOM.parent/'cast')]
STEP = .5/65535
SKIN = 24049          # the first points of the head mesh are the skin


class Head:
    """Fitted neutral skin of one person with the things a hairdresser asks of it."""

    def __init__(self, key):
        from cast_source import ARCHIVE, IDENTITIES
        from conform import performance
        self.key = key
        with np.load(ARCHIVE/'source'/(IDENTITIES[key]+'.npz')) as z:
            tri, mat, uv = z['head_tri'], z['head_mat'], z['head_uv']
            bind = z['head_v'].astype('f8')
            self.bones = dict(zip(z['bones'], z['rest'][:, :3, 3]))
        skin = tri[mat == 0]
        skin = skin[skin.max(1) < SKIN]
        self.tri = skin.astype('i8')
        self.v = np.asarray(performance(key)[1], 'f8')[:SKIN]
        corner = np.flatnonzero(mat == 0)
        self.uv = np.zeros((SKIN, 2))
        flat = tri[mat == 0].ravel()
        ok = flat < SKIN
        self.uv[flat[ok]] = uv.reshape(-1, 3, 2)[mat == 0].reshape(-1, 2)[ok]
        # The packet origin of the old builder: the widest point of the ear, on the mid plane.
        top = bind[np.unique(tri[mat == 0])]
        ear = top[top[:, 2] > self.bones['neck_02'][2]]
        self.origin = ear[ear[:, 0].argmax()].copy()
        self.origin[0] = 0
        a, b, c = np.moveaxis(self.v[self.tri], 1, 0)
        n = np.cross(b-a, c-a)
        self.area = .5*np.linalg.norm(n, axis=1)
        self.face_normal = n/np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-20)
        vn = np.zeros_like(self.v)
        for k in range(3):
            np.add.at(vn, self.tri[:, k], n)
        self.normal = vn/np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-20)


@lru_cache(maxsize=4)
def head(key):
    return Head(key)


class Stored:
    """A packet as the player reads it."""

    def __init__(self, stem, folder=ASSETS):
        self.meta = json.loads((folder/(stem+'.json')).read_text())
        self.bin = (folder/(stem+'.bin')).read_bytes()
        self.origin = np.array(self.meta['origin'])

    def points(self, rec):
        shape = (rec['n'], rec['m'], 3) if 'm' in rec else (rec['n'], 3)
        raw = np.frombuffer(self.bin, '<u2', int(np.prod(shape)), rec['xyz'])
        return raw.reshape(shape)*self.meta['step']+self.origin

    def lock(self, name):
        return next(l for l in self.meta['locks'] if l['name'] == name)

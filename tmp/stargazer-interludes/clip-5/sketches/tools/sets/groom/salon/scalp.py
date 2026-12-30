"""Where hair grows on each head: the hairline all the way round, and roots inside it.

The hairline is drawn in directions seen from the middle of the skull: `az` 0 is the middle of
the forehead, 90 the ear, 180 the middle of the nape; `el` is the height in degrees above the
level 35 mm over the top of the ear. Each person has one list of (az, el) corners; a smooth
curve runs through them and is mirrored. The ear with a bare strip around it is cut out by
the ear points of the head mesh itself, so the line holds for any ear.
"""
import json

import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree

from base import CLIP, SKIN

# az: el of the line. Front and temples follow the paintings; sideburn, the strip behind the
# ear and the nape are where they grow on people with these hairstyles.
LINES = {
    'sophia': [(0, 22), (12, 21), (24, 17), (34, 6), (42, -5), (50, -14), (58, -24), (64, -31), (72, -30),
               (95, -40), (106, -50), (120, -56), (140, -60), (160, -62), (180, -62)],
    'captain': [(0, 21), (12, 20), (22, 15), (30, 5), (40, -3), (50, -11), (58, -22), (64, -33), (72, -34),
                (95, -40), (106, -50), (120, -57), (140, -60), (160, -61), (180, -60)],
    'mara': [(0, 19), (12, 18), (22, 13), (32, 2), (42, -6), (50, -14), (58, -22), (64, -29), (72, -28),
             (95, -40), (106, -50), (120, -55), (140, -59), (160, -61), (180, -61)],
    'malik': [(0, 21), (12, 20), (22, 17), (30, 13), (37, 2), (44, -12), (52, -24), (60, -33), (66, -38), (72, -38),
              (95, -40), (106, -47), (120, -51), (140, -53), (160, -52), (180, -51)],
}
EAR_GAP = .0045    # bare skin between the ear's fold and the first hairs


def smooth(x):
    x = np.clip(x, 0., 1.)
    return x*x*(3-2*x)


class Scalp:
    def __init__(self, head, line=None, ear_gap=EAR_GAP):
        self.head = head
        self.centre = head.origin+[0, 0, .035]
        az, el = zip(*(line or LINES[head.key]))
        self.line = PchipInterpolator(az, el)
        meta = json.loads((CLIP/'sketches/assets/clip5/faces'/(head.key+'.json')).read_text())
        off, n = meta['pinna']
        pinna = np.fromfile(CLIP/'sketches/assets/clip5/faces'/(head.key+'.bin'), '<f4', n, offset=off)[:SKIN]
        self.pinna = pinna
        self.ear = cKDTree(head.v[pinna > .3])
        self.ear_gap = ear_gap
        self.inside = self.depth(head.v)
        self.skin = cKDTree(head.v)

    def angles(self, p):
        d = p-self.centre
        r = np.linalg.norm(d, axis=-1)
        return np.degrees(np.arctan2(np.abs(d[..., 0]), -d[..., 1])), np.degrees(np.arcsin(d[..., 2]/r)), r

    def depth(self, p):
        """Metres inside the hairline along the skin (negative outside)."""
        az, el, r = self.angles(p)
        inside = np.radians(el-self.line(az))*r
        inside = np.minimum(inside, .14-r)      # shoulders are not scalp
        return np.minimum(inside, self.ear.query(p)[0]-self.ear_gap)

    def roots(self, count, rng, edge=.007, floor=.0, band=None, ragged=1.8, shift=0.):
        """Roots spread evenly by area. Towards the line they thin out over `edge` metres:
        the first hairs of a hairline stand singly, the full density is reached behind it."""
        h = self.head
        tri = h.tri[(self.inside[h.tri] > -.002).any(1)]
        a, b, c = np.moveaxis(h.v[tri], 1, 0)
        area = .5*np.linalg.norm(np.cross(b-a, c-a), axis=1)
        out_p, out_n, out_d = [], [], []
        total = 0
        want = count
        while total < count:
            pick = rng.choice(len(tri), int(want*1.6)+100, p=area/area.sum())
            u, v = rng.random((2, len(pick)))
            flip = u+v > 1
            u[flip], v[flip] = 1-u[flip], 1-v[flip]
            w = np.stack((1-u-v, u, v), 1)
            p = np.einsum('ij,ijk->ik', w, h.v[tri[pick]])
            n = np.einsum('ij,ijk->ik', w, h.normal[tri[pick]])
            d = self.depth(p)
            # An irregular edge: the line itself wanders by a millimetre or two.
            az, el, _ = self.angles(p)
            side = np.sign(p[:, 0])
            wander = .0013*np.sin(az*.9+side*1.7)+.0009*np.sin(az*2.3+side*4.1)+.0006*np.sin(az*5.9+side)+.0005*np.sin(az*13.+side*2.)
            # No hairline is a line: it wanders, and single hairs stand a little before it.
            d = d+ragged*wander+shift+rng.normal(0, .0004*ragged, len(d))
            keep = rng.random(len(p)) < np.maximum(floor*(d > 0), smooth(d/edge)**1.5)
            if band is not None:
                keep &= d < band
            out_p.append(p[keep]); out_n.append(n[keep]); out_d.append(d[keep])
            total += keep.sum()
        p, n, d = (np.concatenate(x)[:count] for x in (out_p, out_n, out_d))
        return p, n/np.linalg.norm(n, axis=1, keepdims=True), d

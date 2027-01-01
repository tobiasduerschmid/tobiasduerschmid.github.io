"""What the paintings say about hair on the face, per point of the skin: how much of it, how white, which way it lies.

  run.sh face.py captain      # writes film/assets/groom/<key>-face.npz (24,049 values each)

Skin is orange, hair on it is not: hairs pull the colour towards grey, white ones up, dark ones down.
"""
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

from flow import Measured
from surface import SKIN, Shell, smooth, unit
from views import CLIP, N, views

STORE = CLIP/'film/assets/groom'
PULL = {'front': 1.3, 'turn': 1.1, 'left': 1., 'right': 1.}


def measure(key):
    shell = Shell(key)
    shell.t[:] = 0
    p, n = shell.head, shell.normal
    out = {k: np.zeros(SKIN) for k in ('grey', 'light', 'warm')}
    T, some = np.zeros((SKIN, 3, 3)), np.zeros(SKIN)
    for name, v in views(key).items():
        rgb = v.rgb
        # Pigment without the lamps' colour: how far red stands above blue, in stops, against this painting's skin.
        warm = np.log2((rgb[..., 0]+8)/(rgb[..., 2]+8))
        lum = np.log2(np.clip(rgb/255, 0, 1)**2.2@np.array([.25, .62, .13])+.004)
        m = Measured.__new__(Measured)
        gx, gy = gaussian_filter(lum, 1.1, order=(0, 1)), gaussian_filter(lum, 1.1, order=(1, 0))
        s = np.sqrt(gx*gx+gy*gy)+1e-6
        xx, xy, yy = (gaussian_filter(a*s**-.7, 3.2) for a in (gx*gx, gx*gy, gy*gy))
        ang = .5*np.arctan2(2*xy, xx-yy)+np.pi/2
        sure = np.sqrt((xx-yy)**2+4*xy*xy)/(xx+yy+1e-6)
        z = shell.depth_map(v, p, shell.tri)
        px, d = v.project(p)
        c = [px[:, 1], px[:, 0]]
        read = lambda a, o=1: map_coordinates(a, c, order=o, mode='nearest')
        face = (unit(v.eye-p)*n).sum(1)
        w = smooth((face-.2)/.6)*PULL[name]*(d < read(z, 0)+.003)*((px > 2) & (px < N-3)).all(1)
        # the blue lamp's rim says nothing about pigment
        w = w*(1-smooth((read(gaussian_filter((rgb[..., 2] > rgb[..., 0]).astype('f4'), 5))-.1)/.4))
        w = w**5
        broad, wide = gaussian_filter(lum, 3), gaussian_filter(warm, 3)
        out['grey'] += w*read(wide); out['light'] += w*read(broad); out['warm'] += w*read(gaussian_filter(rgb[..., 0], 3))
        q = np.stack((np.cos(read(ang, 0)), np.sin(read(ang, 0))), 1)
        ref = np.where(np.abs(n[:, 1:2]) > .9, [[1., 0, 0]], [[0, 1., 0]])
        a = unit(np.cross(ref, n)); b = np.cross(n, a)
        h = 5e-4
        ja, jb = (v.project(p+a*h)[0]-px)/h, (v.project(p+b*h)[0]-px)/h
        det = ja[:, 0]*jb[:, 1]-ja[:, 1]*jb[:, 0]
        det = np.where(np.abs(det) < 1e3, np.copysign(1e3, det), det)
        t = unit(a*((q[:, 0]*jb[:, 1]-q[:, 1]*jb[:, 0])/det)[:, None]+b*((ja[:, 0]*q[:, 1]-ja[:, 1]*q[:, 0])/det)[:, None])
        T += (w*read(sure))[:, None, None]*t[:, :, None]*t[:, None, :]
        some += w
    for k in out:
        out[k] /= np.maximum(some, 1e-9)
    vec = np.linalg.eigh(T+1e-9*np.eye(3))[1][:, :, 2]
    vec *= np.sign(-vec[:, 1:2]+1e-9)                       # beards point down
    return dict(out, along=vec, seen=some)


if __name__ == '__main__':
    key = sys.argv[1]
    got = measure(key)
    STORE.mkdir(exist_ok=True)
    np.savez(STORE/f'{key}-face.npz', **{k: v.astype('f4') for k, v in got.items()})
    print({k: np.round(np.percentile(got[k], [5, 25, 50, 75, 95]), 2) for k in ('grey', 'light')})

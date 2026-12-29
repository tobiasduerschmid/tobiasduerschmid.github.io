"""Inspect visible, lit cheek and jaw edges from original RGB samples."""
import numpy as np
from PIL import Image


def read_rgb(path):
    with Image.open(path) as image:
        return np.asarray(image.convert('RGB'))


def edge(rgb, axes, side, predicted, level):
    # Follow the face horizontal. Reject hair, shadow or another object
    # competing with the skin-to-background step instead of filling gaps.
    x = predicted + side * np.arange(-22.,22.1,0.35)
    y = level + np.linspace(-1.2,1.2,7)
    probes = x[:,None]+side*np.array([-5.,-1.8,-.8,.8,1.8,5.])
    u,v = np.broadcast_arrays(probes[:,:,None], y)
    ij = np.floor(axes.pixels(np.stack([u,v],axis=-1))).astype(int)
    if (ij < 0).any() or (ij >= [rgb.shape[1],rgb.shape[0]]).any():
        return None
    values = rgb[ij[...,1],ij[...,0]] @ np.array([.45,.40,.15])
    profile = np.median(values,axis=-1)
    steps = profile[:,:3]-profile[:,5:2:-1]
    score = steps @ np.array([.24,.45,.31])
    peak = int(np.argmax(score))
    ambiguous = (np.abs(x-x[peak])>7.) & (score>.78*score[peak])
    if score[peak]<25 or steps[peak,0]<20 or np.any(ambiguous):
        return None
    if abs(x[peak]-predicted)>20:
        return None
    return float(x[peak])


def sample(rgb, axes, face):
    jaw = face['faceContour']
    # y is in hundredths of the projected interocular span below the eyes.
    data = {}
    for name,sign,outline in [('right',1,jaw[:9]),('left',-1,jaw[:7:-1])]:
        for level in range(10,171,10):
            if level < outline[0,1] or level > outline[-1,1]:
                continue
            guess = np.interp(level,outline[:,1],outline[:,0])
            boundary = edge(rgb, axes, sign, guess, level)
            if boundary is not None:
                data[f'{name}.edge_{level:03d}'] = boundary
    return data

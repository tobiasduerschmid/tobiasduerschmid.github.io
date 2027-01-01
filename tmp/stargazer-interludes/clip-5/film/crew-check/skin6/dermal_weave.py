"""An interrupted network of fine creases in millimetres of the neutral chart.

The relief of the pore tile is already present. Only the longer skin furrows
need a field of their own. The same height supplies the slope and the valley
part of the surface film. Its two sides exchange light as the head turns.
"""
import cv2
import numpy as np

from face_chart import HEIGHT, WIDTH, PER_MM, noise_field, smooth, fade, feather


def folds(seed, weight):
    """Locally oriented, interrupted creases on the fine chart."""
    noise = noise_field(seed)
    y, x = np.ogrid[:HEIGHT, :WIDTH]
    x = (x.astype('f4') - WIDTH*.5)/PER_MM
    y = (y.astype('f4') - HEIGHT*.5)/PER_MM
    # Coordinates bend slowly enough to keep the fine field continuous.
    u = x + .42*noise(8.7) + .056*noise(1.23) + .012*noise(.41)
    v = y + .33*noise(7.5) + .079*noise(1.48) + .014*noise(.49)
    sweep = np.tanh(x/24.)*(1.85*np.sin(y*.09) - .18*x)
    parcel = .73 + .43*noise(5.4) + .22*noise(1.15)

    def line_set(period, angle, aspect):
        theta = np.float32(angle)
        along = np.cos(theta)*u + np.sin(theta)*(v+sweep)
        cross = -np.sin(theta)*u + np.cos(theta)*(v+sweep)
        # Zero crossings of a stretched smooth field make ridges of
        # different lengths. Measuring distance in the final coordinates
        # keeps a groove's width independent of its orientation.
        grain = noise(period, aspect)
        coords = (along*PER_MM+WIDTH/2, cross*PER_MM+HEIGHT/2)
        band = cv2.remap(grain, *coords, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT_101)
        gy, gx = np.gradient(band)
        dist = band/np.sqrt((gx*gx+gy*gy)*PER_MM**2+.004)
        width = np.clip(.086+.018*noise(.61), .055, .15)
        strength = fade(.44*noise(.65) + noise(1.84), -.42, .88)
        return strength*np.exp(-.5*np.square(np.clip(dist/width, -5., 5.)))

    # Skin is stretched in different directions around the cheek pads,
    # across the brow and below the orbit. Break off at the creases.
    field = line_set(1.15, .60, 3.2)
    field += .84*line_set(1.37, -.71, 2.38)
    field += .52*line_set(.96, 1.24, 2.56)
    field = np.tanh(field)*np.clip(parcel, .10, 1.45)
    return -.024*smooth(field*weight*feather(8, 72), .046)


def on_surface(relief, height):
    """The negative physical gradient in the head's upward-v convention."""
    dy, dx = np.gradient(height)
    valley = height - smooth(height, .24)
    lean = (-dx*PER_MM/.42, dy*PER_MM/.42, valley/.028)
    result = relief.copy()
    for k, term in enumerate(lean):
        signal = relief[..., k].astype('f4') + 127.*term
        result[..., k] = np.uint8(np.clip(np.rint(signal), 0, 255))
    return result

"""Recover the fine folds and variation in surface oil from the scanned map."""
import cv2
import numpy as np
from scipy.ndimage import gaussian_filter

from face_chart import (PER_MM, RECT, WIDTH, HEIGHT, EXPORT, FACES, crop, fade,
                        feather, noise_field, read, smooth)


def signed(signal, unit=.001):
    return np.uint8(np.clip(np.round(signal/unit)+128, 0, 255))


def pigment(source):
    """A high-pass difference from the 4K fit, with its local confidence."""
    left, top, right, bottom = RECT
    table = np.arange(256, dtype="f4")/255.
    table = np.where(table <= .04045, table/12.92, ((table+.055)/1.055)**2.4)

    def luminance(path, stride):
        rgb = read(path, "RGB")
        if rgb.shape[:2] != (4096//stride, 4096//stride):
            raise ValueError(f"Wrong chart dimensions in {path}")
        red, green, blue = rgb[top//stride:bottom//stride,
                               left//stride:right//stride].transpose(2, 0, 1)
        light = table[red]*.2126 + table[green]*.7152 + table[blue]*.0722
        return np.log(.003 + light)

    coarse = luminance(FACES / "sophia-skin.jpg", 2)
    full = luminance(source / "sophia-skin.jpg", 1)
    delta = full - cv2.resize(coarse, (WIDTH, HEIGHT), interpolation=cv2.INTER_LINEAR)
    # Reject a second contour where the two registrations disagree.
    transfer = delta - smooth(delta, .145)
    agree = 1.-fade(smooth(abs(delta), .37), .05, .16)
    transfer = .10*np.tanh(transfer/.10)*agree
    pore, fine, middle, broad = (smooth(full, width) for width in (.074, .205, .635, 1.58))
    spots = fine-middle
    shade = middle-broad
    intensity = abs(spots) + .56*abs(shade)
    rms = np.sqrt(smooth(np.minimum(intensity, .09)**2, 2.15))
    quiet = 1.-fade(rms, .012, .033)
    small = .075*np.tanh((.78*transfer + .48*(pore-fine))/.075)
    larger = .12*np.tanh((spots + .43*shade)/.12)
    return np.stack((signed(small), signed(larger), np.uint8(np.round(255.*quiet))), axis=-1)


def scanned_folds(lean, reflection):
    """Preserve the two sides of each fold and derive its coating separately."""
    grains, broad, plane = (smooth(lean, width) for width in (.083, .37, 1.1))
    dx, dy = cv2.split(grains)
    # UV y increases up, while decoded rows increase down.
    valley = np.gradient(dy, axis=0)-np.gradient(dx, axis=1)
    concavity = valley/np.sqrt(smooth(valley*valley, 1.32)+1.e-5)
    groove = np.tanh(.71*np.maximum(0, concavity-.12))
    height = smooth(groove, .048)-smooth(groove, .164)
    dv, du = np.gradient(height)
    rim = np.stack((du, -dv), axis=-1)*PER_MM*.0105
    relief = .56*(grains-broad) + .30*(broad-plane) + rim
    wet = smooth(reflection, .093)-smooth(reflection, .68)
    wet /= np.sqrt(smooth(wet*wet, 2.3)+.0001)
    coating = 1.74*np.tanh((.65*wet-.38*concavity-.32*groove)/1.74)
    return relief, coating


def secondary_folds():
    """Short, branching grooves under a tenth of a millimetre wide."""
    noise = noise_field(seed=42325)

    def furrows(period, aspect):
        field = noise(period, aspect)+.27*noise(period*.41, aspect)
        dy, dx = np.gradient(field)
        gradient = np.sqrt((dx*dx+dy*dy)*PER_MM**2+.36)
        distance = np.minimum(1., abs(field)/gradient)
        width = np.clip(.064+.013*noise(.55), .042, .095)
        trace = np.exp(-.5*(distance/width)**2)
        return smooth(trace, .033) * fade(noise(.83), -.96, .56)

    depth = .012*furrows(.59, 1.24) + .007*furrows(.37, .82)
    dv, du = np.gradient(depth)
    return np.stack((du, -dv), axis=-1)*PER_MM, depth


def relief(regions):
    """Pack tangent lean in red and green, local oil bias in blue."""
    base = read(FACES / "sophia-skin-relief.png")
    left, top, right, bottom = RECT
    patch = base[top:bottom, left:right]
    lean = patch[..., :2].astype("f4")/255.-.5
    gleam = (patch[..., 2].astype("f4")/(255*.75))**2
    folds, coating = scanned_folds(lean, gleam)
    nose, cheek, chin, lids = map(crop, regions)
    weight = np.minimum(1., nose+cheek+.52*chin+.47*lids) * feather(10., 75.)
    slopes, depth = secondary_folds()
    coating -= .41*.31*(depth-smooth(depth, .27))/.003
    out = lean + (.40*folds+.41*slopes)*weight[..., None]
    patch[..., :2] = np.uint8(np.clip(np.round((out+.5)*255), 0, 255))
    base[..., 2] = 128
    patch[..., 2] = signed(coating*weight, 1/58.)
    return base


def micro_tile():
    """Keep the shared pore normals. Only Sophia reads this cavity channel."""
    tile = read(FACES / "skin-pores.png", "RGB")
    cavity = read(EXPORT / "T_skinMicro3_CAV.png", "RGB").astype("f4")/255.
    r, g, b = cavity.transpose(2, 0, 1)
    field = gaussian_filter(.74*g-.54*r-.12*b, 1.1, mode="wrap")
    field -= gaussian_filter(field, 27., mode="wrap")
    field = np.tanh(field/.44)
    tile[..., 2] = np.uint8(np.clip(np.round((field-field.mean())*124)+128, 0, 255))
    return tile

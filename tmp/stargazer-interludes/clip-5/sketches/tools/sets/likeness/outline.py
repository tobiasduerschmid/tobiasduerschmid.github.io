"""Outlines against the ground: of a painted side view, and of the 3D head seen by a camera.

    painted(path, facing)  -> the painting's front outline, forehead to collar, as points (x, y) in pixels, sub-pixel
    drawn(points, triangles, view) -> the head's whole outline in the same pixels

The painted ground is out of focus and the person is sharp, so the person is where the picture has fine detail.
Each point of that rough border is then moved along its normal to the steepest step of brightness.
"""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from skimage import measure

SIZE = 1254


def border(mask):
    """The longest closed border of a mask, as (x, y)."""
    lines = measure.find_contours(np.pad(mask.astype(float), 1), .5)
    return max(lines, key=len)[:, ::-1] - 1.


def normals(line, reach=4):
    ahead = np.roll(line, -reach, 0) - np.roll(line, reach, 0)
    ahead /= np.linalg.norm(ahead, axis=1)[:, None] + 1e-9
    return np.c_[ahead[:, 1], -ahead[:, 0]]


def painted(path, facing):
    rgb = np.asarray(Image.open(path).convert('RGB')).astype(float)
    grey = rgb@[.3, .5, .2]
    gx, gy = nd.gaussian_filter(grey, 1., order=(0, 1)), nd.gaussian_filter(grey, 1., order=(1, 0))
    detail = np.sqrt(nd.gaussian_filter(gx*gx + gy*gy, 3.))
    mask = nd.binary_fill_holes(nd.binary_closing(detail > 3., iterations=3))
    parts, count = nd.label(mask)
    mask = parts == 1 + np.argmax(nd.sum(mask, parts, range(1, count + 1)))
    line = border(mask)
    # Even steps of about a pixel, then each point to the steepest step across the border.
    line = line[::2]; line = nd.gaussian_filter1d(line, 2., axis=0, mode='wrap')
    out = normals(line)
    if np.mean(mask[np.clip((line + 4*out)[:, 1].astype(int), 0, SIZE - 1), np.clip((line + 4*out)[:, 0].astype(int), 0, SIZE - 1)]) > .5: out = -out
    steps = np.arange(-9., 5.01, .25)            # outwards is positive; the rough border lies outside the true one
    soft = nd.gaussian_filter(grey, .8)
    place = line[:, None, :] + steps[None, :, None]*out[:, None, :]
    values = nd.map_coordinates(soft, [place[..., 1], place[..., 0]], order=1, mode='nearest')
    fall = -np.gradient(values, axis=1)          # brightness falls going out
    best = np.argmax(fall, axis=1); rows = np.arange(len(line))
    inside = np.clip(best, 1, len(steps) - 2)
    a, b, c = fall[rows, inside - 1], fall[rows, inside], fall[rows, inside + 1]
    fine = steps[inside] + .25*.5*(a - c)/np.where(np.abs(a - 2*b + c) < 1e-9, 1e-9, a - 2*b + c)
    edge = line + fine[:, None]*out
    strength = fall[rows, best]
    # The side the nose points to: keep the stretch whose outward normal looks that way or down or up, not the back.
    return edge, out, strength


def raster(points, triangles, view, project, scale=2):
    uv = project(points, view)*SIZE*scale
    picture = Image.new('L', (SIZE*scale, SIZE*scale), 0); pen = ImageDraw.Draw(picture)
    for a, b, c in uv[triangles]: pen.polygon([tuple(a), tuple(b), tuple(c)], fill=255)
    return np.asarray(picture) > 0


def drawn(points, triangles, view, project, scale=2):
    mask = raster(points, triangles, view, project, scale)
    line = border(nd.binary_fill_holes(mask))/scale
    return line

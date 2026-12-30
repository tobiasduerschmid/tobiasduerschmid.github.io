"""Construct a scene-linear residual band and the player's lattice addressing.

The only image used as a pigment source is the actor's fitted turn. It
stays at native sampling density. The generated transform lookup holds
three independent sets of integer lattice sites over the neutral body.
"""
from functools import lru_cache

import bpy
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

from native_projection import portraits
from reflectance import linear_srgb


# Cell ranges cover both body extremes at the finest of the actor densities.
# Shift before packing so all coordinates remain positive and sub-texel safe.
PLANES = ((1, 2, 1.3), (0, 2, 2.7), (0, 1, 5.6))
OFFSETS = ((392, 128), (256, 128), (126, 438))
SIDE = 512


@lru_cache(maxsize=4)
def residual(key, window):
    """Subtract the same two bilinear mip levels across the sensor grid."""
    u, v, support, _ = window
    path = portraits(key)[1]
    with Image.open(path) as source:
        width, height = source.size
        if width != height or width != 2896:
            raise ValueError('Expected a 2896 px turn projection for '+key)
        radius = round(width*support)
        x, y = round(width*u)-radius, round(height*(1.-v))-radius
        # Preserve the original mip grid phase, including a whole source
        # pixel of margin in both the 8 and 16 texel box filters.
        left, top = 16*(x//16-1), 16*(y//16-1)
        right, bottom = 16*((x+2*radius+15)//16+1), 16*((y+2*radius+15)//16+1)
        region = np.asarray(source.crop((left, top, right, bottom)))[..., :3]
    values = linear_srgb(region)
    x, y = x-left, y-top
    detail = values[y:y+2*radius, x:x+2*radius]
    grid = np.indices(detail.shape[:2]) + np.array([y+.5, x+.5])[:, None, None]

    def mip(size):
        boxes = values.reshape(len(values)//size, size, values.shape[1]//size, size, 3)
        plane = boxes.mean(axis=(1, 3))
        uv = grid/size-.5
        return np.stack([map_coordinates(channel, uv, order=1)
                         for channel in np.moveaxis(plane, 2, 0)], axis=2)

    low = .44*mip(8)+.56*mip(16)
    band = (detail-low)/(low+[.049, .025, .021])
    grey = band@[.25, .57, .18]
    scale = np.sqrt(1.+14.*np.sum(band*band, axis=2))
    colour = (.54*grey[..., None]+.46*band)/scale[..., None]
    return colour[::-1]


@lru_cache(maxsize=4)
def contrast(key, window):
    """Recover variance lost in the extra filtered Cycles projection.

    The flat centre of the patch excludes the source silhouette. Keep
    the band near 5% relative RMS before triplanar interpolation.
    """
    tile = residual(key, window)
    y, x = np.indices(tile.shape[:2])+.5-len(tile)/2.
    band = tile[(x*x+y*y)<(.39*len(tile))**2]
    sigma = np.std(band@[.2126, .7152, .0722])
    return np.clip(.049/max(sigma, .004), .625, 1.34)


def random_site(x, y, layer, offset):
    """The player's float32 hash. Only integers select the patch transform."""
    x, y, z = [np.mod((axis+np.float32(offset))*np.float32(.1031), np.float32(1.))
               for axis in (x, y, np.float32(layer))]
    shift = x*(y+np.float32(31.32))+y*(z+np.float32(31.32))+z*(x+np.float32(31.32))
    return np.mod(((x+shift)+(y+shift))*(z+shift), np.float32(1.))


def grain(point):
    """Trilinear value noise on the neutral gland sites, with zero mean."""
    position = np.asarray(point, dtype=np.float32)
    lattice = np.floor(position)
    f = position-lattice
    phase = f*f*(3.-2.*f)
    result = np.zeros(len(point), dtype=np.float32)
    for corner in np.ndindex(2, 2, 2):
        x, y, z = (lattice+np.asarray(corner, dtype=np.float32)).T
        weight = np.where(corner, phase, 1.-phase).prod(axis=1)
        result += weight*random_site(x, y, z, 0.)
    return result-.5


def placements():
    """Each site stores horizontal and vertical displacement and one turn."""
    y, x = np.indices((SIDE, SIDE), dtype=np.float32)
    layers = []
    for (_, _, axis), (u, v) in zip(PLANES, OFFSETS):
        layers.append(np.stack([random_site(x-u, y-v, axis, shift)
                                for shift in (.317, .782, 2.417)], axis=2))
    return np.concatenate(layers, axis=1)


def packed(name, build):
    """Pack linear values, including negative contrast, in the editable file."""
    if name in bpy.data.images:
        return bpy.data.images[name]
    rgb = build()
    height, width = rgb.shape[:2]
    pixels = np.ones((height, width, 4), dtype=np.float32)
    pixels[..., :3] = rgb
    image = bpy.data.images.new(name, width, height, alpha=False, float_buffer=True, is_data=True)
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    image.pack()
    return image

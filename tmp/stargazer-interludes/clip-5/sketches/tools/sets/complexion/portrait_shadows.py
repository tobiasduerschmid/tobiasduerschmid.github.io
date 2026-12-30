"""Residual light removal around the eyes and the openings of the nose.

The studio source contains deep fixed shadows. Reconstruct diffuse skin
on those narrow surfaces so the new lights can reveal the actual folds.
Widths in this file are in mm on each actor's neutral head.
"""
from typing import NamedTuple

import numpy as np

from native_pigment import albedo
from native_projection import LUMA
from portrait_uv import smooth
from tissue_nodes import range_weight, scalar_field


# Strength of the return from the cheek and flush response in film-complexion.
PAD = {'sophia': .818, 'mara': .474, 'malik': .186, 'captain': .238}
BLOOM = {'sophia': .925, 'mara': .169, 'malik': .075, 'captain': .044}


class Nose(NamedTuple):
    wing: np.ndarray
    inside: np.ndarray
    vault: np.ndarray
    shaft: np.ndarray


def aperture(capture):
    """Leave reflected light on the vestibular floor as the face turns."""
    nose = (capture.points-capture.points[17088])*1000.
    width = max(10., abs(nose[11424, 0]))
    x, h, z = nose.T
    side = abs(x)/width
    depth = -z/max(10., abs(nose[11424, 2]))
    zone = smooth(1.32, .973, side)*smooth(.025, .28, depth)*smooth(1.54, 1.26, depth)
    zone *= smooth(-17., -10.8, h)*smooth(8.9, 1.1, h)
    opening = zone*smooth(.043, .156, side)*smooth(.989, .801, side)
    ao = capture.regions[:, 0]
    ny, nz = capture.normals[:, 1:].T
    fold = smooth(.17, -.41, nz)*smooth(.855, .489, ao)
    inside = opening*np.maximum(smooth(.709, .098, ao), .194*fold)
    floor = smooth(.303, .489, -h/width)*smooth(-.041, .714, ny)*smooth(.164, .661, depth)
    vault = opening*smooth(.699, .201, ao)*(.92+.08*smooth(-.24, .355, ny))
    bridge = smooth(23., 13., abs(x))*smooth(-25., -9., z)*smooth(26., 11., abs(h))
    return Nose(zone, inside*(1.-.84*floor), vault*(1.-.904*floor), bridge)


def orbital_offset(capture):
    delta = (capture.points-capture.orbits[1])*1000.
    delta[:, 0] = 1000.*(abs(capture.points[:, 0])-abs(capture.orbits[1, 0]))
    return delta.T


def brow_groom(capture):
    """Lighten photographed hairs where the animated inner brow grows."""
    temple = abs(1000.*(capture.points[:, 0]-capture.points[16958, 0]))-27.
    ridge = 1000.*(capture.points[:, 1]-capture.orbits[1, 1])-17.47-.094*temple
    line = np.exp(-.5*(ridge/2.85)**2)
    return .065*line*smooth(-14., -7., temple)*smooth(15., 4., temple)


def complexion(key, capture, nose):
    """Blend the two swatches towards clean skin at the working light level."""
    x, y, z = orbital_offset(capture)
    height = (capture.points[:, 1]-capture.points[17088, 1])*1000.
    orbit = np.exp(-.5*(((x+3.)/15.)**2+((y+7.)/7.)**2+((z-6.)/16.)**2))
    bridge = smooth(6., 16., height)*smooth(34., 19., height)
    wrap = np.maximum(nose.shaft, orbit)*(1.-.94*nose.inside)
    fill = PAD[key]*.411*wrap*(1.-.78*bridge)
    recess = np.maximum(nose.inside, nose.wing*smooth(-10.9, -5.7, height))
    fill = 1.-(1.-fill)*(1.-.902*recess)
    mid = np.asarray(albedo(key))
    ground = capture.base*(mid/capture.exposure['mid'])
    target = .74*mid+.26*ground
    wall = nose.inside[:, None]
    target *= (.973, .927, .888)-wall*(.413, .556, .640)
    return target, fill


def undertone(key, capture, nose):
    """Retain the lower orbital roll and the malar flush in the moving skin."""
    x, y, z = orbital_offset(capture)
    lateral = (x+.5)/13.6
    below = -3.72+1.09*lateral+2.27*lateral*lateral-y
    orbit = smooth(1.42, .76, abs(lateral))*smooth(3., 10.2, z)
    fold = np.exp(-.5*((below-6.02-.39*lateral)/1.17)**2)
    crest = np.exp(-.5*((below-3.12-.124*lateral)/1.41)**2)
    tint = (1.-.222*orbit*fold)[:, None]*(1.+(orbit*crest)[:, None]*(.093, .105, .116))
    oil = 1.+orbit*(.027-.206*fold)
    depth = 1000.*(capture.points[17088, 1]-capture.points[:, 1])
    sill = smooth(-1., 6.8, depth)*smooth(12.8, 7., depth)*nose.shaft*(1.-nose.inside)
    tint *= (1.-(.103-.079*PAD[key])*sill)[:, None]
    malar = ((abs(x)-8.21)/13.7)**2+((y+22.8)/10.1)**2+((z-13.2)/15.8)**2
    blush = np.exp(-.5*malar)*smooth(.011, .025, abs(capture.points[:, 0]))
    return tint*(1.+(BLOOM[key]*blush)[:, None]*(.027, -.061, -.046)), oil


def recover(g, key, hue):
    """Restore only a baked shadow. The live mesh occludes each Cycles light."""
    ratio = g.node('VectorMath', 'Local diffuse level', operation='DOT_PRODUCT')
    g.link(hue, ratio.inputs[0])
    g.link(LUMA/(np.asarray(albedo(key))@LUMA), ratio.inputs[1])
    if key == 'sophia':
        blocked = range_weight(g, ratio.outputs['Value'], .44, .097, 'Baked brow')
        opacity = g.math('MULTIPLY', blocked, scalar_field(g, 'Brow veil'))
        hue = g.mix(hue, g.attribute('Primer'), opacity, label='Brow undercoat')
    shade = range_weight(g, ratio.outputs['Value'], .89, .27, 'Baked shadow')
    weight = g.math('MULTIPLY', shade, scalar_field(g, 'Shadow coverage'))
    surface = g.mix(hue, g.attribute('Skin recovery'), weight, label='Shadow removal')
    return g.mix(surface, g.attribute('Undertone'), 1., 'MULTIPLY', 'Malar pad')

"""Match peripheral diffuse colour and the thin surface film to the cheeks.

Measure before lighting, in the neutral mesh. Real shadows under the chin,
beside the ear, between the fingers and under the collar remain ray traced.
Anatomical masks protect eyes, central features and both lip surfaces.
"""
import numpy as np
from scipy.spatial import cKDTree

import follicles
from native_pigment import albedo
from native_projection import LUMA
from portrait_uv import smooth


def samples(key, colours, fields, observed):
    """Estimate the diffuse contact sheet before microdetail and illumination."""
    base = colours['Primer']
    hue = base+(observed-base)*fields['Coverage'][:, None]
    mid = np.asarray(albedo(key))
    shade = smooth(.89, .27, (hue@LUMA)/(mid@LUMA))*fields['Shadow coverage']
    hue += shade[:, None]*(colours['Skin recovery']-hue)
    stops = colours['Albedo stops']*(1.-.572*fields['Mandibular pad'])[:, None]
    return hue*colours['Undertone']*fields['Creases'][:, None]*np.exp2(stops)


def reference(key, capture, hue, fields, skin):
    """Balance the two sides equally, independent of camera or mesh density."""
    centre = capture.orbits.mean(axis=0)
    x, y, z = ((capture.points-centre)*1000.).T
    ao, lips, socket = capture.regions.T
    valid = skin & (z>3.) & (capture.normals[:, 2]>.39) & (ao>.66)
    valid &= (lips<.03) & (socket<.03) & (fields['Coverage']>.56)
    patch = valid & (abs(x)>21.) & (abs(x)<39.) & (y < -14.) & (y > -36.)
    areas = [patch & (x<0.), patch & (x>=0.)]
    if any(np.count_nonzero(area)<12 for area in areas):
        raise ValueError('Insufficient measured cheek skin on '+key)
    swatch = np.mean([np.median(hue[area], axis=0) for area in areas], axis=0)
    # Chromaticity is less affected by a baked-in cheek shadow. Sample
    # the flatter part of the malar region before transferring the tone.
    core = valid & (abs(x)>15.) & (abs(x)<35.) & (y < -14.) & (y > -32.)
    values = hue[core] if np.count_nonzero(core)>=24 else hue[patch]
    chroma = np.median(values/np.maximum(values[:, :1], .004), axis=0)
    # Keep the original exposed skin's reflectance floor when the
    # portrait still carries some of the old broad cheek shadow.
    factor = max(1., (np.asarray(albedo(key))@LUMA)/(swatch@LUMA))
    shift = np.clip(chroma*swatch[0]/swatch, .86, 1.16)
    return swatch*factor*(1.+.7*(shift-1.))


def perimeter(capture, skin):
    x, h, z = ((capture.points-capture.points[16958])*1000.).T
    side = abs(x)
    orbital = (capture.points[:, 2]-capture.orbits[1, 2])*1000.
    jaw = smooth(16., 32., side)*smooth(52., 21., h)
    flank = smooth(29., 53., side)*smooth(29., -9., orbital)
    neck = smooth(6., -12., h)
    edge = np.maximum.reduce([jaw, flank, neck, capture.ear, smooth(48., 67., side)])
    # Taper through the unpainted temple, never over eyebrows or eye makeup.
    brow = smooth(58., 90., h)*smooth(62., 42., side)
    _, lip, socket = capture.regions.T
    clear = smooth(.37, .03, lip)*smooth(.34, .04, socket)
    return edge*clear*(1.-brow)*skin


def neighbourhood(capture, hue, skin, active):
    """Smooth only the correction, so freckles survive on the real tissue."""
    indices = np.flatnonzero(skin)
    points = capture.points
    distance, nearest = cKDTree(points[indices]).query(points[active], k=48)
    ids = indices[nearest]
    align = np.einsum('ij,ikj->ik', capture.normals[active], capture.normals[ids])
    weight = np.exp(-.5*(distance/.0047)**2)*smooth(-.3, .83, align)
    weight[:, 0] = 1.
    return np.einsum('ij,ijk->ik', weight, hue[ids])/weight.sum(axis=1)[:, None]


def bind(key, data, capture, colours, fields, observed):
    skin = np.zeros(len(observed), dtype=bool)
    skin[data['head_tri'][data['head_mat']==0].ravel()] = True
    hue = samples(key, colours, fields, observed)
    swatch = reference(key, capture, hue, fields, skin)
    weight = perimeter(capture, skin)
    active = weight>0.
    average = neighbourhood(capture, hue, skin, active)
    target = swatch/np.maximum(average, .004)
    # Leave fine pigment and recesses intact. Very dark hair or facial
    # details in the source cannot turn into painted strips of bright skin.
    preserve = smooth(.15, .56, (average@LUMA)/(swatch@LUMA))
    gain = np.ones_like(hue)
    gain[active] += (.92*weight[active]*preserve)[:, None]*(np.clip(target, .69, 2.14)-1.)
    seam = fields['Shoulder weld']
    uniform = swatch/np.asarray(albedo(key))
    gain += seam[:, None]*(uniform-gain)
    colours['Tissue balance'] = gain
    # Protect lips, lashes and orbital cosmetics. Fill missing details
    # without engraving the same high spatial band on the central cheek.
    _, lip, orbit = capture.regions.T
    coverage = smooth(.41, .04, np.maximum(lip, abs(orbit)))*skin
    coverage *= smooth(1.55, 3.85, colours['Lid site'][:, 0])
    point = (capture.points-capture.points[16958])*1000.
    outside = follicles.edge(point)*coverage
    extend = coverage*(1.-fields['Coverage']*(1.-outside))
    fields['Tissue grain'] = extend
    transfer = colours['Skin transfer']
    transfer[:, 0] = (.31+(follicles.contrast(key)-.31)*extend)*coverage
    transfer[:, 1] = coverage

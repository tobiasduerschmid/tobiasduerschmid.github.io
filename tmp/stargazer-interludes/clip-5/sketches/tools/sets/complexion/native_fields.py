"""Rest-space measurements shared across every pose of the editable head.

The two full-resolution portraits remain independent, so the expression
stretches the fine skin features while Cycles supplies the moving light.
"""
import numpy as np
from scipy.spatial import cKDTree

import follicles
import lid_diffusion
import neck_surface
import native_lids
import portrait_shadows
import skin_grain
import tissue_balance
from comparison import coordinates
from enamel import inner_mouth
from native_pigment import albedo
from native_projection import Capture, LUMA, measure, observation_weights, portraits, trim_projection
from portrait_uv import DATA, smooth
from reflectance import fit_views, surface
from tissue_fields import albedo_stops
from tissues import clusters


def capture_geometry(key, packet):
    data, front, photograph, regions, eyes, *_ = packet
    pos = coordinates(data['head_v'])
    orbits = coordinates(eyes)*.001
    triangles = data['head_tri'][data['head_mat'] == 0]
    normals, _ = surface(pos, triangles)
    exposure = data.get('exposure')
    if exposure is None:
        exposure = fit_views(key, pos, triangles, orbits, np.c_[photograph, regions],
                             front, data['quarter'], *portraits(key))
    pinna = clusters(data)@np.array(['_Ear' in name for name in data['bones']], float)
    ear = smooth(.08, .73, pinna)
    return Capture(pos, normals, orbits, regions, pinna, ear, data['base'], data['quarter'], exposure)


def hidden_skin(key, capture, confidence):
    """Recover the chroma of skin at the two silhouettes, preserving luminance."""
    pos = capture.points
    mid = np.asarray(capture.exposure['mid'])
    _, y, z = (pos-capture.orbits.mean(axis=0)).T
    throat = smooth(-.009, .038, pos[16958, 1]-pos[:, 1])
    primer = capture.base+.19*throat[:, None]*(mid-capture.base)
    response = {'sophia': .36, 'mara': .31, 'malik': .96, 'captain': 1.}[key]
    flank = smooth(1.73, 2.20, capture.span)*smooth(-.004, -.026, z)
    flank *= smooth(-.094, -.066, z)*smooth(-.094, -.061, y)*smooth(.051, .024, y)
    flank *= response*smooth(.83, .12, confidence)
    local_tone = mid*((primer@LUMA)/max(.004, mid@LUMA))[:, None]
    primer += .42*flank[:, None]*(local_tone-primer)
    primer *= 1.-.054*flank[:, None]
    return primer, flank


def pigment_fields(key, capture, packet, nose):
    pos = capture.points
    a, b = measure(key, packet, capture)
    blend, confidence = observation_weights(capture, a, b)
    confidence *= trim_projection(key, capture, blend)
    throat = neck_surface.chart(key, packet[0], capture.pinna)
    confidence *= 1.-.78*throat[:, 2]
    primer, flank = hidden_skin(key, capture, confidence)
    # Retain the new light on both alae instead of the old specular border.
    wing = (.492*nose.shaft*(1.-nose.inside))[:, None]
    confidence *= 1.-wing[:, 0]
    primer += .664*wing*(np.asarray(capture.exposure['mid'])-primer)
    # Albedo stops use the calibrated eye centres in mm and bind points in m.
    stops = albedo_stops(key, pos, coordinates(packet[4]))
    balance = np.asarray(albedo(key))/capture.exposure['mid']
    pigments = {
        'Primer': np.clip(primer*balance, .002, .92),
        'Front illuminant': a.gain*balance,
        'Angled illuminant': b.gain*balance,
        'Bind skin': pos-pos[16958]+.25,
        'Albedo stops': stops,
        'Throat chart': throat,
    }
    observed = (a.reflectance+(b.reflectance-a.reflectance)*blend[:, None])*balance
    return pigments, {'Coverage': confidence, 'Three quarter': blend, 'Temple': flank}, observed


def cartilage_fields(key, capture):
    """Use the same nine-ray exit depths and signed bends as the player."""
    guide = np.load(DATA/(key+'-cartilage.npy'), allow_pickle=False)
    if guide.shape != (len(capture.points), 2) or not np.isfinite(guide).all():
        raise ValueError('Mismatched cartilage measurements for '+key)
    depth, curvature = guide.T
    exposed = smooth(.113, .449, capture.regions[:, 0])
    convex = smooth(.008, .165, curvature)
    groove = smooth(-.008, -.192, curvature)
    ridge = exposed*(.77+.23*convex)
    wet = capture.ear*(.043+.092*convex)*ridge
    # A 15 mm measurement means that too few rays reached an exit. Cycles
    # measures the actual path, so use depth only to taper the thin rim.
    wrap = capture.ear*smooth(.01, .48, depth)*smooth(15., 3., depth)*(.3+.7*exposed)
    # Cycles already occludes the inner ear against hair and the receiver.
    cavity = (.265+.562*exposed)*(1.+.19*convex-.285*groove)
    tint = 1.+.059+.108*convex-.045*groove
    return wet, wrap, (.42+.58*cavity)*tint


def mouth_fields(pos, inside):
    """Keep mouth reflections on the exterior side of the contact ring."""
    x, y, z = (pos-pos[2883]).T
    around = smooth(.014, .006, abs(y))*smooth(.025, .012, abs(x))
    cavity_wall = around*smooth(.001, -.014, z)
    gloss = 1.-.946*np.maximum(smooth(.08, .392, inside), cavity_wall)
    gloss *= 1.-smooth(.42, .82, inside)
    return gloss, smooth(.31, .856, inside)


def optical_fields(key, capture, inside, nose):
    ao, lip, socket = capture.regions.T
    pos = capture.points
    occlusion = (.73+.27*np.sqrt(np.maximum(ao, .005)))*(1.-.59*nose.vault)
    gloss, palate = mouth_fields(pos, inside)
    ridge, wrap, cartilage = cartilage_fields(key, capture)
    # The old shoulder packet records the chin's shadow even where the
    # adaptive Cycles rays now see the real underside of the jaw.
    below = pos[16958, 1]-pos[:, 1]
    nape = smooth(-.009, .023, below)*smooth(2.3, 1.29, capture.span)
    occlusion += .82*nape*(1.-occlusion)
    occlusion += capture.ear*(cartilage-occlusion)
    gloss *= 1.-.92*nose.inside
    wet = np.clip(.61*lip+.14*socket+.06*nose.inside+ridge, 0., .96)*gloss
    nose_height = pos[:, 1]-pos[17088, 1]
    tip = np.exp(-.017*(nose_height*1000.-1.21)**2)
    side = np.abs(pos[:, 0]-pos[17088, 0])*1000.
    slope = np.exp(-.061*(side-11.8)**2)
    turn = smooth(-.09, .67, capture.normals[:, 2])*(1.-.59*slope)
    wet += (.571-wet)*.719*tip*nose.shaft*turn
    return {'Lips': lip, 'Palate': palate, 'Oil': gloss, 'Creases': occlusion,
            'Moisture': wet, 'Thin cartilage': wrap}


def malar_curve(capture):
    """Restrict the secondary cheek reflection to the rounded malar crest."""
    eye = np.asarray(capture.orbits[1])
    _, y, z = ((capture.points-eye)*1000.).T
    horizontal = np.abs(np.abs(capture.points[:, 0])-abs(eye[0]))*1000.
    curve = np.exp(-.5*(((horizontal-6.9)/15.)**2+((y+23.)/9.)**2))
    return curve*smooth(6., 19., -y)*smooth(-14., 9., z)


def skin_fields(key, packet):
    """Return colour and scalar point attributes for the full neutral head."""
    data, _, _, regions, _, rings, _ = packet
    c = capture_geometry(key, packet)
    inside = inner_mouth(data, rings[2])
    nose = portrait_shadows.aperture(c)
    pigment, scalar, observed = pigment_fields(key, c, packet, nose)
    scalar['Mandibular pad'] = neck_surface.pad(c.points, c.pinna, portrait_shadows.BLOOM[key])
    if key == 'sophia':
        scalar['Brow veil'] = portrait_shadows.brow_groom(c)
    pigment['Skin recovery'], scalar['Shadow coverage'] = portrait_shadows.complexion(key, c, nose)
    pigment['Undertone'], oil = portrait_shadows.undertone(key, c, nose)
    site, inset = native_lids.margin_coordinates(c, rings)
    scalar['Lid inset'] = inset
    lids, support = native_lids.lid_tissue(key, c, site)
    orbital, fold, upper = lid_diffusion.fields(data, c, site)
    pigment['Orbital coordinates'] = orbital
    scalar['Tarsal fold'] = fold
    pigment.update(lids)
    scalar.update(support)
    scalar.update(optical_fields(key, c, inside, nose))
    # The dry surface under the lash roots has less oil. The much narrower
    # fluid layer on top has its own specular return in native_lids.
    d, lower, toward = site.T
    shelf = lower*smooth(2.92, .404, d)
    overlap = smooth(.025, .336, toward)*smooth(1., .79, toward)
    shield = (1.-.789*shelf)*(1.-.95*upper)*(1.-.67*fold)
    scalar['Oil'] *= shield
    scalar['Creases'] *= 1.-.17*upper
    scalar['Creases'] *= 1.-.236*overlap*lower*smooth(1.54, .36, d)
    scalar['Moisture'] = np.minimum(.96, scalar['Moisture']*oil*shield)
    lip = regions[:, 1]
    lid = smooth(2.76, .96, site[:, 0])
    scalar['Skin grain'] = skin_grain.support(key, c, site, nose, scalar['Coverage'])
    sites, sebum = follicles.bind(key, c.points, c.normals, c.orbits, lip, lid, inside, c.pinna)
    pigment.update(sites)
    scalar['Local sebum'] = sebum
    scalar['Cheek reflection'] = 1.+.17*portrait_shadows.BLOOM[key]*malar_curve(c)
    # At the shoulder border the original 92 welds must sample the same
    # base tissue as the torso. Fade out the residual photograph and its
    # studio occlusion on the last two rings before the join.
    border = cKDTree(c.points[data['seam'][:, 0]])
    blend = smooth(.021, .002, border.query(c.points)[0])
    pigment['Primer'] += (np.asarray(albedo(key))-pigment['Primer'])*blend[:, None]
    scalar['Coverage'] *= 1.-blend
    scalar['Creases'] += blend*(1.-scalar['Creases'])
    pigment['Throat chart'][:, 2] *= 1.-blend
    scalar['Shoulder weld'] = blend
    tissue_balance.bind(key, data, c, pigment, scalar, observed)
    for name, values in {**pigment, **scalar}.items():
        if not np.isfinite(values).all():
            raise ValueError('Invalid skin values for '+key+' '+name)
    return pigment, scalar

"""Use the two measured portrait lenses to choose texture coverage at rest."""

from typing import NamedTuple
import numpy as np

from comparison import rest_view
from microphone import microphone_distance
from portrait_uv import IDENTITY, SOURCE, smooth
from reflectance import field, linear_srgb, sample_pixels, undeveloped
from skin_regions import towards


STUD = {'front': (.4993, .5073), 'turn': (.5996, .6259)}
# Source coordinates and support in the original square images. The exclusion
# covers the corners of the coarse neck triangles, including the blurred edge.
NEVUS = {'front': (1254., 607.5, 899.5, 17.), 'turn': (2896., 1547., 1932., 38.)}
# Centre, radii and excluded fraction around the ear in the angled lens.
CHEEK = {
    'sophia': (.411, .517, .037, .081, .89),
    'mara': (.449, .564, .059, .069, .145),
    'malik': (.393, .571, .044, .091, .42),
    'captain': (.352, .488, .041, .101, .73),
}
LUMA = np.array([.2126, .7152, .0722])


def portraits(key):
    return SOURCE/(IDENTITY[key]+'-master.png'), SOURCE/(key+'-turn.png')


class Capture(NamedTuple):
    points: np.ndarray
    normals: np.ndarray
    orbits: np.ndarray
    regions: np.ndarray
    pinna: np.ndarray
    ear: np.ndarray
    base: np.ndarray
    quarter: np.ndarray
    exposure: dict

    @property
    def span(self):
        return abs(self.points[:, 0]-self.points[16958, 0])/abs(self.orbits[1, 0]-self.points[16958, 0])


class Sample(NamedTuple):
    gain: np.ndarray
    coverage: np.ndarray
    cosine: np.ndarray
    reflectance: np.ndarray


def clear_skin(key, uv, view):
    """Remove items that reappear as 3D objects or fixed marks on this rig."""
    if key == 'mara':
        distance = microphone_distance(uv, view)
        hole = np.linalg.norm(uv-STUD[view], axis=1)
        return smooth(.016, .026, distance)*smooth(.002, .006, hole)
    if key == 'sophia':
        width, cx, cy, edge = NEVUS[view]
        d = np.hypot(width*uv[:, 0]-cx, width*(1.-uv[:, 1])-cy)
        return smooth(edge, 1.6*edge, d)
    if key == 'malik' and view == 'turn':
        u, v = uv.T
        overlap = smooth(.78, .826, v)*smooth(.622, .672, u)
        return 1.-overlap*smooth(.843, .866, v+.92*(u-.7))
    return 1.


def measure(key, packet, capture):
    """Divide out each studio light while retaining independent sight lines."""
    data, front, photograph, _, eyes, *_ = packet
    triangles = data['head_tri'][data['head_mat'] == 0]
    basis = field(capture.normals)
    a, b = portraits(key)
    quarter = data['quarter']
    views = [('front', a, front, photograph), ('turn', b, quarter[:, :2], quarter[:, 2])]
    results = []
    for view, path, uv, visibility in views:
        pose, _ = rest_view(key, data['head_v'], eyes, view == 'front')
        cosine = towards(data['head_v'], triangles, pose)
        pixels, alpha = sample_pixels(path, uv)
        raw = linear_srgb(pixels)
        light = basis@np.asarray(capture.exposure[view])
        pigment = undeveloped(pixels)*np.exp2(-.78*np.clip(light, -.97, .84))
        gain = np.clip(pigment/np.maximum(.003, raw), .11, 4.55)
        trust = visibility*alpha*clear_skin(key, uv, view)
        trust *= 1.-rim_contamination(capture, raw, pigment)
        results.append(Sample(gain, np.clip(trust, 0., 1.), np.maximum(0., cosine), raw*gain))
    return results


def rim_contamination(capture, raw, pigment):
    """Suppress the old cool and amber rims where the real lights now move."""
    _, lip, socket = capture.regions.T
    points = capture.points
    span = capture.span
    side = np.maximum(smooth(.41, 1.26, span),
                      smooth(-.016, .007, points[16958, 1]-points[:, 1]))
    r, g, b = raw.T
    cyan = smooth(.012, .067, np.minimum(g, b)-r*.62)
    ratio = pigment/np.maximum(.018, capture.base)
    amber = smooth(.44, 1.06, ratio[:, 0]-ratio[:, 2])
    mid = np.asarray(capture.exposure['mid'])
    energy = np.maximum(pigment[:, 0]/mid[0], pigment@LUMA/(mid@LUMA))
    cast = np.maximum.reduce([cyan, amber, smooth(1.07, 1.74, energy)])
    return side*np.maximum(cast*(1.-np.maximum(lip, socket)), smooth(1.85, 2.65, energy))


def observation_weights(capture, primary, secondary):
    """Match the neutral-space lens weighting in crew/reflectometry.mjs."""
    points = capture.points
    x, y, z = (points-points[17088]).T
    nose = smooth(.026, .018, abs(x))*smooth(.025, .013, abs(y))*smooth(-.034, -.016, z)
    a = primary.coverage*(.021+.979*primary.cosine**2)*(1.-.35*nose)
    b = secondary.coverage*(.021+.979*secondary.cosine**2)*(1.45+.27*nose)
    blend = b/np.maximum(.0001, a+b)
    visibility = np.maximum(primary.cosine*primary.coverage, secondary.cosine*secondary.coverage)
    grazing = smooth(1.26, 1.73, capture.span)*smooth(.696, .111, visibility)
    coverage = (1.-(1.-primary.coverage)*(1.-secondary.coverage))*(1.-grazing)
    return blend, coverage


def trim_projection(key, capture, blend):
    """Favor diffused primer under hair, past the jaw and near ear hardware."""
    _, y, z = (capture.points-capture.orbits[1]).T
    span = capture.span
    floor = capture.points[:, 1]-capture.points[16958, 1]
    edge = smooth(.51, 1.13, span)*smooth(.009, -.027, z)*smooth(.036, .001, floor)
    cheek = smooth(.81, 1.78, span)*smooth(.002, -.041, z)*smooth(.87, .19, capture.pinna)
    u, v, du, dv, strength = CHEEK[key]
    cu, cv = capture.quarter[:, :2].T
    spot = smooth(1.23, .13, np.hypot((cu-u)/du, (cv-v)/dv))
    clear = 1.-np.maximum(.29*cheek, strength*spot*blend)
    if key == 'malik':
        top = smooth(.014, .034, y)*smooth(1.29, 1.61, span)
        brow = smooth(.004, .009, y)*smooth(1.52, 1.79, span)
        clear *= 1.-np.maximum(top, brow)
    return clear*(1.-np.maximum(.89*edge, .90*capture.ear))

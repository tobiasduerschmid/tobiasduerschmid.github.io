"""Fit identity proportions while keeping the Creator topology and neutral pose."""
import json
from pathlib import Path

import numpy as np


def bump(width, offset):
    return np.exp(-(offset/width)**2)


def fit(vertices, controls, reference):
    # Register the eye corners. The primary portrait is at a nominal
    # 140 mm cheek width. Average paired points to limit the effect of yaw.
    reference = reference-reference[[33, 133, 362, 263]].mean(0)
    origin = controls[[18, 19, 22, 33]].mean(0)
    units = np.array([10, 10, -10])
    landmarks = (controls-origin)*units
    neutral = (vertices-origin)*units
    x, z, y = neutral.T

    def width(left, right, first, second):
        portrait = abs(reference[left, 0]-reference[right, 0])
        sculpt = abs(landmarks[first, 0]-landmarks[second, 0])
        return .5*(portrait-sculpt)

    def vertical(point, control):
        return reference[point, 1]-landmarks[control, 2]

    jaw = np.clip(width(172, 397, 1, 28), -6, 6)
    base = np.clip(vertical(152, 62), -6, 7)
    nose = np.clip(width(98, 327, 45, 67), -4, 4)
    mouth = width(61, 291, 32, 48)
    canthus = width(33, 263, 22, 18)
    medial = width(133, 362, 33, 19)
    corner = np.clip(.5*(vertical(61, 48)+vertical(291, 32)), -5, 5)

    # Ease the height change from the orbital rims to the chin, then
    # release it below the jaw. Carry the tooth beds with the mouth.
    result = neutral.copy()
    scale = 1.+.67*base/105
    result[:, 2] += y*(scale-1)*np.clip(1-(y-109)/45, 0, 1)*np.clip((y+12)/28, 0, 1)
    mask = bump(27, y-70)*bump(37, z-20)*bump(44, x)
    result[:, 2] += mask*(corner*.68-70*(scale-1))
    result[:, 0] += jaw*.74*(x/61)*bump(39, y-79)*bump(55, z+40)
    result[:, 0] += np.sign(x)*mouth*.64*bump(18, abs(x)-25)*bump(17, y-72)*bump(24, z-10)
    result[:, 0] += nose*.65*(x/18)*bump(11, y-37)*bump(17, z-21)*bump(17, abs(x)-15)
    # The eyelids can change width. The eyeballs must remain spherical.
    orbit = bump(125, z-12)*bump(115, y-45)*bump(14, y)*bump(23, z)
    result[:, 0] += .65*orbit*np.tanh(x/8)*(
        medial*bump(9, abs(x)-17)+canthus*bump(11, abs(x)-47))
    result[28955:] = neutral[28955:]
    return result/units+origin


def write_targets(directory: Path, exports, views, cast, camera_axes):
    directory.mkdir(parents=True, exist_ok=True)
    for person, name in cast.items():
        filename = name+'.json'
        source = json.loads((exports/filename).read_text())
        primary = views[person]
        axes, center = camera_axes(primary)
        reference = (primary-center) @ np.linalg.inv(axes)
        target = fit(np.array(source['vertices']), np.array(source['landmarks']), reference)
        (directory/filename).write_text(json.dumps(target.tolist(), allow_nan=False))

"""Local landmark corrections to Sophia's four-view fit r, in the skull frame (mm).

Run from crew-check with python form4/refine.py NAME. A trial is a new form
packet. It does not change a camera, portrait expression, rig weight or UV.
Use python form4/carry_sophia.py NAME on the chosen packet before installation.
"""
import argparse
import json
from pathlib import Path
import shutil
import sys

import numpy as np
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
from scipy.sparse import csr_matrix

HERE = Path(__file__).resolve().parent
BASE = HERE / 'r'
sys.path.insert(0, str(HERE.parents[2] / 'sketches/tools/sets/likeness'))
from form import SKIN, head
import alar_fit


def taper(start, end, values):
    u = np.clip((values - start) / (end - start), 0, 1)
    return u * u * (3 - 2 * u)


def bell(points, center, widths):
    """Soft support for a measured feature. Zero outside four widths."""
    r2 = np.sum(((points - center) / widths) ** 2, axis=1)
    return np.exp(-.5 * r2) * taper(16, 9, r2)


def nasal_wings(skin):
    """Lower the alar base, keeping the domes of the nostrils in place.

    The upper part of the groove agrees with the portraits, but the lower
    part runs high. Both profiles show a rounded lobe below the nostril.
    Move its attachment separately from the rim so the vent stays open.
    """
    half = skin.copy()
    half[:, 0] = np.abs(half[:, 0])
    x, y, _ = half.T
    base = bell(half, [15.0, 1520.4, 97.6], [4.8, 5.4, 3.9])
    lobe = bell(half, [12.8, 1517.2, 103.4], [3.7, 4.0, 3.8])
    rim = bell(half, [10.1, 1518.6, 107.9], [2.6, 2.4, 3.6])
    inner = bell(half, [4.0, 1517.6, 111.6], [1.9, 2.6, 3.2])
    outward = 1.06 * lobe + .23 * rim - .14 * inner
    outward -= .54 * base * taper(1521, 1516, y)
    down = 2.85 * base + .25 * lobe - .4 * rim
    forward = .86 * lobe + .34 * base - .25 * rim
    return np.column_stack((np.sign(skin[:, 0]) * outward * taper(0, 3, x), -down, forward))


def lip_line(skin, aperture):
    """Sculpt both sides of the seal together, without posing a smile.

    A slight central tubercle, the two small elevations to its sides and a
    return into each commissure. Keep the fitted outer borders registered
    and carry the motion through the inside of the lip, avoiding a ledge.
    """
    edges = alar_fit.PLACES['curves']
    border = np.concatenate([edges['lip_up'], edges['lip_low']])
    depth = cKDTree(skin[border]).query(skin)[0]
    upper, lower = skin[aperture]
    seam = (upper + lower) / 2
    mid = seam[len(seam)//2]
    x = np.abs(skin[:, 0] - mid[0])
    y = skin[:, 1] - mid[1]
    z = skin[:, 2] - (mid[2] - .032 * x*x)
    weight = taper(0, 3.6, depth) * taper(6.3, 1.2, np.abs(y)) * taper(8, 2, np.abs(z))
    def region(center, radius):
        return np.exp(-.5 * ((x - center) / radius)**2)
    heart = region(0, 3.4)
    rise = .36 * region(6.2, 2.8) - .29 * heart - .30 * region(15.9, 3.4)
    front = .80 * heart * taper(-1, 2, y) - .64 * region(18.6, 3.0)
    return np.column_stack((np.zeros_like(x), rise, front)) * weight[:, None]


def dental_arch(teeth, seam):
    """Seat the whole bite on one plane. Preserve the overlap and spacing.

    At rest the incisal edge sits 1.5 mm above the central seal on r.
    The low sitting and speech call for approximately 1 mm below the seal.
    Rotate about the rear of the jaw so the tongue root stays near the neck.
    """
    pivot = np.array([0., seam[1], 0.])
    jaw = Rotation.from_rotvec([np.arctan2(2.45, 97.), 0., 0.])
    # Restore the clearance lost at the gum when the incisors rotate down.
    return jaw.apply(teeth - pivot) + pivot - teeth - [0, 0, .38]


def ears(skin, pinna, triangles):
    """Fit the helix tops and the lobes around the existing piercing.

    The two side views put the tops 4.7 and 6.1 mm lower and the rear
    contours 2.1 and 5.3 mm farther back. The earring and its seat stay
    together. The support fades along the ear root, away from the jaw.
    """
    x, y, z = skin.T
    # Diffuse the support over the attachment rather than pulling a hard
    # boundary through the temple behind the helix.
    edge = np.vstack([triangles[:, [0, 1]], triangles[:, [1, 2]], triangles[:, [2, 0]]])
    neighbors = csr_matrix((np.ones(len(edge)), edge.T), shape=(len(skin), len(skin)))
    neighbors = neighbors + neighbors.T
    degree = np.maximum(1, neighbors.sum(axis=1).A1)
    ear = pinna.copy()
    for _ in range(15):
        ear = (ear + neighbors @ ear / degree) / 2
    ear *= taper(1488, 1504, y) * taper(1590, 1568, y)
    ear *= taper(47, 59, np.abs(x)) * taper(38, 19, np.abs(z))
    left = x > 0
    helix = taper(1520, 1566, y)
    lobe = taper(1515, 1503, y)
    rim = taper(13, -11, z) * taper(1515, 1535, y)
    lift = 3.3 * lobe - np.where(left, 5.75, 4.55) * helix
    back = np.where(left, 3.85, 2.05) * rim
    return np.column_stack((np.zeros_like(x), lift, -back)) * ear[:, None]


def offset(name):
    return np.fromfile(BASE / name, '<f4').reshape(-1, 3).astype(float)


def check_surface(rest, move, triangles):
    """Catch folds and excessive stretch before spending time on renders."""
    affected = np.any(move != 0, axis=1)[triangles].any(axis=1)
    tri = triangles[affected]
    def normals(points):
        a, b, c = points[tri].transpose(1, 0, 2)
        return np.cross(b - a, c - a)
    a, b = normals(rest), normals(rest + move)
    before, after = (np.linalg.norm(n, axis=1) for n in (a, b))
    good = before > 1e-7
    area = after[good] / before[good]
    cosine = (a[good] * b[good]).sum(axis=1) / (before[good] * after[good])
    print(f'{len(tri)} triangles, area ratio {area.min():.3f} to {area.max():.3f}, '
          f'largest normal turn {np.degrees(np.arccos(np.clip(cosine.min(), -1, 1))):.1f} degrees')
    if not np.isfinite(cosine).all() or cosine.min() <= 0 or area.min() < .35 or area.max() > 2:
        raise ValueError('Unstable triangles in the corrected head')


def refine(output):
    model = head('sophia')
    base = offset('sophia-form.bin')
    points = (model['points'] + base) * 1000
    move = np.zeros_like(points)
    skin = points[:SKIN]
    wings = nasal_wings(skin)
    coefficients = alar_fit.solve(skin, wings, BASE)
    move[:SKIN] = wings + alar_fit.weights(skin) @ coefficients
    # Stop the base at the philtrum and leave the fitted Cupid's bow alone.
    move[:SKIN] *= taper(1504, 1513, skin[:, 1:2])
    # Hold the columella. Both silhouettes constrain it, the nostril
    # markers only start three millimetres to either side of it.
    move[:SKIN] *= taper(0., 3., np.abs(skin[:, :1]))
    aperture = model['meta']['aperture']
    move[:SKIN] += lip_line(skin, aperture)
    teeth = slice(*model['meta']['teeth'])
    move[teeth] = dental_arch(points[teeth], skin[aperture].mean(axis=(0, 1)))
    move[:SKIN] += ears(skin, model['pinna'][:SKIN], model['parts'][0])
    check_surface(points, move, model['parts'][0])
    print(f'Largest displacement {np.linalg.norm(move, axis=1).max():.3f} mm')
    output.mkdir()
    np.savetxt(output / 'wing-fit.txt', coefficients)
    shutil.copyfile(alar_fit.__file__, output / 'alar_fit.py')
    layer = json.loads((BASE / 'sophia-form.json').read_text())
    # Three offsets describe the same head from different rest surfaces.
    for key in ('offsets', 'new', 'hair'):
        name = layer[key]
        (offset(name) + move / 1000).astype('<f4').tofile(output / name)
    for name in [*layer['lids'], layer['lips']]:
        shutil.copyfile(BASE / name, output / name)
    layer['largest_mm'] = float(np.linalg.norm(base * 1000 + move, axis=1).max())
    layer['about'] = 'Sophia, local corrections to fit r (form4/refine.py). ' + layer['about']
    (output / 'sophia-form.json').write_text(json.dumps(layer, indent=1))
    shutil.copyfile(__file__, output / 'recipe.py')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('name')
    name = parser.parse_args().name
    if not name.isalnum():
        parser.error('Choose a fresh alphanumeric name')
    refine(HERE / name)

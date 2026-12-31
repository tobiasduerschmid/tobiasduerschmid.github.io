"""Restore volume where the two lips meet in profile. Starts from a13.

The profile paintings put the centre of the seal about a millimetre lower
than the very front of the seam in a13. Carry the upper lip down and out,
then turn the lower one back under it. The opposing surfaces move in the
same field, with no change to the painted outside contour in the chart.
"""
import argparse
from pathlib import Path
import json
import shutil
import numpy as np
from scipy.spatial import cKDTree

from refine import HERE, head, taper, check_surface, SKIN, alar_fit

BASE = HERE / 'a13'


def roll(skin, aperture):
    seam = skin[aperture].mean(axis=0)
    x, y, z = (skin - seam[len(seam) // 2]).T
    curves = alar_fit.PLACES['curves']
    border = np.r_[curves['lip_up'], curves['lip_low']]
    distance = cKDTree(skin[border]).query(skin)[0]
    weight = taper(0., 3.5, distance) * taper(-5., 1.5, z)
    weight *= taper(6.7, 2., y) * taper(-10., -4., y)
    center = np.exp(-.5 * (x / 5.8)**2)
    depth = .38 * taper(-2.2, .9, y) - .36 * taper(.2, -3.6, y)
    lift = -.94 * taper(-6., -1., y) * taper(-.6, 3.5, z)
    return np.column_stack((np.zeros_like(x), lift, depth)) * (weight * center)[:, None]


def build(name):
    def read(file):
        return np.fromfile(BASE / file, '<f4').reshape(-1, 3).astype(float)

    model = head('sophia')
    layer = json.loads((BASE / 'sophia-form.json').read_text())
    points = (model['points'] + read(layer['offsets'])) * 1000
    move = np.zeros_like(points)
    move[:SKIN] = roll(points[:SKIN], model['meta']['aperture'])
    check_surface(points, move, model['parts'][0])
    print(f'Largest correction {np.linalg.norm(move, axis=1).max():.3f} mm')
    trial = HERE / name
    trial.mkdir()
    for key in ('offsets', 'new', 'hair'):
        file = layer[key]
        (read(file) + move / 1000).astype('<f4').tofile(trial / file)
    for file in [*layer['lids'], layer['lips']]:
        shutil.copyfile(BASE / file, trial / file)
    layer['about'] = 'Upper lip roll on a13 (form4/roll.py). ' + layer['about']
    layer['largest_mm'] = float(np.linalg.norm(read(layer['offsets']) * 1000 + move, axis=1).max())
    (trial / 'sophia-form.json').write_text(json.dumps(layer, indent=1))
    shutil.copyfile(__file__, trial / 'roll.py')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('name')
    name = parser.parse_args().name
    if not name.isalnum():
        parser.error('Choose a fresh alphanumeric name')
    build(name)

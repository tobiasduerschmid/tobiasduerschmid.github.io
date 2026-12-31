"""Fit a smooth correction to the alae with the cameras and poses locked.

Use the rig's actual response to three independent skull-space translations
as the projection basis. This includes the turned and tilted seated view.
The two halves can differ, but neither a pose nor a camera has a free term.
"""
from pathlib import Path
import json
import shutil
import sys
from tempfile import TemporaryDirectory

import numpy as np
from scipy.optimize import least_squares

BENCH = Path(__file__).resolve().parents[1] / 'bench'
sys.path.insert(0, str(BENCH))
from head import Model, PLACES, posed, window

SITTINGS = ('front', 'turn', 'left', 'right', 'below')
# Sites and scales of the attachment, wing, upper/lower rim and columella in mm.
SUPPORTS = (
    ((15.4, 1519, 97.5), (4.3, 5.6, 4.7)),
    ((14.5, 1524, 99.0), (4.5, 4.8, 4.7)),
    ((12.8, 1516, 102.0), (4.8, 4.6, 4.6)),
    ((12.5, 1521, 105.0), (4.0, 4.0, 4.0)),
    ((10.5, 1517, 105.5), (3.2, 3.2, 3.2)),
    ((9.0, 1519, 109.5), (3.0, 3.4, 3.2)),
    ((6.5, 1514, 106.0), (3.7, 3.0, 3.5)),
    ((4.2, 1517, 112.0), (2.7, 3.5, 3.2)),
)


def weights(points):
    columns = []
    for sign in (-1, 1):
        for center, widths in SUPPORTS:
            d2 = np.sum(((points - np.array(center) * [sign, 1, 1]) / widths) ** 2, axis=1)
            fall = np.clip((16 - d2) / 7, 0, 1)
            columns.append(np.exp(-.5 * d2) * fall**2 * (3 - 2 * fall))
    return np.column_stack(columns)


def response(base):
    """Get a camera and three directional derivatives per sitting, in mm."""
    people = json.loads((BENCH / 'sittings.json').read_text())['sophia']['sittings']
    with TemporaryDirectory() as tmp:
        jobs = []
        for n, direction in enumerate(np.vstack([np.zeros(3), np.eye(3)])):
            folder = Path(tmp) / str(n)
            folder.mkdir()
            for path in base.glob('sophia-form*'):
                shutil.copyfile(path, folder / path.name)
            packet = folder / 'sophia-form.bin'
            moves = np.fromfile(packet, '<f4').reshape(-1, 3)
            moves += .01 * direction
            moves.tofile(packet)
            for view in SITTINGS:
                s = people[view]
                jobs.append(('sophia', s['camera'], s['pose'], folder))
        results = posed(jobs)
    for i, view in enumerate(SITTINGS):
        home, *deltas = results[i::len(SITTINGS)]
        model = Model('sophia', people[view], points=home)
        axes = np.stack([(p - model.points) * 100 for p, _ in deltas], axis=1)
        yield view, model, axes


def distance(p, line):
    a, v = line[:-1], np.diff(line, axis=0)
    t = ((p[:, None] - a) * v).sum(-1) / np.maximum((v*v).sum(-1), 1e-9)
    gap = a + np.clip(t, 0, 1)[..., None] * v - p[:, None]
    return np.linalg.norm(gap, axis=2).min(axis=1)


def constraints(base, prior, basis):
    """Every identified groove and nostril, in the units of the actual head."""
    marks = json.loads((BENCH / 'marks/sophia.json').read_text())
    for view, model, axes in response(base):
        for name, trace in marks[view]['curves'].items():
            if not name.startswith(('nostril', 'wing')):
                continue
            ids = PLACES['curves'][name]
            p = np.asarray(trace)
            # A small allowance for the painting's resolution. Do not let
            # bringing down the alar base pull the rim off the painted arch.
            old = distance(p, model.places[ids]) / model.per_mm
            limit = np.array([old.mean(), old.max()]) * [.85, .91]
            yield (view, name, model, p, model.points[ids] * 1000, axes[ids],
                   prior[ids], basis[ids], limit)


def solve(points, prior, base):
    basis = weights(points)
    curves = list(constraints(base, prior, basis))
    # Prevent stretching the wing into a point below the nostril. The
    # lateral wall can descend further than the rounded sill beneath it.
    anchors = np.array([[s*x, y, z] for s in (-1, 1) for x, y, z in
                        ((14, 1515.5, 99), (15, 1519, 98), (13.4, 1519, 104))])
    shape = np.array([[s*x, y, z] for s in (-1, 1) for x, y, z in
                      ((-.4, -1.42, .49), (-.28, -3.05, .32), (.84, -.57, .58))])
    anchor_ids = np.linalg.norm(anchors[:, None] - points, axis=2).argmin(axis=1)
    support = basis[anchor_ids]
    uncertainty = np.tile([[.38, .23, .35], [.42, .34, .56], [.26, .42, .45]], (2, 1))
    rims = np.unique(PLACES['curves']['nostril_l'] + PLACES['curves']['nostril_r'])
    def movement(coefficients):
        return prior[rims] + basis[rims] @ coefficients

    def errors(x):
        coefficients = x.reshape(-1, 3)
        right, left = np.split(coefficients, 2)
        residual = [x / .55, ((left - right * [-1, 1, 1]) / .69).ravel()]
        # Minimise motion of the whole rims, including their hidden walls.
        residual.append(movement(coefficients).ravel() / 1.05)
        residual.append(((prior[anchor_ids] + support @ coefficients - shape) / uncertainty).ravel())
        for view, name, m, p, neutral, axes, target, w, limit in curves:
            move = target + w @ coefficients
            q = neutral + np.einsum('ni,nij->nj', move, axes)
            line = window(m.camera, 500 + 1000 * m.lens * q[:, :2] * [1, -1] / -q[:, 2:])
            miss = distance(p, line) / m.per_mm
            if name.startswith('nostril'):
                residual += [miss / .35, np.maximum([miss.mean(), miss.max()] - limit, 0) / .008]
            else:
                residual += [miss / .93, np.maximum(miss - 3.15, 0) / .12]
        return np.concatenate(residual)

    result = least_squares(errors, np.zeros(basis.shape[1] * 3), max_nfev=180, ftol=1e-6)
    print(f'Alar fit, {result.nfev} steps, objective {result.cost:.3f}')
    return result.x.reshape(-1, 3)

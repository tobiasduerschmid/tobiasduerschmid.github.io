"""Shape the lobules between Sophia's measured alar and nostril traces.

Run python form4/lobule.py NAME starting from a15. A smooth volume edit
alone would move the established rim relative to the opposite profile.
Solve a second, small displacement field in the skull, constrained by the
front, turned, lower and two profile views simultaneously. All lengths in mm.
"""
import argparse
from functools import lru_cache
import json
import shutil

import numpy as np
from scipy.optimize import minimize

from refine import HERE, head, check_surface, SKIN, alar_fit
from head import PLACES, window

BASE = HERE / 'a15'
scenes = json.loads((alar_fit.BENCH/'sittings.json').read_text())['sophia']['sittings']
marks = json.loads((alar_fit.BENCH/'marks/sophia.json').read_text())
curves = {k: np.asarray(v, int) for k, v in PLACES['curves'].items()}


def project(view, p, lens):
    square = np.column_stack((.5 + lens*p[:, 0]/(-p[:, 2]), .5 - lens*p[:, 1]/(-p[:, 2])))
    return window(scenes[view]['camera'], square*1000)


def fade(t):
    s = np.clip(t, 0, 1)
    return s*s*(3.-2.*s)


def lobules(p):
    u, y, z = p.T
    x = abs(u)

    def bell(x0, y0, z0, dx, dy, dz):
        d = ((x-x0)/dx)**2+((y-y0)/dy)**2+((z-z0)/dz)**2
        return np.exp(-.5*d)*fade((15.-d)/6.)

    # A pair of rounded domes under a narrow supratip break.
    crest = bell(4.35, 1523.7, 115.9, 2.57, 3.27, 3.23)
    bridge = bell(5.7, 1530., 113.15, 3.88, 4.2, 4.34)
    # Lobule projects in front of the attachment, with a hollow above and behind.
    wing = bell(13.4, 1521.3, 105.05, 3.27, 3.22, 3.74)
    roof = bell(11.8, 1524.5, 106.78, 2.77, 2.55, 3.22)
    groove = bell(14.5, 1525.7, 99.6, 3.8, 4.2, 2.65)
    hollow = bell(14.8, 1519., 97.65, 2.22, 2.95, 1.75)
    curve = bell(12.7, 1517.6, 104., 2.57, 2.32, 2.12)
    transition = bell(9.1, 1525., 111.9, 2.29, 2.9, 3.)
    rim = bell(10., 1519.45, 109.3, 2.45, 2.28, 2.84)
    col = bell(3.25, 1518., 111., 1.8, 2.58, 3.8)
    extent = fade((x-.95)/3.85)
    high = fade((x-.55)/2.95)
    tip = 1.38*extent*crest
    b = 1.21*high*bridge
    lobe = 0.58*wing
    arch = 0.53*roof
    rear = 1.22*groove
    lower = 0.67*curve
    recess = 1.05*hollow
    wall = 0.42*transition
    eave = 0.84*rim
    opening = 1.07*extent*col
    dx = .62*tip+.24*b+.68*lobe+.24*arch-.21*rear+.23*lower-.14*wall+.19*eave-.38*opening
    dy = .11*tip-.08*b+.18*lobe+.46*arch-.27*lower+.11*eave+.13*opening
    dz = .39*tip-.27*b+.92*lobe+.32*arch-.48*rear+.36*lower-.37*recess-.43*wall-.22*eave
    return np.c_[np.sign(u)*dx, dy, dz]*fade((x-.65)/1.3)[:, None]


def supports(p, side, sigma):
    loc = np.array([[14.7, 1518, 97.7], [15.4, 1521.5, 97.3], [13.1, 1525.5, 99.3],
                  [15.3, 1515, 99.2], [11.9, 1517.7, 104.3], [10., 1516., 104.7],
                  [9.1, 1518., 108.0], [7.5, 1518.7, 110.5], [5., 1517.8, 111.9],
                  [3., 1516.2, 110.2], [5.3, 1514.8, 106.6], [7.7, 1514.6, 104.8],
                  [4.3, 1515.6, 108.4], [9., 1515.8, 106.8], [14., 1524.8, 100.0]])
    d = (p[:, None]-loc*[side, 1, 1])/sigma
    dist = (d*d).sum(2)
    x = side*p[:, 0]
    return np.exp(-dist/2.)*fade((20.-dist)/8.)*fade((x-.94)/2.68)[:, None]

class Arc:
    """Errors and Jacobian of one traced 2D curve under a 3D displacement."""

    def __init__(self, view, name, ids, model, axes, prior, basis):
        self.name = f'{view} {name}'
        self.view = view
        self.target = np.array(marks[view]['curves'][name])
        self.camera = model.points[ids]*1000
        self.lens = model.lens
        zoom = scenes[view]['camera'].get('macro', (0., 0., 1.))[2]
        self.focal = 1000.*model.lens*zoom
        self.unit = model.per_mm
        self.frame = axes[ids]
        self.weights = basis[ids]
        self.old = self.residual(self.camera, False)
        self.camera += np.einsum('ni,nij->nj', prior[ids], self.frame)

    def residual(self, camera, derivative=True):
        curve = project(self.view, camera, self.lens)
        step = np.diff(curve, axis=0)
        offset = self.target[:, None] - curve[:-1]
        t = np.clip((offset*step).sum(2) / np.maximum(1.e-9, (step*step).sum(1)), 0, 1)
        delta = curve[:-1] + t[:, :, None]*step - self.target[:, None]
        pivot = (delta*delta).sum(2).argmin(1)
        row = np.arange(len(pivot))
        gap = delta[row, pivot]
        width = np.linalg.norm(gap, axis=1) / self.unit
        if not derivative:
            return width

        # At the closest point on the projected segment we need only
        # the normal component of the change in image position.
        normal = gap / np.maximum(1.e-8, width[:, None]*self.unit*self.unit)
        x, y, z = camera.T
        scaled = self.frame * (-self.focal/z)[:, None, None]
        dx = scaled[:, :, 0] - scaled[:, :, 2]*(x/z)[:, None]
        dy = -scaled[:, :, 1] + scaled[:, :, 2]*(y/z)[:, None]
        change = 0
        along = t[row, pivot]
        for vertex, share in ((pivot, 1.-along), (pivot+1, along)):
            g = dx[vertex]*normal[:, 0:1] + dy[vertex]*normal[:, 1:2]
            change += np.einsum('ij,ik->ijk', self.weights[vertex], share[:, None]*g)
        return width, change.reshape(len(normal), -1)

    def limits(self, mean, peak):
        self.desired = np.r_[self.old.mean()*mean, np.full(self.old.shape, self.old.max()*peak)]

    def current(self, coefficients):
        move = self.weights @ coefficients.reshape(-1, 3)
        camera = self.camera + np.einsum('ni,nij->nj', move, self.frame)
        width, gradient = self.residual(camera)
        return self.desired - np.r_[width.mean(), width], -np.vstack([gradient.mean(axis=0), gradient])


def supported(rest, prior, response, side):
    basis = supports(rest[:SKIN], side, 2.29)
    arcs = []
    for view, model, axes in response:
        for key in marks[view]['curves']:
            if not key.startswith(('nostril', 'wing')) or key[-1] != ('l' if side > 0 else 'r'):
                continue
            arc = Arc(view, key, curves[key], model, axes, prior, basis)
            arc.limits(.91, .973)
            arcs.append(arc)

    # Penalise additional displacement in mm and ill-conditioned modes.
    smooth = np.eye(basis.shape[1])*.1 + basis.T @ basis / max(1., (basis**2).sum(0).mean())
    weight = np.kron(smooth, np.eye(3))

    def objective(u):
        return .5*(u @ weight @ u), u @ weight

    @lru_cache(maxsize=2)
    def constraints(x):
        current = [arc.current(np.array(x)) for arc in arcs]
        return np.concatenate([pair[0] for pair in current]), np.vstack([pair[1] for pair in current])

    bounds = {'type': 'ineq', 'fun': lambda u: constraints(tuple(u))[0],
              'jac': lambda u: constraints(tuple(u))[1]}
    result = minimize(objective, np.zeros(len(weight)), jac=True, method='SLSQP',
                      constraints=bounds, options={'maxiter': 90, 'ftol': 2.e-8})
    if not result.success or bounds['fun'](result.x).min() < -1.e-5:
        raise ValueError(f'No feasible alar volume on side {side}: {result.message}')
    return basis @ result.x.reshape(-1, 3)


def build(name):
    model = head('sophia')
    prior = np.fromfile(BASE/'sophia-form.bin', '<f4').reshape(-1, 3)
    rest = (model['points'] + prior)*1000
    response = list(alar_fit.response(BASE))
    move = np.zeros_like(rest)
    move[:SKIN] = lobules(rest[:SKIN])
    correction = sum(supported(rest, move, response, side) for side in (-1., 1.))
    move[:SKIN] += correction
    check_surface(rest, move, model['parts'][0])
    print(f'Largest displacement {np.linalg.norm(move, axis=1).max():.4f} mm')
    save_shape(BASE, HERE/name, move, 'Lobules and wing attachment from a15 (form4/lobule.py).')


def save_shape(base, target, move, description):
    """Apply a millimetre offset to all three copies of the rest surface."""
    target.mkdir()
    layer = json.loads((base / 'sophia-form.json').read_text())
    for key in ('offsets', 'new', 'hair'):
        name = layer[key]
        before = np.fromfile(base / name, '<f4').reshape(-1, 3)
        with (target / name).open('xb') as f:
            (before + move*.001).astype('<f4').tofile(f)
    for name in [*layer['lids'], layer['lips']]:
        shutil.copyfile(base / name, target / name)
    offsets = np.fromfile(target / layer['offsets'], '<f4').reshape(-1, 3)
    layer['largest_mm'] = float(np.linalg.norm(offsets, axis=1).max()*1000)
    layer['about'] = description + ' ' + layer['about']
    with (target / 'sophia-form.json').open('x') as f:
        json.dump(layer, f, indent=1)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('name')
    args = parser.parse_args()
    if not args.name.isalnum():
        parser.error('Choose a fresh name for the trial')
    build(args.name)

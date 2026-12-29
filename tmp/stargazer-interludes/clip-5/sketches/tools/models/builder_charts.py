"""The skin of the right half laid flat on one square. The left half uses the same places, mirrored.

Five sheets, all without much stretching: the upper side, the lower side (turned round, so that the two swept wings lie in each other),
the tail as a strip, the arm as a rolled-out tube, and the two sides of the hand."""
import numpy as np
import builder_form as form

SIDE = 2.30                       # length of the square in units of the body
TOP, BELOW, TAIL, ARM, BACK, PALM_SIDE = range(6)
DENSE = np.array([1, 1, 1, 1.04, 1.16, 1.16])
S, E, W = (form.BONES[i][2] for i in range(3)); M, F, H = (form.BONES[i][3] for i in range(3)); C = W + form.PALM*H[:, 2]
HINGE = form.unit(np.cross(M[:, 2], F[:, 2])); TAIL_FROM = .74
step = lambda a, b, t: (lambda t: t*t*(3 - 2*t))(np.clip((t - a)/(b - a), 0, 1))

def _rows(table, z): return np.interp(z, np.linspace(form.Z0, form.Z1, form.ROWS), table)

# Way along a quarter of an ellipse, for heights of .2 to 1.6 of its width.
_part = np.linspace(0, 1, 65); _flat = np.linspace(.2, 1.6, 29); _t = np.linspace(0, np.pi/2, 641)
_way = np.stack([np.interp(_part*np.pi/2, _t, np.concatenate([[0], np.cumsum(np.hypot(np.diff(np.sin(_t)), k*np.diff(np.cos(_t))))])) for k in _flat])
def _around(part, wide, high):
    k = np.clip((high/wide - .2)/.05, 0, 27.99); i = k.astype(int); j = np.clip(part, 0, 1)*63.99; n = j.astype(int); a, b = k - i, j - n
    return wide*((_way[i, n]*(1 - b) + _way[i, n + 1]*b)*(1 - a) + (_way[i + 1, n]*(1 - b) + _way[i + 1, n + 1]*b)*a)

def _trunk(p):
    """Where a point lies around the trunk: 0 on the back, 1 at the side, 2 on the belly, and the half axes there."""
    z = p[:, 2]; wide, high, deep = _rows(form.WIDE, z), _rows(form.HIGH, z), _rows(form.DEEP, z); y = p[:, 1] - _rows(form.AXIS, z)
    return np.where(y >= 0, np.arctan2(p[:, 0]/wide, np.maximum(y, 0)/high), np.pi - np.arctan2(p[:, 0]/wide, np.maximum(-y, 0)/deep))/(np.pi/2), wide, high, deep

def _across(p, below):
    around, wide, high, deep = _trunk(p); z = p[:, 2]
    round_ = _around(2 - around, wide, deep) if below else _around(around, wide, high)
    covered = step(-.50, -.28, z)*(1 - step(.50, .72, z)); beyond = np.maximum(p[:, 0] - wide, 0)
    return (round_ + beyond)*(1 - covered) + p[:, 0]*1.02*covered

def sheet(points):
    """Which sheet each point (the middle of a triangle) belongs to."""
    arm = np.array([form.arm(p, form._place, form._axes, form._long) for p in points]); rest = np.minimum([form.trunk(*p) for p in points], [form.wing(*p) for p in points])
    middle = np.array([form.middle(min(x, .9995), form.chord(x, z)) for x, _, z in points]); axis = _rows(form.AXIS, points[:, 2]); wide = _rows(form.WIDE, points[:, 2])
    out = np.where(points[:, 1] > np.where(points[:, 0] > wide*.98, middle, axis), TOP, BELOW)
    out[points[:, 2] > TAIL_FROM] = np.where((points[:, 0] < wide*1.25)[points[:, 2] > TAIL_FROM], TAIL, out[points[:, 2] > TAIL_FROM])
    ahead = (points - W)@H[:, 2]; limb = arm < rest - .004
    height = np.array([hand_height(p) for p in points])
    out[limb & (ahead <= .012)] = ARM; out[limb & (ahead > .012)] = np.where(height[limb & (ahead > .012)] > 0, BACK, PALM_SIDE); return out

def _finger(p):
    """The finger bone nearest to a point, and the point in its axes."""
    best, found = 9., None
    for i in range(18):
        _, _, at, axes, long = form.BONES[3 + i]; q = p - at; l = np.clip(q@axes[:, 2], 0, long); d = np.linalg.norm(q - l*axes[:, 2])
        if d < best: best, found = d, (i, axes.T@q)
    return best, found
def hand_height(p):
    gap, (_, q) = _finger(p); flat = (p - C)@H[:, 1]; r = np.linalg.norm((p - C) - flat*H[:, 1]); far = step(.07, .10, r)
    return (1 - far)*(flat + .004) + far*q[1]
def _hand(p, down):
    """The fan of the hand from above. Across a finger the way goes round its half."""
    q = p - C; across, along = q@H[:, 0], q@H[:, 2]; r = np.hypot(across, along); gap, (i, local) = _finger(p); far = step(.07, .11, r)
    angle = np.arctan2(-local[1] if down else local[1], abs(local[0])); radius = np.hypot(local[0], local[1]); side = form.FINGERS[i//3][0]
    more = far*np.sign(local[0])*max(radius*(np.pi/2 - max(angle, -.5)) - abs(local[0]), 0)
    return np.array([across + more*np.cos(side), along - more*np.sin(side)])

def _tube(p, middle):
    beyond = (middle - E)@form.unit(M[:, 2] + F[:, 2]) > 0; at, axis = (E, F[:, 2]) if beyond else (S, M[:, 2])
    side = np.cross(axis, HINGE); q = p - at; round_ = lambda v: np.arctan2((v - at)@side, (v - at)@HINGE); a, b = round_(p), round_(middle)
    a = b + (a - b + np.pi) % (2*np.pi) - np.pi; return np.array([a*.036, q@axis + (form.UPPER if beyond else 0)])

def unrolled(p, f):
    """Places on the square, 0 to 1, for the three corners of every triangle."""
    middle = p[f].mean(1); sheets = sheet(middle); out = np.zeros((len(f), 3, 2)); corners = p[f]
    for kind in (TOP, BELOW, TAIL):
        of = sheets == kind; q = corners[of].reshape(-1, 3)
        if kind == TAIL: around, wide, high, deep = _trunk(q); s = np.where(around < 1, _around(around, wide, high), _around(1 + 0*wide, wide, high) + _around(1 + 0*wide, wide, deep) - _around(2 - around, wide, deep))
        else: s = _across(q, kind == BELOW)
        x, y = (s + .02, q[:, 2] + 1.08) if kind == TOP else (1.285 - s, 1.20 - q[:, 2]) if kind == BELOW else (s + 1.315, q[:, 2] - TAIL_FROM + .06)
        out[of] = np.stack([x, y], 1).reshape(-1, 3, 2)
    for i in np.flatnonzero(sheets >= ARM):
        for k in range(3):
            if sheets[i] == ARM: a, l = _tube(corners[i, k], middle[i]); out[i, k] = 1.47 + (l + .10)*DENSE[ARM]*.86, .16 + a*DENSE[ARM]
            else: a, l = _hand(corners[i, k], sheets[i] == PALM_SIDE)*DENSE[BACK]; out[i, k] = 1.905 + a, (.50 if sheets[i] == BACK else 1.08) + l
    return np.clip(out/SIDE*[1, -1] + [0, 1], 0, 1)

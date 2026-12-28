"""Which bone moves which part of the skin.

Bones of the right arm, in the order of js/swimmer.mjs: 0 the body itself, 1 and 2 half and whole turn of the shoulder,
3 and 4 half and whole turn of the elbow, 5 and 6 the wrist, then three for each of the six fingers.
The half turns lie between two bones, so that a joint that bends far keeps its thickness."""
import numpy as np
import builder_form as form

S, E, W = (form.BONES[i][2] for i in range(3)); M, F, H = (form.BONES[i][3] for i in range(3)); C = W + form.PALM*H[:, 2]
step = lambda a, b, t: (lambda t: t*t*(3 - 2*t))(np.clip((t - a)/(b - a), 0, 1))

def _through(weights, first, half, second, t, width):
    """Hands over from bone FIRST to SECOND around t = 0, by way of the half turn."""
    a = step(-width, 0, t); b = step(0, width, t); share = weights[:, first].copy()
    weights[:, first] = share*(1 - a); weights[:, half] += share*a*(1 - b); weights[:, second] += share*a*b

def weights(points):
    """One row of 25 shares for each point of the right half."""
    n = len(points); out = np.zeros((n, 25)); out[:, 0] = 1
    alone = np.array([form.arm(p, form._place, form._axes, form._long) for p in points])
    rest = np.minimum([form.trunk(*p) for p in points], [form.wing(*p) for p in points])
    belongs = step(-.030, .055, rest - alone)*step(-.09, .06, (points - S)@M[:, 2])
    q = points - S; up = q@M[:, 2]; fore = (points - E)@F[:, 2]; hand = (points - W)@H[:, 2]
    side = (points - E)@form.unit(M[:, 2] + F[:, 2])         # behind or before the plane that halves the elbow
    arm = np.zeros((n, 25)); arm[:, 0] = 1
    _through(arm, 0, 1, 2, up - .070, .105)
    beyond = np.where(up < .16, -1., side); _through(arm, 2, 3, 4, beyond, .055)
    tip = np.where(beyond > .05, hand, -1.); _through(arm, 4, 5, 6, tip + .004, .036)
    d = points - C; along, across = d@H[:, 2], d@H[:, 0]; r = np.hypot(along, across); angle = np.arctan2(across, along)
    roots = np.array([f[0] for f in form.FINGERS]); place = np.interp(angle, roots, np.arange(6)); near = np.minimum(place.astype(int), 4); t = place - near
    for i in range(6):
        share = np.where(near == i, 1 - step(.36, .64, t), 0) + np.where(near == i - 1, step(.36, .64, t), 0)
        # Far out a point belongs to the finger that it lies on, whatever its angle says.
        bones = form.BONES[3 + 3*i:6 + 3*i]; s = np.zeros(n); best = np.full(n, 9.); before = 0
        for _, _, at, axes, long in bones:
            l = (points - at)@axes[:, 2]; gap = np.linalg.norm(points - at - np.clip(l, 0, long)[:, None]*axes[:, 2], axis=1)
            s = np.where(gap < best, before + l, s); best = np.minimum(best, gap); before += long
        share = np.where(r > .125, best < .024, share)*(hand > .02)*step(form.KNUCKLE - .022, form.KNUCKLE + .022, r)
        if i in (0, 5):
            # Near the wrist the radial test assigns the heel of the
            # hand to the closest edge digit. Keep that skin on the palm
            # and blend into each thumb across the base of its web.
            first = bones[0]
            forward = (points - first[2])@first[3][:, 2]
            share *= step(-.025, .035, forward)*step(-.035, .023, along)
        L = form.FINGERS[i][1]; j1, j2 = L*form.PHALANGES[0], L*(form.PHALANGES[0] + form.PHALANGES[1])
        one, two = step(j1 - .027, j1 + .027, s), step(j2 - .023, j2 + .023, s); taken = arm[:, 6]*share if i == 0 else base*share
        if i == 0: base = arm[:, 6].copy()
        arm[:, 7 + 3*i] = taken*(1 - one); arm[:, 8 + 3*i] = taken*one*(1 - two); arm[:, 9 + 3*i] = taken*two; arm[:, 6] -= taken
    out = out*(1 - belongs)[:, None] + arm*belongs[:, None]
    return np.clip(out, 0, 1)

def strongest(shares, side):
    """The four strongest bones of each point and their shares in steps of 1/255, for the left half (side -1) with the bones of the left arm."""
    order = np.argsort(-shares, axis=1)[:, :4]; w = np.take_along_axis(shares, order, 1); w /= w.sum(1, keepdims=True)
    whole = np.round(w*255); whole[:, 0] += 255 - whole.sum(1)
    order = np.where(whole > 0, np.where((order > 0) & (side < 0)[:, None], order + 25, order), 0)
    return order/255., whole/255.

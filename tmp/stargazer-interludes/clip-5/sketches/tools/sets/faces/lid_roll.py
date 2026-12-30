"""Fit the wet eyelid seam in the local frame of each cornea, in millimetres."""
import numpy as np
from scipy.ndimage import gaussian_filter1d

from portrait_uv import smooth


def meet_lids(points, eyes, rings, motion):
    """Roll the upper tarsus in front of the shorter lower lid.

    Aligning the lash roots in a flat plane leaves a light leak when the
    eye looks down. Build a shallow sloping contact surface along the lash
    line instead. Let it flatten inside, where the lids rest on the globe.
    """
    closed = points + motion
    for eye, path in zip(eyes, rings[:2]):
        row = np.asarray(path)
        half = len(row)//2
        lo, hi = row[:half+1], np.r_[row[0], row[:half-1:-1]]
        x, d, y = ((closed-eye)*[1., -1., 1.]).T
        rest = points[:, 2]-eye[2]
        left, right = sorted(x[row[[0, half]]])
        samples = np.linspace(left, right, 131)

        def trace(field, edge):
            order = edge[np.argsort(x[edge])]
            values = np.interp(samples, x[order], field[order])
            return np.interp(x, samples, gaussian_filter1d(values, 3., mode='nearest'))

        span = smooth(left+.4, left+4.5, x)*smooth(right-.4, right-4.5, x)
        a, b = trace(rest, lo), trace(rest, hi)
        upper = smooth(.35, .68, (rest-a)/np.maximum(.33, b-a))
        side = upper*2.-1.
        lower, top = trace(y, lo), trace(y, hi)
        back = trace(d, lo)
        extension = trace(d, hi)-back
        tilt = .274+.173*smooth(1.34, .51, extension)
        target = .68*lower+.32*top+np.clip(extension*.15, -.11, .34)

        def seam(depth):
            return target-tilt*(depth+.46*np.hypot(depth, .53)-.236)

        root = upper*top+(1.-upper)*lower
        falloff = smooth(3.1, .1, abs(rest-(upper*b+(1.-upper)*a)))
        travel = falloff*(seam(upper*extension)-root+side*.025)
        # Leave the outer lashes free. Only the two opposing wet ridges
        # conform to the common section. Taper to zero at the canthi.
        offset = d-back
        gap = (y+travel-seam(offset))*side
        correct = (.5*(gap+np.hypot(gap, .084))-.022-gap)*side
        touch = smooth(-3.35, -1.04, offset)*smooth(2.8, 1.7, abs(y+travel-lower))
        mask = span*smooth(2., 7., d)*smooth(11.5, 5., abs(rest))*smooth(7., 2.7, abs(y-lower))
        mask[24049:] = 0.
        motion[:, 2] += mask*(travel+.945*correct*touch)
    return motion

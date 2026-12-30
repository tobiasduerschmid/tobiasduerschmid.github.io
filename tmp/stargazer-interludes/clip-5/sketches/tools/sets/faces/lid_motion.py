"""Live and offline shape keys for the two fitted eyelids of each actor.

The blink solver uses the millimetre coordinates of the muscle sculpt.
The final arc correction uses the Blender bind pose in metres.
"""
import numpy as np
from scipy import sparse
from scipy.ndimage import gaussian_filter1d
from scipy.sparse.linalg import spsolve

from portrait_uv import smooth
from lid_roll import meet_lids


def tarsus(ring, x, z):
    """Interpolate the paired lash lines between medial and lateral canthi."""
    lower, upper = ring[:31], np.r_[ring[0], ring[:29:-1]]
    left, right = np.sort(x[ring[[0, 30]]])
    sample = np.linspace(left, right, 153)

    def curve(row):
        order = row[np.argsort(x[row])]
        exposed = np.interp(sample, x[order], z[order])
        level = gaussian_filter1d(exposed, 3.7, mode='nearest')
        return np.interp(x, sample, level)

    span = smooth(left-1.2, left+2.3, x)*smooth(right+1.2, right-2.3, x)
    return curve(lower), curve(upper), span


def seam(ring, x, z, lower, gap):
    """A shared curve for both margins, with the corners anchored."""
    x0, x1 = x[ring[[0, 30]]]
    u = np.clip((x-x0)/(x1-x0), 0., 1.)
    middle = 4.*u*(1.-u)
    corners = z[ring[0]]*(1.-u)+z[ring[30]]*u
    dome = corners-1.84*middle
    return .56*(lower+.147*gap)+.44*dome


def closure(points, eyes, rings, upper, lower, triangles):
    """Roll the upper lid down, with a small opposing lift from below."""
    closed = np.zeros_like(points)
    wide = np.zeros_like(points)
    squint = np.zeros_like(points)
    follow = np.zeros_like(points)
    membership = upper+lower
    blend = smooth(.03, .47, membership)
    for center, ring in zip(eyes, rings[:2]):
        x, d, z = ((points-center)*[1., -1., 1.]).T
        a, b, span = tarsus(ring, x, z)
        gap = np.maximum(0., b-a)
        # Each crease belongs to the same lid as the hidden skin where
        # that lid doubles back around the globe. Use its rig weights.
        layer = smooth(.31, .72, (z-a)/np.maximum(.15, gap))
        layer += blend*(upper/np.maximum(.001, membership)-layer)
        falloff = np.maximum(0., np.maximum(z-b, a-z))
        support = smooth(11.1, .22, falloff)*smooth(3.6, 9.1, d)*smooth(16.4, 8.3, abs(z))
        support = np.maximum(support, .97*smooth(.43, .86, membership))
        control = support*span
        control[24049:] = 0.
        # Keep a small reveal between the dry lash roots over the wet seal.
        meet = seam(ring, x, z, a, gap)
        soft = .37
        top = soft*np.logaddexp(0., (z-b)/soft)-.181
        base = soft*np.logaddexp(0., (a-z)/soft)-.181
        close = (meet+layer*top-(1.-layer)*base-z)*control
        closed[:, 2] += close
        depth = np.sqrt(np.maximum(0., d*d+z*z-(z+close)**2))
        closed[:, 1] -= np.clip(depth-d, -.68, 1.51)*smooth(2., 8., d)+control*(.11+.17*layer)
        wide[:, 2] += (.24*layer-.067)*gap*control
        squint[:, 2] += (.28-.39*layer)*gap*control
        squint[:, 1] -= .39*control
        shift = -gap*(.095+.201*layer)*control
        follow[:, 2] += shift
        follow[:, 1] += np.clip(z*shift/np.maximum(7., d), -1.18, 1.18)
    closed = share_tension(points, triangles, rings, closed)
    meet_lids(points, eyes, rings, closed)
    return {'blink': closed, 'wide': wide, 'squint': squint, 'lidFollow': follow}


def share_tension(points, triangles, rings, stroke, strength=2.74, hold=36.):
    """Diffuse motion through the lid and crease while holding the wet rim.

    Short edges resist stretch. The normalized Laplacian also penalizes
    local folds. Adjacent stationary skin is fixed, preserving the bridge.
    """
    active = np.linalg.norm(stroke, axis=1) > .00001
    selected = np.flatnonzero(active)
    tri = triangles[active[triangles].any(axis=1)]
    edges = np.vstack([tri[:, [0,1]], tri[:, [0,2]], tri[:, [1,2]]])
    a, b = np.unique(np.sort(edges, axis=1), axis=0).T
    length = np.linalg.norm(points[a]-points[b], axis=1)
    weights = np.clip(.95/np.maximum(.04, length), .32, 7.)
    idx = np.arange(len(a))
    difference = sparse.coo_matrix(
        (np.r_[weights, -weights], (np.r_[idx, idx], np.r_[a, b])),
        shape=(len(a), len(points))).tocsr()[:, selected]
    laplacian = difference.T@difference
    pin = np.ones(len(points))
    for ring in rings[:2]:
        pin[ring] = hold
    pin = pin[selected]
    normal = sparse.diags(1./np.maximum(.00001, laplacian.diagonal()))@laplacian
    matrix = sparse.diags(pin)+strength*laplacian+7.*strength*(normal.T@normal)
    result = np.zeros_like(points)
    result[selected] = spsolve(matrix.tocsc(), pin[:, None]*stroke[selected],
                               permc_spec='MMD_AT_PLUS_A')
    return result


def arc_offset(opened, travel, centers):
    """Additional clearance at half closure, in metres.

    The lid rolls about the canthal axis. Linear interpolation on its own
    cuts the chord through the cornea. A corrective peaks midway and has
    zero effect at either endpoint, including the fitted neutral opening.
    """
    result = np.zeros_like(travel)
    # Apply only to moving skin on the front of its own globe.
    for center in centers:
        x, depth, height = ((opened-center)*[1.,-1.,1.]).T
        end = height+travel[:,2]
        back = depth-travel[:,1]
        radius = .5*(np.hypot(height,depth)+np.hypot(end,back))
        chord = .5*(height+end)
        arc = np.sqrt(np.maximum(0.,radius**2-chord**2))
        clearance = arc-.5*(depth+back)
        mask = smooth(.003,.009,depth)*smooth(.021,.016,abs(x))
        moving = smooth(.0001,.0013,abs(travel[:,2]))
        result[:,1] -= np.clip(clearance,0.,.00136)*mask*moving
    result[24049:] = 0.
    return result

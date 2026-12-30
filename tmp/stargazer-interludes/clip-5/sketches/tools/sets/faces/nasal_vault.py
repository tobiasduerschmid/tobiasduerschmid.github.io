"""Restore the cartilage of the alar wings after the portrait fit.

The earlier skinning targeted a flat frontal exposure. It can compress the
nostril all the way through its back wall after a head turn. Transfer the
broad change of proportion onto the undeformed nasal surface. Only smooth
the *change of shape*, retaining fine relief on the original anatomy.
"""
import numpy as np
from scipy.spatial.distance import cdist
from portrait_uv import smooth


def alar_support(reference):
    # Millimetres. The original alar width and depth scale with each actor.
    x, depth, h = ((reference-reference[17088])*[1.,-1.,1.]).T
    width = abs(x[11424])
    floor = depth[11424]
    reach = smooth(width+11., width-1., abs(x))
    reach *= smooth(floor-14., floor-3., depth)
    reach *= smooth(-18., -10., h)*smooth(14., 2., h)
    return reach


# The lower alar margin, floor of the vestibule and tip respond
# independently. Keep a broad transition on both sides of the septum.
# Rise in mm, change in vertical aperture, medial shift in mm per wing.
MARGINS = {
    'sophia':  (1.31, -.14, -.08),
    'mara':    (.86, -.056, .43),
    'malik':   (.42, -.04, .38),
    'captain': (1.12, .139, .94),
}


def shape_margin(key, points, support):
    lift, scale, inwards = MARGINS[key]
    lateral, depth, height = ((points-points[17088])*[1.,-1.,1.]).T.copy()
    base = max(10., -depth[11424])
    width = max(10., abs(lateral[11424]))
    wing = smooth(.04,.36,abs(lateral)/width)*smooth(1.41,.88,abs(lateral)/width)
    # The lower wing is especially visible at eye level. The three-quarter
    # lens sees farther up the interior of the nostril.
    support = support*smooth(4.,-3.,height)*smooth(.14,.58,-depth/base)
    seat = np.clip(height-height[11424]+2.2,-5.,5.)
    points[:,2] += support*((.36+.64*wing)*lift+scale*wing*seat)
    points[:,0] -= support*wing*inwards*np.tanh(lateral*.35)


def restore_vault(key, rest, posed, triangles):
    """Both arrays are in metres in the head's original bind space."""
    reference = rest[:24049]*1000.
    current = posed[:24049]*1000.
    delta = current-reference
    support = alar_support(reference)
    band = np.flatnonzero(support>0.)
    # A surface-area weighting stops the denser sampling inside the
    # nostril from overpowering the outer skin or moving the septum.
    a, b, c = reference[triangles].transpose(1,0,2)
    area = np.linalg.norm(np.cross(b-a,c-a),axis=1)
    weights = np.bincount(triangles.ravel(),np.repeat(area,3),minlength=len(reference))
    width = {'sophia':4.8,'mara':6.4,'malik':7.5,'captain':8.6}[key]
    strength = {'sophia':.67,'mara':.81,'malik':.94,'captain':.96}[key]
    lo = reference[band].min(0)-width*3.5
    hi = reference[band].max(0)+width*3.5
    use = ((reference>lo)&(reference<hi)).all(1)&(weights>0.)
    for j in range(0,len(band),256):
        targets = band[j:j+256]
        distance = cdist(reference[targets], reference[use], 'sqeuclidean')
        kernel = np.exp(-.5*distance/(width*width))*weights[use]
        local = kernel@delta[use]/kernel.sum(axis=1)[:,None]
        mix = support[targets,None]*strength
        current[targets] += mix*(local-delta[targets])
    # The lifted three-quarter portraits show how far the columella
    # projects. Incline the tip about the alar base while dropping the
    # floor gently towards the philtrum. Keep the actual lip seal fixed.
    angle = {'sophia':1.4,'mara':4.5,'malik':2.94,'captain':6.13}[key]
    u = (current[band]-current[17088])*[1.,-1.,1.]
    x, d, z = u.T
    centre = .712*(current[17088,1]-current[11424,1])
    tilt = np.deg2rad(angle)*support[band]*smooth(11.,-.9,z)
    s,c = np.sin(tilt),np.cos(tilt)
    current[band,2] += s*(d-centre)+(c-1.)*(z+4.)
    current[band,1] += s*(z+4.)-(c-1.)*(d-centre)
    shape_margin(key,current,support)
    posed[band] = current[band]*.001

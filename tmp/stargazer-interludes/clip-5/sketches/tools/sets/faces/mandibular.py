"""Continuous lower-face adjustment in bind space, measured in mm.

The same bilateral volumes define both sides of the mandible. They are
centred at the measured chin, mandibular body, angle and malar surface of
each head. Preserve the oral seal, mobile cheeks, ears and neck attachment.
No camera, pose or image enters evaluation of the shape.
"""
import numpy as np


# Lateral, superior, anterior position relative to menton in millimetres.
# The first five sites run from the chin pad to the malar eminence.
# The last three control width across the ramus, as seen from the front.
SITES = {
    'sophia': ((16,-5,-13),(28,5,-16),(39,18,-18),(46,33,-20),(55,60,-23),
               (43,12,-40),(53,26,-50),(61,43,-73)),
    'mara': ((20,-3,-15),(31,6,-22),(44,19,-31),(51,35,-34),(59,65,-32),
             (47,12,-57),(56,31,-65),(61,44,-76)),
    'malik': ((20,-3,-15),(35,3,-26),(50,19,-38),(52,35,-25),(63,73,-30),
              (56,14,-56),(68,23,-83),(69,44,-70)),
    'captain': ((22,-3,-17),(38,5,-32),(52,20,-41),(55,36,-39),(63,78,-34),
                (58,16,-62),(66,29,-75),(70,48,-76))
}

# Overlap neighbouring sites rather than leaving a seam in the outer cheek.
RADIUS = np.array(((13,11,15),(14,14,16),(14,14,17),(15,15,15),(16,21,18),
                   (16,13,18),(15,12,21),(17,19,20)), dtype=float)


# Registration of the preauricular hollow and upper arch is independent
# of the depth of the jaw angle. The last two sites control asymmetry.
ADDITIONAL = {
    'sophia': ((55,87,-33),(53,49,-26),(52,24,-55),(60,42,-76)),
    'mara': ((61,95,-41),(58,56,-28),(56,23,-69),(61,45,-77)),
    'malik': ((61,98,-29),(63,59,-34),(62,19,-83),(69,46,-76)),
    'captain': ((65,107,-41),(60,61,-34),(62,20,-77),(69,49,-76)),
}
EXTRA_WIDTH = ((16,22,19),(14,14,16),(19,12,20),(18,16,19))


def ramp(lo, hi, x):
    u = np.clip((x-lo)/(hi-lo),0.,1.)
    return u*u*(3.-2.*u)


def basis(key, points, ears, bounds):
    q = points-points[16958]
    a,y,z = abs(q[:,0]),q[:,1],q[:,2]
    left = np.sign(q[:,0])
    side = np.column_stack((a,y,z))
    delta = (side[:, None]-np.array(SITES[key]+ADDITIONAL[key]))/np.vstack((RADIUS, EXTRA_WIDTH))
    fields = np.exp(-.5*np.sum(delta*delta,axis=-1))
    fields[:, -2:] *= left[:, None]
    # Stop strictly short of the vermilion, mouth cavity, eyes and ducts.
    # The chin is wider below the labiomental fold than it is near the lip.
    lower = ramp(24.,7.,y)
    anterior = ramp(7.,33.,a+15.*lower)*ramp(5.,-18.,z)
    edge = ramp(80.,65.,a)*ramp(-108.,-85.,z)
    cheek = ramp(40.,53.,a)*ramp(3.,-16.,z)
    mobile = np.maximum(lower*anterior, ramp(23.,39.,a)*anterior)
    mobile = np.maximum(mobile*ramp(64.,42.,y),cheek*ramp(132.,109.,y))
    support = edge*mobile*ramp(-30.,-10.,y)
    # Overlaps of nearby surfaces in the closed mouth and lid margins
    # cannot be identified from the frontal projection alone. Use distance
    # in the bind mesh to preserve every point at these moving contacts.
    from scipy.spatial import cKDTree
    x = cKDTree(points[np.concatenate(bounds)]).query(points)[0]
    canal = cKDTree(points[ears > .33]).query(points)[0]
    support *= ramp(3.1,15.,x)*ramp(2.5,15.,canal)
    support[ears>.33] = 0.
    support *= ramp(1.,17.,a)
    # Front and rear sites separate the width at the jaw angle from the
    # slope of the cheek. Avoid a pointy ridgeline at their transition.
    direction = np.column_stack((left*ramp(.1,14.,a),-.57*lower*ramp(-72.,-15.,z),
                                 .44*ramp(-81.,-32.,z)))
    motion = fields[:,None,:]*support[:,None,None]*direction[:,:,None]
    # A separate soft pad at the mandibular angle accommodates the turn
    # of the chin into the neck without changing the hinge behind the jaw.
    crest = np.array(SITES[key][2])
    inset = np.array(SITES[key][1])
    lobes = np.array([.50*(crest+inset),.5*(crest+SITES[key][3])])
    dist = (side[:,None]-lobes)/(10.,8.,12.)
    value = np.exp(-.5*np.sum(dist*dist,axis=2))
    relief = value[:,None,:]*support[:,None,None]*direction[:,:,None]
    return np.concatenate([motion, relief],axis=-1)



# Joint solution of the frontal and oblique contours. Gains in mm.
GAINS = {
    'sophia': (1.4157, 2.9018, -1.1690, 1.4219, -0.1825, -0.9430, 1.5382, 0.5648, -0.3441, -1.1808, -0.1260, -1.1027, -0.0878, 0.4819),
    'mara': (0.0097, 0.2018, 0.1290, -0.2010, -0.2345, 4.5354, -0.2132, 0.2915, -0.6233, -0.2340, -0.0785, 0.7221, -0.8703, 1.6545),
    'malik': (0.4168, 1.9330, 2.4184, -1.1889, -0.5690, 0.7774, -1.9782, -1.4298, 0.0715, -0.2015, 1.3506, 2.4021, -0.7467, 2.2884),
    'captain': (0.0007, 0.2505, 1.7764, 1.5052, -1.6265, 0.8843, -0.3150, -1.4285, -0.6515, 0.4778, 0.1508, -0.3775, 0.1425, 0.8401),
}


def shape(key, subject):
    """Displace only external skin, after ear fitting and before the UV bake."""
    from tissues import clusters
    from portrait_uv import SOURCE
    import json

    fitted = subject['head_v']
    points = fitted[:,[0,2,1]] * [1000.,1000.,-1000.]
    ear = clusters(subject) @ np.array(['_Ear' in tag for tag in subject['bones']],float)
    bounds = json.loads((SOURCE/'rings.json').read_text())
    delta = basis(key, points, ear, bounds) @ np.array(GAINS[key])
    fitted[:24049] += delta[:24049,[0,2,1]] * [.001,-.001,.001]

"""Source-camera confidence on the neutral skin, including the throat and ears.

Calibrate exclusions in normalized image coordinates and feather in millimetres
on the neutral model. Head turns and speech never move a sample on the skin.
"""
import numpy as np
from scipy.spatial.transform import Rotation

from portrait_uv import DATA, smooth
from tissues import clusters


# Last uncontaminated row of the neck and its left/right boundaries. Exclude
# the collar, helmet seal, headphone and the bright background beyond the ear.
THROAT = {
    'sophia': ((.376,.631,.82),(.392,.612,.772)),
    'mara': ((.367,.651,.752),(.403,.679,.721)),
    'malik': ((.366,.664,.746),(.378,.653,.735)),
    'captain': ((.355,.641,.706),(.367,.665,.692)),
}


def towards(points,tri,frame):
    """Visibility weight against the lens which supplied this swatch."""
    rot = Rotation.from_quat(frame['rotation'])
    offset = rot.inv().apply(-np.array(frame['shift']))+frame['center']
    camera = offset[[0,2,1]]*[1,-1,1]
    ray = camera-points
    ray /= np.maximum(1.e-8,np.linalg.norm(ray,axis=1)[:,None])
    n = np.zeros_like(points)
    edge = np.cross(points[tri[:,1]]-points[tri[:,0]],points[tri[:,2]]-points[tri[:,0]])
    for group in tri.T:
        np.add.at(n,group,edge)
    n /= np.maximum(1.e-12,np.linalg.norm(n,axis=1)[:,None])
    return np.sum(n*ray,axis=1)


def confidence(key,data,uv,frame,eyes,side):
    p = data['head_v']
    faces = data['head_tri'][data['head_mat']==0]
    incidence = towards(p,faces,frame)
    x,d,h = ((1000.*p-eyes.mean(0))*[1.,-1.,1.]).T
    radius = (eyes[1,0]-eyes[0,0])*.5
    q = x/radius
    chin = 1000.*(p[:,2]-p[16958,2])
    u,v = uv.T
    # Forehead, malar plane and mandibular edge. Near-side detail continues
    # behind the cheek on the turned camera. Keep folded patches on the nose.
    edge = smooth(-65.,-37.,d)*smooth(2.45,1.89,abs(q))
    sky = smooth(2.37,1.68,h/radius)
    face = edge*sky*smooth(-11.,3.,chin)*smooth(-.13,.23,incidence)
    middle = smooth(1.78,1.26,abs(q))*smooth(-2.,11.,d)
    face = np.maximum(face,middle*smooth(-9.,5.,chin)*sky)
    if side:
        face *= smooth(1.91,1.43,q)
    else:
        # The frontal image cannot resolve the cheek past its terminator.
        # Cut it before the steep turn of the temple picks up an ear or rim.
        outside = smooth(1.42,1.95,abs(q))
        face *= 1.-outside*(1.-smooth(.16,.60,incidence)*smooth(-35.,4.,d))
    # Both calibration views see the front of the neck. The darker fold just
    # below the chin belongs to the lit surface, never to a moving shadow card.
    left,right,end = THROAT[key][int(side)]
    # Start the throat while still on the chin. A light-facing fold and
    # the vertical throat cover each other as the reference pose tilts.
    neck = smooth(left-.016,left+.044,u)*smooth(right+.016,right-.044,u)
    span = abs(u-.5*(left+right))/(right-left)
    neck *= smooth(end+.022,end-.081,v+.087*span**2)*smooth(17.,1.,chin)
    neck *= smooth(-.41,.11,incidence)*smooth(-103.,-63.,d)
    # The pinna is a concave folded surface. Avoid painting the receiver
    # over its metal counterpart, or ink from the hair behind it.
    pinna = clusters(data)@np.array(['_Ear' in n for n in data['bones']],float)
    ear = smooth(.04,.61,pinna)*smooth(-.52,.14,incidence)
    face *= 1.-smooth(.04,.44,pinna)
    if side:
        ear *= smooth(.04,-.31,q)
    if key=='mara':
        ear *= .0
        # Acoustic boom is separate, with moving specular edges.
        start,stop,top,bottom = (.615,.475,.54,.59) if side else (.48,.38,.592,.64)
        boom = smooth(start,stop,u)*smooth(top,bottom,v)*(1.-smooth(bottom+.016,bottom+.059,v))
        neck *= 1.-boom
        face *= 1.-boom
    if key=='sophia':
        ear *= .36
    visibility = np.load(DATA/(key+'-sight.npy'))[:,int(side)]/255.
    return (1.-(1.-face)*(1.-neck*.98)*(1.-ear*.86))*visibility


def opposite(data,eyes,turn):
    """Recover otherwise invisible temple and ear detail from the other side.

    Restrict the transfer to the region outside the eye. The inner face,
    nose, lips, and expressions retain their own asymmetry.
    """
    from scipy.spatial import cKDTree
    p = data['head_v']*1000.-eyes.mean(0)
    still = p.copy()
    still[:,0] *= -1.
    distance,idx = cKDTree(p[:24049]).query(still,k=4)
    weight = 1./(.04+distance**2)
    weight /= weight.sum(1,keepdims=True)
    patch = np.sum(turn[idx]*weight[:,:,None],axis=1)
    radius = (eyes[1,0]-eyes[0,0])*.5
    patch[:,2] *= smooth(1.1,1.85,p[:,0]/radius)*smooth(-12.,19.,p[:,1])
    return patch


# The painted shadow below the mandible belongs to the original head
# angle. Reprojecting it onto the throat draws a second chin when the
# speaker turns. Taper both cameras near their own contour so the clean
# diffuse base and the current source shadow carry this transition.
JAW = [132,58,172,136,150,149,176,148,152,377,400,378,379,365,397,288,361]


def jaw_confidence(uv,landmarks):
    curve = landmarks[JAW,:2]*724.
    image = uv*724.
    distance = np.full(len(uv),1.e4)
    for a,b in zip(curve,curve[1:]):
        line = b-a
        point = image-a
        u = np.clip((point@line)/max(.01,line@line),0.,1.)
        off = point-u[:,None]*line
        distance = np.minimum(distance,np.einsum('ij,ij->i',off,off))
    return .048+.952*smooth(2.1,13.7,np.sqrt(distance))

"""Measure colour and the fine contrast along each fitted lock at rest.

The two original lenses see different parts of the hairstyle. A strand
keeps one pigment in both views. Only a small detail signal varies along
its length. No texture coordinates or portrait images go into the groom.
"""
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d, uniform_filter
from scipy.spatial.transform import Rotation

from growth import hair
from conform import performance
from faces.portrait_uv import IDENTITY, SOURCE


# These are 8-bit reference levels, not film-space coefficients. The original
# blue and amber highlights are deliberately excluded from the average colour.
LEVEL = {'captain':54.,'sophia':31.,'mara':28.,'malik':29.}
SURFACES = {'Parting','Temples','Crest','Feather','Coils','Twists','Sweep',
            'Waves','Twist','Hairline','Fine hair','Beard','Moustache','Sideburns',
            'Crown','Loose curls'}


class Sample:
    """Project millimetre-accurate guide points into the calibrated portrait."""
    def __init__(self, key, name, frame):
        source = IDENTITY[key]+'-master' if name=='front' else key+'-turn'
        with Image.open(SOURCE/(source+'.png')) as image:
            self.photo = np.asarray(image)
        self.scale = self.photo.shape[0]
        self.step = round(self.scale/560.)
        sample = self.photo[::self.step,::self.step,:3].astype('f4')
        # The local mean removes the original lamp without losing the small
        # ridges of dark and silver growth along the part.
        self.mean = uniform_filter(sample,size=(9,9,1),mode='nearest')
        self.rotate = Rotation.from_quat(frame['rotation']).as_matrix().astype('f4')
        self.center = np.asarray(frame['center'],dtype='f4')
        self.offset = np.asarray(frame['shift'],dtype='f4')
        self.camera = self.center-self.offset@self.rotate
        self.focal = frame['lens']

    def read(self, xyz, radial, target):
        eye = (xyz-self.center)@self.rotate.T+self.offset
        uv = .5+self.focal*eye[:,:2]/(-eye[:,2:3])*[1.,-1.]
        u,v = np.clip((uv*self.scale).astype('i4'),0,self.scale-1).T
        observed = self.photo[v,u]
        colour = observed[:,:3].astype('f4')
        area = self.mean[v//self.step,u//self.step]
        # Weight only the part of the scalp exposed to this camera.
        incidence = np.sum(radial*hair.unit(self.camera-xyz),axis=1)
        weight = hair.smooth((incidence+.13)/.73)
        weight *= (uv.min(axis=1)>.001)&(uv.max(axis=1)<.999)
        if observed.shape[1]==4:
            weight *= observed[:,3]/255.
        light = colour@[.25,.62,.13]
        broad = area@[.25,.62,.13]
        red,green,blue = area.T
        chroma = (area.max(axis=1)-area.min(axis=1))/(broad+12.)
        # Ignore skin, scenery visible between the ends, and saturated rims.
        confidence = 1.-hair.smooth((chroma-.18)/.57)
        weight *= confidence*hair.smooth((206.-broad)/94.)
        close = np.log2((light+9.)/(broad+9.))
        middle = np.log2((broad+17.)/(target+17.))
        tone = np.clip(1.26*close+.61*middle,-.96,.87)
        cast = np.stack((red-green,blue-green),axis=1)/(broad+22.)[:,None]
        return weight, tone, np.clip(cast,-.26,.26)


def surface_direction(xyz,pivot,name):
    """A folded knot or a loose ringlet can face the lens behind the skull."""
    radial = xyz-pivot
    if name=='Crown':
        # Normal about the fastening at the centre of the knot.
        radial -= np.array([-.017,.112,-.048],dtype='f4')
    elif name=='Loose curls':
        # Fibres on the front of the two hanging locks face the camera.
        # Their vertical extent has no bearing on which side is exposed.
        cheek = radial[:,0]>0.
        radial[:,0] -= np.where(cheek,.074,-.096)
        radial[:,1] = 0.
        radial[:,2] -= np.where(cheek,.053,-.058)
    return hair.unit(radial)


def measure(points,views,pivot,target,name):
    n,m = points.shape[:2]
    xyz = points.reshape(-1,3)[:,[0,2,1]].astype('f4')
    xyz[:,2] *= -1.
    radial = surface_direction(xyz,pivot,name)
    tones = np.zeros(n*m,dtype='f4')
    colour = np.zeros((n*m,2),dtype='f4')
    coverage = np.zeros(n*m,dtype='f4')
    for sample in views:
        weight,detail,chroma = sample.read(xyz,radial,target)
        tones += weight*detail
        colour += weight[:,None]*chroma
        coverage += weight
    # Low-confidence pixels fall back to the actor's nominal pigment.
    shade = (tones/np.maximum(.92,coverage)).reshape(n,m)
    shade = gaussian_filter1d(shade,.56,axis=1,mode='nearest')
    tint = colour.reshape(n,m,2).sum(axis=1)
    tint /= np.maximum(.38*m,coverage.reshape(n,m).sum(axis=1))[:,None]
    return np.rint(shade*122.+128.).astype('u1'),np.rint(tint*392.+128.).astype('u1')


def pigment(head,locks):
    _,_,cameras = performance(head.key)
    views = [Sample(head.key,name,cameras[name]) for name in ('front','turn')]
    pivot = np.asarray(head.origin[[0,2,1]],dtype='f4')
    pivot[1] += .020
    pivot[2] *= -1.
    for group in locks:
        if group.name not in SURFACES:
            continue
        target = LEVEL[head.key] if group.name!='Beard' else 96.
        n,m = group.points.shape[:2]
        group.tone = np.empty((n,m),'u1')
        group.tint = np.empty((n,2),'u1')
        # Keep the projection pass small even for very dense master packets.
        for start in range(0,n,1024):
            rows = slice(start,start+1024)
            group.tone[rows],group.tint[rows] = measure(group.points[rows],views,pivot,target,group.name)

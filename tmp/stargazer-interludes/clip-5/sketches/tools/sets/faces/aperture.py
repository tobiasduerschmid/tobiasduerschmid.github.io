"""Set the rest shape of the lids from both portraits before computing blinks."""
import json

import numpy as np
from scipy.interpolate import PchipInterpolator, RBFInterpolator
from scipy.spatial.transform import Rotation

from comparison import rest_view
from portrait_uv import SOURCE, IDENTITY, BORDERS, smooth, frame_axes


def traces(key,points,eyes):
    """Measure both exposures in pixels on the same gate, with the head upright."""
    for front in [True,False]:
        name = IDENTITY[key]+'-master.landmarks.json' if front else key+'-turn.json'
        target = np.array(json.loads((SOURCE/name).read_text())['points'])[:,:2]*724.
        camera,flat = rest_view(key,points,eyes,front)
        axis = Rotation.from_quat(camera['rotation']).as_matrix()
        scale = 1.44/-camera['shift'][2]
        yield target,flat*724.,scale*axis[1,1]


def arc(points,loop,paths,plates):
    """Use projected distance along the eyelid, not its irregular vertex numbering."""
    target = np.zeros(len(loop))
    for landmarks,image,scale in plates:
        for i,path in enumerate(paths):
            # The inner canthus is shared. Both lids meet there and at the temple.
            order = np.arange(31) if i==0 else np.arange(59,30,-1)
            rail = landmarks[path]
            p = image[loop[order]]
            endpoints = image[loop[[0,30]],0]
            t = np.clip((p[:,0]-endpoints[0])/(endpoints[1]-endpoints[0]),0.,1.)
            x = rail[0,0]+t*(rail[-1,0]-rail[0,0])
            y = PchipInterpolator(*rail.T)(x)
            target[order] += (p[:,1]-y)*.5/scale
    # Keep a touch of the original skin thickness at each canthus.
    return np.clip(target,-3.1,3.65)*.92


def fit_lids(data,key):
    head = data['head_v']
    eyes = frame_axes(data)
    rings = json.loads((SOURCE/'rings.json').read_text())
    plates = list(traces(key,head,eyes))
    for eye,border,paths in zip(eyes,rings,BORDERS):
        loop = np.array(border)
        p = head*1000.-eye
        delta = arc(p,loop,paths,plates)
        # The surrounding tarsal plate follows. Fade out before the eyebrow,
        # nasion, and malar plane. Do not warp the separate eyeball.
        fit = RBFInterpolator(p[loop],delta,smoothing=.68,kernel='linear')
        x,y,z = p.T
        weight = smooth(21.,14.,abs(x))*smooth(2.,9.,-y)
        weight *= smooth(14.,5.,z)*smooth(-16.,-6.,z)
        weight[loop] = 1.
        sel = np.where((weight>0.) & (np.arange(len(head))<24049))[0]
        lift = np.clip(fit(p[sel]),-3.1,3.65)*weight[sel]
        # Travel around each cornea on its existing radius. The thin contact
        # margin stays outside the rotating sphere as the eye looks up.
        ahead = np.sqrt(np.maximum(0.,y[sel]**2+z[sel]**2-(z[sel]+lift)**2))
        head[sel,2] += lift*.001
        head[sel,1] -= np.clip(ahead+y[sel],-1.25,1.5)*.001

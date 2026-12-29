"""Bind each portrait once to its own neutral UE skull in millimetres.

The face and the wet tissues have separate surfaces. The eyelid apertures
are holes in the paint. Its coordinates stay attached to the skin during
speech and head turns. Fade into bare, shaded skin around the ears and nape.
"""
import json
from pathlib import Path

import numpy as np
from scipy.interpolate import RBFInterpolator, PchipInterpolator
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation

ROOT = Path(__file__).resolve().parents[4]
DATA = ROOT/'film/assets/faces'
SOURCE = DATA/'sources'
IDENTITY = {'sophia':'sophia','mara':'engineer','malik':'pilot','captain':'captain'}
OUTPUT = ROOT/'sketches/assets/clip5/faces'
SITES = {
    22:33,33:133,44:159,53:145,18:263,19:362,20:386,37:374,26:334,
    10:105,77:107,24:336,6:6,64:1,65:2,45:327,67:98,48:61,
    32:291,50:13,4:17,5:0,62:152,1:172,28:397,
}
# Ordered, corresponding borders of eyelids and vermilion, from screen left.
BORDERS = [
    ([33,7,163,144,145,153,154,155,133], [33,246,161,160,159,158,157,173,133]),
    ([362,382,381,380,374,373,390,249,263], [362,398,384,385,386,387,388,466,263]),
    ([61,146,91,181,84,17,314,405,321,375,291], [61,185,40,39,37,0,267,269,270,409,291]),
]


def smooth(a,b,x):
    q = np.clip((x-a)/(b-a),0.,1.)
    return q*q*(3.-2.*q)


def frame_axes(data):
    # Per-person anchors, taken on the actual sclera, including its posterior.
    v = data['head_v'].astype(float)*1000
    centers = []
    for slot in [4,3]:
        eye = v[np.unique(data['head_tri'][data['head_mat']==slot])]
        c = (eye.max(0)+eye.min(0))*.5
        offset = eye-c
        radius2 = np.sum(offset**2,axis=1)
        centers.append(c+np.linalg.lstsq(np.c_[2.*offset,np.ones(len(eye))],radius2,rcond=None)[0][:3])
    return np.array(centers)


def lens(points,ids,landmarks):
    # Fit rotation, scale and principal point together. Give the silhouette
    # less influence than points on the firmly located centre of the face.
    guides = points[ids[list(SITES)]]
    goal = landmarks[list(SITES.values())]
    centre = guides[12]
    weight = np.ones(len(goal))
    weight[-2:] = .45
    def project(x,p):
        r = Rotation.from_rotvec(x[:3]).apply(p-centre)
        return x[4:6]+(r[:,[0,2]]*[1,-1])*x[3]/(1+r[:,1:2]/1080.)
    def error(x):
        return ((project(x,guides)-goal)*weight[:,None]).ravel()
    pose = least_squares(error,np.r_[0.,0.,0.,3.3,goal[12]],loss='soft_l1',f_scale=7.).x
    return project(pose,points)


def margins(guess,rings,landmarks):
    for j,(loop,lines) in enumerate(zip(rings,BORDERS)):
        n = len(loop)//2
        for side,(edge,line) in enumerate(zip((loop[:n+1],np.r_[loop[0],loop[:n-1:-1]]),lines)):
            path = landmarks[line]
            # Tiny overscan on eyelids keeps the white and iris on the globe.
            x = guess[edge,0]
            u = np.clip((x-x[0])/(x[-1]-x[0]),0.,1.)
            xx = path[0,0]+u*(path[-1,0]-path[0,0])
            if np.min(np.diff(path[:,0]))<=0:
                xx = np.interp(u,np.linspace(0.,1.,len(path)),path[:,0])
                yy = np.interp(u,np.linspace(0.,1.,len(path)),path[:,1])
            else:
                yy = PchipInterpolator(path[:,0],path[:,1])(xx)
            if j<2:
                yy += (1-2*side)*np.sin(np.pi*u)*2.8
            for k in range(0,n,3 if j<2 else 4):
                yield edge[k], [xx[k],yy[k]]


def bind(data,key):
    source = IDENTITY[key]
    portrait = json.loads((SOURCE/(source+'-master.landmarks.json')).read_text())
    shape = np.array([portrait['width'],portrait['height']])
    landmarks = np.asarray(portrait['points'])[:,:2]*shape
    ids = np.array(json.loads((SOURCE/(source+'-sites.json')).read_text()))
    rings = [np.asarray(l) for l in json.loads((SOURCE/'rings.json').read_text())]
    points = data['head_v'].astype(float)*1000.
    guess = lens(points,ids,landmarks)
    bindings = {ids[i]:landmarks[j] for i,j in SITES.items() if i not in (44,53,20,37,50,4,5,48,32)}
    bindings.update(margins(guess,rings,landmarks))
    # Keep the upper and lower rolls of the lip distinct where they meet.
    for anchor,j in [(2905,13),(2883,14)]:
        bindings[anchor] = landmarks[j]
    anchors = np.array(list(bindings))
    residual = np.array(list(bindings.values()))-guess[anchors]
    weights = np.full(len(anchors),.42)
    weights[np.isin(anchors,ids[[1,28]])] = 14.
    # Linear radial basis on the 3D rest mesh. A 3D distance keeps the lip
    # and nostril corrections out of the back of the throat.
    fit = RBFInterpolator(points[anchors],residual,kernel='linear',smoothing=weights)
    uv = (guess+fit(points))/shape
    eyes = frame_axes(data)
    x,depth,h = ((points-eyes.mean(axis=0))*[1,-1,1]).T
    half = np.diff(eyes[:,0])[0]*.5
    u = abs(x)/half
    edge = smooth(-12.,16.,depth)*smooth(2.36,1.91,u)
    scalp = smooth(2.05,1.09,h/half)
    jaw = points[ids[62],2]
    neck = smooth(jaw-13.,jaw+8.,points[:,2])
    coverage = edge*scalp*neck
    # Keep the texture on the bridge, eyes and mouth even on a narrow head.
    coverage = np.maximum(coverage,smooth(1.98,1.4,u)*smooth(-3.,8.,depth)*scalp*neck)
    if key=='mara':
        # Her radio boom is a separate prop, so only use the cheek above it.
        u,v = uv.T
        coverage *= 1.-smooth(.482,.437,u)*smooth(.589,.638,v)
    # The inside of each nostril has its own cavity and occlusion.
    nose = points-points[ids[64]]
    wings = smooth(6.,2.,abs(abs(nose[:,0])-7.9))*smooth(5.5,1.,abs(nose[:,2]+5.8))
    coverage *= 1.-wings*.88
    uv[:,1] = 1.-uv[:,1]
    return uv,coverage,eyes,rings

"""Bind each portrait once to its own neutral UE skull in millimetres.

The face and the wet tissues have separate surfaces. The eyelid apertures
are holes in the paint. Its coordinates stay attached to the skin during
speech and head turns. Fade into bare, shaded skin around the ears and nape.
"""
import json
from pathlib import Path

import numpy as np
from scipy.interpolate import RBFInterpolator, PchipInterpolator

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


def margins(guess,rings,landmarks):
    for j,(loop,lines) in enumerate(zip(rings,BORDERS)):
        n = len(loop)//2
        for side,(edge,line) in enumerate(zip((loop[:n+1],np.r_[loop[0],loop[:n-1:-1]]),lines)):
            path = landmarks[line]
            # Tiny overscan on eyelids keeps the white and iris on the globe.
            x = guess[edge,0]
            u = np.clip((x-x[0])/(x[-1]-x[0]),0.,1.)
            xx = path[0,0]+u*(path[-1,0]-path[0,0])
            if j==2:
                # The far mouth corner can project behind the cheek.
                # Parameterise each half of the lip separately. Using
                # screen x across the whole lip curled the far edge back
                # into the upper lip on Malik's angled exposure.
                mid = n//2
                def length(points):
                    distances = np.linalg.norm(np.diff(points,axis=0),axis=1)
                    return np.r_[0.,np.cumsum(distances)]/distances.sum()
                mapped = np.zeros((len(edge),2))
                for ids in (np.arange(mid+1),np.arange(mid,n+1)):
                    target = path[:6] if ids[0]==0 else path[5:]
                    src = guess[edge[ids]]
                    t = length(src)
                    aligned = PchipInterpolator(length(target),target)(t)
                    correction = np.clip(aligned-src,[-4.1,-6.9],[4.1,6.9])
                    mapped[ids] = src+correction*[.51,.74]
                for k in range(0,n,4):
                    yield edge[k],mapped[k]
                continue
            if np.min(np.diff(path[:,0]))<=0:
                xx = np.interp(u,np.linspace(0.,1.,len(path)),path[:,0])
                yy = np.interp(u,np.linspace(0.,1.,len(path)),path[:,1])
            else:
                yy = PchipInterpolator(path[:,0],path[:,1])(xx)
            if j<2:
                yy += (1-2*side)*np.sin(np.pi*u)*2.8
            for k in range(0,n,3 if j<2 else 4):
                yield edge[k], [xx[k],yy[k]]


def register(data,key,rings,eyes,side):
    from comparison import rest_view
    from skin_regions import confidence, jaw_confidence
    source = key+'-turn' if side else IDENTITY[key]+'-master.landmarks'
    portrait = json.loads((SOURCE/(source+'.json')).read_text())
    landmarks = np.asarray(portrait['points'])[:,:2]*1254.
    points = data['head_v'].astype(float)*1000.
    frame,flat = rest_view(key,data['head_v'],eyes,not side)
    guess = flat*1254.
    # Only correct correspondences on a known seam. The nostril corners,
    # for instance, aren't the alar margins in a face detector. They should
    # retain their original projected lighting and the width of each nostril.
    bindings = dict(margins(guess,rings,landmarks))
    for anchor,j in [(2905,13),(2883,14)]:
        bindings[anchor] = landmarks[j]
    anchors = np.array(list(bindings))
    residual = np.array(list(bindings.values()))-guess[anchors]
    weight = np.full(len(anchors),.8)
    # The eye contours in the turn art were hand-placed on this portrait's
    # actual corners. Avoid compressing the upper lid towards the tear duct.
    if side:
        weight[:40] = 2.4
    fit = RBFInterpolator(points[anchors],residual,kernel='linear',smoothing=weight)
    distance = np.min(np.linalg.norm(points[:,None,:]-points[anchors],axis=2),axis=1)
    uv = flat+fit(points)/1254.*smooth(21.,4.,distance)[:,None]
    cover = confidence(key,data,uv,frame,eyes,side)
    cover *= jaw_confidence(uv,landmarks/1254.)
    uv[:,1] = 1.-uv[:,1]
    return uv,cover


def bind(data,key):
    rings = [np.asarray(l) for l in json.loads((SOURCE/'rings.json').read_text())]
    eyes = frame_axes(data)
    return *register(data,key,rings,eyes,False),eyes,rings

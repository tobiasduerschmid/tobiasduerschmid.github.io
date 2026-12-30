"""Refine the open lids in the two portrait cameras.

The original skin, globes and closed shape stay fixed. Correcting the
existing rest and blink in opposite directions keeps a full blink sealed.
"""
import json

import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.spatial.transform import Rotation

from lid_motion import arc_offset
from comparison import coordinates, image, rest_view
from portrait_uv import SOURCE, IDENTITY, BORDERS, smooth


def lenses(key, points, centres, controls):
    # Both reference openings are just above neutral. Allow for the upper
    # lid tracking the slightly higher fixation of the three-quarter view.
    opened = points+controls['restLids']+.213*controls['wide']
    for front in (True,False):
        lens,_ = rest_view(key,points,centres,front)
        tilt = -.066 if front else -.148
        pose = coordinates(opened+tilt*controls['lidFollow'])
        axis = Rotation.from_quat(lens['rotation']).as_matrix()
        rays = (pose-lens['center'])@axis.T+lens['shift']
        photo = IDENTITY[key]+'-master.landmarks.json' if front else key+'-turn.json'
        marks = np.array(json.loads((SOURCE/photo).read_text())['points'])[:,:2]
        yield image(rays,lens['lens'])*724.,marks*724.,axis,rays,lens['lens']


def sculpt_columns(skin,centre,border,direction):
    x,d,y = ((skin-centre)*[direction,-1.,1.]).T

    def height(curve):
        order = curve[np.argsort(x[curve])]
        return np.interp(x,x[order],y[order])

    lo = height(border[:31])
    hi = height(np.r_[border[0],border[:29:-1]])
    u = np.clip((x-x[border].min())/np.ptp(x[border]),0.,1.)
    # Independent inner and outer corners, a smooth bow in the upper
    # tarsal plate and a much flatter lower edge.
    high = smooth(.16,.84,(y-lo)/np.maximum(.35,hi-lo))
    inner = smooth(.58,.01,u)
    outer = smooth(.43,1.,u)
    bow = np.sin(np.pi*u)**1.26
    skew = bow*(u-.5)*2.
    lift = np.c_[inner,outer,bow*(1.-high),bow*high,skew*(1.-high),skew*high]
    slide = np.c_[inner,outer]*direction
    edge = np.maximum(lo-y,y-hi)
    weight = smooth(8.,.6,edge)*smooth(21.,14.,abs(x))*smooth(.4,7.7,d)*smooth(14.,7.8,abs(y))
    weight[border] = 1.
    return lift,slide,weight


def fit_opening(plates,paths,border,columns,offset):
    # Work in lens pixels. Both cameras fit the same correction in mm.
    # The first derivative moves the lid tangent to the corneal globe.
    heights,shifts,_ = columns
    x,y,z = coordinates(offset).T
    xaxis = np.c_[shifts,np.zeros_like(heights)]
    yaxis = np.c_[np.zeros_like(shifts),heights]
    depth = -(x[:,None]*xaxis+y[:,None]*yaxis)/np.maximum(z[:,None],8.)
    basis = np.stack([xaxis,yaxis,depth],axis=1)
    rows,targets = [],[]
    for plane,landmarks,rotation,rays,focal in plates:
        for index,path in enumerate(paths):
            ids = border[:31] if index==0 else np.r_[border[0],border[:29:-1]]
            p = plane[ids]
            t = landmarks[path]
            left,right = p[[0,-1],0]
            u = np.clip((p[:,0]-left)/(right-left),0.,1.)
            xc = t[0,0]+u*(t[-1,0]-t[0,0])
            yc = PchipInterpolator(*t.T)(xc)
            # The anatomical aperture is slightly wider than its
            # visible outline once the fine eyelashes are in place.
            yc += (.19 if index==0 else -.47)*np.sin(np.pi*u)
            tangent = rotation@basis[ids]
            dx,dy,dz = tangent.transpose(1,0,2)
            view = rays[ids]
            scale = .724*focal/-view[:,2:]
            dx = scale*(dx-dz*view[:,0:1]/view[:,2:])
            dy = -scale*(dy-dz*view[:,1:2]/view[:,2:])
            rows.extend([2.05*dx[[0,-1]],dy])
            targets.extend([2.05*(xc-p[:,0])[[0,-1]],yc-p[:,1]])
    # Restrain the angular terms most strongly. Otherwise a disagreement
    # at a partially hidden corner can kink the edge in the opposite view.
    penalty = np.diag([6.,6.,5.,5.,3.,3.,6.,6.])
    rows.append(penalty)
    targets.append(penalty@np.array([-.13,-.5,.08,.28,.085,-.175,0.,0.]))
    fit = np.linalg.lstsq(np.vstack(rows),np.concatenate(targets),rcond=None)[0]
    return np.clip(fit,-.84,.84)


def finish_rest(key,points,centres,rings,controls):
    plates = list(lenses(key,points,centres,controls))
    delta = np.zeros_like(points)
    skin = points[:24049].astype(float)*1000
    for side,(centre,border,paths) in enumerate(zip(centres,rings[:2],BORDERS)):
        columns = sculpt_columns(skin,centre,border,1. if side else -1.)
        fit = fit_opening(plates,paths,border,columns,skin-centre)
        lift,slide,weight = columns
        rise,across = lift@fit[2:],slide@fit[:2]
        x,d,y = ((skin-centre)*[1.,-1.,1.]).T
        depth = np.sqrt(np.maximum(0.,d*d+x*x+y*y-(x+across)**2-(y+rise)**2))-d
        change = np.c_[across,-np.clip(depth,-.47,.54),rise]
        delta[:len(skin)] += change*weight[:,None]*.001
    controls['restLids'] += delta
    controls['blink'] -= delta
    controls['lidArc'] = arc_offset(points + controls['restLids'], controls['blink'], centres*.001)

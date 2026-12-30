"""Smooth support for width and curvature of the lower face.

Sites describe the lateral border of the mandible and rise over each
cheek to the temple. Units are millimetres relative to the chin pad.
"""
import numpy as np

from portrait_uv import smooth


def support(key, model, pinna, borders):
    from mandibular import SITES, ADDITIONAL
    from scipy.spatial import cKDTree
    q=model-model[16958]
    a,h,d=abs(q[:,0]),q[:,1],q[:,2]
    left=np.sign(q[:,0])
    sites=np.array(SITES[key]+ADDITIONAL[key])
    # Support along the anterior arc and on the rear ramus are separate.
    ref=sites[[0,1,2,3,4,8]]
    lead=np.vstack([ref[0]*.76,.5*(ref[:-1]+ref[1:]),ref])
    rear=np.array([(60.,20.,-96.),(62.,34.,-94.),(64.,46.,-82.),(69.,55.,-79.),
                   (54.,21.,-58.),(62.,36.,-57.),(64.,49.,-61.)])
    def span(p,w):
        u=(np.column_stack((a,h,d))[:,None]-p[None,:])/np.array(w)
        return np.exp(-.5*np.sum(u*u,axis=-1))
    central=span(lead,(12.,10.4,15.2))
    side=span(rear,(13.,11.,17.))
    # Only the lateral ramus needs two independent frontal edges.
    field=np.hstack([central,side,side*left[:,None]])
    # Keep the nape, the neck seam and the facial contact margins fixed.
    separate=cKDTree(model[np.concatenate(borders)]).query(model)[0]
    gap=cKDTree(model[pinna>.31]).query(model)[0]
    weight=smooth(2.,15.,separate)*smooth(1.4,13.2,gap)
    weight*=smooth(-146.,-112.,d)*smooth(-32.,-11.,h)*smooth(143.,105.,h)
    lower=smooth(18.,5.,h)*smooth(-66.,-15.,d)
    weight*=smooth(11.,31.,a+lower*12.)*smooth(4.,-10.,d)
    weight*=smooth(17.,36.,a+lower*18.)
    weight*=1.-smooth(48.,74.,h)*smooth(56.,41.,a)
    # Always bilateral in the chin and malar volume, with a small
    # vertical and depth component along the slant below the cheek.
    direction=np.column_stack([left*smooth(.3,18.,a),-.48*lower,.29*smooth(-74.,-24.,d)])
    return field[:,None,:]*weight[:,None,None]*direction[:,:,None]

WEIGHTS={"sophia":[0.3065,-0.21457,0.60245,0.47829,0.21161,1.28261,0.29042,1.3784,-0.98008,0.26518,-1.78789,-0.61638,-0.32,2.11982,0.20817,-0.00643,-0.28026,-0.02556,-0.57406,0.18126,-1.04897,-0.20699,0.03105,-0.21744,0.00894,-0.20926],"mara":[-0.04469,-0.09665,0.70045,-0.7057,-1.18161,-1.54225,-0.08015,0.2268,-0.91784,1.92384,0.64994,1.13244,-0.24514,0.85993,1.01452,-0.58433,0.8335,-0.6863,-0.58179,0.35393,0.81711,0.51937,-0.31608,0.43497,-0.29212,-0.32437],"malik":[-0.16209,0.05748,0.43972,0.66653,-1.2449,-0.4892,-0.22782,1.25921,-0.18284,0.20439,-0.3313,-0.07116,-0.2701,-0.27562,-0.24194,-1.05281,-0.2641,0.78249,0.0426,0.1875,-0.37368,1.33933,0.07844,-0.12056,0.23256,-0.33373],"captain":[0.00792,0.01995,-0.23062,1.29856,0.00719,-0.47212,0.02417,-0.18214,1.22138,-0.10098,-1.94554,-1.26045,-0.16857,-0.2122,-0.16817,-0.08112,0.55897,-0.14553,0.10465,-0.22235,-0.80424,-0.47137,-0.00433,0.52011,-0.03458,0.02078]}


def refine(key, points, mesh):
    from tissues import clusters
    from portrait_uv import SOURCE
    import json
    ear=clusters(mesh) @ np.array(['_Ear' in tag for tag in mesh['bones']],float)
    frame=points[:24049,[0,2,1]]*[1000.,1000.,-1000.]
    bounds=json.loads((SOURCE/'rings.json').read_text())
    coeff=np.asarray(WEIGHTS[key])
    delta=support(key,frame,ear[:24049],bounds)@coeff
    points[:24049]+=delta[:,[0,2,1]]*[.001,-.001,.001]

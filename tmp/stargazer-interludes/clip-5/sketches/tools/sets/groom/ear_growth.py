"""Short curved hairs following the rear margin of the ear.

Sample the final scalp triangles. The fringe starts over the helix and
leans back into the longer curls. All construction lengths are in mm.
"""
import numpy as np
from clumps import ramp, unit


def root_band(scalp, neutral, triangles, rng):
    """Return scattered follicles and their local normal on the skull."""
    a,b,c = np.moveaxis(1000.*(neutral[triangles]-scalp.origin),1,0)
    area = np.cross(b-a,c-a)
    n = unit(area)
    x,y,z = ((a+b+c)/3.).T
    side = (abs(x)>49.)&(abs(x)<79.5)&(np.sign(x)*n[:,0]>.49)
    sophia = scalp.key=='sophia'
    near = (y>(-6.7 if sophia else 0.))&(y<41.)&(z>-37.)&(z<24.)
    active = side&near
    ids = triangles[active]
    areas = np.linalg.norm(area[active],axis=1)*.5
    owners = rng.choice(len(ids),int(areas.sum()*1.64),p=areas/areas.sum())
    start = 1000.*(neutral[ids[owners]]-scalp.origin)
    u,v = rng.random((2,len(owners)))
    w = np.sqrt(u)
    p = (1.-w)[:,None]*start[:,0]+w[:,None]*(
        (1.-v)[:,None]*start[:,1]+v[:,None]*start[:,2])
    x,y,z = p.T
    # Keep the receiver on Mara's headset clear of loose ends.
    radio = (x<0.)&(scalp.key=='mara')
    gap = np.where(radio,8.2,1.8)
    crown = np.where(radio,11.2,5.3)
    lower = crown-.112*np.maximum(0.,y-gap)**2
    margin = np.where(radio,2.4,1.75)*np.sin(.53*y+.18*z)
    density = ramp((z-lower+margin+2.1)/8.8)*ramp((y-gap)/5.8)
    density *= ramp((21.-z)/12.)*ramp((z+34.)/13.)*ramp((34.-y)/11.)
    density *= .71+.21*np.sin(.39*z+.73*y)
    if sophia:
        # Tiny hairs on the shelf above the upper ear turn down behind
        # it. Use the skull surface itself and keep clear of the helix.
        top = 8.83-.39*(y+3.)+1.08*np.sin(.51*y+.18*z)
        fall = ramp((z-top+2.)/4.3)*ramp((18.-z)/7.)
        fall *= ramp((y+6.3)/5.7)*ramp((17.-y)/9.)
        density = np.maximum(density,.92*fall)
    keep = rng.random(len(x))<density
    return p[keep],n[active][owners[keep]]


def ear_curls(scalp, neutral, triangles):
    rng = np.random.default_rng(59256)
    start,n = root_band(scalp,neutral,triangles,rng)
    x,y,z = start.T
    count = len(start)
    curly = scalp.key=='mara'
    # The first tangent flows back over the ear. Lower on the nape the
    # shafts follow gravity. Noise shared by neighbours gives small clumps.
    grain = np.sin(.42*z+.32*y)+.73*np.sin(.59*z-.18*y)
    slope = -.84+1.19*ramp((z+21.)/33.)+.32*grain
    slope += rng.normal(0.,.22,count)
    if not curly:
        band = ramp((15.-y)/10.)*ramp((19.-z)/8.)
        slope -= band*(.68+.34*np.cos(.43*y-.37*z))
    aim = np.column_stack((np.zeros(count),np.ones(count),slope))
    tangent = unit(aim-(aim*n).sum(axis=1,keepdims=True)*n)
    side = np.cross(n,tangent)
    if not curly:
        side *= np.sign(x)[:,None]
    t = np.linspace(0.,1.,24)
    u = t[None]
    length = rng.uniform(6.4,19.2,(count,1))*(1.+.084*grain[:,None])
    phase = .39*z+.31*y+rng.normal(0.,.61,count)
    bend = phase[:,None]+u*rng.uniform(4.8,8.6,(count,1))
    curl = (1.85 if curly else 1.28)*np.sin(bend)
    curl += rng.normal(0.,.9,(count,1))
    lift = (1.47+.65*np.cos(bend))*rng.uniform(.63,1.42,(count,1))
    # A soft return at each tip leaves clear skin between locks.
    height = (lift+.41)*np.sin(u*2.38)-.138
    line = start[:,None]+(length*u)[...,None]*tangent[:,None]
    line += (curl*ramp(u/.61)-1.79*u*u)[...,None]*side[:,None]
    line += height[...,None]*n[:,None]
    radius = 3.35e-5*(.67+.33*ramp(t/.14))*(1.-.93*t**1.34)
    return dict(points=scalp.origin+.001*line,radius=radius,
                width=rng.uniform(.52,1.18,count),exposure=rng.uniform(.51,1.19,count))

"""Short facial hair anchored on the exposed surface, clear of the lips and throat."""
import numpy as np
from growth import Locks, hair


def exposed(part, head, skin):
    """Keep only roots visible from below the cheek and from the jaw."""
    p = part.points[:,0]
    x = np.abs(p[:,0])
    y,z = p[:,1],p[:,2]
    chin = -.029 if head.key=='captain' else -.026
    centre = np.array([0.,chin,head.at('head')[2]+.002])
    out = hair.unit(p-centre)
    valid = np.ones(len(p),dtype=bool)
    # Shorter lengths on cheeks than at the chin. Transition around the mouth.
    if head.key=='captain':
        if part.name=='Sideburns':
            valid &= (x<.083)&(y<-.024)
        else:
            valid &= (z>1.548) | (y<-.112)
            valid &= (z<1.589) | (x>.039)
            valid &= y<np.interp(x,[0.,.032,.071],[-.102,-.091,-.023])
            if part.name=='Chin':
                valid &= (z<1.578) | ((x<.009)&(y<-.118))
            if part.name=='Jaw':
                valid &= z<np.interp(x,[.0,.037,.055,.080],[1.571,1.582,1.606,1.639])
        part.points = p[:,None]+(part.points-p[:,None])*.88
    if head.key=='malik':
        valid &= (z>1.635)&(y<-.018)&(x<.078)
        valid &= y<np.interp(x,[0.,.026,.053,.077],[-.101,-.093,-.064,-.024])
        valid &= (x>.033)|(z<1.673)|((z>1.701)&(z<1.712))
    # Exclude inward-facing oral tissue as well as the far wall of the neck.
    tree = skin.mesh
    for i in np.where(valid)[0]:
        hit,_,_,d = tree.ray_cast(p[i]+out[i]*.082,-out[i])
        valid[i] = hit is not None and abs(d-.082)<.00027
    part.points = part.points[valid]
    if part.silver is not None:
        part.silver = part.silver[valid]
    return part


def moustache(skin,rng):
    """The lip rolls beneath two separate dark wings with a few white hairs mixed in."""
    n,m = 2190,8
    x = rng.uniform(-37.,37.,n)
    ax = np.abs(x)
    top = np.interp(ax,[.0,6.,18.,30.,37.],[1625.,1625.3,1623.,1619.,1612.])
    bottom = np.interp(ax,[.0,10.,22.,30.,37.],[1619.,1617.,1615.6,1610.,1605.])
    z = rng.uniform(bottom,top)+rng.normal(0.,.61,n)
    descent = np.interp(ax,[0.,15.,27.,37.],[4.8,4.4,6.9,9.1])*rng.uniform(.65,1.24,n)
    reach = np.sign(x)*np.interp(ax,[0.,10.,23.,37.],[1.3,5.4,6.9,3.0])
    reach += rng.normal(0,1.22,n)
    t = np.linspace(0.,1.,m)[None,:]
    u = x[:,None]+reach[:,None]*(1.27*t-.27*t*t)
    h = z[:,None]-descent[:,None]*(.78*t+.22*t*t)
    noise = hair.noise(rng,n,m,.32)*t[:,:,None]
    u += noise[:,:,0]
    h += noise[:,:,2]
    y = skin.depth(u,h)
    # Allow long ends to stand off the skin at the outer corners.
    y -= (.24+np.sin(2.05*t)*rng.uniform(1.0,3.7,(n,1))+noise[:,:,1])
    p = np.stack((u,y,h),axis=-1)*.001
    silver = np.repeat((rng.random((n,1))<.16).astype(float),m,axis=1)
    return Locks('Moustache',p,hair.TAPER(m,4.97e-5,.16),silver)


def chin_tuft(skin,rng):
    """A small dark triangle beneath the lip, distinct from the silver main beard."""
    n,m = 480,6
    ax = rng.uniform(-10.,10.,n)
    z = 1593.-rng.uniform(1.9,7.3,n)-.15*np.abs(ax)
    t = np.linspace(0.,1.,m)[None]
    x = ax[:,None]*(1-.48*t) + rng.normal(0,1.5,(n,1))*t
    h = z[:,None]-t*rng.uniform(3.1,6.2,(n,1))
    y = skin.depth(x,h)-.11-np.sin(t*2.11)*rng.uniform(.56,2.62,(n,1))
    p = np.stack((x,y,h),axis=-1)*.001
    silver = np.repeat((rng.random((n,1))<.24).astype(float),m,axis=1)
    return Locks('Under lip',p,hair.TAPER(m,4.78e-5,.28),silver)



def jawline(skin,rng):
    """A denser salt-and-pepper wedge beneath the chin, tapering into each cheek."""
    n,m = 3470,7
    x = rng.uniform(-39.,39.,n)
    z = 1553.+.0099*x*x+rng.uniform(0.,21.,n)
    length = rng.uniform(3.3,8.1,n)
    root = [skin.front(a,b) for a,b in zip(x,z)]
    p = np.array([s for s,_ in root])
    normal = np.array([v for _,v in root])
    direction = hair.unit(np.column_stack((-.006*x,-.27*np.ones(n),-np.ones(n)))
                          +.46*normal+rng.normal(0.,.22,(n,3)))
    t = np.linspace(0.,1.,m)[None,:]
    rise = .22*normal[:,None,:]*np.sin(2.72*t)[:,:,None]
    pts = p[:,None]+(direction[:,None,:]*t[:,:,None]+rise)*length[:,None,None]
    pts += hair.noise(rng,n,m,.35)*t[:,:,None]
    silver = np.repeat((rng.random((n,1))<.48).astype(float),m,axis=1)
    return Locks('Beard',pts*.001,hair.TAPER(m,4.42e-5,.22),silver)

"""The captain's swept waves and the pilot's tight temple fade."""
import numpy as np
from scipy.interpolate import CubicSpline
from growth import Locks, hair


def crest(scalp,rng):
    """Broad locks break away from a part over his left eye. Small silver groups
    pick out the roll over the temples and disappear into the darker nape."""
    face = np.array([[17,-114,76,0],[26,-118,88,12],[41,-110,93,24],
                     [57,-94,90,27],[73,-83,74,21],[85,-72,55,22],
                     [91,-52,40,23],[93,-32,39,17],[91,-12,42,18],
                     [86,9,35,20],[83,31,13,17],[77,48,-4,13],
                     [66,59,-22,9],[58,66,-46,5]],dtype=float)
    back = np.array([[11,-38,115,0],[15,-26,128,15],[25,-12,134,21],
                     [39,1,124,23],[54,20,114,22],[68,30,93,24],
                     [75,39,76,22],[78,44,61,23],[76,52,36,24],
                     [73,57,29,17],[66,61,14,14],[58,71,-7,12],
                     [46,77,-32,10],[43,75,-54,6]],dtype=float)
    levels, paths, pigment = [],[],[]
    m = 38
    t = np.linspace(0.,1.,m)
    for side in (-1,1):
        for i in range(89):
            k = (i+rng.uniform(-2.,2.))/89
            frame = face*(1.-k)+back*k
            if side<0:
                frame[:,0] = -frame[:,0]+np.interp(np.arange(len(face)),[0,3,6,12],[32.,6.,0.,0.])
                frame[:5,2] += np.array([0.,6.,10.,8.,-1.])
            frame[:,0] += rng.normal(0,1.7)
            profile = CubicSpline(np.linspace(0.,1.,len(face)),frame)(t)
            # A lift, a trough over the ear, then loose ends flicking behind it.
            phase = rng.normal(0,.45)+3.8*k
            wave = np.sin(np.pi*7.*t+phase)*rng.uniform(1.3,5.4)
            profile[:,2] += wave
            rise = profile[:,3]+wave*.8+rng.normal(0,1.64)
            rise *= rng.uniform(.76,1.05)
            direction = profile[:,:3]+hair.noise(rng,1,m,2.,3)[0]
            count = int(rng.integers(27,65))
            p = direction[None]+rng.normal(0,2.48,(count,1,3))+hair.noise(rng,count,m,.73,2)
            h = np.maximum(rise[None]+rng.normal(0,1.31,(count,1)),0.)
            h *= hair.smooth(t/.054)
            # Silver is concentrated in selected locks rather than a uniform veil.
            share = rng.choice([.052,.185,.42,.80],p=[.37,.34,.21,.08])
            own = hair.smooth((share-rng.random((count,1)))/.16+.5)
            grey = own*(.33+.67*hair.smooth(t/.26))*(1.-.58*hair.smooth((t-.63)/.37))
            paths.append(p)
            levels.append(h)
            pigment.append(grey)
    raw = scalp.E+np.concatenate(paths)*.001
    points = scalp.lay(raw,np.concatenate(levels)*.001)
    points = hair.trim(points,rng.uniform(.63,1.,len(points)))
    return Locks('Crest',points,hair.TAPER(m,4.9e-5,.22),np.concatenate(pigment))


def fade(scalp,rng):
    """Razor-close temple curls keep the cropped edge soft around the ear."""
    near = lambda q: ((np.abs(q[:,0])>.045)&(q[:,2]>.001)&(q[:,2]<.084)
                      & (q[:,1]<.04)&(q[:,1]>-.088)&(q[:,2]>hair.FADE(q)-.005))
    n,m = 18500,6
    p = scalp.roots(n,near)
    q = p-scalp.E
    thickness = hair.smooth((q[:,2]-hair.FADE(q)+.004)/.022)
    length = .00036+.0041*thickness*rng.uniform(.61,1.34,n)
    d = hair.unit(scalp.out(p)+rng.normal(0,.48,p.shape))
    t = np.linspace(0,1,m)
    pts = p[:,None,:]+d[:,None,:]*(t[None]*length[:,None])[:,:,None]
    pts += hair.noise(rng,n,m,.00034)*t[None,:,None]
    return Locks('Temple fade',pts,hair.TAPER(m,4.1e-5,.36))



def front_fringe(scalp, rng, border):
    """Short growth between the first visible hair and the dense undercoat."""
    pilot = scalp.b.key=='malik'
    n,m = (13760,8) if pilot else (7210,18)
    def where(q):
        edge,shift = border(scalp.b.key,q)
        margin = q[:,2]-edge-shift*(.62 if pilot else 1.)
        return (q[:,1]<-.026)&(margin<.028)&(margin>-.006)&(
            rng.random(len(q))<hair.smooth((margin+.006)/.018))
    p = scalp.roots(n,where)
    q = p-scalp.E
    low,shift = border(scalp.b.key,q)
    margin = q[:,2]-low-shift*(.62 if pilot else 1.)
    length = rng.uniform(.51,1.18,n)*(.36+.64*hair.smooth((margin+.008)/.021))
    t = np.linspace(0.,1.,m)
    if pilot:
        ln = length*.0068
        direction = hair.unit(scalp.out(p)+rng.normal(0,.54,p.shape))
        pts = p[:,None]+direction[:,None]*(ln[:,None]*t[None])[...,None]
        pts += hair.noise(rng,n,m,.00037)*t[None,:,None]
        pts = hair.coil(pts,ln*.134,ln/.0047,rng.uniform(0,6.28,n))
        return Locks('Hairline',pts,hair.TAPER(m,4.32e-5,.39))
    def way(q, u):
        side = np.sign(q[:,0]-.014)
        fan = .11+hair.smooth((np.abs(q[:,0])+.021)/.079)
        return np.stack((side*fan,np.ones(len(q)),.91-.84*u-.4*fan),axis=1)
    lift = rng.uniform(.005,.017,n)
    pts = hair.comb(scalp,p,way,length*.072,
                    lambda d,q: .0011+lift*hair.smooth(d/.055),m)
    pts += hair.noise(rng,n,m,.00067)*t[None,:,None]
    silver = (rng.random((n,1))<.14)*hair.smooth(t[None]/.43)
    return Locks('Hairline',pts,hair.TAPER(m,4.37e-5,.11),silver)


def temple_transition(scalp,rng):
    """Short hairs behind the real pinna, where a smoothed scalp misses the fold."""
    n,m = 2690,14
    def where(q):
        return ((np.abs(q[:,0])>.051)&(q[:,1]>.011)&(q[:,1]<.050)&
                (q[:,2]>-.039)&(q[:,2]<.025))
    p = scalp.roots(n,where)
    fan = rng.normal(0,.31,n) if scalp.b.key=='sophia' else np.zeros(n)
    def sweep(q,u):
        up = (-.75 if scalp.b.key=='captain' else .64) + fan
        return np.stack((-.07*np.sign(q[:,0]),np.ones(len(q)),up+q[:,2]*4.),axis=1)
    length = rng.uniform(.016,.052,n)
    t = np.linspace(0.,1.,m)
    pts = hair.comb(scalp,p,sweep,length,lambda d,q:.00071+.17*d,m)
    pts += hair.noise(rng,n,m,.00051)*t[None,:,None]
    if scalp.b.key=='sophia':
        pts += hair.noise(rng,n,m,.00118,2)*np.sin(t*np.pi)[None,:,None]
    silver = None
    if scalp.b.key=='captain':
        silver = np.repeat((rng.random((n,1))<.28).astype(float),m,axis=1)
    return Locks('Behind ears',pts,hair.TAPER(m,4.19e-5,.21),silver)

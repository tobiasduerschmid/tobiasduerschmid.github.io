"""The short growth at the boundary of a part, in head-space millimetres.

The same roots live in both densities. Build a few small clusters within
each sweep and let the shortest hairs turn back at the forehead. The bends
stay on the fitted scalp as the head turns. There is no portrait projection.
"""
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
from clumps import ramp, relax_bends


class Forehead:
    def __init__(self, scalp):
        self.origin = scalp.origin
        self.rng = np.random.default_rng(824661)
        self.key = scalp.key
        self.t = np.linspace(0.,1.,24)
        self.curves = []
        # Reconstruct a small patch of the real forehead in the head's local
        # coordinates. Interpolate neighbouring triangle planes rather than
        # picking a single nearest follicle for a whole fringe of short stems.
        v = (scalp.centres-self.origin)*1000.
        front = (v[:,2]>21.) & (v[:,1]<-37.) & (scalp.axes[:,1]<-.16)
        self.dome = v[front]
        self.axes = scalp.axes[front]
        self.lookup = cKDTree(self.dome[:,[0,2]])

    def on_skin(self, xz):
        distance,ids = self.lookup.query(xz,k=5)
        points = self.dome[ids]
        n = self.axes[ids]
        dx,dz = np.moveaxis(xz[...,None,:]-points[...,[0,2]],-1,0)
        local = points[...,1]-(dx*n[...,0]+dz*n[...,2])/n[...,1]
        weight = 1./(.27+distance**2)**1.5
        return np.sum(weight*local,axis=-1)/weight.sum(axis=-1)

    def edge(self, roots, finish, families, thickness, *, turn=1., width=1., lift=1.85, light=.79, silver=0.):
        """Each root line ends in its own little curl or loose tip."""
        rng = self.rng
        lo,hi = np.array(roots[0],float),np.array(roots[1],float)
        end = np.array(finish,float)
        sites = (np.arange(families)+rng.random(families))/families
        row = lo+(hi-lo)*sites[:,None]+rng.normal(0.,.88,(families,2))
        for site,(x,z) in zip(sites,row):
            count = int(thickness*rng.uniform(.73,1.28))
            p = np.array([x,z])+rng.normal(0.,1.27,(count,2))
            # Start under the skin so even a grazing view sees no free roots.
            start = np.column_stack((p[:,0],self.on_skin(p)+.26,p[:,1]))
            flow = end[0]+(end[1]-end[0])*site
            flow = flow+rng.normal(0.,.78,(1,2))
            if np.linalg.norm(flow)<3.7:
                flow += np.array([rng.choice((-2.4,2.4)),4.1])
            # Neighbouring hairs grow together for the first bend, with
            # smaller curls separating under and over its far shoulder.
            u = self.t[None,:]*rng.uniform(.65,1.1,(count,1))
            gather = .29*ramp(u/.44)*ramp((1.12-u)/.5)
            target = p[:,None]+gather[...,None]*(p.mean(0)-p)[:,None]
            target += u[...,None]*flow
            target += (u**1.63)[...,None]*rng.normal(0.,.84,(count,1,2))
            tangent = flow[0]/max(1.,np.linalg.norm(flow))
            side = np.array([-tangent[1],tangent[0]])
            phase = u*rng.uniform(3.6,7.2)+rng.uniform(-3.14,3.14)
            short = turn*np.sin(phase)+rng.normal(0.,.51,(count,1))
            target += short[...,None]*side*ramp(u/.42)[...,None]
            fall = lift*rng.uniform(.62,1.16,(count,1))
            high = fall*np.sin(2.23*u)+.46*np.cos(phase)*ramp(u/.24)
            y = self.on_skin(target)-np.maximum(.39,high)
            line = np.stack((target[...,0],y,target[...,1]),axis=2)
            line += (start-line[:,0])[:,None]*(1.-ramp(u/.23))[...,None]
            thick = width*rng.uniform(.48,1.19,count)
            grey = (rng.random(count)<silver)[:,None]*ramp(self.t/.63)
            exposure = light*rng.uniform(.76,1.29,count)
            self.curves.append((line,thick,grey,exposure))

    def finish(self):
        p,width,grey,exposure = [np.concatenate(v) for v in zip(*self.curves)]
        relax_bends(p)
        p[:,1:-1] = gaussian_filter1d(p,1.31,axis=1,mode='nearest')[:,1:-1]
        order = self.rng.permutation(len(p))
        # Make the sampled radius go to a translucent tip. These stems are
        # finer than the broad hairline and leave the long growth unchanged.
        radius = 3.62e-5*(.55+.45*ramp(self.t/.15))*(1.-.88*self.t**1.46)
        out = dict(points=self.origin+.001*p[order],radius=radius,width=width[order],
                   exposure=np.clip(exposure[order],.12,1.91),
                   silver=grey[order] if self.key=='captain' else None)
        return out


def round_tips(points):
    """Soften the seated shaft after the local scalp projection.

    Each follicle and free tip keep their exact location at both densities.
    """
    smoothed = gaussian_filter1d(points,1.17,axis=1,mode='nearest')
    points[:,1:-1] = smoothed[:,1:-1]


def forelock(scalp):
    line = Forehead(scalp)
    if line.key=='captain':
        # The silver return sweeps back toward the larger rolls. A narrow,
        # dark band of younger hairs stands below a pale outward curl.
        line.edge(((-40,77.6),(18,79.8)),((-16,4),(-5,14)),102,9,turn=1.17,width=.98,light=.79,silver=.09)
        line.edge(((16,81.6),(43,74.8)),((10,11),(15,4)),73,10,turn=1.55,width=.98,light=.87,silver=.13)
        line.edge(((2,80.2),(41,75.1)),((-11,-3),(13,-7)),69,8,turn=1.82,width=.92,light=.91,silver=.14)
        line.edge(((-30,79),(19,80.6)),((-13,-3),(-7,0)),51,6,turn=1.79,width=.82,light=.74,silver=.065)
        for s in (-1,1):
            line.edge(((s*30,77.6),(s*54,70)),((s*15,8),(s*8,-7)),51,9,
                      turn=1.83,width=1.04,lift=3.34,light=1.02,silver=.29)
    elif line.key=='malik':
        # Cut close along the brow. The small coils increase in radius as
        # they reach the longer curls at the top of the head.
        for s in (-1,1):
            line.edge(((s*2,77.8),(s*43,75.7)),((s*3.8,6.8),(s*5,6.2)),62,8,turn=.93,width=1.12,lift=1.27,light=.68)
            line.edge(((0,79.9),(s*38,76.7)),((s*6,-1.24),(s*6,-1.68)),43,9,turn=1.08,width=1.09,lift=1.68,light=.58)
            line.edge(((s*41,76.2),(s*56,64)),((s*6.8,7),(s*5,3)),83,10,
                      turn=1.24,width=1.21,lift=1.91,light=.91)
    elif line.key=='mara':
        # Lift the edge back into the bun. Softer separated tips turn
        # under the short part while the narrow middle remains visible.
        line.edge(((-47,59.5),(-32,69)),((-10,7),(-13,11)),42,9,turn=1.37,width=.96,lift=2.46,light=.89)
        line.edge(((-39,67),(3,80.4)),((-14,11),(-12,13)),76,12,turn=2.18,width=1.16,lift=3.55,light=1.04)
        line.edge(((5,81.9),(38,73.7)),((10,14),(14,8)),51,10,turn=1.93,width=1.08,lift=3.26,light=1.08)
        line.edge(((-31,72.4),(7,81.9)),((-12,-5),(-12,-1)),51,5,turn=2.76,width=.82,lift=2.61,light=1.11)
        line.edge(((7,82.4),(31,75.8)),((8,-1),(13,-8)),39,4,turn=1.84,width=.82,lift=2.42,light=.78)
        line.edge(((-26,76.3),(25,79)),((-5,13),(7,13)),63,8,turn=1.45,width=1.11,lift=3.03,light=.89)
    else:
        # Soft ends in the diagonal part above Sophia's long frontal fringe.
        line.edge(((-25,70),(-1,76.3)),((-11,-4),(-9,-7)),41,6,turn=1.54,width=.71,lift=2.88,light=1.04)
        line.edge(((3,76.5),(27,69)),((6,-7),(9,-6)),29,5,turn=1.13,width=.66,lift=2.97,light=1.01)
        line.edge(((-22,69),(-1,76)),((-8,-8),(-4,-6)),47,10,turn=1.04,width=.92,light=.76)
        line.edge(((6,76),(28,68)),((3,-5),(8,-8)),34,8,turn=.98,width=.83,light=.82)
    return line.finish()

"""Sophia’s folded chignon and the loose ends caught by the observatory lights.

All paths are in skull space, millimetres from the top of the pinna. The
fold is pulled to the actor's right. It stays visible when seen head-on.
"""
import numpy as np
from scipy.interpolate import CubicSpline
from growth import Locks, hair


def strand_family(rng, axis, count, radius, curl=.5, straggle=.27):
    """Keep a lock in one continuous frame through tight hairpin turns."""
    m = len(axis)
    t = np.linspace(0.,1.,m)
    tangent = hair.unit(np.gradient(axis,axis=0))
    # Parallel transport avoids the abrupt half-turn of a world-axis frame.
    n = np.eye(3)[np.argmin(abs(tangent[0]))]
    frame = []
    for vector in tangent:
        n = hair.unit(n-vector*np.dot(n,vector))
        frame.append(n)
    x = np.array(frame)
    y = np.cross(tangent,x)
    angle = rng.uniform(0.,np.pi*2.,(count,1)) + curl*(np.pi*2.*t)
    displace = radius*np.sqrt(rng.random((count,1)))
    spread = (1.-.51*hair.smooth((t-.61)/.39))[None,:,None]
    pts = axis[None]+(displace*np.cos(angle))[:,:,None]*x[None]*spread
    pts += (displace*np.sin(angle))[:,:,None]*y[None]*spread
    return pts + hair.noise(rng,count,m,straggle,3)


def loop_shape(scalp, rng):
    """A soft low roll partially embracing the back of the skull."""
    locks = []
    m = 49
    t = np.linspace(0,1,m)
    for j in range(86):
        theta = rng.uniform(0.,2*np.pi)
        w = theta + np.pi*rng.uniform(1.34,2.58)*t*(1 if j%4 else -1)
        bound = hair.smooth(np.minimum(t,1.-t)/.235)
        k = rng.uniform(.64,1.12) * (1.+.078*np.sin(4*w+theta))
        ring = .24+.76*bound*k
        # Broad on the right under the swept hair, narrower behind the left ear.
        x = -26. - 59.*ring*np.cos(w) - 7.*ring*np.cos(2*w-.2)
        z = 56. + 53.*ring*np.sin(w) + 8.*ring*np.sin(3*w+theta)
        y = 72. + 25.*ring*np.sin(1.5*w+theta) + 21.*bound + .39*x
        axis = np.stack((x,y,z),axis=1)
        axis += hair.noise(rng,1,m,3.6,4)[0]
        # The low loop is body hair, not wisps. Keep it off the collar.
        axis[:,2] = np.maximum(axis[:,2],-49.)
        locks.append(strand_family(rng,axis,int(rng.integers(36,88)),
                                   rng.uniform(2.1,5.1),rng.uniform(.24,.81)))
    for side in (-1.,1.):
        # Strokes fanning into the roll from above and immediately behind the ear.
        for j in range(35):
            h = rng.uniform(0,1)
            far = .989 if side<0 else .96
            y = rng.uniform(-6.,7.)
            guide = [
                (68*side,-35.,22.+31*h),(78*side,-15.,24.+35*h),
                (far*90*side,10.,27.+44*h),(far*96*side,36.+y,25.+54*h),
                (far*99*side,57.+y,13.+61*h),(far*91*side,77.+y,7.+53*h),
                (far*68*side,94.+y,-7.+43*h), (28*side,111.,-7.+35*h),
                (-19.,112.,18.+12*h)]
            axis = CubicSpline(np.linspace(0.,1.,len(guide)),guide)(t)
            axis += hair.noise(rng,1,m,4.6,4)[0]
            axis[:,2] += 5.2*np.sin(10.*t+6.2*h)*np.sin(t*np.pi)
            locks.append(strand_family(rng,axis,int(rng.integers(24,58)),
                                       rng.uniform(1.8,3.9),.21,.23))
    p = np.concatenate(locks)*.001+scalp.E
    p += np.maximum(.0021-scalp.dist(p),0.)[:,:,None]*scalp.out(p)
    return Locks('Twist',p,hair.TAPER(m,4.45e-5,.36))


def flyaways(scalp,rng):
    """Fine right-temple arcs, nape wisps, and escaped curls around the left cheek."""
    m = 41
    t = np.linspace(0.,1.,m)
    rows = []
    for i in range(211):
        side = -1. if i<129 else 1.
        bias = .82 if side<0 else .78
        start = rng.uniform(-1.95,1.17)
        span = rng.uniform(.61,2.31)
        turn = start+span*t
        # A few individual strands escape the loose knot by a centimetre or two.
        reach = rng.uniform(8.,25.)*np.maximum(0.,np.sin(np.pi*t))**1.28
        radius = (48.+reach)*np.cos(turn)+61.
        x = side*bias*(radius+4.*np.sin(np.pi*3*t+start))
        z = 37.+(68.+.68*reach)*np.sin(turn)
        y = 22. + 25.*np.sin(np.pi*t) + rng.uniform(-8.,23.)
        path = np.stack((x,y,z),axis=1)
        path += hair.noise(rng,1,m,4.1,3)[0]
        # Tie both ends into the fold. Escaped loops do not float free of it.
        slack = hair.smooth(np.minimum(t,1.-t)/.265)[:,None]
        anchor = np.array([side*63.,32.,41.])
        path = anchor+(path-anchor)*(.33+.67*slack)
        rows.append(strand_family(rng,path,1+(i%7==0),.33,.18,.20))
    for side in (-1.,1.):
        for j in range(38):
            temple = j<6
            reach = rng.uniform(.6,1.2)
            if temple:
                guide = [(53,-70,46),(65,-48,31),(72,-39,13),(72,-32,-14),
                         (77,-26,-46),(74,-19,-72),(67,-17,-84),(64,-11,-103)]
            else:
                guide = [(79,24,34),(86,31,10),(80,38,-13),(72,39,-41),
                         (77,37,-61),(68,39,-78),(55,30,-104)]
            axis = CubicSpline(np.linspace(0.,1.,len(guide)),guide)(t)
            axis[:,0] *= side
            axis[:,2] *= reach
            axis += hair.noise(rng,1,m,3.9,4)[0]
            axis[:,0] += side*rng.uniform(2.,6.)*np.sin(t*12.+rng.uniform(-2.,2.))
            axis += np.array([rng.normal(0,5.),rng.normal(0,6.),rng.normal(0,8.)])
            axis[:6,0] -= side*5.*(1.-hair.smooth(t[:6]/.15))
            n = 1+(j%6==0)+(2 if not temple and j%3==0 else 0)
            rows.append(strand_family(rng,axis,n,.46,.14,.24))
    p = np.concatenate(rows)*.001+scalp.E
    return Locks('Halo',p,hair.TAPER(m,3.7e-5,.095))


def silk(scalp,rng):
    """Thin S-shaped strokes over the larger folds illuminate one another at grazing angles."""
    rows = []
    m = 39
    t = np.linspace(0.,1.,m)
    for side in (-1.,1.):
        for j in range(79):
            u = (j+rng.random())/79.
            front = [[3.,-91.,69.],[12.,-100.,65.],[30.,-96.,56.],[48.,-89.,35.],
                     [61.,-71.,24.],[73.,-44.,14.],[77.,-24.,12.],[81.,-8.,22.],
                     [90.,17.,17.],[92.,44.,23.],[76.,70.,15.],[33.,91.,14.]]
            crown = [[2.,-45.,112.],[17.,-49.,121.],[41.,-45.,120.],[56.,-36.,116.],
                     [75.,-29.,103.],[82.,-15.,86.],[92.,4.,69.],[97.,26.,62.],
                     [94.,43.,45.],[90.,61.,31.],[73.,85.,19.],[32.,103.,11.]]
            guide = (1.-u)*np.asarray(front)+u*np.asarray(crown)
            guide[:,0] *= side
            guide[:5,0] += np.linspace(4.4,0.,5)
            axis = CubicSpline(np.linspace(0.,1.,len(guide)),guide)(t)
            axis += hair.noise(rng,1,m,2.24,3)[0]
            count = int(rng.integers(5,18))
            family = strand_family(rng,axis,count,rng.uniform(.68,1.86),rng.uniform(-.27,.27),.24)
            lift = np.interp(t,[0,.14,.31,.52,.79,1],[0.,7.+18*u,9.+21*u,8.+20*u,14.,5.])
            lift *= rng.uniform(.89,1.13)
            hollow = rng.uniform(-1.9,3.7)*np.sin(5*np.pi*t)
            target = (lift + hollow)[None] + rng.normal(0,.62,(count,1))
            rows.append((family,target))
    raw = np.concatenate([p for p,h in rows])*.001+scalp.E
    level = np.concatenate([h for p,h in rows])*.001
    p = scalp.lay(raw,level)
    return Locks('Silk',p,hair.TAPER(m,4.16e-5,.21))

"""Folded chignons and the loose ends caught by the observatory lights.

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


def high_knot(scalp,rng):
    """Overlapping loops at the front of Mara's knot, just above the tied hair."""
    # Centres, two radii and tilt describe the separate loops. Each turns back
    # into the middle of the knot so the profile holds in three-quarter views.
    folds = [
        (-54,29,132,30,21,-1.11),(-60,39,121,19,21,-.42),
        (-41,25,154,30,26,-.60),(-12,27,178,29,26,.32),
        (6,39,185,29,23,.85),(21,42,159,32,20,-.88),
        (41,43,145,31,25,-.82),(58,44,112,29,25,.39),
        (-3,3,153,33,16,-.31),(-31,9,141,31,24,.55),
        (39,40,162,24,22,-.61),(61,51,150,29,20,-.78),
        # Shorter return loops emerge over the other side of the knot.
        (46,34,185,26,24,.34),(62,47,177,18,22,-.52),
        (86,42,164,21,16,.95),(96,42,149,18,20,-1.09)]
    strands,exposure = [],[]
    m = 43
    t = np.linspace(0.,1.,m)
    for x,y,z,a,b,tilt in folds:
        for j in range(7):
            phi = -1.13 + rng.normal(0.,.31) + t*rng.uniform(4.9,6.6)
            # Tension at the tie flattens one side of each loop. Loose
            # ends pinch on the turn, with a few fibres escaping the roll.
            w = a*np.cos(phi)*(1.+.22*np.sin(2.*phi+tilt))
            h = b*np.sin(phi)*(1.-.31*np.cos(phi+tilt))
            k = rng.uniform(.68,1.13)
            path = np.column_stack((
                x+k*(w*np.cos(tilt)-h*np.sin(tilt)),
                y-21.*np.sin(t*np.pi)+7.*np.sin(2*phi+tilt),
                z+k*(h*np.cos(tilt)+w*np.sin(tilt))))
            path += hair.noise(rng,1,m,3.6,5)[0]
            anchor = np.array([-13.,57.,133.])
            bound = hair.smooth(np.minimum(t,1.-t)/.23)
            path = anchor + (path-anchor)*(.32+.68*bound[:,None])
            # The tie sits high on the right rear quadrant. The top loops
            # fold down around the band, leaving the forehead roll visible.
            path[:,0] -= 12.+.126*path[:,2]
            path[:,1] += 3.
            path[:,2] -= 9.+.119*np.maximum(0.,path[:,2]-112.)
            count = int(rng.integers(25,64))
            width = rng.uniform(1.59,4.89)
            family = strand_family(rng,path,count,width,.74,.69)
            family[::6] += hair.noise(rng,len(family[::6]),m,3.21,4)
            strands.append(family)
            # The outermost loops clear the shadow of the neighbouring lock.
            exposure.append(np.full(count,.48+1.38*hair.smooth((k-.72)/.28)))
    return Locks('Crown',np.concatenate(strands)*.001+scalp.E,hair.TAPER(m,4.9e-5,.55),
                 exposure=np.concatenate(exposure))


def side_curls(scalp,rng):
    """The loose S beside Mara's left eye, and curls below the opposite ear."""
    m = 51
    t = np.linspace(0.,1.,m)
    # Set the inner edge close to the cheekbone. The tips escape the face
    # so that the warm lamp can shine through the individual strands.
    cheek = np.array([[47,-74,52],[60,-76,31],[65,-77,17],[72,-78,7],
                      [82,-69,-2],[88,-63,-10],[88,-59,-23],[81,-62,-34],
                      [74,-70,-51],[76,-75,-62],[83,-78,-74],[85,-75,-84],
                      [80,-68,-97],[74,-62,-113]],dtype=float)
    nape = np.array([[-63,52,108],[-74,54,96],[-80,54,79],[-88,51,62],
                     [-92,49,45],[-96,50,22],[-96,49,6],[-96,51,-10],
                     [-95,54,-26],[-92,56,-42],[-88,59,-56],
                     [-86,58,-71],[-83,56,-82],[-77,51,-98]],dtype=float)
    guides = np.linspace(0.,1.,len(cheek))
    locks,exposure,diameters = [],[],[]
    spread = hair.smooth(t/.23)
    for front,total in ((True,26),(False,74)):
        profile = CubicSpline(guides,cheek if front else nape)
        for j in range(total):
            f = (j+rng.random())/total
            # Eighteen clumps form a dark cord. Four tighter ones wrap
            # its surface and four fine ends escape the main curl.
            bound = front and j<22
            accent = bound and j>=18
            if bound:
                end = rng.uniform(.96,.994)
            else:
                end = rng.uniform(.86,1.015) if front else rng.uniform(.91,1.037)
            path = profile(t*end)
            phase = rng.uniform(0.,6.28)
            if bound:
                # Keep the four wide glints in order around the darker core.
                start = (j-18)*1.57 if accent else j*2.4
                turn = start + rng.uniform(5.5,6.18)*t + .63*np.sin(9.3*t)
                radius = (3.24 if accent else 2.38*np.sqrt(f))*spread
                radius *= rng.uniform(.96,1.04)*(1.-.66*hair.smooth((t-.63)/.37))
            elif front:
                turn = phase+t*rng.uniform(13.,21.)+.7*np.sin(9.86*t+phase)
                radius = rng.uniform(2.,6.)*spread*(1.-.64*hair.smooth((t-.68)/.32))
                path[:,0] += .53*np.sin(phase)*spread
                path[:,1] += 1.43*np.cos(phase)*spread
            else:
                turn = phase+t*rng.uniform(28.,42.)+.7*np.sin(9.86*t+phase)
                radius = rng.uniform(4.2,8.7)*spread
                path[:,0] += (f-.34)*29.*spread
                path[:,1] += (f-.5)*44.*spread
                path[:,2] += (rng.uniform(-6.,9.)+4.8*np.cos(turn+.64))*spread
            path[:,0] += np.sin(turn)*radius
            path[:,1] += np.cos(turn)*radius
            path += hair.noise(rng,1,m,.68 if bound else 1.76,4)[0]
            count = int(rng.integers(14,34) if front else rng.integers(21,46))
            # Dense little clumps break the rim into separate glints. The
            # last few hairs leave their curl without filling the gaps.
            if bound:
                width = rng.uniform(.67,1.76)*(.43 if accent else .83)
                scatter = .085
                diameter = 1.71 if accent else 1.46
            elif front:
                width,scatter,diameter = rng.uniform(.67,1.76),.21,.85
            else:
                width,scatter,diameter = rng.uniform(1.14,2.83),.32,1.
            diameters.append(np.full(count,diameter))
            family = strand_family(rng,path,count,width,.79,scatter)
            # A lock narrows in stages rather than reaching one common end.
            stop = rng.uniform(.73,1.,count) if front else rng.uniform(.88,1.,count)
            if bound:
                stop = 1.-(1.-stop)*(.26 if accent else .69)
            locks.append(hair.trim(family,stop))
            gap = .5+.5*np.cos(phase*2.6)
            if bound:
                light = 1.47+.24*gap if accent else .26+.23*gap
            elif front:
                light = .59+.38*gap
            else:
                light = (.46+1.39*hair.smooth((1.-f)/.74))*(.55+.49*gap)
            exposure.append(np.full(count,light))
    points = scalp.E + np.concatenate(locks)*.001
    points = scalp.lay(points,np.maximum(.0018,scalp.dist(points))*hair.smooth(t/.11))
    return Locks('Loose curls',points,hair.TAPER(m,4.32e-5,.19),
                 exposure=np.concatenate(exposure),width=np.concatenate(diameters))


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
        x = -28. - 64.*ring*np.cos(w) - 6.*ring*np.cos(2*w-.2)
        z = 35. + 69.*ring*np.sin(w) + 8.*ring*np.sin(3*w+theta)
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
            far = .955 if side<0 else .996
            y = rng.uniform(-6.,7.)
            guide = [
                (68*side,-35.,22.+31*h),(78*side,-15.,24.+35*h),
                (far*90*side,10.,27.+44*h),(far*96*side,36.+y,25.+54*h),
                (far*101*side,57.+y,5.+62*h),(far*93*side,77.+y,-17.+65*h),
                (far*71*side,94.+y,-31.+53*h), (28*side,111.,-31.+43*h),
                (-26.,112.,-4.+17*h)]
            axis = CubicSpline(np.linspace(0.,1.,len(guide)),guide)(t)
            axis += hair.noise(rng,1,m,4.6,4)[0]
            axis[:,2] += 5.2*np.sin(10.*t+6.2*h)*np.sin(t*np.pi)
            if side<0:
                # Fan the pinned ends up behind the ear. Keep the roots
                # and the opposite side's continuous warm edge in place.
                back = hair.smooth((t-.11)/.24)*(1.-hair.smooth((t-.62)/.31))
                axis[:,2] += back*(6.7+7.2*np.sin(11.*t+8.1*h))
                axis[:,0] += back*(2.1+1.46*np.sin(7.7*t+6.5*h))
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
        bias = .807 if side<0 else .799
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
    # A few long loops cross the skyline, returning to the swept hair.
    for i in range(92):
        side = 1 if i%2 else -1
        reach = rng.uniform(.45,1.09)
        skew = rng.uniform(-14.,24.)
        guide = [(-4,-65,81),(2,-58,105),(14,-43,118),(40,-27,120),
                 (66,-18,111),(89,-13,82),(96,11,63),(78,24,52)]
        axis = CubicSpline(np.linspace(0.,1.,len(guide)),guide)(t)
        axis[:,0] = side*axis[:,0]*reach+rng.normal(4.,5.)
        axis[:,1] += skew
        axis[:,2] += rng.uniform(-14.,2.)+(1.-reach)*5.
        axis += hair.noise(rng,1,m,3.9,4)[0]
        rows.append(strand_family(rng,axis,1+(i%5==0),.38,.14,.21))
    p = np.concatenate(rows)*.001+scalp.E
    return Locks('Halo',p,hair.TAPER(m,4.17e-5,.12))

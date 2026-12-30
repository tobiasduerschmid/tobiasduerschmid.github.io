"""Sophia's pinned hair. The coil, part and free ends move with the skull."""
import numpy as np
from scipy.interpolate import CubicSpline
from mathutils.bvhtree import BVHTree

from accents import Sweep
from clumps import ramp, relax_bends, respace


def fullness(p, t, name, rng):
    """Lift the left side of the knot and open its folded edge."""
    x,y,z = np.moveaxis(p,-1,0)
    free = ramp(t/.19)
    folded = free*ramp((-x-23.)/52.)*ramp((y-15.)/45.)
    high = ramp((z+10.)/83.)
    side = ramp((z+25.)/33.)*ramp((122.-z)/23.)
    # Where the pinned coil rises, the shorter inner turns are a little
    # tighter. A broken reflection can then follow one arc at a time.
    phase = .18*y+.15*z+.7*np.sin(.36*z)
    wave = np.sin(phase+.37*np.cos(.193*x))
    thread = rng.uniform(-.8,.8,(len(p),1))
    x -= folded*side*(1.18+1.49*high+1.6*wave+thread)
    z += folded*ramp((z+19.)/44.)*(4.7+11.7*high+1.42*wave)
    # The original coil sits behind the ear. Leave a narrow profile from
    # the front while preserving the roundness when seen in three quarters.
    y += folded*(10.18+6.22*high+1.32*wave)
    # Over the forehead the return turns under the wider sweep. The
    # long, light ends are held by the same roots as the dark layer.
    shoulder = free*ramp((z-76.)/38.)*ramp((63.-y)/45.)
    x -= shoulder*ramp((-x-7.)/42.)*1.64
    z += shoulder*(1.25+1.64*np.exp(-((x-7.)/24.)**2))
    if name in ('Parting','Silk','Sweep'):
        fork = ramp(t/.15)*ramp((z-86.)/24.)*ramp((-y-17.)/37.)
        fork *= np.exp(-((x-4.)/17.)**2)
        x += fork*(2.8-.52*np.tanh((x-4.)/11.))
        z += fork*(2.51+1.85*thread)
        y -= fork*(2.61+2.26*thread)


def fringe(p, t, group, rng):
    """The swept fringe leaves a small opening at the top of the forehead."""
    x,y,z = np.moveaxis(p,-1,0)
    zone = ramp((-y-57.)/30.)*ramp((58.-abs(x))/24.)*ramp((95.-z)/27.)
    arc = zone*ramp(t/.35)
    phase = rng.uniform(-3.14,3.14,(len(p),1))
    x += arc*(.87*np.cos(phase+6.3*t)+.9*np.sin(phase))
    y -= arc*(.81+.73*np.sin(phase+4.3*t))
    z += arc*(1.08*np.sin(phase+5.7*t)-.59)
    centre = ramp((-y-77.)/17.)*np.exp(-((x-.5)/11.)**2-((z-67.)/11.)**2)
    bend = ramp(t/.16)*centre
    fall = np.tanh((x[:,-1:]-.7)/6.)
    x += bend*(2.78*fall+.57*np.cos(phase+4.1*t))
    z += bend*(3.26+.38*np.sin(phase+6.1*t))
    y += bend*.87
    if group.width is not None:
        # Keep the longer crossing strand, thinning only its short neighbours.
        light = ramp((z[:,-1]-26.)/27.)*np.max(centre,axis=1)
        group.width *= 1.-.42*light


def shape(scalp, groups, step):
    rng = np.random.default_rng(542356)
    for group in groups:
        name = group.name
        if name not in ('Parting','Silk','Sweep','Twist','Halo','Wisps','Flyaways','Fine hair','Fringe'):
            continue
        p = (group.points-scalp.origin)*1000.
        t = np.linspace(0.,1.,p.shape[1])[None]
        if name in ('Fine hair','Fringe'):
            fringe(p,t,group,rng)
        else:
            fullness(p,t,name,rng)
        relax_bends(p)
        target = scalp.origin+p*.001
        target[:,0] = group.points[:,0]
        scalp.tension(group,target)
        respace(group.points,step)


def open_part(scalp, groups, skin, step):
    """Reseat the narrow upper point of the part on the actual forehead."""
    for group in groups:
        if group.name not in ('Parting','Silk','Fringe','Fine hair','Sweep','Wisps'):
            continue
        p = group.points
        x,y,z = (np.rint((p[:,0]-scalp.origin+.25)/step)*(1000.*step)-250.).T
        # The two sweeps expose a tiny triangle of fine hair at the part.
        lift = ramp((8.9-abs(x-2.8))/5.5)*ramp((-y-90.)/5.)
        lift *= ramp((75.-z)/6.8)*ramp((z-63.)/4.)
        slack = (1.-ramp(np.linspace(0.,1.,p.shape[1])/.24))[:,None]
        for i in np.flatnonzero(lift>.08):
            upper = z[i]+2.57*lift[i]
            outward = .67*lift[i]*np.tanh((x[i]-2.8)/1.6)
            probe = scalp.origin+.001*np.array([x[i]+outward,-145.,upper])
            point,normal,_,_ = skin.ray_cast(probe,(0.,1.,0.))
            if point is None:
                continue
            root = np.asarray(point)-.00017*np.asarray(normal)
            delta = root-p[i,0]
            if np.linalg.norm(delta)<.00372:
                if group.name in ('Fringe','Fine hair'):
                    # Allow the first tight loop to move as one. A fade by
                    # knot number would pinch short spans on its inside.
                    spans = np.linalg.norm(np.diff(p[i],axis=0),axis=1)
                    # Leave close returns alone where the inside of a
                    # curl spans a fraction of the diameter of one lock.
                    if spans.min()<.00022:
                        continue
                    arc = np.r_[0.,np.cumsum(spans)]
                    weight = 1.-ramp((arc-.013)/.028)
                    p[i] += weight[:,None]*delta
                else:
                    p[i] += slack*delta
        respace(p,step)


def outline(scalp, groups, samples, step, neutral, triangles):
    """Isolated wavy loops laid around the knot and the two outer shoulders."""
    skin = BVHTree.FromPolygons(neutral,triangles,all_triangles=True)
    open_part(scalp,groups,skin,step)
    brush = Sweep('sophia',scalp.origin,groups,samples,step)
    brush.rng = np.random.default_rng(872289)
    brush.fan('Twist',
              [(-60,38,45),(-81,43,56),(-93,51,82),(-90,65,106),
               (-79,82,121),(-76,82,139),(-67,68,149),(-48,57,142),(-29,63,134)],
              [(-45,56,49),(-74,62,68),(-93,76,79),(-101,93,102),
               (-95,87,117),(-92,84,127),(-79,74,138),(-58,79,134),(-39,83,120)],
              4,32,space=2.58,flex=2.48,width=.89,light=1.58)
    brush.fan('Twist',
              [(-61,37,40),(-89,44,54),(-101,52,70),(-112,57,66),
               (-119,75,53),(-113,99,45),(-109,97,29),(-118,84,29),(-122,67,33)],
              [(-64,31,28),(-89,44,30),(-104,58,29),(-108,80,23),
               (-110,92,15),(-114,91,1),(-111,84,-13),(-106,69,-19),(-98,61,-17)],
              3,24,space=3.12,flex=2.93,width=.83,light=1.54)
    for side in (-1,1):
        left = side<0
        low = np.array([[4,-60,97],[15,-73,109],[32,-70,123],[49,-61,123],
                        [63,-53,114],[77,-41,99],[88,-26,81],[95,-19,60]],float)
        high = np.array([[4,-81,88],[26,-84,93],[45,-70,92],[60,-58,84],
                         [72,-53,69],[85,-45,56],[95,-40,44],[99,-37,23]],float)
        if left:
            low[:,1] += [0,3,8,11,23,35,50,69]
            high[:,1] += [0,3,6,12,21,25,31,36]
        low[:,0] *= side
        high[:,0] *= side
        brush.fan('Parting',low,high,3,32,space=2.17,flex=1.84,width=.97,
                  light=1.68 if left else 1.51)
    brush.fan('Parting',
              [(0,-62,96),(-9,-66,112),(-35,-51,129),(-48,-36,134),
               (-62,-21,126),(-73,2,116),(-86,25,105),(-97,31,97)],
              [(7,-47,98),(2,-50,120),(-9,-32,137),(-25,-12,144),
               (-43,2,146),(-66,14,136),(-89,31,125),(-97,53,112)],
              3,28,space=2.17,flex=1.98,width=.81,light=1.58)
    result = brush.finish()
    # Bend some tips under the outer face of the knot. Other tips
    # overlap its contour where the last bend takes them out of the curl.
    p = (result['points']-scalp.origin)*1000.
    x,y,z = np.moveaxis(p,-1,0)
    free = ramp(brush.t/.33)
    edge = free*ramp((abs(x)-54.)/39.)
    deep = edge*ramp((y-11.)/44.)
    loose = brush.rng.normal(0.,1.4,(len(p),1))
    x += -np.sign(x)*edge*(6.2+loose)+2.93*deep
    y += deep*(11.2+loose)
    z -= free*ramp((z-99.)/31.)*2.07
    result['points'] = scalp.origin+.001*p
    result['width'] *= .82
    result['exposure'] *= .91
    # The outer knot is pinned above the skull. A guide can start on
    # that knot, but a loose hair has to emerge from its own follicle.
    slack = (1.-ramp(brush.t/.21))[:,None]
    for line in result['points']:
        seat = line[0]+brush.rng.normal(0.,.00037,3)
        point,normal,_,_ = skin.find_nearest(seat)
        root = np.asarray(point)-.00016*np.asarray(normal)
        line += slack*(root-line[0])
    return result


def bangs(group, p, t, rng):
    """Comb the longer lengths into two light curls and loose side sweeps.

    These guides describe lateral travel in local millimetres. Blend the
    existing shaft toward the nearest guide. Depth and length stay personal
    to each strand and a few tip fibres escape the clump.
    """
    x,y,z = np.moveaxis(p,-1,0)
    tip = x[:,-1].copy()
    paths = np.array([
        [-13,-22,-39,-44,-46,-49], [-7,-15,-30,-36,-38,-43],
        [-3,-8,-16,-19,-23,-33], [2,1,4,5.6,3.4,-3.8],
        [6,8,13,16.7,16,9.9], [8,14,30,37,40,44],
        [13,23,41,48,51,54]
    ],float)
    guide = CubicSpline([0.,.21,.4,.64,.82,1.],paths,axis=1,bc_type='natural')(t[0])
    owner = np.searchsorted([-46.,-36.,-16.,7.4,30.,47.],tip)
    press = rng.uniform(.57,.87,len(x))
    press[rng.random(len(x))<.21] *= .22
    press *= ramp((67.-abs(tip))/21.)
    free = ramp((t-.293)/.29)
    mix = press[:,None]*free*(1.-.25*ramp((t-.77)/.23))
    x += mix*(guide[owner]-x)
    z -= ramp((t-.18)/.21)*ramp((.8-t)/.34)*np.where(owner[:,None]==2,2.6,.44)
    # The outer ends frame the cheeks. Lift the finer wisps just clear
    # of the brow tails instead of hanging across the orbital margin.
    outer = ramp((abs(tip)-26.)/13.)
    lift = free*ramp((52.-z)/32.)
    z += lift*outer[:,None]*rng.uniform(-2.3,3.7,(len(x),1))
    x += lift*outer[:,None]*np.sign(tip)[:,None]*1.75
    # A narrow inner pair catches more light than the surrounding down.
    core = (owner==3)|(owner==4)
    weight = np.where(core,.67+.62*press,.53+.48*press)
    group.width *= weight*rng.uniform(.73,1.12,len(x))


def parting(group, p, t, rng):
    """Break the dark crescent at the roots with a swept, open part."""
    x,y,z = np.moveaxis(p,-1,0)
    tip = x[:,-1].copy()
    if group.name=='Forelock':
        grain = ramp((22.-abs(tip))/11.)
        group.width *= 1.-.27*grain
        return
    # Separate the short returns as they roll away from the part. The
    # same soft wedge opens in depth and falls back together below it.
    span = np.linalg.norm(np.diff(p,axis=1),axis=2)
    arc = np.c_[np.zeros(len(x)),np.cumsum(span,axis=1)]
    high = ramp((z-68.)/13.)*ramp((-y-64.)/20.)
    line = x-4.3-.84*np.sin(.34*z-.12*y)
    breakaway = high*ramp(arc/10.)*ramp((18.-abs(line))/10.)
    # The tightest internal curls stay under the outer part.
    breakaway *= ramp((span.min(axis=1,keepdims=True)-.93)/.64)
    x += breakaway*2.18*np.tanh(line/2.94)
    free = ramp((t-.43)/.41)
    reach = ramp((-y-85.)/16.)*ramp((32.-abs(x))/11.)
    part = x-2.6
    curve = np.tanh(part/4.)
    spread = free*reach*ramp((85.-z)/11.)
    x += spread*curve*(1.32+.56*np.cos(.63*part))
    shift = 1.68*np.exp(-(part/3.2)**2)-3.9*np.exp(-((part+10.)/5.8)**2)
    z += spread*(shift+rng.normal(0.,1.6,(len(x),1)))
    # Let short strays cross the visible part at different depths.
    y -= spread*rng.uniform(.84,4.32,(len(x),1))
    group.width *= 1.-.31*ramp((17.-abs(tip))/14.)


def trailing_edge(group, p, t, rng):
    """Follow the top of the ear, falling away behind it in soft waves."""
    x,y,z = np.moveaxis(p,-1,0)
    shoulder = ramp((y+5.)/13.)*ramp((38.-y)/19.)
    shoulder *= ramp((abs(x)-78.)/3.)*ramp((24.-z)/10.)*ramp((z-4.)/4.)
    phase = rng.uniform(-3.14,3.14,(len(x),1))
    depth = rng.uniform(.45,1.21,(len(x),1))
    loose = 1.15*np.sin(.17*y+phase)+.54*np.sin(.37*y+.63*phase)
    z -= shoulder*depth*(4.63+loose+1.43*np.sin(.19*y))
    x += .41*np.sign(x)*shoulder*loose
    # Let the rear of the sweep dip through the softer edge of the
    # short hairs behind the ear. A little under-turn breaks the shelf.
    tail = ramp((y-2.)/18.)*ramp((46.-y)/18.)
    tail *= ramp((abs(x)-76.)/4.)*ramp((31.-z)/18.)*ramp((z+2.)/9.)
    z -= tail*(5.24+2.76*np.cos(.21*y+phase))
    x += .75*np.sign(x)*tail


def pin_loops(group, p, t, rng):
    """Slip the high return under the adjacent bun, leaving a few fine tips."""
    x,y,z = np.moveaxis(p,-1,0)
    fold = ramp((x[:,0:1]-48.)/17.)*ramp((y[:,0:1]-13.)/14.)
    rise = ramp((z-73.)/32.)*ramp(t/.25)
    fall = np.random.default_rng(8608).uniform(.46,1.18,(len(x),1))
    depth = 14.62*fall*fold*rise
    z -= depth
    y -= .44*depth
    x -= .15*depth


def dress(scalp, groups, step):
    """Set the fine ends after pinning the knot. Keep every fitted root."""
    rng = np.random.default_rng(72947)
    brush = {'Fringe':bangs,'Fine hair':parting,'Forelock':parting,'Temples':trailing_edge,'Halo':pin_loops}
    for group in groups:
        if group.name=='Crown wisps':
            # Soften repeated bright arcs where the longer loops overlap.
            p = (group.points-scalp.origin)*1000.
            high = ramp((p[...,2].max(axis=1)-90.)/31.)
            group.width *= 1.-high*rng.uniform(.22,.61,len(p))
            group.exposure *= 1.-.32*high
        if group.name not in brush:
            continue
        p = (group.points-scalp.origin)*1000.
        t = np.linspace(0.,1.,p.shape[1])[None]
        brush[group.name](group,p,t,rng)
        target = scalp.origin+.001*p
        target[:,0] = group.points[:,0]
        scalp.tension(group,target)
        respace(group.points,step)

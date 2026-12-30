"""Small waves in the hair sweeping above and around the earpiece.

All displacements are in millimetres in the head's neutral frame. A comb
following the local skin limits the deflection of each free knot.
"""
import numpy as np
from scipy.ndimage import gaussian_filter1d
from clumps import ramp, respace


def narrow(group, ratio):
    if group.width is None:
        group.width = np.ones(len(group.points))
    group.width *= ratio


def around_ear(group, p, t, rng):
    """Break up the thick, radiating brush behind the ear."""
    x,y,z = np.moveaxis(p,-1,0)
    low = ramp((28.-z)/36.)*ramp((y-4.)/17.)
    n = len(p)
    phase = rng.uniform(-3.14,3.14,(n,1)) + 4.25*t
    spread = rng.normal(0.,.67,(n,1))
    target = p.copy()
    sweep = low*ramp(t/.24)
    if group.name=='Ringlets':
        sweep = low*ramp(t/.036)*ramp((.15-t)/.11)
    target[...,1] += sweep*(1.67*np.sin(phase)+spread)
    target[...,2] += sweep*(3.29*np.cos(phase)+spread)
    if group.name=='Behind ears':
        narrow(group,rng.uniform(.35,.71,n))
    return target


def below_radio(p, t):
    """Round the loose coils behind the lower pad on Mara's headset."""
    x,y,z = np.moveaxis(p,-1,0)
    fall = ramp((-z-33.)/11.)*ramp((z+104.)/30.)*ramp((-x-49.)/21.)
    fall *= ramp((41.-y)/21.)*ramp(t/.25)*ramp((x+92.)/15.)
    spans = np.linalg.norm(np.diff(p,axis=1),axis=2)
    arc = np.c_[np.zeros(len(p)),np.cumsum(spans,axis=1)]
    progress = arc/arc[:,-1:]
    # Shorten a tight coil a little where it catches on the rim. Vary
    # the departure of each fibre without splitting the lock at its root.
    rng = np.random.default_rng(12349)
    twist = rng.uniform(-3.14,3.14,(len(p),1))+8.3*progress
    wave = np.sin(13.3*progress+y*.082)
    turn = .33*gaussian_filter1d(p,1.24,axis=1,mode='nearest')+.67*p
    turn[...,1] += 7.23+1.41*wave+1.94*np.cos(twist)
    turn[...,2] -= 1.46+2.18*np.sin(twist)-1.14*wave
    turn[...,0] -= 1.24*np.sin(1.67*twist)
    offset = fall[...,None]*(turn-p)
    for i in np.flatnonzero(fall.max(axis=1)>.02):
        span = arc[i]
        # Smooth the offset along physical distance. Curves have uneven
        # spacing around the inside of each coil.
        h = np.linspace(0.,span[-1],len(span))
        for axis in range(3):
            v = np.interp(h,span,offset[i,:,axis])
            shift = gaussian_filter1d(v,2.43,mode='nearest')
            offset[i,:,axis] = np.interp(span,h,shift)
    # Leave the free outer edge untouched after filtering.
    return p+offset*ramp((x+92.)/3.)[...,None]


def over_ear(group, p, t, rng):
    """Vary the length of the return and the arc over the helix."""
    x,y,z = np.moveaxis(p,-1,0)
    side = ramp((abs(x)-62.)/13.)
    zone = ramp((32.-abs(y+4.))/21.)*ramp((35.-z)/24.)*side
    n = len(p)
    phase = .28*np.sin(y*.42)+rng.uniform(-3.14,3.14,(n,1))
    bend = zone*ramp(t/.38)
    wander = np.sin(phase+7.4*t)+.68*np.cos(phase+13.*t)
    # The strand tips trail along and around the pad. The few outward
    # curves separate at their tips, leaving wisps above the fitted band.
    target = p.copy()
    target[...,2] += bend*(.56+1.88*wander+rng.normal(0.,1.41,(n,1)))
    target[...,1] += bend*1.14*np.cos(phase+5.*t)
    target[...,0] += bend*.79*np.sign(x)*np.sin(phase+4.6*t)
    # At the high point of each helix, lift any long sweep over the
    # auricular fold itself, clear of the stud and the receiver.
    helix = ramp((abs(x)-68.)/12.)*np.exp(-((y+22.)/8.)**2-((z+1.)/11.)**2)
    target[...,2] += 4.6*ramp(t/.25)*helix
    target[...,0] += 2.9*ramp(t/.25)*helix*np.sign(x)
    return target


def shorten(line, endpoint):
    k = np.arange(len(line))
    steps = k-(k[-1]-endpoint)*ramp((k/k[-1]-.35)/.65)
    for axis in range(3):
        line[:,axis] = np.interp(steps,k,line[:,axis])


def loose_ends(group, origin):
    """Tuck the low hanging wisp behind the receiver at its upper edge."""
    p = (group.points-origin)*1000.
    x,y,z = np.moveaxis(p,-1,0)
    trap = (abs(x)-69.)**2+(y+17.)**2+(z+31.)**2
    for i in np.flatnonzero(np.min(trap,axis=1)<6.9**2):
        low = np.flatnonzero(z[i]<-2.)
        if len(low) and low[0]>5:
            # Re-sample the retained arc. A long tail would fold in on
            # itself if the full knot count were squeezed into the tip.
            k = np.arange(len(p[i]))
            # Preserve the entire anchored section inside the cap.
            arc = np.r_[k[:4],np.linspace(4.,low[0]-1,len(k)-4)]
            for axis in range(3):
                p[i,:,axis] = np.interp(arc,k,p[i,:,axis])
            group.points[i,1:] = origin+.001*p[i,1:]


def trim_return(p):
    """End the shortest shelf of hair just ahead of the upper ear."""
    x,y,z = p[:,-1].T
    stop = ramp((abs(x)-69.)/5.)*ramp((y+24.)/3.)*ramp((-y-3.)/7.)
    stop *= ramp((7.-z)/4.2)*ramp((z+11.)/7.)
    k = np.arange(p.shape[1])
    for i in np.flatnonzero(stop>.03):
        target = -25.4+.62*np.cos(.97*x[i]+z[i])
        visits = np.flatnonzero(p[i,:,1]>target)
        if not len(visits) or visits[0]<1:
            continue
        first = visits[0]
        a,b = p[i,first-1:first+1,1]
        end = max(.64*k[-1],first-1.+(target-a)/(b-a))
        shorten(p[i],k[-1]-stop[i]*(k[-1]-end))


def trailing(scalp, group, step, rng):
    """Feather loose ends and keep a single long strand below the ear."""
    n,m = group.points.shape[:2]
    p = (group.points-scalp.origin)*1000.
    x,y,z = np.moveaxis(p,-1,0)
    t = np.linspace(0.,1.,m)[None]
    lower = ramp((-z-42.)/39.)*ramp(t/.38)
    longest = group.name=='Face tendrils'
    length = 9.4 if longest else 6.2
    drift = rng.normal(0.,1.,(n,1))
    phase = rng.uniform(-3.14,3.14,(n,1))
    turn = t*rng.uniform(6.5,10.4,(n,1))
    roll = np.sin(phase+turn)+.41*np.sin(2.15*turn)
    width = 2.31 if longest else 3.86
    x += lower*(.98*drift+width*roll)
    y += lower*(2.2*drift+width*np.cos(phase+turn))
    z += lower*t*length*rng.uniform(-.53,1.01,(n,1))
    goal = scalp.origin+.001*p
    goal[:,0] = group.points[:,0]
    scalp.tension(group,goal)
    weight = rng.uniform(.41,1.,n)
    if longest:
        weight[np.argmin(group.points[:,-1,2])] = 1.23
    narrow(group,1.-lower[:,-1]*(1.-weight))
    respace(group.points,step)


def off_receiver(scalp, group):
    """Let loose locks beside Sophia’s face fall ahead of the earpiece."""
    p = (group.points-scalp.origin)*1000.
    x,y,z = np.moveaxis(p,-1,0)
    pad = ramp((-x-55.)/15.)*ramp((-y-23.)/16.)*ramp((y+85.)/29.)
    pad *= ramp((11.-z)/24.)*ramp((z+83.)/32.)
    pad *= ramp(np.linspace(0.,1.,p.shape[1])[None,:]/.22)
    # Turn around the skull. The sweep stays proud of the cheek even
    # where it wraps towards the face beside the bottom of the lamp.
    angle = .19*pad
    goal = p.copy()
    goal[...,0] = x*np.cos(angle)-y*np.sin(angle)
    goal[...,1] = x*np.sin(angle)+y*np.cos(angle)-1.85*pad
    scalp.tension(group,scalp.origin+.001*goal)


def far_ear(scalp, group):
    """Part Mara's short growth where the upper ear joins the skull."""
    p = (group.points-scalp.origin)*1000.
    x,y,z = np.moveaxis(p,-1,0)
    t = np.linspace(0.,1.,p.shape[1])[None]
    if group.name=='Temples':
        # The little return ends ahead of the pinna.
        stop = ramp((x[:,-1:]-76.)/6.)*ramp((y[:,-1:]+22.)/5.)
        stop *= ramp((-y[:,-1:]-5.)/7.)*ramp((9.-z[:,-1:])/6.)
        y -= 5.88*stop*ramp((t-.69)/.31)
    else:
        # Longer wisps slip over the upper fold.
        sweep = ramp((x-74.)/9.)*ramp((y+32.)/15.)*ramp((7.-y)/14.)
        sweep *= ramp((27.-z)/12.)*ramp((z+9.)/12.)*ramp(t/.22)
        z += 5.32*sweep
        x += 1.15*sweep
    group.points[:,1:] = scalp.origin+.001*p[:,1:]


def settle(scalp, groups, backing, step):
    if scalp.key=='captain':
        # Pull the backing towards the skull in the fold above the ear.
        # On the inside of the fold the pinna normal points outwards into
        # the hollow. A further displacement along it would expose a fleck.
        x,y,z = ((backing.vertices-scalp.origin)*1000.).T
        ear = ramp((abs(x)-62.)/31.)*ramp((29.-abs(y+15.))/18.)*ramp((28.-abs(z-5.))/16.)
        backing.vertices[:,0] -= .0045*np.sign(x)*ear
    rng = np.random.default_rng(54127)
    fall = np.random.default_rng(87539)
    for group in groups:
        if scalp.key=='captain' and group.name=='Waves':
            # Leave the broad curl over the upper helix, feather only
            # the shortest locks rooted in its hollow.
            x,y,z = ((group.points[:,0]-scalp.origin)*1000.).T
            patch = ramp((abs(x)-73.)/8.)*ramp((18.-abs(y+18.))/10.)*ramp((17.-abs(z))/9.)
            narrow(group,1.-.93*patch)
        if scalp.key not in ('sophia','mara'):
            continue
        if scalp.key=='mara' and group.name in ('Temples','Ear sweep'):
            far_ear(scalp,group)
            respace(group.points,step)
            continue
        brush = None
        if group.name in ('Nape','Behind ears','Ringlets'):
            brush = around_ear
        elif scalp.key=='sophia' and group.name in ('Parting','Temples','Silk','Ear sweep'):
            brush = over_ear
        if brush is None:
            if scalp.key=='sophia' and group.name=='Halo':
                loose_ends(group,scalp.origin)
            if scalp.key=='sophia' and group.name in ('Halo','Wisps'):
                off_receiver(scalp,group)
            if scalp.key=='sophia' and group.name=='Face tendrils':
                trailing(scalp,group,step,fall)
            continue
        t = np.linspace(0.,1.,group.points.shape[1])[None]
        p = (group.points-scalp.origin)*1000.
        target = brush(group,p,t,rng)
        if group.name=='Ringlets' and scalp.key=='mara':
            target = below_radio(target,t)
        goal = scalp.origin+.001*target
        goal[:,0] = group.points[:,0]
        scalp.tension(group,goal)
        if scalp.key=='sophia':
            if group.name=='Temples':
                p = (group.points-scalp.origin)*1000.
                trim_return(p)
                group.points[:,1:] = scalp.origin+.001*p[:,1:]
            if group.name=='Ear sweep':
                # Clear the hollow where the top of the ear meets the scalp.
                x,y,z = np.moveaxis((group.points-scalp.origin)*1000.,-1,0)
                fold = ramp((abs(x)-75.)/5.)*np.exp(-((y+18.)/8.3)**2-((z-2.)/9.4)**2)
                group.points[...,2] += .00625*fold*ramp(t/.24)
            if group.name=='Ear sweep':
                off_receiver(scalp,group)
            if group.name in ('Ear sweep','Nape'):
                trailing(scalp,group,step,fall)
        respace(group.points,step)

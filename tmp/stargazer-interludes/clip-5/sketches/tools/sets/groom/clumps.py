"""Shape large locks before adding the flyaways.

Shafts are in millimetres relative to the head, with the nape on positive Y.
Every move tapers to zero at the original conformed root.
"""
import numpy as np
from scipy.spatial import cKDTree
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d


def ramp(x):
    t = np.clip(x,0.,1.)
    return t*t*(3.-2.*t)


def unit(v):
    return v/np.maximum(1.e-8,np.linalg.norm(v,axis=-1,keepdims=True))


def groups(rows,gap):
    """Find a separated subset of the shuffled guides, then the nearest guide."""
    search = cKDTree(rows)
    occupied = np.zeros(len(rows),bool)
    keep = []
    for i in range(len(rows)):
        if not occupied[i]:
            keep.append(i)
            occupied[search.query_ball_point(rows[i],gap)] = True
    keep = np.array(keep)
    return keep,cKDTree(rows[keep]).query(rows)[1]


def bundle(p,t,rng,gap,pressure,loft):
    """Favour one sweeping path per family without a solid outer shell.

    Classify by trajectory, keeping opposite turns separate even when they
    cross. A few strands naturally escape the main volume along the way.
    """
    n,m = p.shape[:2]
    ix = np.rint(np.array([.16,.38,.63])*(m-1)).astype(int)
    guide,owner = groups(p[:,ix].reshape(n,-1),gap*np.sqrt(3.))
    count = len(guide)
    amplitude = rng.uniform(.44,1.24,(count,1))
    phase = rng.uniform(0.,2.*np.pi,(count,1))
    wave = t*rng.uniform(6.5,12.,(count,1))+phase
    guide_p = p[guide].copy()
    tangent = unit(np.gradient(guide_p,axis=1))
    radial = unit((guide_p-[0.,1.,15.])*[1.12,.88,1.])
    across = unit(np.cross(tangent,radial))
    lift = .49+.84*np.sin(wave)
    drift = np.cos(wave*1.14)
    bend = radial*lift[...,None]+across*drift[...,None]*.77
    guide_p += loft*(amplitude*ramp(t/.25))[...,None]*bend
    gain = pressure*rng.uniform(.84,1.17,(n,1))
    gain[rng.random(n)<.084] *= .32
    mix = gain*ramp(t/.19)*(.98-.68*ramp((t-.68)/.32))
    p += mix[...,None]*(guide_p[owner]-p)


def corkscrews(p,t,rng):
    """Malik's compact twists sit above a separate soft temple fade.

    Each curl gathers a small patch of real follicles. It first grows out
    and up, winds around the common axis, then rolls back toward the scalp.
    """
    root = p[:,0].copy()
    n = len(root)
    guide,owner = groups(root,6.42)
    count = len(guide)
    r = root[guide]
    # Follow the local lay of the original comb, including shorter lengths
    # as it approaches the recently clipped sides above the ear.
    terminal = np.linalg.norm(p-root[:,None],axis=-1).max(axis=1)
    total = np.bincount(owner,terminal)
    length = (total/np.bincount(owner))*rng.uniform(.96,1.22,count)
    crown = ramp((r[:,2]-17.)/54.)
    rise = 1.2*crown+2.75*ramp((abs(r[:,0])-40.)/37.)*crown
    length = np.minimum(length+rise,23.)
    normal = unit((r-[0.,-11.,20.])*[1.28,.92,1.14])
    turn = unit(normal+[.062,.32,.13]+rng.normal(0.,.093,r.shape))
    # Keep angular variations local to a lock and carry them along the
    # strand, avoiding a cloud of independent ends.
    across = unit(np.cross(turn,rng.normal(size=r.shape)))
    up = np.cross(turn,across)
    phase = rng.uniform(0.,2.*np.pi,(count,1))
    twist = rng.uniform(7.8,11.7,(count,1))*rng.choice([-1.,1.],(count,1))
    u = t*(1.+rng.normal(0.,.034,(n,1))*ramp(t/.48))
    angle = phase[owner]+twist[owner]*u+rng.normal(0.,.297,(n,1))
    width = np.minimum(3.87,.26*length)[owner,None]*rng.uniform(.78,1.21,(n,1))
    radius = width*ramp(u/.35)*(.94-.39*ramp((u-.75)/.28))
    height = length[owner,None]*np.sin(2.43*u)*rng.uniform(.901,1.072,(n,1))
    curl = turn[owner,None,:]*height[...,None]
    curl += across[owner,None,:]*(radius*np.cos(angle))[...,None]
    curl += up[owner,None,:]*(radius*np.sin(angle))[...,None]
    # A few loose ends carry the tighter texture of the old fine coils.
    gather = .83*ramp(u/.46)
    path = root[:,None,:]+gather[...,None]*(r[owner]-root)[:,None,:]+curl
    loose = rng.uniform(.878,1.,(n,1))
    loose[rng.random(n)<.23] *= rng.uniform(.023,.18)
    p += (loose*ramp((length[owner,None]-2.7)/4.9))[...,None]*(path-p)


def pewter(p,t,lock,rng):
    """Carry the captain's wave up over the ear, with smaller broken returns."""
    if lock.name in ('Crest','Waves','Feather'):
        bundle(p,t,rng,9.6 if lock.name=='Waves' else 7.8,.58,3.56)
    x,y,z = np.moveaxis(p,-1,0)
    outer = ramp((abs(x)-75.)/38.)
    root = ramp(t/.158)
    ear = np.exp(-((y+9.)/46.)**2)*ramp((61.-z)/39.)*ramp((z+41.)/31.)
    sweep = np.exp(-((y+84.)/73.)**2)*ramp((z-52.)/40.)
    peak = ramp((z-73.)/34.)*np.exp(-((x-33.)/61.)**2)
    brow = ramp((-y-58.)/42.)*ramp((z-46.)/33.)
    side = np.sign(x)
    x -= root*(side*outer*(3.1+8.7*ear)+11.83*peak+3.2*brow)
    y += root*(outer*ear*9.1-3.2*sweep)
    z += root*(outer*ear*11.6+1.49*sweep*(1.-peak)-5.8*peak)
    # Roll the thinner tips back out above each ear.
    kick = ramp((t-.57)/.4)*np.exp(-((z-34.)/20.)**2)*ramp((abs(x)-77.)/19.)
    z += 6.69*kick
    x += 3.25*side*kick
    # The heavy forelock crosses the part above the right eye. The short
    # return on its opposite side is higher at the part than at the temple.
    arch = ramp(t/.112)*ramp((z-64.)/49.)*ramp((-y+9.)/58.)
    x += arch*10.83*np.exp(-((x+17.)/37.)**2)
    z += arch*(1.94*np.exp(-((x+9.)/36.)**2)+5.84*np.exp(-((x-24.)/18.)**2))
    # Tuck the underlayer inwards at the ear and let the silver ends
    # above the ear separate as they roll around the temple.
    under = root*ramp((abs(x)-72.)/19.)*np.exp(-((y+18.)/39.)**2)
    x -= side*4.5*under*ramp((31.-z)/30.)
    y += 6.9*under*ramp((27.-z)/23.)
    z += 7.4*under*np.exp(-((z-12.)/23.)**2)
    # Silver streaks should follow the entire roll without sharp bends.
    p += (arch*.54)[...,None]*(gaussian_filter1d(p,.95,axis=1,mode='nearest')-p)
    if lock.silver is not None:
        # A much darker underlayer is visible between the larger silver rolls.
        tone = {'Waves':.53,'Crest':.75,'Feather':.84,'Hairline':.53}.get(lock.name,.88)
        fine = ramp((abs(x)-57.)/27.)*ramp((76.-z)/31.)
        lock.silver *= tone*(1.-.35*fine)*(1.-.49*ramp((13.-z)/37.))


def crown(p,t,name):
    """Sweep the part back over a rounded crown with a narrow root line."""
    x,y,z = np.moveaxis(p,-1,0)
    # Suppress corners near the roots. Preserve the original sweep towards
    # the tie and the individual crossings where the forelock meets the ear.
    top = ramp(t/.104)*ramp((z-71.)/36.)*ramp((14.-y)/43.)
    center = np.exp(-((x-4.)/23.)**2)
    if name!='Sweep':
        braid = gaussian_filter1d(p,1.44,axis=1,mode='nearest')
        p += (top*(.72+.25*center))[...,None]*(braid-p)
        z -= top*4.18*ramp((abs(x)-16.)/29.)
    z += top*(9.73*center+.68-3.3*np.exp(-((x-21.)/13.)**2))
    x += top*(4.9-3.2*np.tanh((x-4.)/14.))
    # Lay the shorter ends back from the bangs. The drop just to the
    # left of the part is shallower than the main pinned length.
    fall = ramp(t/.104)*ramp((z-50.)/29.)*ramp((-y-40.)/38.)
    z += fall*(2.78-1.85*np.tanh((x-4.)/15.))
    y += 1.86*fall
    if name=='Sweep':
        # The underlayer follows the longer lengths back toward the tie.
        height = ramp((z-107.)/18.)*ramp(t/.28)
        centre = np.exp(-((x-.8)/15.9)**2)
        x += height*centre*(1.62+5.16*np.tanh((x-6.)/7.4))
        z += height*(centre*4.8-1.36*np.exp(-((x-9.)/6.8)**2))
        # Fan this layer away from the centre to avoid a vertical stripe
        # between the two wider rolls, retaining their uneven heights.
        split = np.tanh((x[:,0:1]+1.3)/5.8)
        close = np.exp(-((x[:,0:1]+2.)/32.)**2)
        top = ramp((z-93.)/32.)*ramp((13.-y)/43.)*ramp(t/.19)
        x += top*close*(split*16.5-4.6)
        y += top*close*16.4
        z += top*(7.45*np.exp(-((x+6.)/22.)**2)+2.6*np.exp(-((x-12.)/14.)**2))
        relax_bends(p)


def spread_part(p,t):
    """Bring the two halves of Sophia's centre part into the same soft whorl.

    The strands rise on the high side of the part and fan down from the low
    side. The five rails specify distance from part, forehead depth and
    height. The old bends and the individual follicles stay in the new lay.
    """
    rails = np.array([
        [[0,-95,69],[6,-99,77],[14,-99,79],[25,-98,77],
         [36,-94,72],[49,-88,60],[58,-76,49],[65,-61,32],[70,-48,17]],
        [[0,-81,82],[6,-93,86],[14,-96,85],[25,-94,82],
         [37,-91,75],[48,-85,65],[58,-77,55],[66,-60,41],[70,-48,28]],
        [[0,-70,91],[8,-86,94],[17,-89,93],[28,-86,89],
         [39,-81,85],[50,-74,79],[59,-66,71],[65,-55,65],[70,-42,57]],
        [[0,-55,99],[9,-75,104],[17,-79,108],[27,-71,110],
         [38,-65,108],[48,-58,104],[56,-49,98],[64,-39,91],[70,-28,82]],
        [[0,-42,102],[7,-62,121],[17,-59,129],[27,-51,129],
         [38,-44,125],[47,-36,120],[56,-26,113],[65,-16,105],[70,-9,97]]
    ],float)
    x,y,z = np.moveaxis(p,-1,0)
    side = np.where(x[:,12:13]>0.,1.,-1.)
    h = np.clip(.72*(y[:,0]+95.)/53.+.28*(z[:,0]-69.)/33.,0.,1.)
    # The shorter crossings reach the temples later along their length.
    # Match the rails by distance from the part, keeping the original
    # sideways progress along every guide as it goes behind the temple.
    depth = CubicSpline([0.,.293,.533,.783,1.],rails[...,1:],bc_type='natural')(h)
    controls = rails[...,0].mean(axis=0)
    axis = np.arange(72.)
    curve = CubicSpline(controls,depth,axis=1,bc_type='natural')(axis)
    part = 3.7+1.42*ramp((z-91.)/25.)
    distance = np.clip((x-part)*side,0.,70.)
    index = distance.astype(int)
    strand = np.arange(len(p))[:,None]
    point = curve[strand,index]
    delta = curve[strand,index+1]-point
    guide = point+delta*(distance-index)[...,None]
    weight = ramp(t/.086)*(1.-ramp((t-.33)/.26))
    width = 1.-ramp((distance-34.)/30.)
    pressure = weight*width*(.77-.14*ramp((h[:,None]-.684)/.263))
    p[...,1:] += pressure[...,None]*(guide-p[...,1:])
    # The part converges on a point well behind the fringe, where the
    # hair starts turning toward the tie.
    whorl = ramp(t/.086)*ramp((z-80.)/21.)*ramp((134.-z)/26.)
    whorl *= np.exp(-((x-4.)/25.)**2)*ramp((-y-36.)/31.)
    x -= 2.52*whorl
    y += 4.5*whorl
    # The shorter rows meet just below that fork. Their first lift
    # determines where they cross the underlying sweep.
    high = ramp((z[:,0:1]-89.)/13.)
    roof = ramp((z-91.)/31.)*ramp((15.-y)/56.)
    arc = ramp(t/.11)*(1.-ramp((t-.12)/.25))
    bend = ramp(t/.132)*(1.-ramp((t-.23)/.19))
    turn = np.exp(-((x-4.)/20.)**2)
    crest = high*ramp(t/.069)*np.exp(-((x-5.)/18.)**2)
    y -= high*arc*(1.9+turn*10.9)+9.8*crest
    z += bend*roof*(.52+turn*5.6+4.*np.exp(-((x+49.)/13.)**2))-1.2*crest
    rng = np.random.default_rng(84367)
    strand = rng.normal(size=(len(p),1))
    pulse = np.sin(t*rng.uniform(18.,32.,(len(p),1))+strand)
    release = arc*high*rng.uniform(.38,2.9,(len(p),1))
    # Short crossings settle over the middle of the part, leaving a
    # narrow strip of roots between the two longer sweeps.
    inward = high*turn*ramp(t/.087)*ramp((z-101.)/22.)
    x -= inward*side*(4.6+1.3*strand)
    y += release*(pulse+strand)
    z += release*(pulse-.64*strand)
    relax_bends(p)


def frame_fringe(p,t,lock):
    """Let the longer fringe fall in two outer fans and a fine inner arc."""
    x,y,z = np.moveaxis(p,-1,0)
    tip = x[:,-1:]
    side = np.tanh((tip-2.5)/17.)
    free = ramp(t/.35)
    if lock.name=='Fringe':
        outer = ramp((abs(tip-2.5)-7.)/18.)
        lower = ramp((54.-z)/45.)
        x += free*(outer*side*(7.8-2.8*lower)+.73)
        z += free*outer*(5.7-2.6*lower)
        # Raise the takeoff and let the outer fringe curve down across
        # the temples. The wispy centre strand falls almost vertically.
        root = 1.-.75*ramp((abs(x[:,0:1])-20.)/15.)
        turn = root*ramp(t/.15)*(1.-ramp((t-.15)/.28))
        x -= turn*side*3.4
        z += turn*(4.2+outer*10.6)
        y -= turn*1.85
        lock.width = .66+.24*outer[:,0]
        relax_bends(p)
    else:
        # Some darker roots sit just behind the part. The fine ends first
        # sweep forward over them before curving down to the fringe.
        reach = np.abs(tip-4.)
        low = ramp((85.-z[:,0:1])/13.)
        roll = 4.5+low*7.7
        extension = ramp((reach-8.)/27.)
        z += free*(3.3+low*2.85)
        x += free*side*2.33
        wave = np.sin(np.pi*t)
        turn = wave*(1.-ramp((t-.45)/.46))
        z += roll*turn
        x -= side*(1.35+3.6*extension)*np.sin(2.7*t)*wave
        y -= 2.7*wave
        x -= turn*3.4
        y += turn*ramp((z-80.)/9.)*5.8
        lock.width *= .70
        # A few short lengths cross the exposed roots above the fringe.
        # Their staggered tips let the forehead show between them.
        rng = np.random.default_rng(3268)
        crossing = rng.random(len(p))<.19
        n = int(crossing.sum())
        spread = rng.uniform(6.,25.,(n,1))*side[crossing]
        tip = rng.uniform(49.,64.,(n,1))
        peak = rng.uniform(80.,94.,(n,1))
        x0 = rng.normal(2.,3.7,(n,1))
        wave = rng.uniform(.3,3.2,(n,1))*np.sin(4.2*t+rng.uniform(0.,6.,(n,1)))
        spray = np.stack((x0+spread*t**1.54+wave,
                          -90.-21.*np.sin(t*1.62)+.54*wave,
                          peak+(tip-peak)*t+.42*wave),axis=-1)
        p[crossing] += ramp(t/.37)[...,None]*(spray-p[crossing])
        lock.width[crossing] *= 1.57
        relax_bends(p)


def edge_growth(key,p,t,lock,rng):
    """Baby hairs leave the scalp in a stagger before bending into a lock."""
    x,y,z = np.moveaxis(p,-1,0)
    straight = key=='sophia'
    reach = ramp((-y[:,0:1]-65.)/27.)*ramp((z[:,0:1]-37.)/20.)
    # A few dozen strands around a single guide must not appear to sprout
    # from one straight edge. Keep the original base and stagger the lift.
    takeoff = ramp(t/rng.uniform(.1,.38,(len(p),1)))
    arc = takeoff*(1.-ramp((t-.24)/.64))*reach
    roll = 3.16 if straight else 9.72
    rise = roll*rng.uniform(.44,1.31,(len(p),1))
    wave = rng.uniform(0.,6.28,(len(p),1))+t*rng.uniform(6.,12.,(len(p),1))
    z += arc*(rise+1.77*np.sin(wave))
    x += arc*(2.17*np.cos(wave)+rng.normal(0.,1.7,(len(p),1)))
    y += arc*(1.12-1.83*np.sin(.87*wave))
    # First growth on the forehead is fine and less opaque than a curl.
    if lock.width is None:
        lock.width = np.ones(len(p))
    w = rng.uniform(.55,.96,(len(p),1))
    lock.width *= (1.-reach*(1.-w))[:,0]


def relax_bends(p,coiled=False):
    """Remove abrupt corners, keeping the root, tip and longer curl intact.

    In an unevenly sampled curl the midpoint lies closer to the shorter
    segment. A length-weighted correction leaves a straight line unchanged
    even if its samples are spaced irregularly.
    """
    for _ in range(2 if coiled else 3):
        edge = np.diff(p,axis=1)
        length = np.maximum(1.e-6,np.linalg.norm(edge,axis=2))
        tangent = edge/length[...,None]
        turn = 1.-np.einsum('ijk,ijk->ij',tangent[:,1:],tangent[:,:-1])
        fraction = length[:,:-1]/(length[:,1:]+length[:,:-1])
        chord = p[:,:-2]+(p[:,2:]-p[:,:-2])*fraction[...,None]
        shift = chord-p[:,1:-1]
        height = np.linalg.norm(shift,axis=2)
        if coiled:
            strength = .34*ramp((height-.21)/.59)*ramp((turn-.50)/.57)
        else:
            strength = .46*ramp((height-.09)/.53)*ramp((turn-.004)/.047)
        # Avoid drawing two adjacent rolls into each other on a tight bend.
        strength *= np.minimum(1.,3.7/np.maximum(height,1.e-6))
        p[:,1:-1] += strength[...,None]*shift


def tie_back(scalp,locks,attached):
    """Control volume in rest space, including strands that leave the tie.

    Instead of changing every comb twice, apply the tension once across
    both the outer layer and the wisps that escape it. All dimensions are
    in millimetres from the midpoint between the ears.
    """
    key,origin = scalp.key,scalp.origin
    for lock in locks:
        if lock.name in attached or lock.name in {'Behind ears','Face tendrils','Fine hair'}:
            continue
        if key=='mara' and lock.name=='Halo':
            continue
        p = (lock.points-origin)*1000.
        x,y,z = np.moveaxis(p,-1,0)
        t = np.linspace(0.,1.,p.shape[1])[None,:]
        root = ramp(t/.16)
        if key=='sophia':
            # A low pinned knot pulls the hair close at the temples. Its
            # folds above each ear retain their own fullness and direction.
            temple = ramp((abs(x)-60.)/39.)*ramp((z+21.)/53.)
            breadth = np.where(x<0.,10.83,-9.43)
            x += root*temple*breadth
            # Behind the near temple the folded knot rises diagonally.
            # Its volume sits behind the ear when the head turns.
            fold = root*ramp((-x-35.)/43.)*ramp((y-5.)/38.)*ramp((z+17.)/64.)
            y += 23.4*fold
            z += (4.7+12.3*ramp((z-40.)/49.))*fold
            if lock.name=='Twist':
                # The lower turns enter the knot just above the pinna.
                # Fold the outer loop in and up among the adjacent folds.
                loop = root*ramp((-x-65.)/30.)*ramp((56.-z)/28.)
                arc = np.exp(-((y-37.)/36.)**2)
                lift = np.clip((z[:,0:1]-25.)*.44,-4.,4.)
                x += loop*arc*10.4
                z += loop*arc*(14.3+lift)
        elif key=='mara':
            # The high knot is off centre. Shorter lengths rise towards
            # the band while the ringlets below the radio still hang free.
            height = ramp((z-23.)/54.)
            upper = ramp((z-89.)/50.)*ramp((x-6.)/54.)
            curl = ramp((abs(x)-58.)/43.)
            knot = height*curl*np.where(x<0.,2.74,-12.18)
            x += root*(knot-6.16*upper)
            z -= root*upper*6.28
            loop = root*ramp((y+3.)/46.)*ramp((-x-29.)/49.)*ramp((z+28.)/76.)
            y += loop*(21.+14.1*height)
            z += loop*(8.+8.6*height)
        elif key=='captain':
            # The broad silver returns around each ear are flatter at
            # their ends. Leave the measured outward curl above the eye.
            side = ramp((abs(x)-76.)/34.)*ramp((z+15.)/44.)
            height = np.exp(-((z-76.)/30.)**2)
            x += root*side*np.where(x<0.,3.35+2.94*height,-4.05-1.7*height)
            ear = root*ramp((-x-66.)/31.)*ramp((y+74.)/56.)*ramp((z+12.)/55.)
            y += ear*19.7
            z += ear*12.3
        else:
            if lock.name not in ('Coils','Twists','Wisps'):
                continue
            # Shorten only the exposed crown of the pilot's crop. Keep
            # every root, bend and hairline intact.
            top = ramp((z-74.)/48.)
            z -= 4.15*root*top
            side = root*ramp((-x-58.)/30.)*ramp((z-24.)/49.)
            x += side*(1.93-3.74*ramp((y+11.)/27.))
            y += side*4.27
        relax_bends(p,coiled=key=='malik')
        scalp.tension(lock,origin+p*.001)
        if key=='sophia' and lock.name in ('Parting','Silk'):
            # Lift the far crossing over the upper helix. Two adjacent
            # knots can be clear yet the segment between them cuts the ear.
            x,y,z = np.moveaxis((lock.points-origin)*1000.,-1,0)
            helix = ramp((x-64.)/15.)*np.exp(-((y+20.)/16.)**2-((z-5.)/14.)**2)
            lock.points[...,0] += .0028*root*helix
            lock.points[...,2] += .0061*root*helix


def brow_curls(p,t,lock):
    """Fine roots turn up into the sweep. A few short curls escape below it."""
    rng = np.random.default_rng(1886)
    n,m = p.shape[:2]
    x,y,z = np.moveaxis(p,-1,0)
    free = ramp(t/.19)
    # Keep the dense growth together above the temples. Isolated tips
    # scattered all the way down the forehead would leave a stippled edge.
    edge = 78.7-.0113*(x-5.)**2-.41*np.maximum(0.,abs(x)-34.)
    arc = t*rng.uniform(6.5,11.4,(n,1))+rng.uniform(0.,6.28,(n,1))
    edge += 1.38*np.sin(.28*x)+1.62*np.sin(arc)+rng.normal(0.,1.76,(n,1))
    raise_by = np.maximum(0.,edge-z)*free
    z += raise_by+free*.74*np.sin(1.72*arc)
    y += .64*raise_by-free*(1.3+.96*np.cos(arc))
    lock.width *= rng.uniform(.85,1.24,n)*(.49+.51*ramp((z[:,0]-68.)/10.))
    # Each row describes the base and three turns on the convex forehead.
    # The short return at the fork is finer than the curls at the temple.
    rows = [
        [(8,78),(3,76),(-8,71),(-18,72),(-31,68)],
        [(7,78),(-1,75),(-8,73),(-16,69),(-33,68)],
        [(11,77),(6,76),(-1,71),(-11,70),(-14,67)],
        [(4,76),(-2,74),(-13,74),(-23,69),(-33,69)],
        [(-8,73),(-17,71),(-24,67),(-35,66),(-40,60)],
        [(-14,71),(-23,70),(-29,67),(-38,64),(-42,57)],
        [(-17,69),(-25,69),(-35,65),(-39,58),(-46,53)],
        [(7,78),(10,76),(16,73),(19,69),(24,70)],
        [(9,78),(13,75),(21,73),(27,68),(32,68)],
        [(10,76),(16,75),(26,71),(34,71),(39,65)],
        [(13,73),(22,74),(31,70),(35,63),(43,57)],
        [(14,74),(23,71),(34,70),(39,63),(41,56)],
        [(11,77),(10,74),(13,71),(12,68),(15,66)],
        [(8,77),(5,74),(10,72),(10,70),(7,68)],
        [(15,75),(12,75),(16,72),(25,72),(31,68)],
        [(14,73),(24,70),(33,65),(37,60),(42,53)],
        [(11,76),(19,74),(29,70),(36,64),(43,62)],
        [(16,73),(22,69),(27,69),(35,63),(40,56)],
        [(15,71),(20,68),(27,65),(31,61),(39,60)],
        [(-15,71),(-22,68),(-30,67),(-38,61),(-41,54)],
        [(-13,72),(-22,69),(-31,65),(-39,61),(-45,55)],
        [(-7,73),(-11,71),(-19,67),(-26,66),(-31,62)]
    ]
    roots = p[:,0].copy()
    used = np.zeros(n,bool)
    for rail in rows:
        profile = np.array(rail,float)
        d = np.linalg.norm(roots[:,[0,2]]-profile[0],axis=1)
        d[used] = np.inf
        cells = np.argsort(d)[:rng.integers(3,7)]
        used[cells] = True
        for j,index in enumerate(cells):
            a,b = (profile+rng.normal(0.,.47,profile.shape)).T
            # Lift the free length 2–5 mm off the rounded skin before
            # conforming the actual contact against the face triangles.
            depth = -98.5+.84*(b-74.)+.012*(b-74.)**2+.0105*a*a
            line = np.stack((a,depth,b),axis=-1)
            line[1:,1] += rng.normal(0.,.7,4)
            line[0] = roots[index]
            s = np.r_[0.,np.cumsum(np.linalg.norm(np.diff(line,axis=0),axis=-1))]
            extent = 1. if j==0 else rng.uniform(.64,.99)
            p[index] = CubicSpline(s,line,bc_type='natural')(s[-1]*t[0]*extent)
            lock.width[index] = 1.47 if j==0 else rng.uniform(.97,1.32)
    relax_bends(p)



def loose_bun(p,t,lock):
    """Small curls follow Mara's broad folds, with a few ends detaching."""
    seed = {'Crown':7426, 'Parting':7431}[lock.name]
    rng = np.random.default_rng(seed)
    n,m = p.shape[:2]
    fold = lock.name=='Crown'
    x,y,z = np.moveaxis(p,-1,0)
    # Leave the pin and temple contacts in place. Soften the long bends
    # in the bun first, before breaking the parallel rows into layers.
    if fold:
        free = ramp(t/.09)*(1.-ramp((t-.87)/.13))
        arc = gaussian_filter1d(p,1.88,axis=1,mode='nearest')
        p += .73*free[...,None]*(arc-p)
    else:
        free = ramp(t/.097)*ramp((z-36.)/42.)*ramp((80.-y)/58.)
    # Use a continuous oscillation in each strand's own plane. Its
    # orientation is fixed along the strand, even at sharp turns.
    a = unit(rng.normal(size=(n,1,3)))
    b = unit(np.cross(a,rng.normal(size=(n,1,3))))
    count = np.linalg.norm(np.diff(p,axis=1),axis=2).sum(1,keepdims=True)
    turns = np.minimum(count/rng.uniform(22.,47.,(n,1)),m*.145)
    phase = rng.uniform(0.,2.*np.pi,(n,1))
    twist = phase+turns*(2.*np.pi*t)+.9*np.sin(13.*t+.5*phase)
    curl = a*np.sin(twist)[...,None]+b*np.cos(twist)[...,None]
    # A minority separate from one loop and return to the neighbouring
    # one. Give those finer fibres more space at just one point.
    rank = rng.random((n,1))
    body = rng.uniform(.39,1.36,(n,1))
    bend = np.exp(-((t-rng.uniform(.21,.77,(n,1)))/.23)**2)
    escape = ramp((rank-.71)/.29)*bend
    outward = unit(p-([-12.,54.,133.] if fold else [0.,0.,34.]))
    pull = (body*(1.03 if fold else 1.79)+2.14*escape)[...,None]*curl
    pull += outward*(escape*(8.9 if fold else 8.2))[...,None]
    if fold:
        # Shift the crest of the upper loop toward the tie. Strands
        # stack on either side of it instead of lying in a flat band.
        arch = np.exp(-((x+34.)/21.)**2)*ramp((z-120.)/56.)
        z += free*(8.5*arch-2.1*np.cos(.118*x+.054*y))
    p += free[...,None]*pull
    if lock.width is None:
        lock.width = np.ones(n)
    variation = rng.uniform(.73,1.07,(n,1))-.35*ramp((rank-.68)/.32)
    if lock.name=='Parting':
        # The lowest rows follow the fork nearly upright before bending
        # over the temples. Show skin between their finer roots.
        low = ramp((84.-z[:,0:1])/8.4)
        departure = low*ramp(t/.051)*(1.-ramp((t-.079)/.13))
        z += departure*rng.uniform(2.3,9.8,(n,1))
        x += departure*rng.normal(0.,2.1,(n,1))
        y -= departure*rng.uniform(.5,3.4,(n,1))
        variation *= 1.-low*rng.uniform(.66,.93,(n,1))
    lock.width *= variation[:,0]
    relax_bends(p)


def cheek_ringlet(p,t,lock):
    """A narrow S around Mara's left cheek with two finer returns behind it.

    The guide follows the same length around the ear in both portraits.
    Its arc length sets the knot spacing. The final narrow twist slips
    back beneath the ear, where the longer curls lose their grip.
    """
    cheek = p[:,0,0]>0.
    guide = np.array([
        [51.6,-76.4,54.2],[59.8,-80.,37.],[64.,-80.,23.],[63.,-82.,10.],
        [63.,-87.,4.],[72.,-89.,-7.],[83.,-77.,-19.],[86.,-62.,-25.],
        [82.,-58.,-36.],[72.,-61.,-51.],[70.,-66.,-61.],
        [76.,-73.,-75.],[80.,-74.,-84.],[76.,-75.,-94.],[65.,-76.,-105.],
        [60.,-74.,-115.],[63.,-72.,-126.],[68.,-71.,-134.]])
    length = np.r_[0.,np.linalg.norm(np.diff(guide,axis=0),axis=1).cumsum()]
    path = CubicSpline(length/length[-1],guide,bc_type='natural')
    # Carry each existing family together through the return. The outer
    # accent locks untwist sooner than the dark core.
    rng = np.random.default_rng(65403)
    h = p[cheek]
    n = len(h)
    core = lock.exposure[cheek,None]<.51
    bright = lock.exposure[cheek,None]>1.44
    reach = np.clip((-h[:,-1,2:3]-84.)/33.,0.,1.)
    stop = .78+.19*reach+rng.normal(.0,.011,(n,1))
    stop += np.where(core,.026,-.033)
    u = t*stop
    q = path(u)
    # Preserve the fine irregularity shared by adjacent fibres. A few
    # families cast off from the upper turn to catch the golden edge light.
    guides,family = groups(h[:,[8,13,21]].reshape(n,-1),3.54)
    phase = rng.uniform(0.,2.*np.pi,(len(guides),1))[family]
    halo = np.where(core,.67,np.where(bright,3.21,5.18))
    rise = ramp(u/.25)*(.54+.46*ramp((u-.25)/.14))
    loop = phase+u*(12.9+1.33*np.sin(phase))+.84*np.sin(11.26*u)
    radius = halo*rise*(1.+.28*np.cos(10.2*u))
    q[...,0] += radius*np.sin(loop)
    q[...,1] += radius*np.cos(loop)+np.where(core,0.,3.7*rise)
    q[...,2] += radius*.38*np.sin(loop-1.74)
    jitter = h-np.median(h,axis=0,keepdims=True)
    jitter -= gaussian_filter1d(jitter,3.37,axis=1,mode='nearest')*.76
    q += (.57+.31*np.cos(phase))[...,None]*jitter
    p[cheek] += ramp(t/.13)[...,None]*(q-h)
    # These small clusters are fine individual filaments, including
    # those running through the brighter outer face of the curl.
    lock.width[cheek] *= np.where(core,.56,np.where(bright,.48,.77))[:,0]
    lock.exposure[cheek] *= np.where(bright,.78,np.where(core,1.21,.86))[:,0]
    nape = ramp(t/.19)*ramp((22.-p[~cheek,:,2])/39.)
    p[~cheek,:,0] -= 2.87*nape
    p[~cheek,:,2] -= 7.5*nape


def face_frame(key,p,t,lock,rng):
    name = lock.name
    x,y,z = np.moveaxis(p,-1,0)
    root = ramp(t/.19)
    if key=='mara' and name=='Flyaways':
        # Guide the lowest loose ends back into her curls. A sideways
        # arc across the bare forehead reads as a mark on the skin.
        edge = ramp((-y[:,0:1]-92.)/10.)*ramp((73.-z[:,0:1])/11.)
        near = edge*ramp((33.-abs(x[:,0:1]))/17.)
        z += near*root*(11.3+2.1*np.cos(9.*t))
        relax_bends(p)
    if key=='sophia' and name=='Halo':
        # Loose ends in front of the ear turn past the cheek. The loops
        # behind it remain on the other side of the pinna.
        front = (x[:,0]<-33.) & (y[:,0]<-48.) & (z[:,-1]<-15.)
        roll = root*ramp((13.-z)/39.)*ramp((y+53.)/29.)
        y[front] -= 19.63*roll[front]
        x[front] += 5.48*roll[front]
    if name in ('Parting','Silk','Sweep','Twist','Crown','Loops','Temples'):
        # Sophia's straight, pinned length follows a softer single arc. Mara's
        # tied curls roll over themselves and break up into a larger knot.
        curly = key=='mara'
        if name!='Temples':
            bundle(p,t,rng,7.1 if curly else 6.3,.39 if curly else .29,2.46 if curly else 1.37)
        if key=='sophia':
            high = ramp((z-64.)/36.)
            width = ramp((abs(x)-55.)/35.)
            side = np.sign(x)
            x += root*(2.1*width*side-3.61*high)
            z += root*(4.43*high-2.54*ramp((y-33.)/64.))
            # These straight strands are pulled backward over the ears.
            # Let the crown settle toward the part, keeping a modest loft.
            sweep = ramp((-y-26.)/47.)*ramp((z-40.)/32.)
            z -= root*3.83*sweep*np.sin(3.*t)
            if name in ('Parting','Silk','Sweep'):
                crown(p,t,name)
                if name in ('Silk','Parting'):
                    spread_part(p,t)
            if name=='Twist':
                # Reveal the pinned length below the tie in the turned view.
                part = root*ramp((y-24.)/45.)
                x -= part*(2.33+1.52*ramp((-x-20.)/52.))
                z -= 8.54*part
        else:
            high = ramp((z-91.)/43.)
            width = ramp((abs(x)-38.)/32.)
            x += root*(5.5*high+3.27*width*np.sign(x))
            z += root*(6.5*ramp((z-39.)/48.)-9.3*high)
            if name=='Parting':
                crest = root*ramp((-y-23.)/68.)*ramp((z-43.)/27.)
                z += 7.5*crest
                y += 3.5*crest
                x += 3.7*crest
            if name in ('Crown','Parting'):
                loose_bun(p,t,lock)
    elif name=='Loose curls':
        cheek_ringlet(p,t,lock)
    elif name in ('Fine hair','Fringe'):
        if key=='sophia':
            high = ramp((z-35.)/36.)
            x -= root*(2.2+1.82*high)
            z += root*(2.7*high-.92)
        else:
            z += 4.49*root*ramp((z-41.)/24.)
            y += 2.4*root
        # Keep the thin strands coherent where the broad locks separate.
        bundle(p,t,rng,3.2,.39,.44)
        if name=='Fine hair':
            edge_growth(key,p,t,lock,np.random.default_rng(4839))
            relax_bends(p)
        if key=='sophia':
            frame_fringe(p,t,lock)
        elif name=='Fine hair':
            brow_curls(p,t,lock)


class Scalp:
    """Protect the skin and ear contours when the larger locks are moved."""

    def __init__(self,neutral,triangles,key,origin):
        self.key,self.origin = key,origin
        a,b,c = np.moveaxis(neutral[triangles],1,0)
        self.centres = (a+b+c)/3.
        self.axes = unit(np.cross(b-a,c-a))
        self.lookup = cKDTree(self.centres)

    def tension(self,group,shape):
        """Shorten only the free span. Stop before pressing into the skull."""
        original = group.points
        shift = shape-original
        magnitude = np.linalg.norm(shift,axis=2)
        moving = magnitude>1.e-8
        if not moving.any():
            return
        distance,owner = self.lookup.query(original[moving],distance_upper_bound=.033)
        near = np.flatnonzero(np.isfinite(distance))
        cell = owner[near]
        from_skin = original[moving][near]-self.centres[cell]
        height = np.einsum('ij,ij->i',from_skin,self.axes[cell])
        # The superficial part of a fold can be pulled farther than its
        # root. A short transition keeps the bend continuous at contact.
        gain = np.ones(len(owner))
        inward = -np.einsum('ij,ij->i',shift[moving][near],self.axes[cell])
        pressure = np.maximum(.29*magnitude[moving][near],inward)
        gain[near] = ramp((height-.00034)/(1.51*pressure+.0004))
        limits = np.ones_like(magnitude)
        limits[moving] = gain
        rounded = gaussian_filter1d(limits,.98,axis=1,mode='nearest')
        original += np.minimum(limits,rounded)[...,None]*shift

    def trim(self,group):
        # A loose end may turn back into the head after fitting. Keep the
        # exposed arc and resample it before projecting the finer bends.
        p = group.points
        _,owner = self.lookup.query(p)
        height = np.sum((p-self.centres[owner])*self.axes[owner],axis=-1)
        t = np.linspace(0.,1.,p.shape[1])
        buried = height<-.004
        if group.name == "Halo":
            buried &= np.maximum.accumulate(height,axis=1)>.00036
        for index in np.flatnonzero(buried[:,4:].any(axis=1)):
            end = 4+np.flatnonzero(buried[index,4:])[0]
            p[index] = CubicSpline(t[:end],p[index,:end],bc_type='natural')(t*t[end-1])
        if group.name=='Halo':
            # Some old loops start under the scalp. Keep the exact original
            # first point and distribute the remaining knots over visible hair.
            _,owner = self.lookup.query(p)
            h = np.sum((p-self.centres[owner])*self.axes[owner],axis=-1)
            start = (h>.0003).argmax(axis=1)
            for index in np.flatnonzero(start>4):
                u = t[start[index]]
                visible = np.linspace(u,1.,len(t)-4)
                inside = np.linspace(p[index,0],p[index,start[index]],5)
                exposed = CubicSpline(t,p[index],bc_type='natural')(visible)
                p[index,:4] = inside[:4]
                p[index,4:] = exposed

    def around_radio(self,group):
        # Use the fitted profile in the same space as the conformed face.
        # Turn short temple hairs up over the cushion or in front of its lip.
        if self.key not in ('mara','sophia'):
            return
        points = group.points
        low = points.min(axis=(0,1))-self.origin
        if low[2]>.026:
            return
        if self.key=='mara':
            centre,sizes,edge = (-.016,-.016),(.0298,.0412),.070
        else:
            centre,sizes,edge = (-.024,-.023),(.0098,.0137),.067
        xy = (points[...,1:]-self.origin[1:]-centre)/sizes
        radius = np.linalg.norm(xy,axis=2)
        extent = ramp((-points[...,0]-edge)/.006)
        push = np.maximum(0.,1.-radius)*extent
        free = ramp(np.arange(points.shape[1])/3.)
        push *= free
        points[...,1:] += push[...,None]*unit(xy)*sizes
        # The case projects slightly beyond the cushion at the hinge.
        # Carry the same side locks forward around the silver settings.
        x,y,z = np.moveaxis((points-self.origin)*1000.,-1,0)
        if self.key=='mara':
            hinge = ramp((-x-74.)/7.)*ramp((-y-29.)/12.)*ramp((y+60.)/12.)
            front = 6.14*hinge*np.exp(-((z+35.)/17.)**2)
        else:
            plug = ramp((-x-63.)/6.)*ramp((-y-22.)/7.)*ramp((y+46.)/12.)
            stud = ramp((abs(x)-66.)/5.)*ramp((-y-15.)/7.)
            front = 4.47*plug*np.exp(-((z+29.)/10.)**2)
            front += 4.73*stud*np.exp(-((y+22.)/6.)**2-((z+44.)/9.)**2)
        points[...,1] -= .001*front*free

    def lift(self,group):
        self.around_radio(group)
        p = group.points
        n,m = p.shape[:2]
        flat = p.reshape(-1,3)
        distance,owner = self.lookup.query(flat,distance_upper_bound=.01)
        near = np.flatnonzero(np.isfinite(distance))
        cell = owner[near]
        outward = self.axes[cell]
        height = np.einsum('ij,ij->i',flat[near]-self.centres[cell],outward)
        delta = np.zeros_like(p)
        extra = np.clip(.00052-height,0.,.006)
        delta.reshape(-1,3)[near] = outward*extra[:,None]
        # Carry part of the lift into adjacent knots so that touching a
        # single point never leaves an abrupt kink in the strand.
        rounded = delta.copy()
        rounded[:,1:] += .23*delta[:,:-1]
        rounded[:,:-1] += .23*delta[:,1:]
        fidelity = ramp(np.arange(m)/min(3.,.18*m))
        p += (.43*delta+.57*rounded)*fidelity[None,:,None]


def respace(points,step):
    """A tight return can have two consecutive knots in one packed voxel."""
    n,m = points.shape[:2]
    lengths = np.linalg.norm(np.diff(points,axis=1),axis=-1)
    for i in np.flatnonzero(lengths.min(axis=1)<2.1*step):
        arc = np.r_[0.,np.cumsum(lengths[i])]
        keep = np.r_[True,lengths[i]>1.e-10]
        path = CubicSpline(arc[keep],points[i,keep],bc_type='natural')
        points[i] = path(np.linspace(0.,arc[-1],m))


def comb(key,origin,locks,attached,step,scalp):
    rng = np.random.default_rng(22952)
    for lock in locks:
        if lock.name in attached:
            continue
        # Match the packet precision used for the paired samples.
        if lock.silver is not None:
            lock.silver = np.rint(lock.silver*255.)/255.
        if lock.width is not None:
            lock.width = np.rint(lock.width*128.)/128.
        if lock.exposure is not None:
            lock.exposure = np.rint(lock.exposure*127.)/127.
        q = np.rint((lock.points-origin+.25)/step)
        p = q*(1000.*step)-250.
        t = np.linspace(0.,1.,p.shape[1])[None,:]
        if key=='captain':
            pewter(p,t,lock,rng)
        elif key=='malik':
            if lock.name=='Coils':
                corkscrews(p,t,rng)
            elif lock.name=='Hairline':
                # The short cropped edge continues the close fade. Keep
                # its tips pointing back into the larger coils.
                x,y,z = np.moveaxis(p,-1,0)
                band = ramp((-y-60.)/24.)*ramp((z-29.)/19.)
                z += 2.53*band*t
                y += 1.79*band*t
            if lock.name in ('Hairline','Coils','Twists'):
                # Short, densely packed curls absorb much of the front
                # light. Keep a stronger return along the upper contour.
                fade = ramp((-p[:,0,1]-32.)/58.)*ramp((102.-p[:,0,2])/28.)
                light = (.84-.29*fade) if lock.name!='Hairline' else (.73-.32*fade)
                lock.exposure = light if lock.exposure is None else lock.exposure*light
        else:
            face_frame(key,p,t,lock,rng)
        lock.points = p*.001+origin
        if lock.name=='Flyaways' or (key=='sophia' and lock.name=='Halo'):
            scalp.trim(lock)
        if (key=='sophia' and lock.name=='Halo') or lock.name in {'Loose curls','Coils','Fringe','Hairline','Temples','Crest','Feather','Waves',
                         'Flyaways','Twist','Silk','Crown','Parting','Fine hair'}:
            scalp.lift(lock)
        if lock.name in ('Waves','Coils'):
            respace(lock.points,step)

"""Frontal hairlines and the loose locks framing the face, drawn in ear space."""
import numpy as np
from scipy.interpolate import CubicSpline

from growth import Locks, hair


def border(key,q):
    x,y,z = np.moveaxis(q,-1,0)
    lowest = {
        'sophia': hair.lowest(-.054,.018,.022,.054,burn=.004),
        'mara': hair.lowest(-.058,.020,.030,.054),
        'malik': hair.FADE,
        'captain': hair.lowest(-.070,.022,.022,.062,burn=-.006),
    }[key](q)
    amplitude = {'sophia':.014,'mara':.013,'captain':.008,'malik':.003}[key]
    part = .008 if key=='sophia' else .016
    distance = np.abs(x-part)
    # Changes to the temple end before the ear, with a slightly broken part.
    cheek = hair.smooth((np.abs(x)-.028)/.033)
    front = hair.smooth((-.024-y)/.041)
    opening = amplitude*(1.-hair.smooth(distance/.040))
    wave = .0022*np.sin(x*215.+1.5)+.0013*np.sin(x*317.)
    inset = {'sophia': .010, 'mara': .010, 'malik': .005, 'captain': .009}[key]
    if key=='captain':
        opening += .006*(1.-cheek)
    if key=='sophia':
        # A broad, gently off-centre arc lies above her loose fringe.
        # The strands below it hang forward from the old part.
        opening += (.011+.009*hair.smooth(distance/.027))*(1.-cheek)
    if key=='mara':
        opening += .010*(1.-cheek)
    if key=='malik':
        # Roll the edge down on the outer thirds of the forehead. Avoid
        # making an abrupt inside corner where the fade takes over.
        corner = hair.smooth((np.abs(x)-.022)/.038)*hair.smooth((-.041-y)/.037)
        opening += .0176-.007*cheek-.0045*corner
        wave *= .18
    return lowest, front*(opening-inset*cheek+wave)


def revise(scalp, part, rng):
    """Change both the hairline and the lift over the head, keeping every root seated."""
    p = part.points
    key = scalp.b.key
    q = p - scalp.E
    start = q[:,0]
    t = np.linspace(0,1,p.shape[1])[None,:]
    lower, move = border(key,start)
    margin = start[:,2] - lower
    shift = move + rng.normal(0,.00086 if key=='malik' else .00214,len(p))
    shift *= 1.-hair.smooth((margin-.003)/.045)
    if key=='malik':
        shift *= .62
    if key=='captain':
        order = np.abs(start[:,0]-.017)
        if part.silver is not None:
            main = np.maximum(0.,1.-order/.032)
            keep = (rng.random(len(p))>.58+.22*main).astype(float)
            root = hair.smooth(t/.48)
            part.silver *= keep[:,None]*(.04+.62*root)
    # Gently increase the separation of the outer locks from the lay hair.
    height = scalp.dist(p)
    oriented = hair.smooth((q[...,2]+.010)/.072)
    side = hair.smooth((np.abs(q[...,0])-.044)/.035)
    if key=='sophia':
        puff = (-.12-.11*oriented-.08*side)*hair.smooth((.087-q[...,1])/.046)
    elif key=='mara':
        puff = (.02+.13*oriented-.12*side)*hair.smooth((.086-q[...,1])/.045)
    elif key=='captain':
        upper = hair.smooth((q[...,2]-.058)/.052)
        puff = -.48 + .49*side - .71*side*upper - .23*upper*(1.-side)
    else:
        middle = hair.smooth((q[...,2]-.011)/.042)*(1.-hair.smooth((q[...,2]-.066)/.047))
        # Shape the outline of a short temple fade in profile. At the
        # forward corner, dense coils should lie close to the forehead.
        temple = hair.smooth((-.027-q[...,1])/.043)
        puff = -.29*oriented+.61*side*middle-.71*side*middle*temple
        # A few longer clumps form the crest. Keep the finer coils close
        # to them to avoid a flat edge between the two lengths of hair.
        high = hair.smooth((q[...,2]-.079)/.038)*(1.-side)
        puff += high*(.16 if part.name=='Twists' else .09)
    height += np.maximum(height,0.)*puff
    moved = np.abs(shift)>.00036
    p[moved,:,2] += shift[moved,None]*(1.-hair.smooth(t/.47))
    if key=='malik':
        p[moved,:,2] += shift[moved,None]*hair.smooth(t/.47)
        if part.name in {'Coils','Twists'}:
            # Keep the larger coils behind the close, graduated fringe.
            # Their roots stay fixed while forward-facing tips turn back.
            local = p-scalp.E
            low,change = border(key,local)
            turn = hair.smooth((-.044-local[...,1])/.029)*hair.smooth(t/.2)
            edge = np.maximum(0.,low+.62*change+.005-local[...,2])
            p[...,2] += .83*turn*edge
            p[...,1] += .33*turn*edge
    p[:] = scalp.lay(p,height)


def part_roots(scalp,m):
    """Overlap the roots at the part, then fan out into the face-framing hair."""
    rng = np.random.default_rng(7038)
    t = np.linspace(0.,1.,m)
    curly = scalp.b.key=='mara'
    count = 18 if curly else 33
    for side in (-1.,1.):
        for j in range(count):
            h = (j+rng.random())/count
            if curly:
                h = .19+.87*h
            else:
                # The shorter roots at the top overlap those from the
                # opposite half just as the hair turns towards the crown.
                h = .31+h*1.03
            x = rng.normal(5.4 if curly else 3.1,3.4)
            path = np.array([[x-side*5,-101+20*h,60+24*h],
                             [x,-112+13*h,59+26*h],
                             [x+side*8,-113+10*h,56+25*h],
                             [x+side*17,-112+8*h,51+22*h],
                             [x+side*28,-104,43+21*h],
                             [x+side*39,-96,34+19*h],
                             [x+side*49,-85,22+18*h],
                             [x+side*56,-67,11+18*h]],dtype=float)
            if curly:
                path[:,2] += [13.,15.,16.,18.,18.,18.,18.,17.]
                path[:,0] += side*np.array([0.,1.,3.,6.,7.,4.,2.,0.])
            else:
                path[:,0] -= side*hair.smooth((h-.86)/.37)*np.array([3.,3.,4.,1.,0.,0.,0.,0.])
                path[:,2] += np.array([2.,3.,5.,8.,13.,16.,13.,6.])
            axis = CubicSpline(np.linspace(0.,1.,len(path)),path)(t)
            axis += hair.noise(rng,1,m,2.22 if curly else 1.48,3)[0]
            n = int(rng.integers(12,24))
            family = axis[None]+rng.normal(0.,1.22,(n,1,3))+hair.noise(rng,n,m,.56,3)
            points = scalp.E + .001*family
            height = np.clip(scalp.dist(points),.0026,.0072)
            lifted = scalp.lay(points,height*hair.smooth(t/.16))
            yield hair.trim(lifted,rng.uniform(.39,.86,n))


def temple_curls(scalp,m):
    """Trace small arcs over Mara's outer hairline towards each pinna."""
    rng = np.random.default_rng(71849)
    t = np.linspace(0.,1.,m)
    for side in (-1.,1.):
        for i in range(24):
            f = (i+rng.random())/24.
            start = rng.uniform(7.,16.)
            path = np.array([[start,-91,67],[start+9,-100,69],[29,-99,64],
                             [39,-96,61],[45,-93,55],[47,-91,48],
                             [49,-89,40],[55,-85,33],[57,-80,25]],dtype=float)
            path[:,2] += (f-.49)*np.array([16,21,22,18,15,13,12,11,10])
            path[:,0] = side*(path[:,0]+rng.normal(0.,1.4))
            axis = CubicSpline(np.linspace(0.,1.,len(path)),path)(t)
            axis += hair.noise(rng,1,m,1.87,3)[0]
            n = int(rng.integers(6,16))
            points = scalp.E + .001*hair.rope(rng,axis,n,rng.uniform(.92,2.3),.58,tip=.34)
            level = np.clip(scalp.dist(points),.0016,.0066)
            lifted = scalp.lay(points,level*hair.smooth(t/.16))
            yield hair.trim(lifted,rng.uniform(.51,.97,n))


def baby_hair(scalp,rng):
    """Soft broken hair at the part, running ahead of the pinned-up length."""
    groups = []
    curly = scalp.b.key=='mara'
    m = 26
    t = np.linspace(0.,1.,m)
    for side in (-1,1):
        for j in range(29 if curly else 37):
            f = rng.random()
            count = rng.integers(5,22)
            # Strands leave the part in small families with irregular gaps.
            top = rng.uniform(70.,86.)
            x = rng.normal(7.,4.2)
            c = [[x,-94.,top,0.],
                 [x+side*(3+f*11),-97.,top-4.+f*8,3.],
                 [x+side*(12+f*11),-99.,48.+f*13,5.],
                 [x+side*(24+f*10),-94.,36.+f*15,5.],
                 [x+side*(37+f*11),-84.,25.+f*16,6.],
                 [side*(57+f*5),-72.,8.+f*13,6.],
                 [side*71,-47.,-6.+f*12,4.]]
            path = CubicSpline(np.linspace(0,1,len(c)),c)(t)
            path[:,2] += 7.
            if curly:
                # The shorter ends break into an S where they leave the knot.
                path[:,0] += 9.+3.1*np.sin(11.*t+rng.uniform(0.,6.28))
                path[:,2] += 11.8+2.2*np.sin(14.*t+rng.uniform(0.,6.28))
                path[:,3] *= 1.28
            else:
                path[:,2] += 8.4*hair.smooth(t/.26)*(1.-hair.smooth((t-.56)/.39))
            points = path[None,:,:3]+hair.noise(rng,1,m,2.38,3)
            points = points+rng.normal(0.,1.81,(count,1,3))+hair.noise(rng,count,m,.58,2)
            surface = scalp.E + points*.001
            lift = np.maximum(path[:,3][None]+rng.normal(0.,1.33,(count,1)),0.)*.001
            pts = scalp.lay(surface,lift*hair.smooth(t/.12))
            stop = rng.uniform(.35,.78,count) if curly else rng.uniform(.43,1.,count)
            groups.append(hair.trim(pts,stop))
    outer = sum(map(len,groups))
    groups.extend(part_roots(scalp,m))
    if curly:
        groups.extend(temple_curls(scalp,m))
    points = np.concatenate(groups)
    width = None
    if not curly:
        # Leave gaps between the small groups framing the forehead.
        # At the centre part the inner roots are the thinnest.
        width = np.full(len(points),.78)
        width[outer:] = .38+.26*hair.smooth((np.abs(points[outer:,-1,0])-.012)/.033)
    return Locks('Fine hair',points,hair.TAPER(m,3.44e-5,.08),width=width)


def cheek_curl(side,long):
    if side<0:
        guide = [[40,-89,68],[47,-91,53],[55,-86,40],[62,-82,31],
                 [61,-85,21],[58,-88,11],[60,-87,-2],[67,-81,-13],
                 [70,-77,-26],[67,-76,-40],[65,-76,-52],[67,-71,-62]]
        if long:
            guide += [[66,-74,-73],[62,-80,-83],[56,-84,-92],[51,-86,-102],
                      [53,-84,-112],[58,-75,-122],[57,-69,-128]]
        return guide
    return [[48,-86,55],[56,-82,41],[62,-81,30],[61,-82,15],
            [60,-83,5],[62,-82,-4],[70,-75,-13],[78,-71,-18],
            [84,-66,-26],[83,-62,-37],[78,-59,-47],[74,-55,-60],
            [76,-51,-73],[83,-51,-90],[85,-52,-102],[81,-53,-113]]


def loose_paths(head, rng):
    """Broken tendrils beside the eye and around the jaw. Anchor in the sweep."""
    curly = head.key=='mara'
    groups = []
    m = 39
    t = np.linspace(0.,1.,m)
    for side in (-1.,1.):
        for j in range(6):
            long = j==0
            if curly:
                guide = cheek_curl(side,long)
                if j>=2:
                    guide = [[54,-71,55],[62,-69,35],[69,-62,22],[72,-62,9],
                             [70,-63,-6],[76,-58,-15],[81,-53,-25],[79,-50,-39],
                             [73,-52,-53],[71,-56,-62],[73,-58,-68]]
            else:
                guide = [[51,-73,51],[60,-69,34],[65,-56,15],[67,-47,-2],
                         [68,-46,-16],[66,-43,-36],[61,-44,-54],[56,-45,-69]]
                if long and side<0:
                    # The single loose strand rests in front of the pinna,
                    # turns toward the jaw and rolls back out at the neck.
                    guide = [[65,-60,23],[71,-59,8],[73,-56,-5],[70,-56,-20],
                             [68,-56,-35],[65,-53,-49],[64,-51,-64],[62,-48,-77],
                             [54,-47,-89],[47,-46,-99],[44,-44,-110],[46,-42,-123],
                             [51,-34,-136],[59,-31,-150],[65,-29,-159],[70,-27,-165]]
            path = np.array(guide,dtype=float)
            path[:,0] *= side
            curve = CubicSpline(np.linspace(0.,1.,len(path)),path)(t)
            curve += hair.noise(rng,1,m,1.4 if curly else 2.0,2)[0]
            curve[:,0] += side*rng.normal(0,1.25)
            if not curly:
                curve[:,1] += rng.uniform(-8.,-1.)
            if side>0 and curly and j>1:
                curve[:,0] += t*8.5
            n = (44 if long else rng.integers(12,20)) if curly else (11 if long else rng.integers(9,20))
            d = rng.normal(0,.64 if curly else .67,(n,1,3))
            points = (curve[None]+d+hair.noise(rng,n,m,.44,2))*.001+head.origin
            trim = (.89,1.) if long else (.48,.9)
            if side<0 and long and not curly:
                trim = (.944,1.)
            if side<0 and not long and not curly:
                # A single wisp reaches the neck on the communicator side.
                trim = (.22,.45)
            groups.append(hair.trim(points,rng.uniform(*trim,n)))
    return Locks('Face tendrils',np.concatenate(groups),hair.TAPER(m,4.62e-5,.26))

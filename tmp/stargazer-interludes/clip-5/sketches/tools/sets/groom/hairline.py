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
    amplitude = {'sophia':.011,'mara':.010,'captain':.008,'malik':.013}[key]
    part = .008 if key=='sophia' else .016
    distance = np.abs(x-part)
    # Changes to the temple end before the ear, with a slightly broken part.
    cheek = hair.smooth((np.abs(x)-.028)/.033)
    front = hair.smooth((-.024-y)/.041)
    opening = amplitude*(1.-hair.smooth(distance/.040))
    wave = .0022*np.sin(x*215.+1.5)+.0013*np.sin(x*317.)
    inset = {'sophia': .010, 'mara': .010, 'malik': .005, 'captain': .009}[key]
    if key=='captain':
        opening += .010*(1.-cheek)
    if key=='sophia':
        opening += .004*(1.-cheek)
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
    shift = move + rng.normal(0,.00214,len(p))
    shift *= 1.-hair.smooth((margin-.003)/.045)
    if key=='malik':
        shift *= .62
    if key=='captain':
        order = np.abs(start[:,0]-.017)
        if part.silver is not None:
            main = np.maximum(0.,1.-order/.032)
            keep = (rng.random(len(p))>.22+.25*main).astype(float)
            part.silver *= keep[:,None]
    # Gently increase the separation of the outer locks from the lay hair.
    height = scalp.dist(p)
    oriented = hair.smooth((q[...,2]+.010)/.072)
    side = hair.smooth((np.abs(q[...,0])-.044)/.035)
    if key=='sophia':
        puff = (.01+.39*oriented-.04*side)*hair.smooth((.087-q[...,1])/.046)
    elif key=='mara':
        puff = (.26+.60*oriented+.24*side)*hair.smooth((.086-q[...,1])/.045)
    elif key=='captain':
        puff = -.48 + .40*side
    else:
        puff = -.19*oriented + 1.08*side*hair.smooth((q[...,2]-.016)/.056)
    height += np.maximum(height,0.)*puff
    moved = np.abs(shift)>.00036
    p[moved,:,2] += shift[moved,None]*(1.-hair.smooth(t/.47))
    if key=='malik':
        p[moved,:,2] += shift[moved,None]*hair.smooth(t/.47)
    p[:] = scalp.lay(p,height)


def swept_locks(scalp, rng):
    """Parted hair rolls over the brow and folds into the tie above each ear."""
    key = scalp.b.key
    curly = key=='mara'
    # A section from the low hairline to the crown. Local x, y, z and lift in mm.
    lower = np.array([
        [5,-94,69,0],[13,-101,66,4],[29,-97,56,7],[46,-84,39,7],
        [60,-66,20,7],[73,-45,6,6],[76,-26,-3,4],[78,-9,9,6],
        [77,17,17,7],[62,47,25,7],[36,73,43,5],[7,82,62,4]],dtype=float)
    crown = np.array([
        [5,-16,109,1],[13,-19,120,13],[28,-20,119,22],[46,-21,113,27],
        [59,-18,92,29],[66,-10,82,30],[75,4,77,28],[73,17,77,27],
        [63,39,73,25],[47,59,70,20],[31,73,66,13],[7,82,62,4]],dtype=float)
    if not curly:
        # The crown slopes down to the chignon just behind and above the pinna.
        tail = [[4,3,0],[8,7,-2],[11,12,-10],[10,15,-26],[5,14,-46]]
        lower[4:9,2] += [5,10,18,12,7]
        lower[7:,:3] += tail
        crown[7:,:3] += tail
    if curly:
        lower[:,2] += np.array([7,9,10,14,19,24,22,21,17,12,20,35])
        crown[:,2] += np.linspace(6,28,len(crown))
        lower[:,1] += np.linspace(-5,-24,len(lower))
        crown[:,1] += np.linspace(-3,-24,len(crown))
    m = 37
    t = np.linspace(0,1,m)
    path = []
    levels = []
    for side in (-1.,1.):
        for index in range(65):
            # Fewer roots at the very edge leave room for the loose, shorter hair.
            s = ((index+rng.random())/65)**.92
            controls = lower*(1.-s)+crown*s
            controls[:,0] = controls[:,0]*side
            controls[:5,0] += np.linspace(7,0,5)
            controls[:3,0] += np.array([-3.4,-1.,0.])*side
            controls[:4,2] += np.linspace(rng.normal(-1.3,3.8),0.,4)
            controls[:,3] *= rng.uniform(.76,1.12)
            controls[2:9,1] += np.linspace(rng.normal(.1,4.2),0.,7)
            controls[:6,1] += rng.uniform(-3.,3.)
            smooth = CubicSpline(np.linspace(0.,1.,len(controls)),controls)(t)
            count = int(rng.integers(39,96))
            axis = smooth[:,:3]+hair.noise(rng,1,m,2.72,3)[0]
            # Inner roots are fine. Ends converge on the binding, leaving the ear clear.
            clump = hair.noise(rng,count,m,.68,2)
            spread = rng.normal(0.,(2.41,2.92,2.86),(count,1,3))
            points = axis[None]+clump+spread
            lift = np.maximum(0.,smooth[:,3]+rng.normal(0,1.81)+rng.normal(0,1.14,(count,1)))
            lift *= hair.smooth(t/.063)
            lift += hair.noise(rng,count,m,.45)[:,:,2]
            path.append(points)
            levels.append(lift)
    centre = scalp.E + np.concatenate(path)*.001
    pts = scalp.lay(centre,np.concatenate(levels)*.001)
    if curly:
        ln = np.linalg.norm(np.diff(pts,axis=1),axis=-1).sum(1)
        pts = hair.coil(pts,rng.uniform(.001,.0025,len(pts)),ln/.028,rng.uniform(0,6.28,len(pts)))
    return Locks('Parting',pts,hair.TAPER(m,4.75e-5,.65))


def baby_hair(scalp,rng):
    """Soft broken hair at the part, running ahead of the pinned-up length."""
    groups = []
    m = 26
    t = np.linspace(0.,1.,m)
    for side in (-1,1):
        for j in range(37):
            f = rng.random()
            count = rng.integers(5,22)
            # Strands leave the part in small families with irregular gaps.
            top = rng.uniform(61.,82.)
            x = rng.normal(7.,4.2)
            c = [[x,-94.,top,0.],
                 [x+side*(3+f*11),-97.,top-4.+f*8,3.],
                 [x+side*(12+f*11),-99.,48.+f*13,5.],
                 [x+side*(24+f*10),-94.,36.+f*15,5.],
                 [x+side*(37+f*11),-84.,25.+f*16,6.],
                 [side*(57+f*5),-72.,8.+f*13,6.],
                 [side*71,-47.,-6.+f*12,4.]]
            path = CubicSpline(np.linspace(0,1,len(c)),c)(t)
            path[:,2] += 4.
            points = path[None,:,:3]+hair.noise(rng,1,m,2.38,3)
            points = points+rng.normal(0.,1.81,(count,1,3))+hair.noise(rng,count,m,.58,2)
            surface = scalp.E + points*.001
            lift = np.maximum(path[:,3][None]+rng.normal(0.,1.33,(count,1)),0.)*.001
            pts = scalp.lay(surface,lift*hair.smooth(t/.12))
            groups.append(hair.trim(pts,rng.uniform(.43,1.,count)))
    return Locks('Fine hair',np.concatenate(groups),hair.TAPER(m,3.44e-5,.08))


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
                guide = [[40,-89,68],[47,-91,53],[55,-86,40],[62,-82,31],
                         [61,-85,21],[58,-88,11],[60,-87,-2],[67,-81,-13],
                         [70,-77,-26],[67,-76,-40],[65,-76,-52],[67,-71,-62]]
                if j>=2:
                    guide = [[54,-71,55],[62,-69,35],[69,-62,22],[72,-62,9],
                             [70,-63,-6],[76,-58,-15],[81,-53,-25],[79,-50,-39],
                             [72,-52,-53],[65,-56,-70],[57,-62,-84],[52,-67,-96],
                             [54,-67,-106],[60,-61,-119]]
            else:
                guide = [[51,-73,51],[60,-69,34],[65,-56,15],[67,-47,-2],
                         [68,-46,-16],[66,-43,-36],[61,-44,-54],[56,-45,-69]]
                if long and side<0:
                    guide = [[61,-56,22],[67,-52,4],[68,-46,-25],[64,-45,-48],
                             [58,-43,-71],[49,-43,-96],[45,-44,-127],[45,-46,-149]]
            path = np.array(guide,dtype=float)
            path[:,0] *= side
            curve = CubicSpline(np.linspace(0.,1.,len(path)),path)(t)
            curve += hair.noise(rng,1,m,1.4 if curly else 2.0,2)[0]
            curve[:,0] += side*rng.normal(0,1.25)
            if not curly:
                curve[:,1] += rng.uniform(-4.,7.)
            if side>0 and curly and j>1:
                curve[:,0] += t*8.5
            n = (36 if long else rng.integers(11,21)) if curly else (13 if long else rng.integers(7,14))
            d = rng.normal(0,.64 if curly else .67,(n,1,3))
            points = (curve[None]+d+hair.noise(rng,n,m,.44,2))*.001+head.origin
            groups.append(hair.trim(points,rng.uniform(.48,.9,n) if not long else rng.uniform(.89,1.,n)))
    return Locks('Face tendrils',np.concatenate(groups),hair.TAPER(m,4.28e-5,.17))

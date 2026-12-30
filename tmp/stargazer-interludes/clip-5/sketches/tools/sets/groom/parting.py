"""Folds between the visible part and each tie, in ear-relative millimetres.

The rails go from the shortest hair above the ear to the crown. They are
independent on both sides so each part and the weight of the roll can lean.
"""
import numpy as np
from scipy.interpolate import CubicSpline
from growth import Locks, hair
from chignon import strand_family


SOPHIA_RIGHT = [
    [[0,-99,74],[-15,-104,73],[-38,-97,58],[-51,-82,43],[-62,-64,29],[-70,-44,21],
     [-77,-22,17],[-83,5,23],[-86,37,36]],
    [[2,-92,83],[-16,-96,80],[-38,-93,70],[-57,-78,58],[-73,-57,43],[-83,-34,32],
     [-90,-4,28],[-94,18,35],[-92,40,55]],
    [[4,-77,97],[-17,-87,96],[-38,-81,89],[-57,-66,81],[-71,-49,69],[-83,-24,56],
     [-92,0,46],[-96,23,59],[-89,41,65]],
    [[6,-59,109],[-15,-67,113],[-39,-63,109],[-55,-51,102],[-68,-36,92],[-77,-18,80],
     [-85,4,73],[-91,24,69],[-89,41,77]],
    [[8,-44,120],[-12,-49,128],[-27,-43,129],[-39,-34,128],[-57,-26,119],[-72,-9,105],
     [-78,12,101],[-84,29,93],[-80,47,86]]]
SOPHIA_LEFT = [
    [[3,-100,72],[17,-106,69],[33,-98,59],[49,-82,42],[60,-64,32],[68,-41,20],
     [78,-20,16],[90,5,24],[88,34,37]],
    [[4,-92,85],[21,-95,80],[46,-90,65],[65,-74,47],[74,-53,37],[83,-30,33],
     [92,-5,32],[95,18,40],[97,42,51]],
    [[6,-76,98],[26,-88,92],[49,-80,78],[66,-66,63],[76,-53,50],[88,-27,40],
     [95,-5,41],[100,18,58],[97,36,66]],
    [[8,-59,111],[27,-68,110],[52,-60,101],[64,-53,85],[81,-34,73],[89,-18,61],
     [97,4,58],[100,24,68],[97,41,77]],
    [[8,-45,118],[28,-50,126],[41,-44,123],[59,-36,113],[73,-26,100],[86,-9,90],
     [94,9,77],[98,28,73],[95,45,70]]]
MARA_RIGHT = [
    [[5,-94,81],[-12,-98,78],[-30,-90,74],[-42,-78,60],[-52,-68,50],[-66,-49,42],
     [-79,-22,32],[-88,2,32],[-95,24,52]],
    [[5,-86,92],[-16,-91,93],[-32,-80,85],[-50,-66,73],[-63,-56,59],[-77,-36,52],
     [-89,-15,47],[-95,10,53],[-100,34,76]],
    [[9,-65,108],[-15,-73,108],[-36,-70,98],[-53,-56,90],[-68,-47,74],[-83,-29,62],
     [-90,-9,60],[-97,14,76],[-96,38,93]],
    [[12,-46,124],[-8,-54,125],[-31,-50,124],[-53,-43,111],[-65,-31,101],[-77,-19,92],
     [-87,0,88],[-97,21,100],[-98,38,120]],
    [[14,-26,140],[-9,-38,139],[-29,-32,137],[-48,-28,132],[-66,-13,114],[-77,0,103],
     [-86,19,105],[-96,35,126],[-89,54,150]]]
MARA_LEFT = [
    [[7,-94,81],[24,-98,79],[41,-90,71],[53,-78,57],[62,-68,42],[72,-49,31],
     [82,-22,24],[90,2,23],[93,24,48]],
    [[8,-86,92],[26,-91,92],[44,-80,86],[64,-66,74],[71,-56,58],[81,-36,43],
     [88,-15,37],[98,10,48],[98,34,69]],
    [[11,-65,108],[30,-73,109],[50,-70,97],[67,-56,85],[79,-47,72],[86,-29,62],
     [94,-9,61],[103,14,76],[97,38,93]],
    [[14,-46,124],[32,-54,124],[50,-50,119],[66,-43,109],[77,-31,99],[86,-19,93],
     [94,0,89],[97,21,95],[91,38,120]],
    [[16,-26,140],[31,-38,138],[50,-32,134],[65,-28,122],[74,-13,116],[83,0,108],
     [88,19,106],[85,35,127],[77,54,151]]]


def folded_guide(rails,h,t,side,curly,rng):
    controls = rails(h)
    if curly:
        tail = [[78.*side,58.,112.+31.*h],[56.*side,66.,140.],[6.,67.,138.]]
    else:
        tail = [[75.*side,64.,29.+39.*h],[50.*side,83.,18.+31.*h],[-12.,92.,25.]]
    path = np.vstack((controls,tail))
    arc = CubicSpline(np.linspace(0.,1.,len(path)),path)(t)
    # A lock rises from the part, rolls over the temple, and is gathered
    # at the back. Its neighbours share the crest but break at the edges.
    phase = 6.28*h*4.31 + .66*side + 1.33*np.sin(11.9*h+side)
    wave = np.sin(t*11.4 + phase)
    curl = 1.0 if curly else .68
    slack = hair.smooth(t/.18)
    arc[:,2] += (5.7*wave+5.1*np.sin(t*17.1+side))*slack*curl
    arc[:,1] -= (6.2*np.cos(phase)+2.4*np.sin(21.*t+phase))*slack
    arc[:,0] += side*(2.9*wave+rng.normal(0.,1.6))*slack
    crest = hair.smooth((h-.39)/.54)*np.exp(-((t-.27)/.28)**2)
    if curly:
        # The tied hair rises *behind* the forehead. Its silhouette comes
        # from the knot, with just a loose, lower roll at the temples.
        arc[:,2] -= (9.1-2.4*side)*crest
        arc[:,1] += 12.8*crest
        arc[:,2] += 5.2*hair.smooth((.29-h)/.21)*np.exp(-((t-.18)/.23)**2)
        arc[:,2] += 4.8*hair.smooth((.32-h)/.26)*np.sin(7.*t)
    else:
        # Sophia's parted hair fans sideways as soon as it leaves the
        # scalp. Carry some of the crown out over each temple.
        shoulder = np.exp(-((t-.34)/.235)**2)
        arc[:,2] -= 6.2*crest
        arc[:,1] += 3.3*crest
        arc[:,0] += side*slack*(6.2*crest-shoulder*(2.7+2.1*side))
        # Rise gently from the part before falling diagonally toward
        # each eye. A low ledge here casts a straight line on the fringe.
        arc[:,2] += hair.smooth((.38-h)/.30)*(4.2+4.7*np.sin(6.8*t))*(1.-hair.smooth((t-.28)/.25))
    arc += hair.noise(rng,1,len(t),3.14*curl,4)[0]
    # Untie the lower edge in small groups instead of cutting across the brow.
    fall = (1.-hair.smooth(h/.27))
    offset = np.sin(9.*t+phase)*(6.7 if curly else 4.6)+(3. if curly else .64)
    arc[:,2] += fall*offset
    arc[:,0] += side*fall*2.1*np.sin(t*12.+phase)
    return arc,.94+.43*np.cos(phase)+.2*np.sin(41.*phase)


def temple_sweep(scalp,rng):
    """Shorter hair follows the fold of the ear under the pinned length."""
    # The low rail falls forward of the pinna, then rises over its rim.
    low = np.array([[56,-69,25],[65,-53,10],[71,-42,3],[73,-33,-1],
                    [75,-25,0],[78,-17,6],[80,-8,10],[81,5,12],
                    [80,18,12],[79,34,18],[76,46,24]],dtype=float)
    high = np.array([[53,-74,47],[63,-69,43],[72,-59,38],[76,-49,32],
                     [80,-36,28],[84,-20,29],[86,-4,31],[88,16,34],
                     [89,38,42],[84,51,47],[74,65,43]],dtype=float)
    curly = scalp.b.key=='mara'
    if curly:
        low[:,0] += 2.
        high[:,0] += 2.
    rows = []
    m = 31
    t = np.linspace(0.,1.,m)
    for side in (-1.,1.):
        for i in range(38):
            h = (i+rng.random())/38.
            path = low*(1.-h)+high*h
            path[:,0] *= side
            axis = CubicSpline(np.linspace(0.,1.,len(path)),path)(t)
            axis += hair.noise(rng,1,m,1.71 if curly else 1.16,3)[0]
            count = int(rng.integers(23,51))
            family = strand_family(rng,axis,count,rng.uniform(1.25,2.7),.16,.36)
            if side<0 and curly:
                # Lift the low ends around the transducer cushion.
                depth = (family[:,:,1]+13.)/29.
                rim = 14.*np.maximum(0.,1.-depth*depth)
                family[:,:,2] = np.maximum(family[:,:,2],rim-1.+rng.normal(0.,1.48))
            rows.append(family)
        # Very fine hairs alongside the ear turn in both directions. Most
        # disappear into the pinned length and a few rest on the cheek.
        for i in range(49):
            h = rng.uniform(0.,1.)
            drop = 3.+14.*h
            guide = np.array([[56,-75,35],[62,-67,22],[67,-56,12],
                              [70,-45,7],[71,-38,4],[72,-32,2],
                              [73,-28,1],[74,-26,0]],dtype=float)
            if i%3:
                guide[5:,:] = [[73,-29,4],[74,-23,8],[76,-17,12]]
            guide[:,2] -= drop*np.array([.21,.58,.72,.92,1.,1.06,1.28,1.52])
            guide[:,1] -= rng.uniform(-2.,8.)
            guide[:,0] += (2. if curly else 0.) + rng.uniform(-1.,1.6)
            guide[:,0] *= side
            axis = CubicSpline(np.linspace(0.,1.,len(guide)),guide)(t)
            axis += hair.noise(rng,1,m,2.52,3)[0]
            n = 2+int((1.-h)**2*rng.integers(6,17))
            rows.append(strand_family(rng,axis,n,1.84,.22,.61))
    pts = scalp.E + np.concatenate(rows)*.001
    height = np.maximum(.00065,scalp.dist(pts))*hair.smooth(t/.066)
    pts = scalp.lay(pts,height)
    return Locks('Temples',pts,hair.TAPER(m,4.35e-5,.34))


def crown_crossings(rng,curly,m):
    """Short strands turn back over the part and hide the fastening."""
    t = np.linspace(0.,1.,m)
    for i in range(42):
        side = 1. if i%2 else -1.
        x = rng.uniform(2.,11.)
        a = rng.uniform(.51,1.22)
        path = np.array([[x,-77.,85.],[x-3.*side,-70.,97.],
                         [x-6.*side,-57.,117.],[x,-37.,132.],
                         [x+17.*a*side,-15.,135.],[x+39.*a*side,13.,128.],
                         [x+57.*a*side,29.,107.],[x+53.*a*side,49.,83.],
                         [x+32.*a*side,75.,64.]])
        if curly:
            path[:,1] += np.linspace(4.,28.,len(path))
            path[:,2] += [0.,1.,2.,3.,4.,6.,25.,40.,67.]
        else:
            # Comb the front *across* the forehead and pin it on the
            # side. Only the back few rows turn over the top of the head.
            f = (i//2)/20.
            low = np.array([[0,-97,67],[9,-105,66],[21,-107,61],[34,-101,53],
                            [47,-89,40],[58,-72,28],[68,-48,14],[76,-18,4],[75,15,9]])
            high = np.array([[0,-59,105],[11,-65,112],[24,-63,115],[39,-56,112],
                             [54,-39,106],[66,-18,96],[71,8,84],[67,29,71],[55,58,60]])
            path = low+f*(high-low)
            path[:,0] = 6.+side*(path[:,0]+rng.uniform(-2.5,3.))
            path[:,1] += (a-.94)*8.
            path[:,2] += (x-6.)*.72
        axis = CubicSpline(np.linspace(0.,1.,len(path)),path)(t)
        axis += hair.noise(rng,1,m,3.31,4)[0]
        count = int(rng.integers(18,48))
        yield strand_family(rng,axis,count,rng.uniform(1.7,3.6),.39,.42)


def swept_locks(scalp,rng):
    """Locks of hair from the part to the knot, following the individual rolls."""
    curly = scalp.b.key=='mara'
    guides = (MARA_RIGHT,MARA_LEFT) if curly else (SOPHIA_RIGHT,SOPHIA_LEFT)
    rows,exposure,layers = [],[],[]
    m = 43
    t = np.linspace(0.,1.,m)
    for side,guide in zip((-1.,1.),guides):
        rails = CubicSpline(np.linspace(0.,1.,len(guide)),guide)
        for i in range(87):
            h = (i+rng.random())/87
            axis,incident = folded_guide(rails,h,t,side,curly,rng)
            count = int(rng.integers(29,64))
            family = strand_family(rng,axis,count,rng.uniform(1.78,3.52),
                                   rng.uniform(.09,.53),.45 if curly else .34)
            rows.append(family)
            exposure.append(np.full(count,incident))
            layers.append(np.full(count,h))
    for crossing in crown_crossings(rng,curly,m):
        rows.append(crossing)
        exposure.append(np.full(len(crossing),rng.uniform(.42,1.63 if curly else 1.06)))
        layers.append(np.ones(len(crossing)))
    points = np.concatenate(rows)*.001+scalp.E
    # Preserve the profile of every arc except where it enters the skin.
    layers = np.concatenate(layers)[:,None]
    lay = .36+.61*hair.smooth(layers/.49)
    crown = hair.smooth((layers-.86)/.14)
    over_ear = np.exp(-((t-.61)/.22)**2)
    lift = lay*(1.-(.18 if curly else .05)*over_ear)
    scatter = rng.uniform(-.00096,.00146,(len(points),1))
    level = np.maximum(.00091,scalp.dist(points)*lift+scatter)
    level *= hair.smooth(t/(.18-.073*crown))
    if not curly:
        # Near the pinna, the fine lower hairs lie against the skin as the
        # heavier length curves over them and into the tie.
        temple = np.exp(-((t-.44)/.145)**2)
        level *= 1.-.49*temple[None]*(1.-hair.smooth(layers/.26))
        crest = hair.smooth((points[...,2]-scalp.E[2]-.076)/.042)
        level *= 1.-.25*crest
    pts = scalp.lay(points,level)
    if curly:
        # Lift the near roll towards the fastening, with a few darker
        # groups over the forehead and a brighter edge beside the ears.
        front = hair.smooth((-.021-pts[...,1])/.055)
        crest = hair.smooth((pts[...,2]-scalp.E[2]-.068)/.045)
        pts[...,1] += .0041*front*crest*hair.smooth(t/.18)
        exposure = [gain*.77 for gain in exposure]
        length = np.linalg.norm(np.diff(pts,axis=1),axis=-1).sum(1)
        pts = hair.coil(pts,rng.uniform(.00059,.00162,len(pts)),length/.031,
                        rng.uniform(0,6.28,len(pts)))
    else:
        # One rounded crown with shallow ridges on either side of the
        # part. Tuck the lower, gathered length behind the ears.
        z = pts[...,2]-scalp.E[2]
        x = np.abs(pts[...,0])
        high = hair.smooth((z-.059)/.046)*hair.smooth(t/.134)
        peak = np.exp(-((pts[...,0]-.004)/.021)**2)
        pts[...,2] += (.0056+.0095*peak+.0038*hair.smooth((x-.044)/.03))*high
        # Ease the front of the fold back towards the scalp. Leave the
        # two sides just far enough apart to read as separate directions.
        part = pts[...,0]-.005
        inset = hair.smooth((z-.064)/.028)*hair.smooth((-.025-pts[...,1])/.038)
        inset *= hair.smooth((.053-np.abs(part))/.034)*hair.smooth(t/.14)
        pts[...,1] += .0054*inset
        pts[...,0] += .0017*inset*np.tanh(part/.003)
        tuck = hair.smooth((x-.072)/.028)*(1.-hair.smooth((z-.045)/.047))
        pts[...,0] -= .0072*np.sign(pts[...,0])*tuck
    return Locks('Parting',pts,hair.TAPER(m,4.59e-5,.55),exposure=np.concatenate(exposure))


def silk(scalp,folds,rng):
    """Finer strands arc above the broad folds and return to the fastening."""
    n = 1620
    guides = folds.points[rng.choice(len(folds.points),n,replace=False)]
    m = guides.shape[1]
    t = np.linspace(0.,1.,m)
    arched = np.sin(np.pi*t)[None]
    rise = rng.uniform(.0008,.0063,(n,1))*arched
    crown = hair.smooth((guides[...,2]-scalp.E[2]-.064)/.046)
    rise *= 1.-.81*crown
    points = guides + scalp.out(guides)*rise[:,:,None]
    points += hair.noise(rng,n,m,.00147,3)*arched[:,:,None]
    # A handful of uneven wisps separate from the high sweep before
    # disappearing into the tie. No changes at either end of the guide.
    high = hair.smooth((guides[::8,:,2]-scalp.E[2]-.081)/.026)
    points[::8] += hair.noise(rng,len(high),m,.00267,4)*(arched*high)[...,None]
    return Locks('Silk',points,hair.TAPER(m,3.93e-5,.18),
                 exposure=.79+.16*np.sin(np.arange(n)*2.48))

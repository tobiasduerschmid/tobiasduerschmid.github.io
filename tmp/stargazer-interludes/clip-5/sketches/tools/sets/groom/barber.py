"""The captain's swept waves and the pilot's tight temple fade."""
import numpy as np
from scipy.interpolate import CubicSpline
from growth import Locks, hair


# The lower, middle and upper rails of the front wave lead back to the ear.
# Positions are in millimetres from the midpoint between the ears.
QUIFF = (
    [[-6,-110,76],[-11,-127,82],[-21,-137,87],[-32,-137,88],[-43,-135,81],
     [-53,-129,69],[-61,-117,56],[-71,-106,50],[-79,-91,47],[-92,-74,52],
     [-103,-54,62],[-110,-33,64],[-116,-13,55],[-112,8,45]],
    [[11,-108,78],[7,-128,88],[-6,-138,99],[-19,-142,104],[-35,-135,99],
     [-49,-123,89],[-60,-115,72],[-69,-105,62],[-82,-92,59],[-95,-74,65],
     [-105,-51,78],[-115,-32,74],[-118,-12,61],[-111,15,41]],
    [[23,-106,81],[22,-126,97],[9,-133,110],[-11,-132,119],[-30,-127,115],
     [-46,-119,102],[-57,-107,90],[-70,-96,77],[-84,-80,71],[-95,-64,80],
     [-106,-43,87],[-117,-23,82],[-121,-1,68],[-108,23,39]],
    [[32,-101,91],[30,-117,108],[17,-119,123],[-3,-111,132],[-20,-103,133],
     [-39,-95,124],[-55,-87,112],[-67,-78,101],[-81,-66,91],[-94,-56,96],
     [-107,-34,92],[-115,-13,80],[-120,9,60],[-115,34,32]])
RETURN = (
    [[35,-103,72],[41,-110,74],[49,-112,76],[56,-106,71],[63,-100,64],
     [68,-93,54],[74,-81,46],[81,-66,41],[88,-55,35],[95,-43,34],
     [99,-30,39],[101,-16,44],[102,1,34],[98,16,28]],
    [[29,-111,77],[34,-125,89],[44,-128,96],[55,-126,95],[65,-120,84],
     [74,-111,73],[83,-102,60],[89,-88,54],[99,-72,50],[106,-56,53],
     [111,-39,61],[115,-18,56],[113,1,42],[107,16,29]],
    [[32,-95,96],[41,-108,112],[51,-104,118],[65,-91,116],[76,-84,104],
     [86,-73,91],[96,-59,81],[104,-41,69],[109,-28,67],[115,-15,72],
     [116,2,66],[112,21,54],[99,39,40],[83,54,25]])
TEMPLE = (
    [[65,-82,37],[70,-68,24],[77,-56,15],[81,-47,8],[91,-32,8],
     [100,-19,12],[107,-5,18],[109,10,19],[108,22,8],[104,30,-3],
     [103,37,-14],[95,49,-31]],
    [[53,-96,69],[59,-103,62],[68,-99,56],[73,-94,49],[80,-87,41],
     [88,-79,33],[97,-64,31],[106,-46,37],[111,-26,46],[110,-5,49],
     [110,17,41],[103,36,27]])
NAPE = (
    [[73,-6,18],[79,13,21],[82,25,13],[84,32,0],[87,33,-14],
     [84,35,-29],[81,37,-46],[77,38,-63],[71,40,-76],[62,40,-92]],
    [[79,-39,64],[96,-16,51],[111,6,31],[114,22,1],[108,29,-17],
     [103,37,-35],[97,46,-51],[93,51,-65],[88,54,-81],[80,56,-95]])
NECK = (
    [[58,11,14],[58,26,13],[56,31,7],[57,29,-1],[59,26,-14],
     [61,24,-29],[61,24,-46],[55,21,-63],[50,18,-80],[45,12,-94]],
    NAPE[0])


def roll(rails, fraction, stripe, rng):
    """Comb a lock over its arch. Adjacent locks keep a common wave."""
    segment = fraction*(len(rails)-1)
    first = int(segment)
    low,high = np.asarray(rails[first:first+2],dtype=float)
    f = segment-first
    path = (1.-f)*low + f*high
    t = np.linspace(0.,1.,42)
    axis = CubicSpline(np.linspace(0.,1.,len(path)),path)(t)
    phase = fraction*5.3+rng.normal(0,.56)
    amplitude = 2.73 if rails is QUIFF or rails is RETURN else 3.75
    swing = amplitude*np.sin(5*np.pi*t+phase)
    axis[:,2] += swing + rng.normal(0,1.5)
    axis[:,1] += .67*swing + rng.normal(0,1.4)
    if rails is NAPE or rails is NECK:
        bend = hair.smooth((t-.39)/.52)
        return_ends = 8.2*np.sin(t*13.2 + phase*1.28)
        axis[:,0] += .86*swing + rng.normal(0,2.1) + bend*(return_ends-6.)
        axis[:,1] += rng.normal(0,5.)*np.sin(t*np.pi)
        axis[:,1] += 9.7*bend*np.cos(t*12.9 + phase*.72)
        axis[:,2] += bend*(-2.1 + 6.3*stripe + rng.normal(0.,4.7))
    elif rails is QUIFF:
        # Loosely overlapping arches start at different points along
        # the hairline, rise together, then buckle above the temple.
        arch = np.exp(-((t-.228)/.137)**2)
        turn = np.exp(-((t-.646)/.147)**2)
        axis[:,2] += 3.45*stripe*arch + 6.5*turn*np.sin(phase+.4)
        axis[:,1] += (4.+9.*fraction)*arch-(3.05*stripe+.8)*np.sin(t*np.pi)
        axis[:,1] += 7.7*np.sin(phase+.4)*turn
        axis[:,0] += 2.3*arch - 3.4*turn*stripe
    elif rails is TEMPLE:
        axis[:,0] += 2.9*np.sin(3.*np.pi*t+phase) + rng.normal(0,2.3)
        axis[:,2] += rng.normal(0,2.2) + 2.1*np.sin(3.1*np.pi*t+phase)
        # Break the hard silver line over the ear by letting the outermost
        # locks sweep up and through the upper roll.
        axis[:,2] += 8.4*np.exp(-((t-.5)/.16)**2)*np.sin(phase*.96)
        axis[:,1] += 8.5*np.exp(-((t-.34)/.23)**2)*np.cos(phase*1.37)
    else:
        axis[:,0] += (2.7+1.6*stripe)*np.sin(2.3*np.pi*t+fraction*2.)
        axis[:,1] -= (2.2*stripe+1.5)*np.sin(t*np.pi)
        axis[:,2] -= 4.3*np.exp(-((t-.223)/.183)**2)
    # Round off the shoulder of the wave where the quiff meets the ear.
    side = hair.smooth((np.abs(axis[:,0])-93.)/27.)
    high = hair.smooth((axis[:,2]-24.)/36.)
    axis[:,0] -= np.sign(axis[:,0])*side*high*(8.7-2.3*stripe)
    if rails is TEMPLE:
        turn = np.sin(t*np.pi)**2
        axis[:,1] += (4.4-3.7*stripe)*turn
        axis[:,2] += 6.2*hair.smooth(fraction/.54)*turn
    axis += hair.noise(rng,1,len(t),1.,2)[0]
    return axis


def crest(scalp,rng):
    """Rolls of mixed dark and pewter hair sweeping back over the ears."""
    paths, pigment, exposure = [], [], []
    for rails, count, grey in [(QUIFF,64,.326),(RETURN,47,.407),(TEMPLE,52,.527),
                               (NAPE,44,.27),(NECK,39,.13)]:
        for side in ((1,) if rails is QUIFF or rails is RETURN else (-1,1)):
            for i in range(count):
                fraction = (i+rng.random())/count
                stripe = np.sin(fraction*8.1*np.pi-.63+side*.73+.71*np.sin(9.*fraction))
                axis = roll(rails,fraction,stripe,rng)
                axis[:,0] *= side
                n = int(rng.integers(29,57))
                tip = .76 if rails is NECK or rails is NAPE else .26
                family = hair.rope(rng,axis,n,rng.uniform(1.6,3.8),.24,tip=tip)
                paths.append(family)
                # Each lock carries a few strongly silver fibres, then fades
                # back to charcoal where the ends turn down behind the ear.
                contrast = .46 if rails is TEMPLE else .49
                silver = np.clip(rng.normal(grey*(1.+contrast*stripe),.085),.012,.93)
                if rails is RETURN:
                    silver *= .38+.62*hair.smooth(fraction/.55)
                pigment.append(hair.smooth((silver-rng.random((n,1)))/.33+.43))
                incident = .84+.24*stripe if rails is QUIFF or rails is RETURN else .88+.25*stripe
                if rails is QUIFF:
                    incident *= .52+.49*hair.smooth(fraction/.38)
                if rails is RETURN:
                    incident *= .61+.5*hair.smooth(fraction/.49)
                exposure.append(np.full(n,incident))
    points = scalp.E + np.concatenate(paths)*.001
    t = np.linspace(0.,1.,points.shape[1])
    loft = hair.smooth(t/.112)
    crown = hair.smooth((points[...,2]-scalp.E[2]-.076)/.046)
    level = np.maximum(.0012,scalp.dist(points))*loft*(1.-.21*crown)
    points = scalp.lay(points,level)
    end = rng.uniform(.78,1.,len(points))
    nape = points[:,-1,2] < scalp.E[2]-.036
    end[nape] = rng.uniform(.91,1.,nape.sum())
    points = hair.trim(points,end)
    tips = hair.smooth((scalp.E[2]-.008-points[nape,:,2])/.077)
    points[nape,:,2] += .012*tips
    points[nape,:,0] *= 1.-.045*tips
    silver = np.concatenate(pigment)*(.13+.87*loft)*(1.-.41*hair.smooth((t-.59)/.4))
    return Locks('Crest',points,hair.TAPER(len(t),4.81e-5,.18),silver,np.concatenate(exposure))


def temple_wisps(scalp,rng,t):
    """Fine streaks leaving the sideburn and curling up over the ear."""
    low = np.array([[71,-68,28],[77,-61,16],[81,-53,5],[86,-46,0],
                    [91,-37,0],[96,-29,3],[100,-22,7],[108,-14,9],
                    [113,-7,10],[118,3,6],[119,10,0]])
    high = np.array([[57,-97,60],[65,-100,55],[74,-96,45],[83,-87,35],
                     [89,-76,25],[94,-64,20],[100,-54,19],[107,-45,21],
                     [112,-37,28],[115,-27,40],[113,-18,47]])
    locks, shades = [], []
    for side in (-1.,1.):
        for i in range(31):
            f = (i+rng.random())/31.
            guide = low+(high-low)*f
            axis = CubicSpline(np.linspace(0.,1.,len(guide)),guide)(t)
            lift = hair.smooth(t/.44)
            axis += hair.noise(rng,1,len(t),1.57,2)[0]
            axis[:,2] += lift*(rng.normal(0.,4.)+5.*np.sin(t*8.+f*18.3))
            axis[:,0] = side*(axis[:,0]+lift*rng.normal(1.2,2.6))
            axis[:,1] += rng.normal(0.,2.6)*np.sin(t*np.pi)
            n = rng.integers(13,27)
            locks.append(hair.rope(rng,axis,n,rng.uniform(1.35,3.4),.39,tip=.21))
            grey = .18+.54*f+.17*np.sin(f*24.+side)
            shades.append(hair.smooth((grey-rng.random((n,1)))/.36+.46))
    points = scalp.E + .001*np.concatenate(locks)
    height = np.maximum(.0012,scalp.dist(points))*hair.smooth(t/.14)
    points = scalp.lay(points,height)
    points = hair.trim(points,rng.uniform(.63,1.,len(points)))
    salt = np.concatenate(shades)*(.16+.84*hair.smooth(t/.32))
    return points,salt


def feather(scalp,wave,rng):
    """Free ends breaking away from each roll, especially behind the ear."""
    n = 677
    choices = rng.choice(len(wave.points),n,replace=False)
    paths = wave.points[choices]
    m = paths.shape[1]
    t = np.linspace(0.,1.,m)
    distance = scalp.dist(paths)
    drift = rng.uniform(.0021,.0091,(n,1))*hair.smooth(t/.44)
    scattered = paths + hair.noise(rng,n,m,.0035,4)*hair.smooth(t/.32)[None,:,None]
    paths = scalp.lay(scattered,distance+drift)
    silver = wave.silver[choices]*(.66+.22*hair.smooth(t/.54))
    wisps, salt = temple_wisps(scalp,rng,t)
    return Locks('Feather',np.concatenate((paths,wisps)),hair.TAPER(m,4.07e-5,.08),
                 np.concatenate((silver,salt)))


def twists(scalp,rng):
    """A short, folded curl above each cluster of Malik's finer coils."""
    def where(q):
        return (q[:,2]>.012) & (q[:,2]>hair.FADE(q)-.002)
    n,m = 685,23
    roots = scalp.roots(n,where)
    q = roots-scalp.E
    top = hair.smooth((q[:,2]-.013)/.067)
    margin = hair.smooth((q[:,2]-hair.FADE(q)+.009)/.024)
    length = (.0037+.0156*top)*(.32+.68*margin)
    length *= 1.-.48*hair.smooth((np.abs(q[:,0])-.044)/.038)
    length *= rng.uniform(.81,1.13,n)
    radial = scalp.out(roots)
    tangent = hair.unit(np.cross(radial,rng.normal(size=roots.shape)))
    other = np.cross(radial,tangent)
    t = np.linspace(0.,1.,m)
    # Curls open above the fine growth and fall back towards the skin.
    w = t*rng.uniform(7.,12.,(n,1)) + rng.uniform(0.,6.28,(n,1))
    radius = np.minimum(.0045,.28*length[:,None])*hair.smooth(t/.54)
    height = length[:,None]*(np.sin(t*np.pi*.78)+.07*np.sin(w*1.7))
    # Lay the tips back against the preceding row of curls. Shorter,
    # overlapping strokes keep the top round above the faded sides.
    lay = hair.unit(radial+[0.,.29,-.03])
    axes = roots[:,None]+lay[:,None]*height[:,:,None]
    axes += tangent[:,None]*(np.sin(w)*radius)[:,:,None]
    axes += other[:,None]*(np.cos(w)*radius)[:,:,None]
    axes += hair.noise(rng,n,m,.00056)*t[None,:,None]
    rows = []
    for axis in axes:
        rows.append(hair.rope(rng,axis,int(rng.integers(8,25)),
                              rng.uniform(.0012,.00245),.56,tip=.47))
    # Gloss and contrast follow each curl as it turns towards the light.
    exposure = np.repeat(rng.uniform(.63,1.26,n),[len(row) for row in rows])
    return Locks('Twists',np.concatenate(rows),hair.TAPER(m,4.8e-5,.61),exposure=exposure)


def fade(scalp,rng):
    """Razor-close temple curls keep the cropped edge soft around the ear."""
    def edge(q):
        # Follow the high point of the ear, then drop into a short sideburn.
        return np.interp(q[:,1],[-.09,-.077,-.059,-.049,-.034,-.013,.005,.04],
                         [.056,.037,.012,-.004,-.021,-.008,.010,.0])
    def near(q):
        return ((np.abs(q[:,0])>.053)&(q[:,2]<.066)&(q[:,1]<.04)
                &(q[:,1]>-.088)&(q[:,2]>edge(q)))
    n,m = 25530,6
    p = scalp.roots(n,near)
    q = p-scalp.E
    thickness = hair.smooth((q[:,2]-edge(q))/.023)
    length = .00083+.0054*thickness*rng.uniform(.61,1.34,n)
    # The very short hairs point back past the pinna, then coil where
    # the razor gives way to the denser growth at the temple.
    d = hair.unit(scalp.out(p)+[0.,.41,.15]+rng.normal(0,.52,p.shape))
    t = np.linspace(0,1,m)
    pts = p[:,None,:]+d[:,None,:]*(t[None]*length[:,None])[:,:,None]
    pts += hair.noise(rng,n,m,.00021)*t[None,:,None]
    pts = hair.coil(pts,length*.129,length/.0073,rng.uniform(0.,6.28,n))
    return Locks('Temple fade',pts,hair.TAPER(m,4.1e-5,.36))


def front_fringe(scalp, rng, border):
    """Short growth between the first visible hair and the dense undercoat."""
    pilot = scalp.b.key=='malik'
    n,m = (13760,8) if pilot else (9830,18)
    band = .022 if pilot else .021
    def where(q):
        edge,shift = border(scalp.b.key,q)
        margin = q[:,2]-edge-shift*(.62 if pilot else 1.)
        lead,falloff = (.0029,.0071) if pilot else (.004,.013)
        return (q[:,1]<-.026)&(margin<band)&(margin>-lead)&(
            rng.random(len(q))<hair.smooth((margin+lead)/falloff))
    p = scalp.roots(n,where)
    q = p-scalp.E
    low,shift = border(scalp.b.key,q)
    margin = q[:,2]-low-shift*(.62 if pilot else 1.)
    length = rng.uniform(.51,1.18,n)*(.36+.64*hair.smooth((margin+.008)/.021))
    t = np.linspace(0.,1.,m)
    if pilot:
        ln = length*.0052
        direction = hair.unit(scalp.out(p)+[0.,.19,.64]+rng.normal(0,.34,p.shape))
        pts = p[:,None]+direction[:,None]*(ln[:,None]*t[None])[...,None]
        pts += hair.noise(rng,n,m,.00037)*t[None,:,None]
        pts = hair.coil(pts,ln*.134,ln/.0047,rng.uniform(0,6.28,n))
        return Locks('Hairline',pts,hair.TAPER(m,4.32e-5,.39))
    def way(q, u):
        side = np.sign(q[:,0]-.014)
        fan = .11+hair.smooth((np.abs(q[:,0])+.021)/.079)
        return np.stack((side*fan*1.44,np.ones(len(q)),.85-.83*u-.43*fan),axis=1)
    lift = rng.uniform(.004,.013,n)
    pts = hair.comb(scalp,p,way,length*.072,
                    lambda d,q: .0011+lift*hair.smooth(d/.055),m)
    pts += hair.noise(rng,n,m,.00067)*t[None,:,None]
    silver = (rng.random((n,1))<.15)*hair.smooth(t[None]/.51)
    return Locks('Hairline',pts,hair.TAPER(m,3.56e-5,.11),silver)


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

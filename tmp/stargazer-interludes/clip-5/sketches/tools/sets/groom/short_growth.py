"""Brows, stubble and beard shaped against the fitted neutral face.

Each root stays anchored to its original triangle. The local frame has
its origin on the chin, with the third axis facing forward. Distances
are in millimetres.
"""
import numpy as np
from mathutils.bvhtree import BVHTree

from clumps import relax_bends, respace
from facial_fibres import ramp, unit, along
from guide_spacing import broaden, soften


def jaw_rolloff(height,under,hidden):
    """Fade the clipped undercoat as it turns into the jaw shadow."""
    fold = ramp(8.,-1.,height)
    return fold*(.36+.64*under)*(.48+.52*hidden)


def arc(group, points, normal, rng):
    """A coarse silver guard over a finer, darker lower layer.

    Neighbours share a lean and part of a curl, but each has its own
    length, radius and take-off angle. The tips draw back under the chin.
    """
    guard = group.name=='Beard'
    p = points[:,:1].copy()
    count,knots = points.shape[:2]
    x,y,z = p[:,0].T
    a = np.abs(x)
    side = ramp(23.,55.,a)
    # Fade into the clipped sideburns above the soft jaw corner.
    rim = np.interp(a,[0.,13.,23.,38.,49.,61.,74.],[-4.9,-4.2,-2.,.7,5.,14.,28.])
    height = y-rim
    hidden = ramp(2.,18.,-z-np.interp(a,[0.,23.,43.,64.],[2.,6.,24.,56.]))
    under = ramp(.18,.96,-normal[:,1])
    throat = hidden*under
    roll = jaw_rolloff(height,under,hidden)
    wave = np.sin(x*.61+y*.22)+.56*np.sin(z*.49-x*.94)
    grain = np.sin(x*1.56-.24*z)+.71*np.sin(x*.84+.73*y)
    t = np.linspace(0.,1.,knots)[None,:]
    # The central dark cleft is only a few follicles wide. A pair of
    # paler shoulders opens naturally into the sideburns on either side.
    cleft = np.exp(-(x/5.7)**2)
    shoulder = ramp(5.,17.,a)*ramp(37.,20.,a)
    upper = ramp(4.,15.,height)
    escape = rng.random(count)<(.052+.039*shoulder if guard else .024)
    length = rng.uniform(8.8,16.6,count) if guard else rng.uniform(5.35,12.7,count)
    length *= (.98+.052*wave+.18*escape)*(1.-.54*side)*(1.-.34*throat)
    length *= 1.-.25*ramp(19.,32.,height)
    # Let the guard shafts at the outer edge bridge the denser, shorter
    # whiskers. The lowest shafts curl backwards, clear of the collar.
    length *= 1.08+.037*shoulder+.13*escape+.046*upper if guard else .82+.085*upper
    if not guard:
        length *= 1.-.36*roll
    # Vary direction across small groups. In front they cross vertically
    # and then wheel backwards along the curved shelf of the mandible.
    slope = np.column_stack((.184*wave+.138*grain+.11*np.sign(x)*side,
                              -np.ones(count),-.055-.21*side-.71*under))
    slope += rng.normal(0.,.163 if guard else .212,slope.shape)
    tangent = unit(slope-(normal*slope).sum(axis=1,keepdims=True)*normal)
    lateral = np.cross(tangent,normal)
    if guard:
        tangent = unit(tangent+(.106*np.sin(.67*x+.36*y)-.092*np.sign(x)*shoulder)[:,None]*lateral)
    phase = 1.19*grain[:,None]+rng.normal(0.,.61,(count,1))
    spin = t*rng.uniform(2.58,5.13,(count,1))+phase
    fan = np.sin(spin)*t*rng.uniform(.081,.211,(count,1))
    if guard:
        # Sparse bright loops rise into the skin-coloured corners beside
        # the dark tuft under the lip. Their tips settle in the undercoat.
        throw = (1.+.39*shoulder+.21*escape)[:,None]
        fan *= throw
        # A second, broader turn puts space between the looping silver
        # shafts near the cleft without filling it with a pale stripe.
        fan += np.sin(t*6.1)*(.015*wave*upper+.016*grain*cleft)[:,None]
        fan += np.sin(t*4.87)*(.071*wave-.106*np.sign(x)*shoulder)[:,None]
    # The broad arc is strongest near the front edge. The lower strands
    # follow a shallower, denser arc and then disappear against the throat.
    radius = rng.uniform(.15,.28,count)*(1.-.27*side)*(1.-.36*throat)
    lift = radius[:,None]*np.sin(t*(2.68-.71*under[:,None]))
    lift += t*(.145+.058*np.cos(spin)+.055*escape[:,None])
    if guard:
        lift *= (1.06+.22*shoulder+.18*escape)[:,None]
    else:
        lift *= (.62+.27*upper+.28*escape)[:,None]
    sweep = length[:,None]
    curve = p+along(sweep*t,tangent)+along(sweep*lift,normal)+along(sweep*fan,lateral)
    lo = rim-.24-.042*length-1.39*escape
    if guard:
        # At the outer shoulder some roots grow almost horizontally.
        # Their small raised arcs break the upper edge of the crescent.
        feather = ramp(7.,19.,height)*shoulder
        shade = feather*(.52+.42*np.sin(.52*x+.47*height))
        curve[:,:,1] += np.sin(4.1*t)*((2.13+2.88*escape)*shade)[:,None]
        curve[:,:,0] -= np.sin(3.5*t)*(1.16*np.sign(x)*shade)[:,None]
        # Curls rise into the corners of the chin then arc down with
        # their neighbours. Their roots stay put on the same follicles.
        wing = ramp(3.,16.,a)*ramp(48.,36.,a)*ramp(5.,15.,height)
        rise = wing*(.5+.5*np.sin(1.8*x+.87*y))
        curve[:,:,1] += (2.7*rise)[:,None]*np.sin(4.21*t)
        curve[:,:,0] += np.sin(2.88*t)*(2.3*np.sign(x)*rise)[:,None]
    # Round the lower contour smoothly, without a planar trim line.
    h = curve[:,:,1]-lo[:,None]
    bend = .5*(np.sqrt(h*h+1.93)-h)
    bend -= bend[:,:1]
    curve[:,:,1] += bend
    curve[:,:,2] -= .72*bend+.102*sweep*t*t*(1.-under[:,None])
    # A close gradation hides the lower corner where the beard meets the ear.
    amount = ramp(60.,34.,a)*ramp(35.,20.,height)
    points += (curve-points)*amount[:,None,None]
    # The short layer absorbs the key. Only a few silver ends emerge
    # through it, while the bright, longer arcs retain individual glints.
    if guard:
        probability = .43+.064*shoulder-.083*cleft-.16*side+.131*upper
        probability += .125*wave+.057*grain+.19*escape
        pale = rng.random(count)<np.clip(probability,.16,.98)
        shaft = np.where(pale,rng.uniform(.76,.97,count),rng.uniform(.005,.053,count))
        first = (.081+.12*shoulder+.13*upper)[:,None]
        grey = shaft[:,None]*(first+(1.-first)*ramp(.02,.39,t))
        emergence = .31-.063*cleft+.51*pale+.25*escape+.15*upper
        # A few fine tips break the transition into the cheeks. The
        # heavier shafts remain seated in the middle of the beard.
        feather = ramp(10.,23.,height)*(.64+.36*side)
        broaden(group,1.+amount*(.103-.23*pale-.23*feather))
    else:
        probability = .19+.096*shoulder+.29*upper-.085*cleft-.145*throat
        probability += .14*wave+.091*grain+.25*escape
        pale = rng.random(count)<np.clip(probability,.025,.76)
        shaft = np.where(pale,rng.uniform(.51,.91,count),rng.uniform(.002,.051,count))
        shaft *= 1.-.47*throat
        grey = shaft[:,None]*(.12+.88*ramp(.05,.59,t))
        emergence = .31+.162*upper+.113*shoulder+.19*pale-.118*throat
        broaden(group,(1.+amount*(.51+.15*(1.-throat)-.26*pale))*(1.-.58*roll))
    group.exposure = np.clip(1.+amount*(emergence-1.),.18,1.91)
    group.silver += (grey-group.silver)*amount[:,None]


def upper_chin(group,p,n,rng):
    """Loose silvery turns between the lip tuft and the beard's denser edge."""
    k,m = p.shape[:2]
    x,y,z = p[:,0].T
    t = np.linspace(0.,1.,m)[None]
    # The shortest hairs stand nearly upright. The outer locks tip
    # outwards in pairs and then drop towards the grey beneath them.
    crest = ramp(3.,10.,y)*ramp(29.,17.,y)*ramp(50.,31.,abs(x))
    tilt = .28*np.sin(.7*x+.54*y)+rng.normal(0.,.33,k)
    heading = np.column_stack((-.49*np.sign(x)+tilt,-np.ones(k),np.zeros(k)))
    along_jaw = unit(heading-(n*heading).sum(axis=1,keepdims=True)*n)
    across_jaw = np.cross(along_jaw,n)
    sweep = np.sin(3.61*t)
    r = rng.uniform(.82,1.24,(k,1))
    shape = np.sign(x)[:,None]*sweep*r
    q = p[:,:1]+along((3.85*t-3.38*sweep)*r,along_jaw)
    q += along((1.23*t+1.82*np.sin(2.21*t))*r,n)
    q += along(2.28*shape-rng.uniform(-1.1,1.1,(k,1))*t,across_jaw)
    p += crest[:,None,None]*(q-p)
    pale = rng.random(k)<(.61+.21*np.sin(.8*x-.61*y))
    silver = pale[:,None]*(.19+.81*ramp(.06,.48,t))
    group.silver += crest[:,None]*(silver-group.silver)
    group.exposure = np.clip(1.+crest*(.41*pale-.19),.37,1.79)
    broaden(group,.93+.42*crest)


def lips(group,p,n,rng):
    """Leave a few glinting hairs above the darker moustache."""
    count,m = p.shape[:2]
    x = p[:,0,0]
    t = np.linspace(0.,1.,m)[None,:]
    tuft = group.name=='Under lip'
    width = rng.uniform(.94,1.42,count)
    breath = .63*np.sin(.83*x)+.37*np.cos(.47*x)
    lift = .81+breath*.42+rng.normal(0.,.28,count)
    if tuft:
        lift *= .7
    p += along(np.sin(t*2.32)*lift[:,None],n)
    bend = (1.42+.37*np.sin(.63*x[:,None]))*np.sin(t*3.37)
    p[:,:,0] += bend*np.tanh(x[:,None]/3.)*(.49 if tuft else .82)
    p[:,:,1] += t*(breath+rng.normal(0.,.37,count))[:,None]
    # Sparse pale guard hairs only. The near-black centre should remain.
    outer = ramp(8.,31.,np.abs(x))[:,None]
    group.silver *= .57+.12*outer
    stray = rng.random(count)<.067
    group.silver[stray] = (.88+.08*np.sin(x[stray,None]))*ramp(.0,.54,t)
    if tuft:
        # A few fine silver hairs separate from the descending dark tuft.
        p[:,:,0] += np.sin(2.01*t)*rng.normal(0.,.41,(count,1))
        p[:,:,1] += t*rng.uniform(.13,1.38,(count,1))
        group.silver[stray] = .91*ramp(.03,.49,t)
        group.exposure = .71+.78*stray
    else:
        # Angle the outer ends down at the mouth corners. Lift the
        # thicker inner wings so the lip can articulate under them.
        arch = ramp(15.,36.,np.abs(x))
        p[:,:,1] += (.38-.88*arch[:,None])*np.sin(2.11*t)
        p[:,:,0] += np.sin(5.11*t)*rng.normal(0.,.29,(count,1))
        group.exposure = .58+.87*stray+.043*arch
        width *= 1.16-.28*stray
    broaden(group,width)


def eyebrows(group,p,n,rng,captain):
    """Radial inner fans, an interwoven ridge and fine drooping tails."""
    k,m = p.shape[:2]
    x,y,z = p[:,0].T
    radius = abs(x)
    inside = ramp(25.,13.,radius)
    tail = ramp(40.,55.,radius)
    bend = np.sin(.69*x+.29*y)
    t = np.linspace(0.,1.,m)[None]
    travelling = ramp(.0,1.,t)
    spread = rng.normal(0.,.56,k)+.24*bend
    # The lower row travels up. Hairs near the crest bend back down into
    # the ridge, with only a few reaching past the end of the brow.
    ridge = np.interp(radius,[14.,24.,38.,48.,55.],[127.,129.,131.6,131.1,129.])
    if not captain:
        ridge -= 2.2
    curl = np.tanh((y-ridge)/2.4)
    drop = (.96+.33*tail)*curl+.87*tail-.66*inside+spread
    lean = (.58+.55*tail-.59*inside-.44*curl+.28*bend)*np.sign(x)
    growth = np.column_stack((lean,-drop,np.zeros(k)))
    growth -= (growth*n).sum(axis=1,keepdims=True)*n
    p += along(travelling,growth)
    p += along(np.sin(t*2.45)*rng.uniform(.19,.98,(k,1)),n)
    p[:,:,1] += .41*np.sin(t*4.1)*bend[:,None]
    width = (.99-.57*tail-.27*inside)*rng.uniform(.71,1.26,k)
    if captain:
        # The reference retains dark eyebrows with quite distinct silver
        # strays. Clustering some of these above the arch keeps it readable.
        pale = rng.random(k)<(.06+.098*ramp(19.,38.,radius))
        value = np.where(pale,rng.uniform(.41,.96,k),rng.uniform(.0,.042,k))
        group.silver = value[:,None]*(.21+.79*ramp(.04,.39,t))
        group.exposure = np.clip(.94+.26*bend+.54*pale,.51,1.94)
        width += .23*pale
        # Interlocking silver and dark hairs follow the upper arc. Their
        # individual direction changes with position along the ridge.
        edge = ramp(-1.1,1.52,y-ridge)
        tint = pale*edge*(1.-.61*inside)
        group.exposure = np.clip(group.exposure*(.66+.51*tint),.31,1.92)
        sweep = ramp(17.,33.,radius)*ramp(54.,43.,radius)
        p[:,:,1] += np.sin(2.49*t)*(.57*edge*sweep-.23*tail)[:,None]
        p[:,:,0] += t*(np.sign(x)*(.56+.41*edge)*sweep)[:,None]
        width *= 1.02-.14*inside+.26*tint
    broaden(group,width)


def clipped_stubble(group,p,n,rng):
    """Slanted and springy through the pilot's chin, finer up the cheek."""
    x,y,z = p[:,0].T
    shelf = np.interp(abs(x),[0.,23.,39.,57.,73.],[-5.5,-3.,.0,9.,27.])
    height = y-shelf
    depth = ramp(33.,13.,height)
    # Far from the mouth the stubble becomes finer towards the ear and
    # across the curved underside of the jaw, without a geometric cutoff.
    temple = ramp(-48.,-92.,z)*ramp(32.,62.,abs(x))
    turn = ramp(5.,-6.,height)*ramp(.23,.94,-n[:,1])
    feather = 1.-.26*temple-.23*turn
    t = np.linspace(0.,1.,p.shape[1])[None]
    if group.name=='Stubble':
        # A short bristle carries a single bend. Several independent
        # perturbations along a one-millimetre shaft can double it back.
        p[:] = p[:,:1]+(p[:,-1:]-p[:,:1])*t[...,None]
    p += (p-p[:,:1])*(.13*depth-.13*temple-.17*turn)[:,None,None]
    along_cheek = np.stack((np.sin(.46*x+.31*y),np.zeros(len(x)),.39*np.cos(.72*y)),axis=1)
    along_cheek -= (along_cheek*n).sum(axis=1,keepdims=True)*n
    p += along(t*(.23+.14*depth[:,None]),along_cheek)
    p += along(.13*np.sin(t*2.41),n)
    broaden(group,rng.uniform(.86,1.08,len(x))+.207*depth)
    # A few coarse bristles break through the finer growth. Make
    # them wider near the lower cheek where the fade gives way to stubble.
    coarse = rng.random(len(x))<.25+.16*depth
    gain = .91+.43*coarse+.033*depth
    broaden(group,gain*feather)
    group.exposure = rng.uniform(.36,.81,len(x))


def shape_beard(key,locks,anchors,rest,triangles,samples):
    """Keep the same head-space roots for both packet densities."""
    captain = key=='captain'
    points = (rest-rest[16958])[:,[0,2,1]]*[1000.,1000.,-1000.]
    normal = np.zeros_like(points)
    a,b,c = points[triangles].transpose(1,0,2)
    area = np.cross(b-a,c-a)
    for j in range(3):
        np.add.at(normal,triangles[:,j],area)
    normal = unit(normal)
    skin = BVHTree.FromPolygons(points.tolist(),triangles.tolist(),all_triangles=True)
    for group in locks:
        name = group.name
        if name=='Sideburns':
            # A grazing view exposes sharp bends above the ear. Keep
            # both the full comb and its live sample free of hairpins.
            p = group.points*1000.
            soften(p,samples[name][1])
            group.points[:] = p*.001
            continue
        seed = {'Lower beard':861,'Beard':439,'Moustache':817,'Under lip':981,'Chin':152,
                'Brows':159,'Fine stubble':475,'Stubble':483}.get(name)
        if seed is None:
            continue
        rng = np.random.default_rng(seed)
        ids,weights = anchors[name]
        n = unit((normal[ids]*weights[...,None]).sum(axis=1))
        p = (group.points-rest[16958])[:,:,[0,2,1]]*[1000.,1000.,-1000.]
        if name=='Brows':
            eyebrows(group,p,n,rng,captain)
        elif not captain:
            clipped_stubble(group,p,n,rng)
        elif name=='Chin':
            upper_chin(group,p,n,rng)
        elif name in ('Beard','Lower beard'):
            arc(group,p,n,rng)
        else:
            lips(group,p,n,rng)
        smooth_tips(p,n)
        if name in ('Beard','Lower beard'):
            # Roll the front shafts beneath the chin. Prevent a handful
            # of pale tips projecting ahead as a second narrow tuft.
            y = p[:,:,1]
            cap = 1.83+2.42*ramp(-3.,13.,y)
            protrusion = p[:,:,2]-cap
            limit = .5*(protrusion+np.sqrt(protrusion*protrusion+.61))
            p[:,:,2] -= limit-limit[:,:1]
        relax_bends(p)
        if name in ('Beard','Lower beard','Under lip','Brows','Chin'):
            settle(p,skin,name)
        if name in ('Stubble','Fine stubble'):
            # Redistribute very close knots so adjacent samples still
            # have a tangent after packing to 7.63 micrometre precision.
            respace(p,.015)
        soften(p,samples[name][1])
        group.points[:] = p[:,:,[0,2,1]]*[.001,-.001,.001]+rest[16958]


def settle(points,skin,name):
    """Ease an escaping curl into the beard, following the actual chin.

    The follicle stays buried. A shaft leaning toward the neck can turn
    back through the jaw even if its endpoint clears its own tangent plane.
    Keep each free knot on the outside of the nearest fitted triangle.
    """
    maximum = {'Beard':8.7,'Lower beard':5.3,'Under lip':4.2,'Brows':4.6,'Chin':5.35}[name]
    ceiling = maximum*.67
    corrections = np.zeros_like(points)
    for i,line in enumerate(points):
        for j in range(1,len(line)):
            q,n,_,_ = skin.find_nearest(line[j])
            height = np.dot(line[j]-q,n)
            if height<.16:
                corrections[i,j] = (.16-height)*np.asarray(n)
            elif height>ceiling:
                distance = maximum-ceiling
                result = ceiling+distance*np.tanh((height-ceiling)/distance)
                corrections[i,j] = (result-height)*np.asarray(n)
    points += corrections


def smooth_tips(p,n):
    """Leave the first point rooted and remove any folded ends."""
    t = np.linspace(0.,1.,p.shape[1])[None]
    rise = ((p[:,-1]-p[:,0])*n).sum(axis=1)
    p += along(t**1.67*np.maximum(.27-rise,0.)[:,None],n)
    chord = p[:,:1]+(p[:,-1:]-p[:,:1])*t[...,None]
    for _ in range(4):
        direction = unit(np.diff(p,axis=1))
        backwards = np.min((direction[:,1:]*direction[:,:-1]).sum(axis=-1),axis=1)<.2
        if not backwards.any():
            break
        p[backwards] += .35*(chord[backwards]-p[backwards])

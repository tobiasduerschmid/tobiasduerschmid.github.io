"""The first few rows of growth beneath the swept waves and cropped curls.

All offsets are in the head's own frame, in mm relative to the ears.
Only the unbound scalp locks are touched here. Both cameras and both
guide densities see the same parting, waves and short roots.
"""
import numpy as np

from facial_fibres import ramp, unit, along
from forelock import Forehead
from clumps import relax_bends, respace
from guide_spacing import broaden, soften


def first_row(scalp):
    """Stagger the first roots along the dome, with gaps between families."""
    row = Forehead(scalp)
    row.rng = np.random.default_rng(32814)
    if scalp.key=='captain':
        # Let the two swept sides meet. The long silver hairs overhang
        # shorter dark roots in the part. A handful lean into the temples.
        row.edge(((-36,78.8),(14,78.6)),((-17,5),(-5,13)),123,8,
                 turn=1.16,width=1.14,lift=3.13,light=.74,silver=.089)
        row.edge(((12,79.3),(43,75.2)),((3.1,11.2),(12,6)),78,8,
                 turn=1.03,width=1.13,lift=2.36,light=.77,silver=.23)
        row.edge(((-32,77.1),(18,80.2)),((-22,9),(-13,18)),46,11,
                 turn=1.46,width=.98,lift=6.27,light=1.05,silver=.31)
        for side in (-1.,1.):
            row.edge(((side*34,76.4),(side*55,66.4)),
                     ((side*13,9),(side*6.3,-11)),72,10,
                     turn=1.2,width=1.08,lift=3.62,light=1.14,silver=.41)
    else:
        # A soft arc of short overlapping curls. Sparse, bent tips
        # soften the transition into skin below the first full twists.
        for s in (-1.,1.):
            row.edge(((s*2,77.),(s*39,75.7)),((s*3.1,6.4),(s*6.4,3.6)),
                     108,11,turn=1.21,width=1.22,lift=1.74,light=.58)
            row.edge(((s*34,76.5),(s*59,61.8)),((s*5,5),(s*4,1)),
                     99,8,turn=1.04,width=1.19,lift=2.14,light=.66)
            row.edge(((s*6,77.9),(s*51,70.6)),((s*6,-.3),(s*5.8,-1.8)),
                     38,5,turn=1.57,width=.84,lift=1.16,light=.61)
    return row.finish()


def soften_row(group,step,samples):
    """Use both knot spacings to avoid a folded ribbon at a short curl."""
    points = group.points*1000.
    soften(points,samples[group.name][1])
    group.points[:,1:] = points[:,1:]*.001
    respace(group.points,step)


def comb_wave(points, name):
    """Roll the broad left wave over the temple and into the deep part."""
    x,y,z = np.moveaxis(points,-1,0)
    t = np.linspace(0.,1.,points.shape[1])[None]
    shoulder = np.exp(-((x+77.)/18.6)**2)
    return_wave = np.exp(-((x-68.)/14.)**2)
    crown = np.exp(-((x+19.)/53.)**2)
    overlap = np.exp(-((x-22.)/9.4)**2)
    temple = np.exp(-((x+104.)/16.)**2)
    rise = ramp(.012,.17,t)*ramp(48.,91.,z)*ramp(-19.,-86.,y)
    turn = rise*(.74+.26*np.cos(.097*z+.067*y-.37))
    band = ramp(81.,114.,z)*rise
    grain = .57*np.sin(.29*x+.21*y+.53*z)+.37*np.cos(.32*y-.49*z)
    # Coordinate the big waves by moving the whole volume smoothly.
    # Let fine hairs keep their own trajectory above that volume.
    points[:,:,2] += turn*(11.63*shoulder+8.92*return_wave)
    points[:,:,2] -= ramp(.06,.3,t)*temple*ramp(54.,95.,z)*4.63
    points[:,:,2] += band*(1.67*crown+7.59*overlap)
    points[:,:,0] += band*(1.31*crown+2.48*overlap)
    points[:,:,1] += rise*(1.73*shoulder-2.21*overlap)
    points[:,:,2] += rise*grain*(.67 if name=='Feather' else .29)


def wisps(groups,scalp,step,samples):
    """Soft white and charcoal turns share a base and separate at the tips."""
    for group in groups:
        name = group.name
        if name not in ('Crest','Waves','Feather'):
            continue
        line = 1000.*(group.points-scalp.origin)
        comb_wave(line,name)
        scalp.tension(group,scalp.origin+.001*line)
        local = 1000.*(group.points-scalp.origin)
        relax_bends(local)
        soften(local,samples[name][1])
        group.points[:,1:] = scalp.origin+.001*local[:,1:]
        respace(group.points,step)
        x,y,z = np.moveaxis(1000.*(group.points-scalp.origin),-1,0)
        arch = ramp(64.,91.,z)*ramp(-45.,-98.,y)
        brow = arch*ramp(115.,88.,z)
        stripe = .5+.5*np.sin(.17*x+.26*y+.37*z)
        # Keep the dark underturn on the longer wave. Break the uniform
        # line of silver at its bottom without flattening the bright tips.
        upper = ramp(83.,117.,z)
        counter = ramp(19.,52.,x)*ramp(-16.,-78.,y)
        weight = 1.-brow*(.54+.14*stripe)-.19*counter+.12*arch*stripe
        weight *= .91+.09*upper
        weight = np.clip(weight,0.,1.18)
        group.silver = np.minimum(1.,group.silver*weight)


def curl_glints(groups,scalp):
    """Broken highlights touch individual groups at the tips of the crop."""
    for group in groups:
        if group.name not in ('Coils','Twists'):
            continue
        x,y,z = ((group.points[:,0]-scalp.origin)*1000.).T
        higher = ramp(43.,88.,z)
        centre = ramp(75.,39.,abs(x))
        sparkle = np.sin(.286*x-.116*y+.33*z)*np.cos(.257*y-.46*z)
        facing = higher*ramp(-10.,-68.,y)
        gain = 1.+facing*(.24+.83*centre)*(.48+.52*sparkle)
        group.exposure = np.minimum(1.91,group.exposure*gain)


def round_crop(group,origin,samples):
    """Each close-cut temple rolls up into the first full coil.

    At the forehead the small hairs cross the hairline in alternating
    directions. This removes the single vertical direction of a clipped
    edge without making a row of large curls around the brow.
    """
    name = group.name
    rng = np.random.default_rng({'Hairline':735,'Temple fade':525,'Forelock':845,
                                 'Coils':218,'Twists':448}[name])
    p = (group.points-origin)*1000.
    k,m = p.shape[:2]
    t = np.linspace(0.,1.,m)[None]
    x,y,z = p[:,0].T
    temple = ramp(35.,72.,abs(x))
    fringe = ramp(-40.,-77.,y)
    peak = ramp(67.,102.,z)
    tilt = np.sin(.48*x+.26*y)+.69*np.cos(.67*z-.16*x)
    normal = unit(p[:,0]-[0.,0.,12.])
    cross = unit(np.cross(normal,[0.,0.,1.]))
    turn = np.cross(cross,normal)
    if name in ('Hairline','Forelock','Temple fade'):
        fade = name=='Temple fade'
        edge = name=='Hairline'
        weight = (np.maximum(ramp(27.,48.,z)*ramp(25.,-46.,y),ramp(-2.,17.,y)*ramp(18.,39.,z)) if fade else fringe)
        pressure = weight[:,None]*t
        phase = rng.uniform(-1.75,1.75,(k,1))+tilt[:,None]
        arc = t*rng.uniform(2.6,4.56,(k,1))+phase
        # Open a spiral along the natural arch of the forehead. Keep the
        # short roots at the ear and the soft tapered hairs under the curl.
        span = .83 if fade else 1.36 if edge else 1.68
        sideways = span*(np.sin(arc)-np.sin(phase))
        along_brow = (.73*tilt+rng.normal(0.,1.12,k))[:,None]
        q = along(pressure*(sideways+along_brow),cross)
        adjust = (.48 if fade else 1.26 if edge else .89)
        lift = adjust*(np.cos(arc)-np.cos(phase))
        base = .89 if fade else -1.08 if edge else -.73
        q += along(pressure*(base+lift),turn)
        stand = 1.57 if fade else .29 if edge else .21
        q += along(pressure*(stand+.49*np.sin(3.15*t)),normal)
        p += q
        width = 1.56 if fade else .77 if edge else .96
        broaden(group,1.+weight*(width-1.+.14*tilt))
        # A few locks along the taper catch the coloured edge light.
        gleam = (1.+weight*(.11+1.04*rng.random(k)**5))
        old = group.exposure if group.exposure is not None else 1.
        group.exposure = np.clip(old*gleam,.17,1.91)
    else:
        # Unify the cropped temple with the denser twists. Give larger
        # waves more room at the crown without a hard line along the side.
        side = ramp(28.,67.,z)*temple
        weight = np.maximum(side,.73*peak)
        reach = ramp(.04,.61,t)*(weight*(1.35+.47*tilt))[:,None]
        p += along(reach,normal)
        gleam = rng.random(k)**4
        gain = 1.+(.27+.77*gleam)*(.27+.73*np.maximum(fringe,side))
        group.exposure = np.clip(group.exposure*gain,.19,1.91)
        broaden(group,rng.uniform(.8,1.12,k))
    relax_bends(p,coiled=True)
    soften(p,samples[name][1])
    # Very small closed loops can have a tip next to the root. Blending
    # these directly into a chord may erase the loop at packet precision.
    # Retain the first comb for the affected strands in both densities.
    keep = np.ones(k,bool)
    for count in (m,min(m,samples[name][1])):
        q = p[:,np.linspace(0,m-1,count).round().astype(int)]
        tangent = np.diff(q,axis=1)
        keep &= np.linalg.norm(tangent,axis=2).min(axis=1)>.041
        tangent = unit(tangent)
        keep &= (tangent[:,1:]*tangent[:,:-1]).sum(axis=2).min(axis=1)>.025
    group.points[keep] = p[keep]*.001+origin


def style_crown(key,locks,origin,samples):
    for group in locks:
        if key=='malik' and group.name in {'Hairline','Temple fade','Forelock','Coils','Twists'}:
            round_crop(group,origin,samples)
        elif key=='captain' and group.name in {'Crest','Waves','Feather','Nape'}:
            # Extend the silver return around each temple. The light still
            # comes from the current scene and is occluded by the whole groom.
            x,y,z = ((group.points[:,0]-origin)*1000.).T
            side = ramp(34.,72.,abs(x))
            if group.name=='Nape':
                side *= ramp(-52.,13.,z)
                # The nape is a spill of light-edged waves. Lower tufts
                # receive the rear key while short roots stay near the ear.
                t = np.linspace(0.,1.,group.points.shape[1])[None]
                lift = ramp(.22,.91,t)
                tips = np.sin(.34*x+.77*y+.68*z)
                pattern = .5+.5*np.cos(.37*x+.51*y-.33*z)
                group.silver = np.maximum(group.silver,lift*(.15+.36*pattern[:,None]))
                group.exposure = np.minimum(1.96,group.exposure*(1.64+.41*tips))
            silver = .53+.47*np.sin(.5*z+.44*x-.09*y)
            extra = side*(.21+.37*silver)
            group.silver = np.minimum(1.,group.silver*(1.+extra[:,None]))


def taper_nape(scalp, neutral, triangles, temple=False):
    """Sparse cropped curls bridge the temple and the nape behind the ear."""
    from growth import hair
    rng = np.random.default_rng(8782 if temple else 6437)
    corners = 1000.*(neutral[triangles]-scalp.origin)
    a,b,c = np.moveaxis(corners,1,0)
    n = np.cross(b-a,c-a)
    area = np.linalg.norm(n,axis=1)*.5
    normal = unit(n)
    centre = (a+b+c)/3.
    x,y,z = centre.T
    offset = z-1000.*hair.FADE(.001*centre)
    outer = (np.sign(x)*normal[:,0]>.37)&(abs(x)>38.)&(abs(x)<82.)
    where = outer&(y>2.)&(y<88.)&(offset>-25.)&(offset<28.)
    if temple:
        where = (np.sign(x)*normal[:,0]>.39)&(abs(x)>57.)&(abs(x)<88.)&(y>-50.)&(y<23.)&(z>7.)&(z<52.)
    weights = area*where
    owners = rng.choice(len(weights),int(weights.sum()*5.35),p=weights/weights.sum())
    u,v = rng.random((2,len(owners),1))
    u = np.sqrt(u)
    p = (1.-u)*a[owners]+u*((1.-v)*b[owners]+v*c[owners])
    x,y,z = p.T
    height = z-1000.*hair.FADE(.001*p)
    margin = 2.19*np.sin(.33*y+.19*z)+1.21*np.sin(.42*z-.73*y)
    grade = ramp(-21.,5.,height+margin)
    weight = grade*ramp(26.,11.,height)*ramp(-3.,14.,y)*ramp(85.,63.,y)
    # Mask the upper ear rim and its recessed folds.
    weight *= ramp(82.,72.,abs(x)-.23*np.maximum(z-9.,0.))
    weight *= np.maximum(ramp(9.,18.,y),ramp(6.,17.,z))
    if temple:
        # Staggered roots on the fitted bone above each ear close the
        # sparse triangle between the taper and the first full coils.
        clearance = 9.3+3.6*np.exp(-((y+4.)/13.4)**2)
        floor = clearance+16.*ramp(-19.,-48.,y)
        grade = ramp(floor-1.,floor+19.,z+margin)
        weight = ramp(floor-3.,floor+12.,z+margin)*ramp(49.,30.,z)
        weight *= ramp(-46.,-28.,y)*ramp(21.,7.,y)*ramp(88.,85.,abs(x))
        weight *= ramp(10.,15.,z)
    keep = rng.random(len(weight))<weight
    start = p[keep]
    n = normal[owners[keep]]
    count = len(start)
    tilt = rng.normal(.29,.47,count)
    slope = np.column_stack((np.zeros(count),np.ones(count),tilt))
    tangent = unit(slope-(slope*n).sum(axis=1,keepdims=True)*n)
    lat = np.cross(n,tangent)
    t = np.linspace(0.,1.,7)[None,:]
    reach = (.77+5.04*grade[keep,None])*rng.uniform(.61,1.39,(count,1))
    if temple:
        reach *= .99+grade[keep,None]*.34
    phase = rng.uniform(-3.14,3.14,(count,1))
    angle = phase+t*rng.uniform(2.2,5.3,(count,1))
    arc = start[:,None]+along(reach*t,tangent)
    arc += along(reach*(.13+.23*np.sin(angle))*t,lat)
    arc += along(reach*(.32+.23*np.cos(angle))*np.sin(2.47*t)-.049,n)
    return dict(points=scalp.origin+arc*.001,radius=hair.TAPER(7,4.3e-5,.28),
                width=rng.uniform(.77,1.49,count),exposure=rng.uniform(.43,1.,count))

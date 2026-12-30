"""Hair growing around the jaw and catching a sidelight on the cheek.

Sample by *area on the final sculpt*. A front projection cannot reach the
underside of a chin. Each root keeps its triangle and three weights through
a change of pose. All drawing distances below are measured in millimetres
from the tip of the chin, with the forward axis toward the nose.
"""
from dataclasses import dataclass

import numpy as np
from scipy.spatial import cKDTree


def ramp(a,b,x):
    u = np.clip((x-a)/(b-a),0.,1.)
    return u*u*(3.-2.*u)


def unit(x):
    return x/np.maximum(1.e-10,np.linalg.norm(x,axis=-1,keepdims=True))


def along(x,direction):
    return x[...,None]*direction[:,None]


@dataclass
class Roots:
    ids: np.ndarray
    weights: np.ndarray
    point: np.ndarray
    normal: np.ndarray

    def select(self,keep):
        return Roots(self.ids[keep],self.weights[keep],self.point[keep],self.normal[keep])


def skin(points,triangles,rng):
    a,b,c = points[triangles].transpose(1,0,2)
    area = np.cross(b-a,c-a)
    norm = np.zeros_like(points)
    for j in range(3):
        np.add.at(norm,triangles[:,j],area)
    norm = unit(norm)
    x,h,z = ((a+b+c)/3.).T
    on_face = (z>-116.)&(h<141.)&(h>-28.)
    ids = triangles[on_face]
    area = np.linalg.norm(area[on_face],axis=1)*.5
    # Once sampled, independently thin the candidate follicles for the
    # fine cheek coat and for the coarser, denser hair under the jaw.
    count = int(area.sum()*2.38)
    samples = rng.choice(len(area),count,p=area/area.sum())
    ids = ids[samples]
    u,v = rng.random((2,count))
    v = np.sqrt(v)
    w = np.stack([1.-v,(1.-u)*v,u*v],axis=1)
    p = (points[ids]*w[...,None]).sum(axis=1)
    n = unit((norm[ids]*w[...,None]).sum(axis=1))
    x,h,z = p.T
    # Stay on the outside of the cheek and away from the pinna.
    outside = n[:,0]*x/80.+n[:,2]*.67
    behind = np.interp(abs(x),[0.,22.,38.,53.,64.,77.],[-32.,-35.,-50.,-71.,-94.,-91.])
    visible = (outside>.18)|((n[:,1]<-.49)&(h<13.)&(h>-14.))
    return Roots(ids,w,p,n).select(visible&(z>behind))


def spaced(roots,probability,spacing,rng):
    # Reject close neighbours in 3D. Distances in a lens plane crowd
    # the silhouette and cause the density to change during a turn.
    subset = roots.select(rng.random(len(probability))<probability)
    pairs = cKDTree(subset.point).query_pairs(spacing,output_type='ndarray')
    keep = np.ones(len(subset.point),dtype=bool)
    keep[pairs[:,1]] = False
    return subset.select(keep)


def beard(roots,captain,rng):
    x,y,z = roots.point.T
    x = abs(x)
    chin = ramp(57.,21.,x)
    shelf = np.interp(x,[0.,27.,45.,61.,78.],[-7.,-4.,.5,10.,26.])
    height = y-shelf
    # A gradual fade around the underside leaves a clean throat. On
    # the pilot the shorter growth extends up the cheeks and temples.
    depth = z+np.interp(x,[0.,24.,43.,59.,74.],[28.,33.,54.,82.,91.])
    border = ramp(-5.,4.,height)*ramp(-3.,16.,depth)*ramp(-82.,-69.,z)
    guard = ramp(28.,40.,x)+ramp(29.,16.,y)
    if captain:
        crown = ramp(27.,9.,height)
        density = border*(.62+.38*chin)*(.66*crown+.095*ramp(37.,9.,height))
    else:
        crown = ramp(41.,13.,height)
        patina = ramp(36.,61.,x)*ramp(62.,31.,height)
        density = border*(.44*crown+.121*patina+.055*ramp(53.,19.,height))
    return spaced(roots,density*np.minimum(1.,guard),.223 if captain else .271,rng)


def pilot_margin(candidates,stubble,rng):
    """Continue the jaw growth into the bare strip in front of the ear."""
    x,y,z = candidates.point.T
    # Taper the upper sideburn above the jaw hinge. The ear itself
    # is behind this band and has no fine stubble.
    depth = z+.084*y+1.3*np.sin(.32*y+.11*x)
    hinge = ramp(-91.,-77.,depth)*ramp(-52.,-74.,depth)
    cheek = ramp(53.,66.,abs(x))*ramp(15.,37.,y)*ramp(94.,65.,y)
    nearest = cKDTree(stubble.point).query(candidates.point)[0]
    return spaced(candidates,.215*hinge*cheek*(nearest>.29),.30,rng)


def cheeks(roots,scale,bearded,rng):
    x,y,z = roots.point.T
    x = abs(x)
    # Keep the soft fringe on the cheek and lateral temple. Keep clear
    # of the eye, ear, mouth, nose stud, and the earpieces themselves.
    high = ramp(142.,84.,y/scale)
    low = ramp(-12.,13.,y)
    side = ramp(31.,47.,x/scale)
    jaw = ramp(18.*scale,1.,y)*(.0 if bearded else .52)
    cheek = high*low*side
    if bearded:
        cheek *= ramp(21.,47.,y)
    eye = ramp(79.,94.,y/scale)*ramp(61.,55.,x)
    outer = ramp(-79.*scale,-57.*scale,z)
    density = np.maximum(cheek,jaw)*outer*(1.-eye)
    return spaced(roots,.375*density,.28,rng)


def flow(roots,slope,rng,spread):
    n = roots.normal
    slope += rng.normal(0.,spread,n.shape)
    tangent = unit(slope-(slope*n).sum(axis=1,keepdims=True)*n)
    return tangent,np.cross(n,tangent)


def clipped(roots,rng,captain):
    x,y,z = roots.point.T
    side = ramp(23.,59.,abs(x))
    under = ramp(.23,.91,-roots.normal[:,1])
    grain = .16*np.sin(.34*x+.17*y)+.093*np.cos(.274*y-.21*z)
    down = np.column_stack((np.sign(x)*(.08+.17*side)+grain,
                            -1.+.31*under,-.12-.41*side-.69*under))
    tangent,curl = flow(roots,down,rng,.279 if captain else .57)
    t = np.linspace(0.,1.,9 if captain else 5)[None]
    n = len(x)
    points = roots.point[:,None]
    if captain:
        # Tips curl underneath the mandible, retaining darker, tightly
        # clipped roots. The silver band wraps round the chin in clumps.
        pad = (1.-.51*side)*(1.-.45*under)
        length = rng.uniform(4.13,11.73,n)*pad
        lift = .34*t+np.sin(2.39*t)*rng.uniform(.23,.47,(n,1))
        phase = 5.3*grain[:,None]+rng.uniform(-.41,.41,(n,1))
        curl_wave = np.sin(phase+t*rng.uniform(4.1,8.4,(n,1)))
        across = length[:,None]*t*curl_wave*rng.uniform(.088,.247,(n,1))
        pale = rng.random(n)<np.clip(.816-.372*side-.28*under+grain,.16,.92)
        silver = np.where(pale,rng.uniform(.57,1.,n),rng.uniform(.021,.143,n))
        silver = silver[:,None]*(.27+.73*ramp(.01,.63,t))*(1.-.24*under[:,None])
        radius = .048
    else:
        length = rng.uniform(.64,2.04,n)*(.85+.14*under+.13*np.cos(.47*x))
        lift = t*rng.uniform(.42,.94,(n,1))
        across = np.sin(t*3.49)*rng.uniform(-.24,.21,(n,1))*t
        silver = None
        radius = .041
    p = points+along(length[:,None]*t,tangent)+along(across,curl)
    p += along(lift*length[:,None]-.07,roots.normal)
    return p,radius,silver


def down(roots,rng):
    x,y,z = roots.point.T
    n = len(x)
    comb = np.column_stack((.29*np.sign(x)+.27*np.sin(.11*y+.22*x),
                            np.full(n,-1.),-.36+.21*np.sin(.136*x+.28*z)))
    tangent,curl = flow(roots,comb,rng,.34)
    t = np.linspace(0.,1.,4)[None]
    length = rng.uniform(.41,1.58,(n,1))*(.79+.34*ramp(32.,58.,abs(x)))[:,None]
    bend = rng.uniform(.08,.41,(n,1))*np.sin(t*1.83)
    waves = rng.uniform(-.13,.13,(n,1))*np.sin(t*3.7)
    p = roots.point[:,None]+along(t*length,tangent)+along(waves,curl)
    p += along((bend+.37*t)*length-.046,roots.normal)
    return p,.012,None


def facial_locks(key,rest,triangles):
    """Return named guide data and root bindings for the two packet densities."""
    pivot = rest[16958]
    points = (rest-pivot)[:,[0,2,1]]*[1000.,1000.,-1000.]
    rng = np.random.default_rng(dict(sophia=29191,mara=9321,malik=2127,captain=6575)[key])
    candidates = skin(points,triangles,rng)
    bearded = key in ('captain','malik')
    scale = {'sophia':.837,'mara':.921}.get(key,1.)

    def packet(name,roots,shape,random=rng):
        p,r,silver = shape
        curves = p[:,:,[0,2,1]]*[.001,-.001,.001]+pivot
        taper = r*(1.-.86*np.linspace(0.,1.,p.shape[1])**1.52)*.001
        width = random.uniform(.74,1.24,len(p))
        return dict(name=name,points=curves,radius=taper,silver=silver,width=width),(roots.ids,roots.weights)

    if bearded:
        captain = key=='captain'
        stubble = beard(candidates,captain,rng)
        fields,bind = packet('Lower beard' if captain else 'Fine stubble',stubble,clipped(stubble,rng,captain))
        if not captain:
            # Keep the same vellus stream. Both packet densities need a
            # representative share of the growth along the rear margin.
            fringe = np.random.default_rng(8041)
            side = pilot_margin(candidates,stubble,fringe)
            extra,anchor = packet('Fine stubble',side,clipped(side,fringe,False),fringe)
            order = fringe.permutation(len(side.point)+len(stubble.point))
            for field in ('points','width'):
                fields[field] = np.concatenate((fields[field],extra[field]))[order]
            bind = tuple(np.concatenate(pair)[order] for pair in zip(bind,anchor))
        yield fields,bind
    fine = cheeks(candidates,scale,bearded,rng)
    yield packet('Vellus',fine,down(fine,rng))


def cheek_trim(locks, anchors, rest, triangles):
    """Shorten the sideburn below each ear, then blend into the silver chin.

    Work in each follicle's surface frame. Keep the buried root, pigment
    and breathing motion unchanged. All distances below are in metres.
    """
    a,b,c = rest[triangles].transpose(1,0,2)
    normal = np.zeros_like(rest)
    areas = np.cross(b-a,c-a)
    for slot in range(3):
        np.add.at(normal,triangles[:,slot],areas)
    normal = unit(normal)
    chin = rest[16958]
    for group in locks:
        if group.name not in {'Jaw','Lower beard','Sideburns','Beard','Chin'}:
            continue
        p = group.points
        ids,w = anchors[group.name]
        up = unit((normal[ids]*w[...,None]).sum(axis=1))
        x,y,z = (p[:,0]-chin).T
        # Shortest at the jaw corner. Leave the upper temple and the longer
        # hair at the centre of the chin at their own lengths.
        side = ramp(.039,.065,abs(x))
        low = np.where(x>0.,.017,.021)
        band = ramp(low,low+.026,z)*ramp(.101,.071,z)
        area = side*band
        # The long white beard curls inward as it passes beneath the
        # chin. The pale outer strands should not form a projecting fan.
        lower = ramp(.036,.016,abs(x))*ramp(.019,.002,z)
        if group.name in {'Beard','Chin'}:
            area = .91*lower
        elif group.name=='Jaw':
            area += .57*lower
        elif group.name=='Lower beard':
            # The shortest returning hairs lie underneath the mandible.
            # Projecting high-lift ends here would light up as one pale tuft.
            area += .69*lower
        turn = np.where(x>0.,.21,.265)
        diff = p-p[:,:1]
        lift = np.maximum(0.,np.sum(diff*up[:,None],axis=2))
        axial = lift[...,None]*up[:,None]
        shorter = 1.-area*.48
        close = 1.-area*(1.-turn)
        if group.name=='Lower beard':
            # Fine hairs at the forward point of the jaw should curl
            # into the clipped volume. Keep a few longer ones on each
            # side, then turn the underside into the darker short stubble.
            bend = ramp(.034,.018,abs(x))*ramp(.024,.009,z)
            bend *= ramp(-.009,.004,y)
            grain = .72+.10*np.sin(591.*x+234.*y)+.09*np.sin(773.*z-478.*x)
            length = np.linalg.norm(diff[:,-1],axis=1)
            dense = bend*ramp(.0018,.0084,length)
            shorter *= 1.-dense*grain
            close *= 1.-.79*dense*grain
            area += .31*dense
        p[:] = p[:,:1]+(diff-axial)*shorter[:,None,None]+axial*close[:,None,None]
        if group.width is None:
            group.width = np.ones(len(p))
        group.width *= 1.-.41*area

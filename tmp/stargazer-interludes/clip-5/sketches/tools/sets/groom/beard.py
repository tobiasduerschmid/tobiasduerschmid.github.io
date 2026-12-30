"""Short facial hair anchored on the exposed surface, clear of the lips and throat."""
import numpy as np
from growth import Locks, hair


def exposed(part, head, skin):
    """Keep only roots visible from below the cheek and from the jaw."""
    p = part.points[:,0]
    x = np.abs(p[:,0])
    y,z = p[:,1],p[:,2]
    chin = -.029 if head.key=='captain' else -.026
    centre = np.array([0.,chin,head.at('head')[2]+.002])
    out = hair.unit(p-centre)
    valid = np.ones(len(p),dtype=bool)
    # Shorter lengths on cheeks than at the chin. Transition around the mouth.
    if head.key=='captain':
        if part.name=='Sideburns':
            valid &= (x<.083)&(y<-.034)
        else:
            # Below the rounded front of the chin the normals turn down toward
            # the throat. Those roots made a second fringe under the jaw.
            valid &= z>1.562+.009*hair.smooth(x/.046)
            valid &= (z<1.589) | (x>.039)
            valid &= y<np.interp(x,[0.,.032,.071],[-.102,-.091,-.023])
            if part.name=='Chin':
                valid &= (z<1.578) | ((x<.009)&(y<-.118))
            if part.name=='Jaw':
                valid &= z<np.interp(x,[.0,.037,.055,.080],[1.571,1.582,1.606,1.639])
        trim = {'Jaw':.48, 'Chin':.30, 'Sideburns':.83}[part.name]
        part.points = p[:,None]+(part.points-p[:,None])*trim
    if head.key=='malik':
        valid &= (z>1.635)&(y<-.018)&(x<.078)
        valid &= y<np.interp(x,[0.,.026,.053,.077],[-.101,-.093,-.064,-.024])
        valid &= (x>.033)|(z<1.673)|((z>1.701)&(z<1.712))
    # Exclude inward-facing oral tissue as well as the far wall of the neck.
    tree = skin.mesh
    for i in np.where(valid)[0]:
        hit,_,_,d = tree.ray_cast(p[i]+out[i]*.082,-out[i])
        valid[i] = hit is not None and abs(d-.082)<.00027
    part.points = part.points[valid]
    if part.silver is not None:
        part.silver = part.silver[valid]
    return part


def silver_tips(rng,proportion,t):
    """Keep a dark base at the follicle and let the white ends catch the light."""
    n = len(proportion)
    pale = rng.random((n,1))<proportion[:,None]
    value = np.where(pale,rng.uniform(.68,1.,(n,1)),rng.uniform(0.,.11,(n,1)))
    return value*(.13+.87*hair.smooth(t/rng.uniform(.22,.61,(n,1))))


def pilot_stubble(sparse,skin,rng):
    """Short tapered growth, densest over Malik's chin and jaw corners."""
    roots = sparse.points[:,0]
    density = 1 + (roots[:,2]<1.674).astype(int)*5
    near = np.repeat(roots,density,axis=0)
    n,m = len(near),6
    near += rng.normal(0.,.00174,near.shape)
    sample = [skin.mesh.find_nearest(q) for q in near]
    p = np.asarray([v for v,_,_,_ in sample])
    normal = np.asarray([out for _,out,_,_ in sample])
    side = hair.smooth((np.abs(p[:,0])-.024)/.052)
    short = hair.smooth((p[:,2]-1.659)/.029)
    length = rng.uniform(.00059,.00266,n)*(1.-.54*short)
    t = np.linspace(0.,1.,m)[None,:,None]
    lean = np.column_stack((-.34*np.sign(p[:,0]),.15+.66*side,-.83+.34*side))
    direction = hair.unit(lean+1.12*normal+rng.normal(0.,.41,p.shape))
    waver = hair.noise(rng,n,m,.00016,2)
    pts = p[:,None]-normal[:,None]*.000068
    pts = pts+t*(direction[:,None]*length[:,None,None]+waver)
    return Locks('Stubble',pts,hair.TAPER(m,4.73e-5,.26))


def sideburns(base,skin,rng):
    """Follow each temple down in front of the ear and around the jaw corner."""
    # Measurements in mm along the comb, from the wave to the silver chin.
    distance = [0.,.19,.42,.59,.70,.8,.9,1.]
    height = [1706.,1683.,1657.,1631.,1609.,1593.,1581.,1571.]
    depth = [-66.,-61.,-55.,-55.,-60.,-70.,-88.,-113.]
    width = [43.,38.,31.,26.,24.,22.,19.,15.]
    n = 5860
    side = rng.choice([-1.,1.],n)
    along = rng.uniform(0.,1.,n)
    s = rng.beta(1.46,1.46,n)-.5
    ramp = hair.smooth((along-.55)/.43)
    offset = s*np.interp(along,distance,width)+rng.normal(0.,1.36,n)
    y = np.interp(along,distance,depth)+offset*(1.-.73*ramp)
    z = np.interp(along,distance,height)-offset*ramp
    y = np.minimum(y,-33.)
    samples = [skin.mesh.ray_cast((.2*d,.001*b,.001*c),(-d,0.,0.))
               for d,b,c in zip(side,y,z)]
    hits = [(i,pos,normal) for i,(pos,normal,tri,_) in enumerate(samples)
            if pos is not None and abs(pos[0])>.030 and tri<len(skin.head.surface)]
    ids = np.asarray([i for i,_,_ in hits])
    p = np.array([pos for _,pos,_ in hits])
    normal = np.array([v for _,_,v in hits])
    h = ramp[ids]
    n,m = len(p),base.points.shape[1]
    # A little bend lifts the shafts off the face. Keep the tips close
    # enough to shade the skin between the ear and beard during a turn.
    sweep = hair.smooth((.46-along[ids])/.42)
    brush = np.column_stack((np.zeros(n),.11+.49*sweep-.94*h,-1.+.31*h))
    brush += rng.normal(0.,.24,(n,3))
    brush -= (normal*brush).sum(axis=1)[:,None]*normal
    curl = hair.unit(np.cross(brush,normal))
    t = np.linspace(0.,1.,m)[None,:]
    edge = hair.smooth((np.abs(s[ids])-.16)/.34)
    length = rng.uniform(.0066,.0131,n)*(1.+.37*sweep-.48*h)*(1.-.43*edge)
    spin = rng.uniform(0.,6.28,(n,1))+t*5.5
    lift = np.sin(2.59*t)*rng.uniform(.00066,.00228,(n,1))-.00011
    twist = np.sin(spin)*rng.uniform(.00022,.00142,(n,1))*hair.smooth(t/.36)
    flow = hair.unit(brush+.145*normal)
    pts = p[:,None]+flow[:,None,:]*(length[:,None]*t)[:,:,None]
    pts += normal[:,None]*lift[:,:,None]+curl[:,None]*twist[:,:,None]
    grey = silver_tips(rng,.16+.29*sweep+.38*h,t)
    base.points = np.concatenate((base.points,pts))
    base.silver = np.concatenate((base.silver,grey))
    return base


def moustache(skin,rng):
    """The lip rolls beneath two separate dark wings with a few white hairs mixed in."""
    n,m = 770,10
    x = rng.uniform(-37.,37.,n)
    ax = np.abs(x)
    top = np.interp(ax,[.0,6.,18.,30.,37.],[1625.,1625.3,1623.,1619.,1612.])
    bottom = np.interp(ax,[.0,10.,22.,30.,37.],[1619.,1617.,1615.6,1610.,1605.])
    z = rng.uniform(bottom,top)+rng.normal(0.,.61,n)
    descent = np.interp(ax,[0.,15.,27.,37.],[4.3,4.1,6.1,7.6])*rng.uniform(.65,1.24,n)
    reach = np.sign(x)*np.interp(ax,[0.,10.,23.,37.],[1.3,5.4,6.9,3.0])
    reach += rng.normal(0,1.22,n)
    t = np.linspace(0.,1.,m)[None,:]
    u = x[:,None]+reach[:,None]*(1.27*t-.27*t*t)
    h = z[:,None]-descent[:,None]*(.78*t+.22*t*t)
    noise = hair.noise(rng,n,m,.24)*t[:,:,None]
    u += noise[:,:,0]
    h += noise[:,:,2]
    y = skin.depth(u,h)
    # Allow long ends to stand off the skin at the outer corners.
    y -= (-.09+np.sin(2.19*t)*rng.uniform(1.7,3.64,(n,1))+noise[:,:,1])
    p = np.stack((u,y,h),axis=-1)*.001
    silver = silver_tips(rng,.13+.16*hair.smooth(ax/31.),t)
    return Locks('Moustache',p,hair.TAPER(m,4.31e-5,.16),silver)


def chin_tuft(skin,rng):
    """A small dark triangle beneath the lip, distinct from the silver main beard."""
    n,m = 178,6
    ax = rng.uniform(-10.,10.,n)
    z = 1594.-rng.uniform(1.4,5.2,n)-.12*np.abs(ax)
    t = np.linspace(0.,1.,m)[None]
    x = ax[:,None]*(1-.48*t) + rng.normal(0,1.5,(n,1))*t
    h = z[:,None]-t*rng.uniform(2.4,4.8,(n,1))
    y = skin.depth(x,h)-.11-np.sin(t*2.11)*rng.uniform(.56,2.62,(n,1))
    p = np.stack((x,y,h),axis=-1)*.001
    silver = silver_tips(rng,np.full(n,.27),t)
    return Locks('Under lip',p,hair.TAPER(m,4.78e-5,.28),silver)


def jawline(skin,rng):
    """White strokes cross over the darker, very short clipped chin hairs."""
    n,m = 1230,13
    x = rng.uniform(-42.,42.,n)
    side = hair.smooth((np.abs(x)-21.)/20.)
    # The first silver whiskers grow in small, irregular tufts above the
    # clipped base. Use a separate stream to keep the existing curl pattern.
    rise = rng.uniform(0.,13.7,n)
    tufts = np.sin(.48*x)+.63*np.cos(.89*x)
    edge = np.random.default_rng(2858).normal(1.24,2.41,n)
    z = 1564.2+.007*x*x+rise+hair.smooth((rise-4.)/9.)*np.clip(edge+tufts,-2.7,5.2)
    length = rng.uniform(5.4,12.5,n)*(1.-.28*side)
    root = [skin.front(a,b) for a,b in zip(x,z)]
    p = np.array([s for s,_ in root])
    normal = np.array([v for _,v in root])
    # The lower hairs are curved back towards the throat. Their tips must
    # not describe a second, straight jaw on top of the moving expression.
    outward = np.sign(x)*(.043+side*.34)
    direction = hair.unit(np.column_stack((outward,.22*side,-np.ones(n)))
                          +.20*normal+rng.normal(0.,.18,(n,3)))
    across = hair.unit(np.cross(normal,direction))
    t = np.linspace(0.,1.,m)[None,:]
    rise = np.sin(3.06*t)*rng.uniform(1.17,2.88,(n,1))-.12
    turns = t*rng.uniform(4.4,7.6,(n,1))+rng.uniform(0.,6.28,(n,1))
    ripple = np.sin(turns)*hair.smooth(t/.28)*rng.uniform(.34,1.44,(n,1))
    pts = p[:,None]+direction[:,None,:]*(t*length[:,None])[:,:,None]
    pts += normal[:,None,:]*rise[:,:,None]+across[:,None,:]*ripple[:,:,None]
    pts += hair.noise(rng,n,m,.144)*t[:,:,None]
    # White tips curl under the chin and disappear into its shadow.
    # Follow the jaw arc across the face so the fade survives a head turn.
    height = pts[...,2]-.007*pts[...,0]**2
    under = 1.-hair.smooth((height-1554.)/14.)
    pts[...,1] += 3.7*under*t**2
    pts[...,2] += 1.65*under*t**2
    silver = silver_tips(rng,.67-.29*side,t)*(1.-.78*under)
    return Locks('Beard',pts*.001,hair.TAPER(m,4.73e-5,.19),silver)

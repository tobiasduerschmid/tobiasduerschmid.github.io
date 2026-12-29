"""Rest-space facial muscle displacements for both Blender shape keys and the player."""
import numpy as np
from scipy.sparse import csr_matrix
from scipy.spatial import cKDTree

from portrait_uv import smooth


def bone_families(data,roots):
    # A facial joint belongs to the closest selected ancestor in the bind rig.
    names = data['bones'].tolist()
    tree = data['parent']
    index = {name:i for i,name in enumerate(roots)}
    def owner(k):
        while k>=0:
            if names[k] in index:
                return index[names[k]]
            k = tree[k]
        return 0
    return np.array([owner(k) for k in range(len(names))])


def clusters(data):
    return csr_matrix((data['head_w_val'],(data['head_w_row'],data['head_w_col'])),
                      shape=(len(data['head_v']),len(data['bones'])))


def lids(points,eyes,rings):
    # Arc the upper and lower lids independently over each cornea. The lash
    # roots and tear line follow the actual moving edge, including in profile.
    closed = np.zeros_like(points)
    wide = np.zeros_like(points)
    squint = np.zeros_like(points)
    for center,loop in zip(eyes,rings[:2]):
        p = points-center
        x,d,z = (p*[1,-1,1]).T
        lo,hi = loop[:31],np.r_[loop[0],loop[:29:-1]]
        def edge(row):
            order = row[np.argsort(x[row])]
            return np.interp(x,x[order],z[order])
        a,b = edge(lo),edge(hi)
        gap = np.maximum(0,b-a)
        upper = smooth(.34,.71,(z-a)/np.maximum(.15,gap))
        falloff = np.where(z>b,z-b,np.maximum(a-z,0))
        control = smooth(10.6,.75,falloff)*smooth(3.6,10.,d)*smooth(15.,7.8,z)
        control[24049:30495] = 0.
        control[loop] = 1.
        close = (a+gap*.173-np.clip(z,a,b)+(.5-upper)*1.32)*control
        closed[:,2] += close
        r2 = d*d+z*z
        advance = np.sqrt(np.maximum(0.,r2-(z+close)**2))-d
        # Make room at the lid for the corneal bulge, especially in mid-blink.
        closed[:,1] -= np.clip(advance,-1.1,2.4)*control+control*upper*1.13
        wide[:,2] += (.24*upper-.067)*gap*control
        squint[:,2] += (.28-.39*upper)*gap*control
        squint[:,1] -= .39*control
    return {'blink':closed,'wide':wide,'squint':squint}


def muscles(data,eyes,rings):
    p = data['head_v'].astype(float)*1000.
    names = data['bones'].tolist()
    w = clusters(data)
    weights = lambda needle:w@np.array([float(needle in label) for label in names])
    def bone(name):
        return data['rest'][names.index(name),:3,3]*1000
    def up(z):
        return np.column_stack([np.zeros((len(z),2)),z])
    def gaussian(*parts):
        return np.exp(-sum(v*v for v in parts))
    jaw = w@(bone_families(data,['head','FACIAL_C_Jaw'])==1).astype(float)
    center = .5*(p[2883]+p[2905])
    x,d,z = ((p-center)*[1,-1,1]).T
    dx = np.abs(x)
    scale = abs(p[6135,0])/23.6
    lip = (smooth(-23.,-5.,d)*smooth(36.,19.,dx/scale)*smooth(22.,11.,abs(z)))
    lip[24049:] = 0.
    lower = weights('LipLower')+weights('LowerLip')
    upper = weights('LipUpper')+weights('UpperLip')
    ratio = lower/np.maximum(.001,lower+upper)
    split = smooth(.0,.44,lower+upper)
    below = (1.-split)*smooth(.16,-2.,z)+split*ratio
    # Retain the skeleton's division at the occlusal line. Soften its
    # edge into the cheek before the corners of the mouth.
    mask = lip*smooth(1.12,.62,dx/(23.6*scale))
    follow = np.clip(jaw+(below-jaw)*mask,0.,1.)
    delta = p-bone('FACIAL_C_Jaw')
    y = delta[:,1]*.98163-delta[:,2]*.19081
    h = delta[:,1]*.19081+delta[:,2]*.98163
    rotation = np.column_stack([delta[:,0]*0,y-delta[:,1],h-delta[:,2]])
    shapes = {'jaw':rotation*follow[:,None]}
    roll = lip*smooth(1.,.62,dx/(23.6*scale))
    shapes['openTop'] = up(roll*(1.-below)*4.7)
    shapes['openBase'] = up(roll*below*-4.0)
    shapes['seal'] = up(roll*(below-.2)*15.4)
    shapes['round'] = np.column_stack([-x*lip*.18,-lip*5.,(below-.5)*roll*2.8])
    shapes['spread'] = np.column_stack([x*lip*.14,lip*1.2,-.7*roll])
    shapes['press'] = np.column_stack([x*lip*.04,lip*.36,(below-.5)*roll*1.4])
    tongue = weights('Tongue')
    shapes['tongue'] = np.column_stack([x*0,-tongue*2.,6.*tongue*smooth(-42.,-9.,d)])
    eye_mid = eyes.mean(axis=0)
    rel = (p-eye_mid)*[1,-1,1]
    for sign,letter in [(-1,'R'),(1,'L')]:
        xs = x*sign/scale
        cut = smooth(-3.,9.,xs)
        cheeks = gaussian((xs-30)/17.,(z-20)/21.,(d+15)/23.)
        lift = gaussian((xs-21.)/17.,(z+1)/12.,(d+9)/19.)
        amp = cut*lift
        for field in (amp,cheeks):
            field[24049:] = 0.
        shapes['smile'+letter] = np.column_stack([sign*(4.8*amp+cheeks),
            2.4*amp-1.1*cheeks,6.4*amp+2.8*cheeks])
        shapes['frown'+letter] = up(-5.1*amp)
        brow = gaussian((xs-26)/26.,(rel[:,2]-22.)/14.,(rel[:,1]-14)/24.)
        brow *= cut*smooth(6.6,13.,rel[:,2])
        brow[24049:] = 0.
        inner = smooth(29.,14.,xs)
        shapes['inner'+letter] = up(7.*brow*inner)
        shapes['arch'+letter] = up(6.*brow*(1.-inner))
    shapes.update(lids(p,eyes,rings))
    return {name:delta*.001 for name,delta in shapes.items()}


def complexion(data,eyes,rings):
    # A small-scale occlusion term stays in skin coordinates as the light moves.
    p = data['head_v'].astype(float)*1000.
    x,d,h = ((p-eyes.mean(axis=0))*[1,-1,1]).T
    radius = np.linalg.norm(eyes[1]-eyes[0])*.5
    jaw = p[16958,2]
    mouth = p[[2905,2883]].mean(axis=0)
    mx,md,mz = ((p-mouth)*[1,-1,1]).T
    shade = 1.-.30*smooth(10.,-22.,d)*smooth(.5,1.94,abs(x)/radius)
    shade *= .26+.74*smooth(-21.,22.,p[:,2]-jaw)
    shade *= .58+.42*smooth(-4.,24.,d)
    shade *= 1.-.55*smooth(.83,1.9,h/radius)
    shade *= 1.-.44*smooth(1.37,2.35,abs(x)/radius)*smooth(-22.,28.,h)
    shade *= 1.-.28*smooth(-14.,-1.,d)*smooth(jaw+6.,jaw-12.,p[:,2])
    # Use the depth behind the vermilion boundary to darken the mouth interior.
    dist = cKDTree(p[rings[2]]).query(p)[0]
    breadth = p[6135,0]
    lip = smooth(breadth+2.,breadth*.79,abs(mx))*smooth(13.,7.,abs(mz))
    lip *= smooth(-14.,-4.,md)*smooth(0.,2.,dist)
    palate = smooth(6.,1.,abs(mz))*smooth(breadth,breadth*.55,abs(mx))*smooth(1.,-5.,md)
    palate *= smooth(-35.,-13.,md)
    shade *= 1.-.92*palate
    shade[24049:] = 1.
    eye = np.minimum.reduce([np.linalg.norm(p-centre,axis=1) for centre in eyes])
    return np.column_stack([shade,lip,smooth(27.,14.5,eye)])

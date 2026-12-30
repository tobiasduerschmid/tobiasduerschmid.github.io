"""Sewn relief on the pilot's close-up panels, with the underlying rig kept intact."""
import numpy as np
from scipy.sparse import csr_matrix, kron, vstack
from scipy.interpolate import PchipInterpolator


def pleat(x,width):
    """A turned edge bulges on one side of its crease. Distance is in mm."""
    t=x/width
    return np.exp(-t*t)-.66*np.exp(-((t-1.18)*1.28)**2)


def stand(u,v):
    # Arc around the stand, then height above the two rows of piping.
    s=np.minimum(u,126.-u)
    y=np.interp(v,[0,1,2,3,4,5,6,7],[0.,1.,2.,7.,27.,42.,46.,48.])
    bias=np.where(u<63.,1.,-1.)
    load=np.exp(-((s-14.)/9.)**2)
    fan=s*3.21-.36*y+2.*bias
    tension=pleat(fan-48.,4.9)+.67*pleat(fan-60.+.006*y*y,5.8)
    seam=.31*pleat(y-5.1,2.4)+.23*pleat(44.1-y,1.9)
    frill=.15*np.sin(2.01*s+.13*y+.64*np.sin(y*.29))
    ridge=.51*load*tension+seam+.33*load*pleat(y+.44*s-25.+bias,4.9)
    return (ridge+frill)*np.clip((6.4-v)*2.,0.,1.)


def patch(u,v):
    # The metal tab is pressed into the cream facing. The first stitch
    # line holds the outer seam while load gathers at two of the rivets.
    x=(u-6.)*3.03
    y=np.interp(v,[0.,1.,2.,3.,4.,5.],[-21.,-19.,-16.,16.,19.,21.])
    pin=np.hypot(np.abs(x)-5.53,np.abs(y)-6.3)
    sink=-.43*np.exp(-(pin/1.88)**2)
    crease=pleat(y-.84*x+2.,2.13)*np.exp(-((x+8.)/6.6)**2)
    crease+=.77*pleat(x+.46*y-12.,2.25)*np.exp(-((y-4.)/12.)**2)
    hem=np.minimum(18.2-np.abs(x),21.-np.abs(y))
    stitches=1.+.43*np.sin((x+y)*1.927)
    return .63*crease+sink-.19*pleat(hem-2.63,1.26)*stitches


def roll(u,v):
    # A compressed pad has fine breaks transverse to the rolled seam.
    distance=np.minimum(u,126.-u)*3.7
    seam=np.exp(-((v-3.1)/3.)**2)
    return seam*(.21*pleat(distance-1.91*v-32.,3.7)
                 -.147*np.sin(1.56*u+.64*v+.83*np.sin(.46*u)))


def bib(u,v):
    # The canvas folds diagonally from the zip and the loaded strap.
    # Hold the horizontal run of the lower breast welt.
    y=u*3.73
    x=v*1.43
    left=np.exp(-((x-16.)/19.)**2)
    right=np.exp(-((x-72.)/25.)**2)
    bend=y+.58*x+.0037*(x-27.)**2
    deep=.94*left*pleat(bend-32.,4.8)+.73*right*pleat(y-.34*x+9.,4.42)
    shallow=.47*left*pleat(bend-18.,2.89)-.35*right*pleat(y-.21*x+11.,2.68)
    pucker=.21*np.cos(1.03*x+.46*y+.38*np.cos(.47*x))
    return (deep+shallow)*np.exp(-(y/40.)**2)+pucker*pleat(y-3.1,3.6)


def keeper(u,v):
    # The end of the keeper is rolled back over a stiff strap.
    x=(v-7.)*3.1
    y=u*4.3
    rolled=pleat(y+.17*x-5.32,2.52)+.74*pleat(y-.07*x-13.2,2.37)
    crush=.29*np.sin(.91*x+.4*u)*np.exp(-((y-5.8)/6.3)**2)
    return .65*rolled+crush


# One sample count per original interval. Keep the little return flaps
# and cords after the first grid in each panel. They have their own cut.
PANELS={
    ('Collar stand','Uniform'):(1,[2]*126,[1,1,2,8,6,2,1,1,1,1],stand),
    ('Quilted flight collar','Sail'):(1,[3]*126,[2,3,3,3,3,3,2,2,2,2,4],roll),
    ('Ivory neck patches','Linen'):(2,[5]*12,[2,3,24,3,2],patch),
    ('Ivory breast panel','Linen'):(2,[3]*10+[1]*41,[2]*62,bib),
    ('Fold over strap','Uniform'):(2,[3]*8,[3]*14,keeper)
}


def axis(counts):
    stops=np.cumsum([0,*counts])
    x=np.interp(np.arange(stops[-1]+1),stops,np.arange(len(stops)))
    low=np.minimum(x.astype(int),len(counts)-1)
    t=x-low
    rows=np.arange(len(x))
    weights=csr_matrix((np.r_[1.-t,t],(np.tile(rows,2),np.r_[low,low+1])),
                       shape=(len(x),len(stops)))
    weights.eliminate_zeros()
    return x,weights


def lattice(rows,columns,reverse):
    grid=np.arange(rows*columns).reshape(rows,columns)
    a=grid[:-1,:-1].ravel()
    b=a+columns
    corners=[a+1,b+1,b,a+1,b,a] if reverse else [a,b,b+1,a,b+1,a+1]
    return np.stack(corners,1).reshape(-1,3)


def quilt(label,material,points,faces,influence):
    """Subdivide the drafted cloth before assembly. Existing weights interpolate
    along each seam, preserving the different influences on its opposite sides.
    """
    counts=PANELS.get((label,material))
    if counts is None:
        return points,faces,influence
    sides,along,across,fold=counts
    rows,cols=len(along)+1,len(across)+1
    size=rows*cols
    # Mesh and skin share a bilinear map. Keep a smooth turn along the
    # curved arc. Borders sewn to neighbouring pieces stay exactly linear.
    u,warp=axis(along)
    v,weft=axis(across)
    mapping=kron(warp,weft,format='csr')
    edge=np.minimum(u,rows-1-u)[:,None]*np.minimum(v,cols-1-v)
    envelope=np.clip(edge*2.,0.,1.)
    height=fold(u[:,None],v[None,:])*envelope*.001
    output,triangles,bindings=[],[],[]
    start=offset=0
    for p,f in zip(np.split(points,sides),np.split(faces,sides),strict=True):
        f=f-start
        reverse=bool(f[0,0])
        original=lattice(rows,cols,reverse)
        tail=f[len(original):]
        if not np.array_equal(original,f[:len(original)]) or np.any(tail<size):
            raise ValueError('Unexpected garment layout on '+label)
        panel=p[:size].reshape(rows,cols,3)
        dense=(mapping@p[:size]).reshape(len(u),len(v),3)
        smooth=PchipInterpolator(np.arange(rows),panel)(u)
        arc=np.r_[0.,np.cumsum(np.linalg.norm(np.diff(panel,axis=1),axis=2).mean(0))]
        smooth=PchipInterpolator(arc,smooth,axis=1)(weft@arc)
        if fold is bib:
            # The bib doubles back tightly at each notch. Press the
            # curved folds in depth and keep that exact cut in the plane.
            dense[:,:,1]+=(smooth[:,:,1]-dense[:,:,1])*envelope-height
        else:
            dense+=(smooth-dense)*envelope[...,None]
            normal=np.cross(np.gradient(dense,axis=0),np.gradient(dense,axis=1))
            normal/=np.maximum(np.linalg.norm(normal,axis=2,keepdims=True),1.e-12)
            dense+=normal*height[...,None]*(-1. if reverse else 1.)
        output.extend((dense.reshape(-1,3),p[size:]))
        triangles.extend((lattice(len(u),len(v),reverse)+offset,tail+offset+height.size-size))
        bindings.extend((mapping@influence[start:start+size],influence[start+size:start+len(p)]))
        start+=len(p)
        offset+=height.size+len(p)-size
    return np.vstack(output),np.vstack(triangles),vstack(bindings,format='csr')

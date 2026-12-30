"""Reusable fillets, stitches and curved seams in the actual suit surface."""
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from cut_pose import cloth

FRONT = np.array([0.,-1.,0.])
UP = np.array([0.,0.,1.])
ACROSS = np.array([1.,0.,0.])


def unit(x):
    return x/np.maximum(1.e-10,np.linalg.norm(x,axis=-1,keepdims=True))


class Front:
    def __init__(self,coat):
        self.v = coat.v[(coat.v[:,1]<-.024)&(np.abs(coat.v[:,0])<.235)]
        self.tree = cKDTree(self.v[:,[0,2]])

    def point(self,x,z,over):
        x,z = np.broadcast_arrays(x,z)
        d,i = self.tree.query(np.stack((x,z),axis=-1),k=6)
        measure = (d+.001)**-2.4
        y = (measure*self.v[i,1]).sum(-1)/measure.sum(-1)
        return np.stack([x,y-over,z],axis=-1)

    def patch(self,x,z,over,blur=1.12):
        # A local plane fitted through the nearest points avoids sharp divots at
        # the stitch lines and leaves the flaps draped over the larger folds.
        x,z = np.broadcast_arrays(x,z)
        d,i = self.tree.query(np.stack((x,z),axis=-1),k=11)
        px,py,pz = np.moveaxis(self.v[i],-1,0)
        b = np.stack([(px-x[...,None])*100.,(pz-z[...,None])*100.,np.ones_like(d)],axis=-1)
        a = (b/(.004+d)[...,None]).swapaxes(-1,-2)
        coeff = np.linalg.solve(a@b+np.diag([.16,.16,.001]),a@py[...,None])
        depth = np.clip(coeff[...,2,0],py.min(-1)-.001,py.max(-1)+.001)
        depth = gaussian_filter(depth,blur,mode='nearest')
        return np.stack([x,depth-over,z],axis=-1)


def stagger(dress,label,material,path,radius=.00035,pitch=.0034,*,closed=False):
    """Short lengths of topstitch with a break and a rounded end at each stitch."""
    line = cloth.even_curve(path,pitch*.5,closed,.6)
    if len(line)<4:
        return
    a,b = line[:-1:2],line[1::2]
    tangent = unit(b-a)
    n = np.cross(tangent,FRONT)
    vertical = np.linalg.norm(n,axis=1)<.1
    n[vertical] = np.cross(tangent[vertical],UP)
    side = unit(n)
    normal = unit(np.cross(tangent,side))
    theta = np.arange(4)*np.pi*.5
    rings = side[:,None]*np.cos(theta)[:,None]+normal[:,None]*np.sin(theta)[:,None]
    centers = np.stack([a-(b-a)*.22,b+(b-a)*.22],axis=1)
    coords = centers[:,:,None]+radius*rings[:,None]
    ids = np.arange(len(coords)*8).reshape(-1,8)
    index = np.array([[j,(j+1)%4,(j+1)%4+4,j+4] for j in range(4)])
    dress.collect(label,material,coords.reshape(-1,3),ids[:,index].reshape(-1,4))


def plate(dress,label,material,center,across,out,width,height,depth,rounding=None):
    """A bevelled base, rounded sides and flat face, with a quarter-circle at each corner."""
    outward = unit(out)
    across = unit(across-np.dot(across,outward)*outward)
    up = np.cross(outward,across)
    radius = min(width*.36,height*.36,rounding if rounding else .0016)
    bevel = min(.00087,depth*.36,radius*.72)
    theta = np.linspace(0.,np.pi*.5,4)+np.arange(4)[:,None]*np.pi*.5
    corner = np.cos(theta)[...,None]*across+np.sin(theta)[...,None]*up
    offset = np.array([(1,1),(-1,1),(-1,-1),(1,-1)])[:,None]
    origin = across*(width*.5-radius)*offset[:,:,0:1]+up*(height*.5-radius)*offset[:,:,1:2]
    rows = []
    for d,h in [(0.,-.0005),(0.,depth-bevel),(.31*bevel,depth-.24*bevel),(bevel,depth)]:
        rows.append((center+origin+corner*(radius-d)+outward*h).reshape(-1,3))
    # A supporting loop separates the highlight on the rounded lip from
    # the flat machined face, avoiding a diagonal across a rectangular tab.
    face = center+outward*depth
    flat = rows[-1]-face
    rows.extend((face+flat*.964,face+flat*.001))
    dress.sheet(label,material,np.stack(rows,1),True,False)


def stud(dress,label,material,centre,out,radius=.0012):
    """Low domed rivet. The foot beds into the face of the mounting plate."""
    away = unit(out)
    line = np.cross(UP,away)
    if np.linalg.norm(line)<.1:
        line = np.cross(ACROSS,away)
    line = unit(line)
    tangent = np.cross(away,line)
    theta = np.arange(9)*np.pi*2./9.
    arcs = np.cos(theta)[:,None]*line+np.sin(theta)[:,None]*tangent
    profile = [(1.,-.23),(.98,.18),(.76,.4),(.02,.49)]
    vertex = np.stack([centre+radius*(arcs*w+away*h) for w,h in profile],1)
    dress.sheet(label,material,vertex,True,False)


def edge_band(dress,label,material,path,out,width,depth):
    """A narrow folded or metal edge with visible bevels at a grazing angle."""
    away = unit(np.broadcast_to(out,path.shape))
    widthwise = unit(np.cross(away,np.gradient(path,axis=0)))
    grid = np.stack([path+widthwise*(width*a)+away*(depth*b) for a,b in
                     [(-.5,-.18),(-.5,.61),(-.412,.96),(.412,.96),(.5,.61),(.5,-.18)]],1)
    dress.sheet(label,material,grid,reverse=False)

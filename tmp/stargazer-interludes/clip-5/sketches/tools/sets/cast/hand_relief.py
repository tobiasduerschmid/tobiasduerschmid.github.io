"""Engrave the dorsal anatomy into the hands' original UV islands.

The Unreal bodies share a mirrored hand layout but have distinct proportions.
The height and tissue fields follow the actual bind joints in millimetres.
Neither changes finger contact, the mesh order or the sleeve weights.
"""
import numpy as np
from scipy.ndimage import distance_transform_edt

SIZE = 896
BLOCK = 16
DIGITS = ('index','middle','ring','pinky','thumb')


def ease(t):
    v = np.clip(t,0.,1.)
    return v*v*(3.-2.*v)


def hill(t):
    return np.exp(-t*t)


def surface(data,faces,features,origin):
    """Return the feature values at texel centres and their indices in the tile."""
    triangles = data['body_tri'][faces]
    uv = data['body_uv'].reshape(-1,3,2)[faces]
    coords = ((uv-origin)*(2*SIZE)-.5).astype('f4')
    low = np.maximum(0,np.ceil(coords.min(1))).astype(int)
    high = np.minimum(SIZE-1,np.floor(coords.max(1))).astype(int)
    counts = np.maximum(0,high-low+1)
    area = counts.prod(1)
    index = np.repeat(np.arange(len(triangles)),area)
    offset = np.arange(len(index))-(np.cumsum(area)-area)[index]
    stride = counts[index,0]
    x = low[index,0]+offset%stride
    y = low[index,1]+offset//stride
    u,v = (coords[:,1:]-coords[:,:1]).transpose(1,0,2)
    det = u[:,0]*v[:,1]-u[:,1]*v[:,0]
    det[np.abs(det)<1.e-9] = np.nan
    a,b = x-coords[index,0,0],y-coords[index,0,1]
    s = (a*v[index,1]-b*v[index,0])/det[index]
    t = (b*u[index,0]-a*u[index,1])/det[index]
    keep = (s>=0.)&(t>=0.)&(s+t<=1.)
    corners = triangles[index[keep]]
    weights = np.column_stack((1.-s[keep]-t[keep],s[keep],t[keep])).astype('f4')
    values = np.einsum('ij,ijk->ik',weights,features[corners])
    return y[keep],x[keep],values


class Palm:
    def __init__(self,key,data,nail,side):
        self.side = '_'+side
        self.sign = 1. if side=='l' else -1.
        self.joints = dict(zip(data['bones'],data['rest'],strict=True))
        self.wrist = self.joints['hand'+self.side][:3,3]
        self.ratio = 86./np.linalg.norm(self.joints['middle_01'+self.side][:3,3]-self.wrist)
        self.age = {'sophia':.73,'mara':.82,'malik':.9,'captain':1.}[key]
        points = data['body_v']
        normals = np.zeros_like(points)
        np.add.at(normals,data['body_tri'].ravel(),data['body_normal'])
        normals /= np.maximum(.0001,np.linalg.norm(normals,axis=1,keepdims=True))
        extent = self.sign*points[data['body_tri'],0]
        selected = extent.max(1)>self.sign*self.wrist[0]-.086
        features = np.column_stack((points,normals,nail[:,:3])).astype('f4')
        origin = np.array([1.5 if side=='l' else 1.,.5])
        self.rows,self.cols,values = surface(data,selected,features,origin)
        self.points,self.normals,self.nail = np.split(values,3,axis=1)
        self.height = np.zeros(len(values))
        self.tissue = np.zeros(len(values))

    def region(self,name,ids=slice(None)):
        joint = self.joints[name+self.side]
        # Positive X follows extension. Y is the back of the hand.
        frame = joint[:3,:3].astype('f4')*[self.sign,-self.sign,-self.sign]
        local = (self.points[ids]-joint[:3,3])@frame*self.ratio
        return *local.T,self.normals[ids]@frame[:,1]

    def tendons(self):
        x,y,z,direction = self.region('hand')
        back = ease((direction+.21)/.71)*ease((x+29.)/38.)*ease((99.-x)/22.)
        hand = self.joints['hand'+self.side][:3,:3]*[self.sign,-self.sign,-self.sign]
        for i,digit in enumerate(DIGITS[:4]):
            knuckle = self.joints[digit+'_01'+self.side][:3,3]
            end,_,side = (knuckle-self.wrist)@hand*self.ratio
            width = 3.46+.9*ease(x/63.)
            u = np.clip((x+8.)/(end+8.),0.,1.)
            line = (z-side*(.39+.61*u)+1.32*np.sin(3.14*u+i)*np.sin(3.14*u))/width
            weight = back*ease((end+5.-x)/22.)*ease((x+19.)/33.)
            # At rest an extensor cord stands well under a millimetre proud and
            # fades into the back of the hand without a trough beside it.
            self.height += self.age*weight*(.62*hill(line*.8)-.12*hill(line*.45))
        # The superficial arch divides before the wrist. A faint cool undertone
        # and a lower ridge separate the short branches from the extensor cords.
        phase = self.age*8.+self.sign*1.2
        trail = .77*np.sin(.175*x+phase)+1.5*np.cos(.108*x+self.sign)
        vessels = np.zeros(len(x))
        if self.side=='_l':
            paths = [(-17,33,13,17,3.),(26,68,17,8,-3.),(64,89,8,16,-1.5),
                     (19,68,-26,8,4.),(20,75,-26,-32,.9),(-17,25,-14,-26,-2.),
                     (47,79,1,-12,1.),(24,49,17,28,1.6)]
        else:
            paths = [(-23,41,-11,-14,3.3),(33,75,-14,-23,-3.),
                     (12,61,23,-14,2.4),(49,84,-7,-1,-1.4),
                     (-15,26,12,20,1.1),(11,66,23,29,2.2),(16,45,-13,-24,-2.)]
        for start,end,from_z,to_z,bend in paths:
            t = np.clip((x-start)/(end-start),0.,1.)
            path = from_z+(to_z-from_z)*t+bend*np.sin(t*np.pi)+trail
            gate = ease((x-start)/7.)*ease((end-x)/12.)
            vessels = np.maximum(vessels,gate*hill((z-path)/2.5))
        vessels *= back*self.age**2
        self.height += .30*vessels
        self.tissue -= .42*vessels

    def joint(self,digit,k):
        name = digit+'_0'+str(k)
        pos = self.joints[name+self.side][:3,3]
        delta = self.points-pos
        ids = np.flatnonzero(np.einsum('ij,ij->i',delta,delta)<(31./self.ratio)**2)
        x,y,z,normal = self.region(name,ids)
        thumb = digit=='thumb'
        span = (11.3,9.45,7.75)[k-1]*(1.23 if thumb else .92 if digit=='pinky' else 1.)
        back = ease((normal+.51)/.86)*ease((y+3.)/6.)
        palm = ease((-normal+.61)/.93)*ease((4.-y)/7.)
        u = z/span
        side = np.exp(-(u**4))
        curve = x+1.89*u*u+.46*u+np.sin(.92*u)*.25
        # Each knuckle has a pair of small, uneven hollows beside a rounded
        # prominence. Tendons past it taper towards the nail bed.
        ridge = hill(curve/(.79*span))
        crown = 1.22*hill((z-.61)/(.66*span))-.41*hill((abs(z)-.81*span)/(.24*span))
        height = back*ridge*crown*(1.49,.77,.53)[k-1]
        height += back*.29*hill(z/3.5)*hill((x-10.)/8.)*(k!=3)
        tissue = .21*ridge*back*side
        # Fold pairs widen at the thumb base. On the palm the single strong
        # hinge is offset distally by the thickness of the pad.
        shift = (5.1 if k==1 else 1.41) if thumb else (10.6 if k==1 else 1.36)
        fold = hill((x-shift-1.58*u*u)/.66)
        fold += .43*hill((x-shift-1.96-.56*u*u-.7*u)/.48)
        fold *= side*palm
        width = 1.42 if thumb else 1.
        wobble = .21*np.sin(1.06*z)+.095*np.cos(.56*z+1.7*x)
        for n,amount in [(-1.5,.33),(-.42,.91),(.68,.74),(1.72,.4)]:
            line = curve-width*(n*1.81+1.17*u*u+n*.39*u)+wobble
            strength = (1. if k>1 else .54)*amount
            fold += strength*side*back*hill(line/(.46*width))
        self.height[ids] += self.age*(height-.31*fold)
        self.tissue[ids] += tissue+.79*fold

    def plates(self):
        u,v,direction = self.nail.T
        bed = abs(u)**3.86+abs(v)**2.91
        cuticle = hill((bed-1.05)/.17)*ease((direction-.28)/.32)
        edge = ease((1.17-bed)/.36)*ease((direction-.29)/.32)
        self.height += (.20+.13*hill(v))*edge-.116*cuticle
        self.tissue += .36*cuticle

    def texture(self):
        self.tendons()
        for name in DIGITS:
            for bone in (1,2,3):
                self.joint(name,bone)
        self.plates()
        # Red encodes -1.2 to +2.8 mm. Green holds veins below 0.5 and skin
        # folds above it. Extend six texels across every UV seam for mipmaps.
        tile = np.empty((SIZE,SIZE,2),dtype='u1')
        tile[:] = [77,128]
        values = np.column_stack((.30+.25*self.height,.5+.5*self.tissue))
        tile[self.rows,self.cols] = np.rint(np.clip(values,0.,1.)*255.)
        empty = np.ones((SIZE,SIZE),bool)
        empty[self.rows,self.cols] = False
        distance,source = distance_transform_edt(empty,return_indices=True)
        fill = empty&(distance<=6.)
        tile[fill] = tile[source[0,fill],source[1,fill]]
        return tile


def relief(key,data,nail):
    """The right UV island starts at 1.0 and the left at 1.5 on tile 1002."""
    return np.concatenate([Palm(key,data,nail,s).texture() for s in 'rl'],axis=1)


def pack(tile,stream):
    """Omit empty UV rectangles from the live packet. Rebuild them on upload."""
    rows,cols,_ = tile.shape
    blocks = tile.reshape(rows//BLOCK,BLOCK,cols//BLOCK,BLOCK,2)
    blocks = blocks.transpose(0,2,1,3,4).reshape(-1,BLOCK,BLOCK,2)
    active = np.flatnonzero((blocks!=[77,128]).any((1,2,3)))
    return dict(width=cols,height=rows,size=BLOCK,index=stream.pack(active,'<u2'),
                data=stream.pack(blocks[active],'u1'))

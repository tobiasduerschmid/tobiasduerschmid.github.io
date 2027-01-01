"""Bake the changing contact under the table company from their actual poses.

The table and four seated actors use the same world metres as the film.
Ambient contact and lamp visibility have separate radii and lifetimes.
Only a moving region of either map is stored for each distinct gesture.
"""
from pathlib import Path
from math import radians, cos, sin
import json
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'cast'))
from hand_sample import sample
import numpy as np
from numba import njit
from scipy.ndimage import gaussian_filter
from PIL import Image

ROOT = Path(__file__).resolve().parents[4]
ASSETS = ROOT / 'sketches/assets'
N = 1536
PIXEL = 1.28/N
CENTRE = np.array([.689,.983,.298])
BULB = np.array([.186,1.227,.195]) - CENTRE
CONTACT = N//2
WARM = N//4
HEADINGS = {'captain':-34,'malik':-105,'sophia':34,'mara':105}
DEST = ASSETS / 'clip5'
# The pose each person's fixed layer is drawn from: the attitude in which most of
# their small gestures happen, so that those stay small rectangles in the atlas.
BASE = {'captain':530.,'malik':530.,'sophia':676.,'mara':10.}
# While an attitude is held (from, to), the arms cast the shadow they have at
# the third time, and only the hands follow the take. That keeps breathing
# from swimming under a resting forearm. Between the rows everything follows.
HELD = {
    'captain':[(0.,299.,10.),(304.,700.,530.)],
    'malik':[(0.,299.,10.),(304.,700.,530.)],
    'sophia':[(0.,299.,10.),(304.,668.8,530.),(671.3,700.,676.)],
    'mara':[(0.,299.,10.),(304.,700.,530.)],
}


@njit
def raster(depth,points,triangles):
    for abc in triangles:
        a,b,c=abc
        x,y,h=points[a]
        u,v,i=points[b]
        w,z,j=points[c]
        if min(h,i,j)>.53 or max(h,i,j)<-.005:
            continue
        xmin=max(0,int(np.floor(min(x,u,w))))
        xmax=min(len(depth)-1,int(np.ceil(max(x,u,w))))
        ymin=max(0,int(np.floor(min(y,v,z))))
        ymax=min(len(depth)-1,int(np.ceil(max(y,v,z))))
        u-=x
        w-=x
        v-=y
        z-=y
        det=u*z-w*v
        if abs(det)<1e-12:
            continue
        for cy in range(ymin,ymax+1):
            for cx in range(xmin,xmax+1):
                s=((cx-x)*z-(cy-y)*w)/det
                t=((cy-y)*u-(cx-x)*v)/det
                if min(s,t,1-s-t)>=-1e-6:
                    height=h+s*(i-h)+t*(j-h)
                    if height>=-.005:
                        depth[cy,cx]=min(depth[cy,cx],max(height,0.))


def screen(points,size):
    p=points[:,[0,2,1]].copy()
    p[:,:2]=(p[:,:2]/1.28+.5)*size-.5
    return np.ascontiguousarray(p,dtype=float)


def geometry(where):
    return json.loads(where.with_suffix('.json').read_text()),where.with_suffix('.bin').read_bytes()


def read(raw,dtype,field,width=3):
    offset,count=field
    return np.frombuffer(raw,dtype=dtype,count=count,offset=offset).reshape(-1,width)


def prop(name,center=0,parts=None):
    meta,raw=geometry(ASSETS / 'models' / name)
    for obj in meta['meshes']:
        if parts is not None and obj['name'] not in parts:
            continue
        attrs=obj['attributes']['position']
        index=obj['index']
        yield (read(raw,'f4',(attrs['offset'],attrs['count']*3))+center,
               read(raw,index['type'],(index['offset'],index['count'])))


def markers(key):
    """Measure a few nail centres in the actual solved take, including its holds."""
    path = ASSETS / 'clip5/costumes/seated'
    take,raw = geometry(path/(key+'-hands'))
    nails,texture = geometry(path/(key+'-palms'))
    skin = next(p for p in take['parts'] if p['name']=='MetaHuman body')
    times = read(raw,'f4',take['times'],1).ravel().astype(float)
    palette = read(raw,'f4',take['palette'],12).reshape(len(times),-1,3,4)
    u,v,facing,_ = read(texture,'i2',nails['nail'],4).T/16380.
    centres = (abs(u)<.63)&(abs(v)<.57)&(facing>.55)
    nails = read(texture,'u2',nails['indices'],1).ravel()[centres]
    probes = np.flatnonzero(np.isin(read(raw,'u2',skin['index'],1).ravel(),nails))[::3]
    if not len(probes):
        raise ValueError('No fingertip marks for '+key)
    cuts = read(raw,'u4',skin['offsets'],1).ravel()
    weights = read(raw,'f4',skin['weights'],1).ravel()
    joints = read(raw,'u1',skin['joints'],1).ravel()
    point = read(raw,'f4',skin['rest'])
    track = []
    for i in probes:
        k = slice(cuts[i],cuts[i+1])
        p = np.r_[point[i],1.]
        track.append(np.einsum('ntij,t,j->ni',palette[:,joints[k]],weights[k],p))
    if key=='captain':
        # The seated translation is exact in the player. Only the projection
        # of the stationary lamp moves in the Captain's own coordinates.
        track.append(np.array([chair_shift(t)*.13 for t in times]))
    return times,np.stack(track,axis=1)


def chair_shift(t):
    u = np.clip((19.7-t)/.85,0.,1.)
    yaw = radians(HEADINGS['captain'])
    return -.061*u*u*(3.-2.*u)*np.array([sin(yaw),0.,cos(yaw)])


def gestures(key):
    """Keep extrema and subdivide until the worst fingertip error is under two millimetres."""
    times,points = markers(key)
    def trace(first,last):
        if last==first+1:
            return [first]
        ids = slice(first+1,last)
        u = (times[ids]-times[first])/(times[last]-times[first])
        estimate = points[first]+u[:,None,None]*(points[last]-points[first])
        error = np.linalg.norm(points[ids]-estimate,axis=2).max(1)
        knot = np.argmax(error)
        travel = np.linalg.norm(points[first]-points[last],axis=1).max()
        # Nobody sees the table between the opening and the return to the lounge.
        if times[first]>27. and times[last]<521.:
            return [first]
        # A hand on its way to another attitude is in the air: its shadow is
        # soft and brief, so a key every 30 mm of travel carries it.
        if travel>.03 and error[knot]<.004:
            knot = np.argmin(abs(u-.5))
            if np.linalg.norm(points[first]-points[first+1+knot],axis=1).max()<.03:
                return [first]
        # Fingers that merely stir (sit_pose.stir, about a millimetre) keep the shadow they have.
        elif error[knot]<.0019:
            if travel<.0042:
                return [first]
            knot = np.argmin(abs(u-.5))
        middle = first+1+knot
        return trace(first,middle)+trace(middle,last)
    chosen = [np.argmin(abs(times-BASE[key]))]
    timeline = []
    for i in trace(0,len(times)-1)+[len(times)-1]:
        gap = np.linalg.norm(points[chosen]-points[i],axis=2).max(1)
        match = int(np.argmin(gap))
        if gap[match]>.0019:
            match = len(chosen)
            chosen.append(i)
        timeline.append((round(float(times[i]),5),match))
    return timeline,times[chosen[1:]]


class Actor:
    def __init__(self,key):
        self.key = key
        meta,raw = geometry(ASSETS / 'clip5/costumes/seated' / key)
        a = radians(HEADINGS[key])
        self.turn = np.array([[cos(a),0,-sin(a)],[0,1,0],[sin(a),0,cos(a)]])
        chair = CENTRE-[0,.983,0]-np.array([0,0,.849])@self.turn
        self.base = chair+meta['seating']['origin']@self.turn
        self.mug = []
        if 'mug' in meta['seating']:
            for xyz,index in prop('film-mara-mug',meta['seating']['mug']):
                self.mug.append((xyz@self.turn+chair,index))
        self.parts = []
        pose = sample(key,BASE[key])
        for part in [meta['body'],*meta['wardrobe']]:
            if 'scale' in part:
                points = part['origin']+read(raw,'u2',part['position'])*part['scale']
            else:
                points = read(raw,'f4',part['position'])
            name = part.get('name','MetaHuman body')
            rest = pose(name,points)
            self.parts.append((name,points,rest,read(raw,'u2',part['triangles'])))
        times,track = markers(key)
        self.nails = lambda t: track[np.argmin(abs(times-t)),:-1 if key=='captain' else None]

    def hands(self,reference,held):
        """One near the nails of the held pose, fading out over the wrist."""
        from scipy.spatial import cKDTree
        distance,_ = cKDTree(self.nails(reference)).query(held)
        near = np.clip((.19-distance)/.06,0.,1.)[:,None]
        return near*near*(3.-2.*near)

    def seated(self,time):
        yield from self.mug
        moving = sample(self.key,time) if time is not None else None
        hold = None
        if moving:
            for start,end,reference in HELD[self.key]:
                if start<=time<=end:
                    hold = reference,sample(self.key,reference)
        for name,points,rest,faces in self.parts:
            xyz = rest
            if moving:
                xyz = moving(name,points)
                if hold:
                    held = hold[1](name,points)
                    xyz = held+self.hands(hold[0],held)*(xyz-held)
            yield xyz@self.turn+self.base,faces

    def maps(self,time=None):
        lamp = BULB
        if time is not None and self.key=='captain':
            lamp = BULB-chair_shift(time)
        return shade(self.seated(time),lamp)


def visibility(depth):
    """Cosine-weighted contact at four distances over the occupied area."""
    from scipy.ndimage import zoom
    visible = np.ones_like(depth)
    rows = np.flatnonzero(depth.min(1)<.53)
    cols = np.flatnonzero(depth.min(0)<.53)
    if not len(rows):
        return visible
    pad = 160
    def limits(bounds):
        lo = max(0,bounds[0]-pad)//8*8
        hi = min(N,bounds[-1]+pad+8)//8*8
        return slice(lo,hi)
    crop = limits(rows),limits(cols)
    for h,sigma,strength,step in [(.004,.0017,.73,1),(.017,.006,.65,1),
                                  (.047,.016,.53,4),(.12,.033,.35,8)]:
        value = np.exp(-depth[crop]/h)
        if step>1:
            height,width = value.shape
            value = value.reshape(height//step,step,width//step,step).mean((1,3))
        soft = gaussian_filter(value,sigma/(PIXEL*step))
        if step>1:
            soft = zoom(soft,step,order=1,mode='nearest',grid_mode=True)
        visible[crop] *= 1.-strength*soft
    return visible


def shade(objects,lamp=BULB):
    depth = np.ones((N,N),dtype='f4')
    cast = np.ones((WARM,WARM),dtype='f4')
    for p,tri in objects:
        xyz = p-CENTRE
        raster(depth,screen(xyz,N),tri)
        # Project the low surfaces away from the portable lamp. The penumbra
        # is 15 mm wide, so it needs only a quarter of the contact resolution.
        low = (xyz[:,1]>=-.006)&(xyz[:,1]<.213)
        faces = tri[low[tri].all(axis=1)]
        factor = lamp[1]/np.maximum(.031,lamp[1]-xyz[:,1:2])
        q = xyz.copy()
        q[:,[0,2]] = lamp[[0,2]]+(q[:,[0,2]]-lamp[[0,2]])*factor
        raster(cast,screen(q,WARM),faces)
    warmth = 1.-.42*gaussian_filter(np.exp(-cast/.162),.015*WARM/1.28)
    return visibility(depth),warmth


def patch(values,level=3):
    """Extract the non-neutral rectangle and a narrow zero gutter."""
    pixels = np.rint(values*127.).astype('i2')
    # Breathing shifts a resting forearm by a fraction of a millimetre. Such
    # traces do not make the rectangle larger; inside it every value is kept.
    clear = abs(pixels)>level
    rows = np.flatnonzero(clear.any(axis=1))
    cols = np.flatnonzero(clear.any(axis=0))
    if not len(rows):
        return [0,0],np.full((1,1),128,dtype='u1')
    x,y = cols[0],rows[0]
    data = pixels[y:rows[-1]+1,x:cols[-1]+1]+128
    return [int(x)-2,int(y)-2],np.pad(data.astype('u1'),2,constant_values=128)


class Atlas:
    """The neutral lamp texture is at the upper left. Other regions encode
    signed changes in ambient occlusion (red) and lamp visibility (green).
    Their origins differ since the lamp projects each finger across the table.
    """
    def __init__(self,light):
        self.tiles = [light]
        self.rects = [dict(source=[0,0,0,0])]
        self.tracks = {}

    def add(self,values):
        # The narrowest Gaussian is 1.7 mm wide. Two contact pixels per
        # dynamic sample retain that detail while keeping the atlas small.
        step = N//CONTACT
        change = values[0].reshape(CONTACT,step,CONTACT,step).mean((1,3))
        local,contact = patch(change,12)
        # The lamp's long, soft shadows of sleeves shift with every breath.
        beam,warmth = patch(values[1],9)
        h,w = np.maximum(contact.shape,warmth.shape)
        if __import__('os').environ.get('SHADOW_SIZES'):print('  patch',contact.shape,warmth.shape,flush=True)
        data = np.full((h,w,3),128,dtype='u1')
        for i,p in enumerate((contact,warmth)):
            data[:p.shape[0],:p.shape[1],i] = p
        self.tiles.append(data)
        self.rects.append(dict(source=local+beam))
        return len(self.tiles)-1

    def bake(self,actor,base,other=None):
        timeline,times = gestures(actor.key)
        patches = [0]
        for time in times:
            move = actor.maps(time)
            delta = [a-b for a,b in zip(move,base)]
            if other:
                delta = [a*b for a,b in zip(delta,other)]
            patches.append(self.add(delta))
        self.tracks[actor.key] = [(t,patches[i]) for t,i in timeline]
        print(actor.key,len(timeline),'knots',len(times),'poses',flush=True)

    def save(self,folder):
        order = [0]+sorted(range(1,len(self.tiles)),key=lambda i:-len(self.tiles[i]))
        # Place each rectangle on the shallowest shelf that will hold it.
        width = 2048
        levels = np.zeros(width,dtype=int)
        for i in order:
            h,w,_ = self.tiles[i].shape
            starts = np.flatnonzero(np.r_[True,np.diff(levels)!=0])
            x,y = min(((x,levels[x:x+w].max()) for x in starts if x+w<=width),
                      key=lambda xy:xy[1])
            levels[x:x+w] = y+h
            self.rects[i]['rect'] = [int(v) for v in (x,y,x+w,y+h)]
        height = int(levels.max())
        sheet = np.full((height,width,3),128,dtype='u1')
        for tile,item in zip(self.tiles,self.rects):
            x,y,right,bottom = item['rect']
            sheet[y:bottom,x:right] = tile
        Image.fromarray(sheet).save(folder/'table-motion.png')
        meta = dict(contact=CONTACT,beam=WARM,patches=self.rects,tracks=self.tracks)
        (folder/'table-motion.json').write_text(json.dumps(meta,separators=(',',':')))
        print('Table motion',width,height,'pixels',len(self.tiles)-1,'patches',flush=True)


def combine(*masks):
    return tuple(np.prod(block,axis=0) for block in zip(*masks))


def bake(folder=DEST):
    folder.mkdir(parents=True,exist_ok=True)
    actors = {key:Actor(key) for key in HEADINGS}
    base = {key:actor.maps() for key,actor in actors.items()}
    pickup = shade(prop('film-annex',parts={'13 • Night alloy'}))
    fixed = combine(base['mara'],base['malik'],pickup)
    layers = [fixed,base['sophia'],base['captain']]
    lamp,_ = shade(prop('film-lounge',parts={'Power cell','Ring • lower'}))
    ambient = np.stack([layer[0] for layer in layers]+[.5+.5*lamp],axis=2)
    light = np.stack([layer[1] for layer in layers],axis=2)
    atlas = Atlas(np.rint(255.*light).astype('u1'))
    for key,actor in actors.items():
        other = None
        if key in ('mara','malik'):
            other = combine(pickup,base['malik' if key=='mara' else 'mara'])
        atlas.bake(actor,base[key],other)
    atlas.save(folder)
    Image.fromarray(np.rint(255.*ambient).astype('u1')).save(folder/'table-contact.png')


if __name__=='__main__':
    bake()

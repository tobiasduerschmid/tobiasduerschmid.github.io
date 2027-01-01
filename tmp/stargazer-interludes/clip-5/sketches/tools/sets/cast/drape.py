"""Real folds: let the cut of a jacket fall on the seated body and keep what it does.

  blend.sh light drape.py <key> …            simulate, write film/blender/cast/draped/<key>.npz
  blend.sh light drape.py --fit <key> …      seat, pack costumes and takes inside film/blender/cast/draped/
  blend.sh light drape.py --activate <key> …  install; replaced files stay beside them under before/

The arms are carried from the straight sleeve of the pattern into the attitude
the person holds longest. The cloth keeps the lengths of its cut, slides on the
body and on the table and has to buckle where an elbow, an armpit or the waist
leaves it too little room. The result is stored in bind space beside the seat's
contact patches, so the folds travel with the skin weights through every take.
Seams, braid, badges and buttons follow the cloth they are sewn to.
"""
from pathlib import Path
import json
import shutil
import sys
import time
import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parent))
from cast_source import ARCHIVE,IDENTITIES,ROOT

STAGE = ARCHIVE/'draped'
# The moment each person's folds are taken from (their longest attitude).
SETTLED = {'sophia':530.,'mara':530.,'malik':530.,'captain':530.}


def undraped(key):
    """The seat's own packet, as it was before any folds were laid into it."""
    folder = STAGE/'undraped'
    folder.mkdir(exist_ok=True,parents=True)
    name = IDENTITIES[key]+'.npz'
    if not (folder/name).exists():
        shutil.copy2(ARCHIVE/'seated'/name,folder/name)
    return folder


def newest(key):
    """The takes staged by sit_stage.py if they are younger than the installed ones."""
    home,trial = ARCHIVE/'seated',ARCHIVE/'seated/trial'
    name = key+'-hands.npz'
    young = (trial/name).exists() and (trial/name).stat().st_mtime>(home/name).stat().st_mtime
    return trial if young else home


class Cut:
    """What a tailor would say about the cloth.

    ease: extra length along the arm, which stacks into folds between shoulder and cuff.
    stiff: 0 (a washed shirt) to 1 (heavy canvas): how much a sharp bend resists.
    hold: how strongly the garment keeps to the place its weights give it, per second pass.
    room: closest distance of cloth to skin, in metres.
    trunk: extra length from the chest down, which a seated lap pushes up into folds at the waist.
    deep: how far a fold may travel from the smooth sleeve, in metres.
    """
    def __init__(self,ease,stiff,hold,room,trunk=.05,deep=.028):
        self.ease,self.stiff,self.hold,self.room = ease,stiff,hold,room
        self.trunk,self.deep = trunk,deep


CUTS = {
    'sophia':Cut(.17,.25,.0015,.0045,trunk=.09),
    'mara':Cut(.15,.45,.002,.006,trunk=.08),
    'malik':Cut(.17,.50,.0015,.006,trunk=.08),
    'captain':Cut(.18,.45,.0015,.0055,trunk=.08),
}


def smooth(x):
    x = np.clip(x,0.,1.)
    return x*x*(3.-2.*x)


def solver():
    from numba import njit

    @njit(cache=True,fastmath=True)
    def relax(x,free,pairs,length,give,squeeze,rounds):
        """Gauss-Seidel over distance constraints. squeeze < 1 lets a pair shorten more easily than stretch."""
        for _ in range(rounds):
            for k in range(len(pairs)):
                a,b = pairs[k,0],pairs[k,1]
                w = free[a]+free[b]
                if w<=0.:
                    continue
                dx = x[a,0]-x[b,0]; dy = x[a,1]-x[b,1]; dz = x[a,2]-x[b,2]
                d = np.sqrt(dx*dx+dy*dy+dz*dz)+1.e-12
                c = d-length[k]
                s = give[k]*c/(d*w)
                if c<0.:
                    s *= squeeze[k]
                x[a,0] -= s*free[a]*dx; x[a,1] -= s*free[a]*dy; x[a,2] -= s*free[a]*dz
                x[b,0] += s*free[b]*dx; x[b,1] += s*free[b]*dy; x[b,2] += s*free[b]*dz

    return relax


def weld(points,faces):
    """One index for points that a seam or hem has doubled."""
    from scipy.spatial import cKDTree
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    pairs = cKDTree(points).query_pairs(2.e-5,output_type='ndarray')
    n = len(points)
    graph = coo_matrix((np.ones(len(pairs)),(pairs[:,0],pairs[:,1])),shape=(n,n))
    count,label = connected_components(graph,directed=False)
    first = np.full(count,n)
    np.minimum.at(first,label,np.arange(n))
    f = label[faces]
    good = (f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2])
    return label,first,f[good]


def structure(faces):
    """Edges, and the two far corners across each edge (a bend)."""
    edge = np.sort(faces[:,[0,1,1,2,2,0]].reshape(-1,2),axis=1)
    far = faces[:,[2,0,1]].ravel()
    order = np.lexsort((edge[:,1],edge[:,0]))
    edge,far = edge[order],far[order]
    same = np.flatnonzero((edge[1:]==edge[:-1]).all(1))
    bends = np.column_stack((far[same],far[same+1]))
    return np.unique(edge,axis=0),bends[bends[:,0]!=bends[:,1]]


def normals(v,f):
    n = np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])
    out = np.zeros_like(v)
    for k in range(3):
        np.add.at(out,f[:,k],n)
    return out/np.maximum(np.linalg.norm(out,axis=1,keepdims=True),1.e-12)


def shape(obj,name=None):
    count = len(obj.data.vertices)
    values = np.empty(count*3,dtype='f4')
    keys = obj.data.shape_keys
    block = keys.key_blocks.get(name) if keys and name else None
    (block.data if block is not None else obj.data.vertices).foreach_get('co',values)
    return values.reshape(-1,3).astype(float)


def skinning(obj,rig):
    """Weights over the rig's bones as one sparse matrix."""
    from scipy.sparse import csr_matrix
    names = [b.name for b in rig.data.bones]
    lookup = {name:i for i,name in enumerate(names)}
    groups = {g.index:lookup[g.name] for g in obj.vertex_groups if g.name in lookup}
    rows = [(v.index,groups[g.group],g.weight) for v in obj.data.vertices for g in v.groups if g.weight>0. and g.group in groups]
    r,c,w = np.array(rows).T
    m = csr_matrix((w,(r.astype(int),c.astype(int))),shape=(len(obj.data.vertices),len(names)))
    total = np.maximum(m.sum(1).A1,1.e-9)
    m.data /= np.repeat(total,np.diff(m.indptr))
    return m


def matrices(rig):
    out = []
    for bone in rig.data.bones:
        out.append(np.asarray(rig.pose.bones[bone.name].matrix@bone.matrix_local.inverted()))
    return np.array(out)


def blend(weights,frames):
    return np.asarray(weights@frames.reshape(len(frames),16)).reshape(-1,4,4)


def apply(m,p):
    return np.einsum('nij,nj->ni',m[:,:3,:3],p)+m[:,:3,3]


def halfway(member,goal,u):
    """The pose a fraction of the way from the pattern into the seated attitude."""
    import bpy
    from mathutils import Quaternion
    still = Quaternion((1.,0.,0.,0.))
    for name,q in goal.items():
        member.rig.pose.bones[name].rotation_quaternion = still.slerp(q,u)
    bpy.context.view_layer.update()
    return matrices(member.rig)


def garment(member):
    found = [o for o in member.wardrobe if o.name.endswith(' · Jacket') or o.name.endswith(' · Suit')]
    return found[0]


def along_arm(points,rig):
    """0 at the shoulder joint, 1 at the wrist, per point, and how surely it is sleeve."""
    x = np.zeros(len(points)); on = np.zeros(len(points))
    for s in 'lr':
        a,b,c = [np.array(rig.data.bones[n+s].head_local) for n in ('upperarm_','lowerarm_','hand_')]
        sign = 1. if s=='l' else -1.
        whole = np.linalg.norm(b-a)+np.linalg.norm(c-b)
        for p,q,start in ((a,b,0.),(b,c,np.linalg.norm(b-a)/whole)):
            d = q-p; L = np.linalg.norm(d)
            t = np.clip((points-p)@d/L**2,0.,1.)
            near = np.linalg.norm(points-p-t[:,None]*d,axis=1)
            mine = (near<.12)&(points[:,0]*sign>abs(a[0])*.92)
            here = start+t*L/whole
            x = np.where(mine&(here>x),here,x)
            on = np.where(mine,1.,on)
    return x,on


# The MetaHuman arms measure 335 to 355 mm around the forearm on the two men and 276 mm on
# Mara: a weight lifter's. Real people of their build have about 290 and 250. How much the
# upper arm and the forearm are taken in, body, cloth and trims alike.
SLIM = {'sophia':(.03,.0),'mara':(.07,.10),'malik':(.10,.155),'captain':(.09,.14)}


def slimmer(key,points,rig):
    """The way each point goes towards the arm's axis, in the pattern's space."""
    upper,fore = SLIM[key]
    reach,on = along_arm(points,rig)
    out = np.zeros_like(points)
    for s in 'lr':
        a,b,c = [np.array(rig.data.bones[n+s].head_local) for n in ('upperarm_','lowerarm_','hand_')]
        mine = (on>0.)&((points[:,0]>0.)==(s=='l'))
        best,near = np.full(len(points),9.),np.zeros_like(points)
        for p,q in ((a,b),(b,c)):
            d = q-p
            t = np.clip((points-p)@d/(d@d),0.,1.)
            foot = p+t[:,None]*d
            r = np.linalg.norm(points-foot,axis=1)
            near = np.where((r<best)[:,None],foot,near)
            best = np.minimum(best,r)
        part = upper*smooth((reach-.17)/.17)
        part = part+(fore-upper)*smooth((reach-.44)/.14)
        part = part*(1.-smooth((reach-.72)/.25))
        out += (near-points)*(part*mine*smooth((.125-best)/.03))[:,None]
    return out


# Muscles, bones and tendons of a bare forearm: millimetres, place along it (0 elbow, 1 wrist)
# with its reach, angle round it in degrees (0 back of the arm, 90 thumb side) with its width.
FOREARM = (
    (3.0,.20,.17,64.,27.),      # brachioradialis, the ridge from the outer elbow to the thumb
    (2.2,.30,.18,-6.,25.),      # extensors of the fingers
    (-2.1,.33,.22,31.,12.),     # the furrow between the two
    (2.6,.26,.18,-150.,34.),    # flexors on the inner side
    (-1.9,.42,.30,-76.,13.),    # along the edge of the ulna
    (3.0,.955,.030,-40.,19.),   # head of the ulna at the wrist
    (1.2,.86,.10,174.,10.),     # flexor tendon before the palm
    (-1.4,.015,.035,150.,40.),  # crook of the elbow
)
BARE = ('mara',)


def muscles(key,points,normals,rig):
    out = np.zeros_like(points)
    if key not in BARE:
        return out
    for s in 'lr':
        b,c,middle,index,pinky = [np.array(rig.data.bones[n+s].head_local)
                                  for n in ('lowerarm_','hand_','middle_01_','index_01_','pinky_01_')]
        axis = (c-b)/np.linalg.norm(c-b)
        thumb = index-pinky; thumb -= axis*(thumb@axis); thumb /= np.linalg.norm(thumb)
        back = np.cross(axis,thumb)*(1. if s=='l' else -1.)
        # The back of the hand looks up in the pattern's pose.
        back *= np.sign(back[2])
        d = points-b
        t = d@axis/np.linalg.norm(c-b)
        r = d-np.outer(d@axis,axis)
        mine = (np.linalg.norm(r,axis=1)<.075)&(t>-.12)&(t<1.08)&((points[:,0]>0.)==(s=='l'))
        angle = np.degrees(np.arctan2(r@thumb,r@back))
        height = np.zeros(len(points))
        for size,at,reach,round_,width in FOREARM:
            turn = (angle-round_+180.)%360.-180.
            height += size*np.exp(-((t-at)/reach)**2-(turn/width)**2)
        out += normals*(.001*height*mine)[:,None]
    return out


def simulate(key,*,directory=ARCHIVE,steps=70,log=print):
    import bpy
    from scipy.spatial import cKDTree
    from cast_seated import seated,CONTACT
    from crew import load
    from hand_action import contact
    from assemble_cast import surface
    relax = solver()
    cut = CUTS[key]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    member = load(bpy.context.scene,key,directory=directory)
    marks = seated(member,directory=undraped(key))
    contact(member,SETTLED[key],directory=newest(key))
    goal = {b.name:b.rotation_quaternion.copy() for b in member.rig.pose.bones
            if b.rotation_quaternion.angle>1.e-6}
    level = marks['table'][1]-marks['origin'][1]
    LEVEL[:] = [level,marks]
    centre = np.array([0.,-marks['table'][2]]); radius = marks['radius']
    coat = garment(member)
    faces = np.empty(3*len(coat.data.polygons),dtype='i4')
    coat.data.loops.foreach_get('vertex_index',faces)
    faces = faces.reshape(-1,3)
    bind = shape(coat)                         # the cut
    pressed = shape(coat,CONTACT)              # with the seat's and the old table's patches
    thin = slimmer(key,bind,member.rig)
    bind,pressed = bind+thin,pressed+thin
    reach,arm = along_arm(bind,member.rig)
    # On the sleeves the table is met here anew; in the lap the seat's patches stay.
    sleeve = smooth((reach-.12)/.12)*arm
    ground = bind*sleeve[:,None]+pressed*(1.-sleeve[:,None])
    label,first,f = weld(bind,faces)
    n = len(first)
    skin_weights = skinning(coat,member.rig)[first]
    start = ground[first]
    edges,bends = structure(f)
    cloth0 = bind[first]
    rest = np.linalg.norm(cloth0[edges[:,0]]-cloth0[edges[:,1]],axis=1)
    # Extra length along the sleeve only, not around it.
    r,s = reach[first],sleeve[first]
    axis = np.zeros((n,3))
    for side in 'lr':
        a,b,c = [np.array(member.rig.data.bones[m+side].head_local) for m in ('upperarm_','lowerarm_','hand_')]
        mine = (cloth0[:,0]>0)==(side=='l')
        upper = r<np.linalg.norm(b-a)/(np.linalg.norm(b-a)+np.linalg.norm(c-b))
        axis[mine&upper] = (b-a)/np.linalg.norm(b-a)
        axis[mine&~upper] = (c-b)/np.linalg.norm(c-b)
    d = (cloth0[edges[:,0]]-cloth0[edges[:,1]])/np.maximum(rest,1.e-9)[:,None]
    lengthwise = np.einsum('ij,ij->i',d,axis[edges[:,0]])**2
    full = s*(1.-smooth((r-.82)/.05))
    rest = rest*(1.+cut.ease*lengthwise*.5*(full[edges[:,0]]+full[edges[:,1]]))
    chest = np.array(member.rig.data.bones['spine_05'].head_local)[2]
    low = (1.-s)*smooth((chest-cloth0[:,2])/.08)
    rest = rest*(1.+cut.trunk*d[:,2]**2*.5*(low[edges[:,0]]+low[edges[:,1]]))
    span = np.linalg.norm(cloth0[bends[:,0]]-cloth0[bends[:,1]],axis=1)
    # Two wider rings of bending: a cloth of this weight has no fold sharper than about a finger.
    from scipy.sparse import coo_matrix
    link = coo_matrix((np.ones(2*len(edges)),(np.r_[edges[:,0],edges[:,1]],np.r_[edges[:,1],edges[:,0]])),shape=(n,n)).tocsr()
    rng = np.random.default_rng(11)
    tree0 = cKDTree(cloth0)
    n0 = normals(cloth0,f)
    wide = []
    for distance,share in ((.014,1.),(.027,1.),(.040,1.)):
        for turn in range(3):
            t = np.cross(n0,rng.normal(size=3)); t /= np.maximum(np.linalg.norm(t,axis=1,keepdims=True),1.e-9)
            gap,other = tree0.query(cloth0+t*distance)
            fine = (gap<.004)&(np.einsum('ij,ij->i',n0,n0[other])>.8)&(other!=np.arange(n))
            wide.append(np.column_stack((np.flatnonzero(fine),other[fine])))
    wide = np.concatenate(wide)
    widths = np.linalg.norm(cloth0[wide[:,0]]-cloth0[wide[:,1]],axis=1)

    # Where the garment is held: collar and shoulder boards, cuffs, belt and harness, everything below the lap.
    z = cloth0[:,2]
    neck = np.array(member.rig.data.bones['neck_01'].head_local)
    shoulder = np.array(member.rig.data.bones['upperarm_l'].head_local)
    held = np.maximum(smooth((np.hypot(0.,1.)*0.+z-(shoulder[2]+.015))/.03)*smooth((shoulder[0]+.055-abs(cloth0[:,0]))/.03),
                      smooth((r-.85)/.035)*s)
    front = smooth((abs(cloth0[:,0])-.012)/.02)
    held = np.maximum(held,.6*(1.-front)*(cloth0[:,1]<0.)*(1.-s))
    belt = [o for o in member.wardrobe if any(w in o.name for w in ('Shoulder webbing','Harness lining','Flight belt','Shoulder pad','Shoulder board','Reinforced shoulders','badge','Shoulder facing'))]
    if belt:
        under,_ = cKDTree(np.concatenate([shape(o) for o in belt])).query(cloth0)
        held = np.maximum(held,.94*(1.-smooth((under-.009)/.018)))
    lap = marks['seat'][1]-marks['origin'][1]+.13
    final = halfway(member,goal,1.)
    posed_goal = apply(blend(skin_weights,final),start)
    held = np.maximum(held,1.-smooth((posed_goal[:,2]-lap)/.05))
    free = (1.-np.clip(held,0.,1.))
    # Around the armhole the weights crowd the cloth most: there it may gather, not fall in.
    hole = np.minimum(abs(abs(cloth0[:,0])-shoulder[0]-.02)/.07,1.)*smooth((shoulder[2]+.06-z)/.02)+(z<shoulder[2]-.16)
    deep = cut.deep*(.45+.55*smooth(hole))
    free[free<.02] = 0.

    pairs = np.concatenate((edges,bends,wide)).astype(np.int64)
    length = np.r_[rest,span,widths]
    give = np.r_[np.full(len(edges),.9),np.full(len(bends),.10+.25*cut.stiff),np.full(len(wide),.05+.14*cut.stiff)]
    squeeze = np.r_[np.full(len(edges),.8),np.full(len(bends)+len(wide),1.)]
    mix = rng.permutation(len(pairs))
    pairs,length,give,squeeze = pairs[mix],length[mix],give[mix],squeeze[mix]

    body_weights = skinning(member.body,member.rig)
    bf = np.empty(3*len(member.body.data.polygons),dtype='i4')
    member.body.data.loops.foreach_get('vertex_index',bf); bf = bf.reshape(-1,3)
    skin0 = shape(member.body,CONTACT)
    bare = shape(member.body)
    skin0 = skin0+slimmer(key,bare,member.rig)+muscles(key,bare,normals(bare,bf),member.rig)
    away,near = cKDTree(skin0).query(cloth0)
    # Never ask for more room than the cut has there.
    room = np.minimum(cut.room,.85*away)

    frames = halfway(member,goal,0.)
    x = apply(blend(skin_weights,frames),start)
    before = x.copy(); last = x.copy()
    velocity = np.zeros_like(x)
    clock = time.time()
    total = steps+30
    for step in range(1,total+1):
        u = min(1.,step/steps)
        frames = halfway(member,goal,u) if step<=steps else frames
        target = apply(blend(skin_weights,frames),start)
        skin = apply(blend(body_weights,frames),skin0)
        nn = normals(skin,bf)
        tree = cKDTree(skin)
        x += target-before                      # carried by the limb
        x += .82*velocity*free[:,None]
        x[:,2] -= .00012*free                   # its weight
        before = target
        previous = x.copy()
        for sub in range(8 if step<=steps else 10):
            relax(x,free,pairs,length,give,squeeze,3)
            pull = cut.hold*free+(1.-free)
            x += (target-x)*np.clip(pull,0.,1.)[:,None]
            if sub%2==1:
                _,k = tree.query(x,k=3)
                for j in range(3):
                    q = k[:,j]
                    depth = room-np.einsum('ij,ij->i',x-skin[q],nn[q])
                    close = (np.linalg.norm(x-skin[q],axis=1)<.03)&(depth>0.)
                    x += nn[q]*(depth*close*free*(1. if j==0 else .5))[:,None]
                if u>.8:
                    over = np.hypot(x[:,0]-centre[0],x[:,1]-centre[1])<radius+.004
                    low = over&(x[:,2]<level+.0008)&(x[:,2]>level-.06)
                    x[low,2] = level+.0008
            # Not further from its own place than a deep fold.
            off = x-target; far = np.linalg.norm(off,axis=1)
            x = target+off*(deep*np.tanh(far/deep)/np.maximum(far,1.e-9))[:,None]
        velocity = np.clip(x-previous,-.002,.002) if step<=steps else .5*np.clip(x-previous,-.001,.001)
    moved = np.linalg.norm(x-before,axis=1)
    log(key,'%d points, %d ties, %.0f s; moved: median %.1f, 95 %% %.1f, most %.1f mm'%(
        n,len(pairs),time.time()-clock,*(1000.*np.percentile(moved,[50,95,100]))),flush=True)
    here = apply(blend(skin_weights,frames),start)
    x = underarm(x,here,cloth0,normals(here,f),link,free,shoulder)
    delta = x-here
    # A last light smoothing takes out the grain of the mesh, not the folds.
    degree = np.maximum(1.,link.sum(1).A1)[:,None]
    for _ in range(2):
        delta = .5*delta+.5*(link@delta)/degree
    # Back into the pattern's space.
    inverse = np.linalg.inv(blend(skin_weights,frames)[:,:3,:3])
    local = np.einsum('nij,nj->ni',inverse,delta)+start-bind[first]
    offsets = {coat.name:local[label]+thin,member.body.name:skin0-shape(member.body)}
    sewn(key,member,coat,bind,offsets,frames,delta[label],CONTACT,blend(skin_weights,frames)[label])
    STAGE.mkdir(exist_ok=True,parents=True)
    np.savez_compressed(STAGE/(key+'.npz'),names=np.array(list(offsets)),
                        **{f'd{i}':v.astype('f4') for i,v in enumerate(offsets.values())})
    return member,offsets


def underarm(x,here,cut,n,link,free,shoulder):
    """Where the sleeve is pressed against the side of the coat the two layers lie smooth.

    Such points are near one another now, but far apart on the cut, and face each other.
    """
    from scipy.spatial import cKDTree
    a,b = cKDTree(here).query_pairs(.013,output_type='ndarray').T
    touch = (np.linalg.norm(cut[a]-cut[b],axis=1)>.045)&(np.einsum('ij,ij->i',n[a],n[b])<-.2)
    zone = np.zeros(len(x)); zone[a[touch]] = 1.; zone[b[touch]] = 1.
    zone *= (abs(cut[:,0])<shoulder[0]+.16)*(cut[:,2]<shoulder[2]+.03)*(cut[:,2]>shoulder[2]-.30)
    degree = np.maximum(1.,link.sum(1).A1)
    for _ in range(7):
        zone = np.maximum(zone,.86*(link@zone)/degree)
    zone = smooth(zone*1.6)*free
    for _ in range(45):
        x = x+(.8*zone)[:,None]*((link@x)/degree[:,None]-x)
    return x


RIGID = ('Button','Buckle','buckle','Latch','Clamping','quick release','Badge steel','Zip slider','Zip pull','Tool loop','Strap guides','Seal attachments')


# Flat pieces stitched down all over. Their own weights let their corners stand off a lowered
# shoulder; they are laid back on the cloth under them.
FLAT = ('Flight shoulders','Shoulder welts','Reinforced shoulders','badge','Shoulder facing','Panel seams')


# Mara's shoulder cap: its lowest layer stood up to two centimetres off the lowered shoulder.
# It comes down to this distance in metres, and the layers sewn on it go down by the same way.
CAP = ('Reinforced shoulders','Flight shoulders','Shoulder welts')
CLOSE = .002


def lie_down(here,coat,normal,most):
    """Bring a stitched piece down to the cloth as a whole: its thickness and its rim stay."""
    from scipy.spatial import cKDTree
    _,k = cKDTree(coat).query(here,k=4)
    off = np.mean([np.einsum('ij,ij->i',here-coat[k[:,j]],normal[k[:,j]]) for j in range(4)],axis=0)
    near = cKDTree(here).query(here,k=min(24,len(here)))[1]
    under = off[near].min(1)
    for _ in range(3):
        under = under[near].mean(1)
    down = np.clip(under-most,0.,.03)
    return -normal[k].mean(1)*down[:,None]


def sewn(key,member,coat,bind,offsets,frames,delta,contact,carried):
    """Everything stitched to the coat goes where the cloth under it goes."""
    from scipy.spatial import cKDTree
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    tree = cKDTree(bind)
    bf = np.empty(3*len(coat.data.polygons),dtype='i4'); coat.data.loops.foreach_get('vertex_index',bf); bf = bf.reshape(-1,3)
    cloth = apply(carried,bind)+delta
    cloth_normal = normals(cloth,bf)
    cap = None
    # The cap's lowest layer first.
    for item in sorted(member.wardrobe,key=lambda o:'Reinforced shoulders' not in o.name):
        if item is coat or any(w in item.name for w in ('Trousers','boots','soles','welt','Boot','Toe')) and 'Shoulder' not in item.name:
            continue
        points = shape(item)
        thin = slimmer(key,points,member.rig)
        points = points+thin
        gap,k = tree.query(points,k=6)
        w = 1./(gap+.0015); w /= w.sum(1,keepdims=True)
        follow = smooth((.030-gap[:,0])/.014)
        if follow.max()<=0. and abs(thin).max()<1.e-6:
            continue
        move = np.einsum('nk,nkj->nj',w,delta[k])*follow[:,None]
        own = blend(skinning(item,member.rig),frames)
        if any(word in item.name for word in FLAT):
            with_coat = sum(w[:,j,None]*(apply(carried[k[:,j]],points)) for j in range(k.shape[1]))
            settled = with_coat-apply(own,points)
            settled *= np.minimum(1.,.022/np.maximum(np.linalg.norm(settled,axis=1),1.e-9))[:,None]
            move += settled*follow[:,None]
            if key=='mara' and any(word in item.name for word in CAP):
                spot = apply(own,points)+move
                if cap is None:
                    cap = cKDTree(spot),lie_down(spot,cloth,cloth_normal,CLOSE)
                gap_,j = cap[0].query(spot,k=5)
                move += np.einsum('nk,nkj->nj',1./(gap_+.001)/(1./(gap_+.001)).sum(1,keepdims=True),cap[1][j])
        if any(word in item.name for word in RIGID):
            e = np.empty(2*len(item.data.edges),dtype='i4'); item.data.edges.foreach_get('vertices',e); e = e.reshape(-1,2)
            _,part = connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(points),)*2),directed=False)
            mean = np.zeros((part.max()+1,3)); np.add.at(mean,part,move)
            move = (mean/np.bincount(part)[:,None])[part]
        m = own
        base = shape(item,contact)
        offsets[item.name] = np.einsum('nij,nj->ni',np.linalg.inv(m[:,:3,:3]),move)+base-shape(item)+thin


def look(member,offsets,out):
    """Four Workbench views of the draped person."""
    from cast_seated import CONTACT,correction
    from sit_study import shoot
    import bpy
    for item in [member.body,*member.wardrobe]:
        if item.name in offsets:
            put(item,offsets[item.name])
    marks = LEVEL[1]
    bpy.ops.mesh.primitive_cylinder_add(vertices=96,radius=marks['radius'],depth=.049,
                                        location=(0.,-marks['table'][2],LEVEL[0]-.0245))
    bpy.context.view_layer.update()
    shoot(bpy.context.scene,member.key,LEVEL[0],Path(out))


LEVEL = [1.]


def put(item,offset):
    """Replace the seated corrective of one piece by the draped one."""
    from cast_seated import CONTACT
    keys = item.data.shape_keys
    if keys is None:
        item.shape_key_add(name='Basis'); keys = item.data.shape_keys
    block = keys.key_blocks.get(CONTACT) or item.shape_key_add(name=CONTACT,from_mix=False)
    block.data.foreach_set('co',(shape(item)+offset).astype('f4').ravel())
    block.value = 1.


def merge(key):
    """The seat's packet with the draped pieces in place of their old patches."""
    import bpy
    from cast_seated import package
    from crew import load
    bpy.ops.wm.read_factory_settings(use_empty=True)
    member = load(bpy.context.scene,key)
    pieces = [member.body,*member.wardrobe]
    with np.load(STAGE/(key+'.npz')) as z:
        draped = {str(n):z[f'd{i}'] for i,n in enumerate(z['names'])}
    with np.load(package(key,undraped(key))) as packet:
        meta = json.loads(str(packet['meta']))
        arrays = {k:packet[k] for k in packet.files if k!='meta'}
    for i,piece in enumerate(pieces):
        if piece.name not in draped:
            continue
        d = draped[piece.name]
        ids = np.flatnonzero(np.linalg.norm(d,axis=1)>1.e-5)
        arrays[f'i{i}'],arrays[f'd{i}'] = ids.astype('u2'),d[ids].astype('f4')
        meta['contacts'] = [c for c in meta['contacts'] if c['piece']!=i]+[dict(piece=i,size=len(d))]
    (STAGE/'seated').mkdir(exist_ok=True,parents=True)
    np.savez_compressed(STAGE/'seated'/(IDENTITIES[key]+'.npz'),meta=json.dumps(meta,allow_nan=False),**arrays)


def fit(key):
    from costumes import export
    from hand_take import build
    from lounge_direction import lounge
    merge(key)
    name = IDENTITIES[key]+'.blend'
    if not (STAGE/name).exists():
        (STAGE/name).symlink_to(ARCHIVE/name)
    build(key,directory=STAGE,output=STAGE/'player',direction=lounge(key),native=STAGE/'seated')
    export(key,True,directory=STAGE,output=STAGE/'player',settled=SETTLED[key])
    web = ROOT/'sketches/assets/clip5/costumes/draped/seated'
    web.mkdir(exist_ok=True,parents=True)
    for base in (key,key+'-hands'):
        for ext in ('.bin','.json'):
            shutil.copy2(STAGE/'player/seated'/(base+ext),web/(base+ext))


def activate(keys):
    from hand_finish import keep
    player = ROOT/'sketches/assets/clip5/costumes/seated'
    for key in keys:
        name = IDENTITIES[key]
        jobs = [(STAGE/'seated'/(name+'.npz'),ARCHIVE/'seated'/(name+'.npz')),
                (STAGE/'seated'/(key+'-hands.npz'),ARCHIVE/'seated'/(key+'-hands.npz'))]
        jobs += [(STAGE/'player/seated'/(b+e),player/(b+e)) for b in (key,key+'-hands') for e in ('.bin','.json')]
        for a,b in jobs:
            if not a.is_file() or not a.stat().st_size:
                raise ValueError('Missing '+str(a))
        for a,b in jobs:
            keep(b); shutil.copy2(a,b)
        print('Installed the draped',key)


if __name__=='__main__':
    args = sys.argv[1:]
    keys = [a for a in args if a in IDENTITIES]
    if '--activate' in args:
        activate(keys)
    else:
        for key in keys:
            if '--fit' in args:
                fit(key)
                continue
            member,offsets = simulate(key)
            if '--look' in args:
                from cast_seated import seated
                look(member,offsets,args[args.index('--look')+1]+'-'+key+'.png')

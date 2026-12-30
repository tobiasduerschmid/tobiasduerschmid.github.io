"""Fit the visible auricles of the film cast to the two portrait cameras.

Screen observations constrain the free edge. Surface relief and a soft
attachment to the skull are resolved in bind space, in millimetres.
"""
from types import SimpleNamespace

import numpy as np
from scipy import sparse
from scipy.sparse.csgraph import dijkstra
from scipy.sparse.linalg import spsolve
from scipy.spatial.transform import Rotation

if __package__:
    from .comparison import rest_view
else:
    from comparison import rest_view
from portrait_uv import frame_axes, smooth
from tissues import clusters


# Measured pairs (row, column) in the 1,254 px front painting.
# Each key gives the performer and the sign of their rest-space x coordinate.
# On Malik the alpha channel delimits both ears.
RIMS = {
    ('sophia',-1): [
        (480,333),(496,328),(512,328),(528,330),(544,335),(560,339),(576,342),
        (592,346),(608,354),(624,363),(640,376),(656,392)],
    ('sophia',1): [
        (480,954),(496,956),(512,955),(528,951),(544,947),(560,943),(576,940),
        (592,935),(608,927),(624,916),(640,907),(656,891)],
    ('malik',-1): [
        (448,357),(464,354),(480,354),(496,355),(512,358),(528,362),
        (544,365),(560,370),(576,378),(592,389),(600,399)],
    ('malik',1): [
        (448,907),(464,910),(480,910),(496,909),(512,906),(528,903),(544,901),
        (560,897),(576,890),(592,882),(608,864)],
    ('captain',-1): [
        (448,325),(464,323),(480,324),(496,325),(512,330),(528,335),
        (544,338),(560,341),(576,346),(592,354),(608,364),(624,376)],
    ('captain',1): [
        (448,944),(464,945),(480,945),(496,943),(512,938),(528,933),
        (544,930),(560,927),(576,923),(592,915),(608,907),(624,895)],
    ('mara',1): [
        (528,921),(544,919),(560,917),(576,910),(592,908),(608,905),
        (624,901),(640,898),(656,893),(672,887),(688,879)]
}

# Viewer-left in the 896 px turn painting. The covered ear has no recoverable outline in this view.
NEAR = {
    'sophia':[(312,262),(324,256),(336,253.5),(348,253.6),(360,256.6),(372,259.4),
              (384,262.4),(396,267),(408,274),(420,284),(432,298)],
    'malik':[(324,253),(336,245.6),(348,243.7),(360,243),(372,242.5),(384,245.2),
              (396,249.5),(408,254.1),(420,260),(432,269),(444,284.7)],
    'captain':[(324,177),(336,174.2),(348,173.2),(360,172.5),(372,174.7),
              (384,178),(396,184),(408,189),(420,194.4),(432,202),(444,217),(456,236)]
}

# Superior helix and lobe. Leave the top of the captain's near ear in
# the shadow of his hair and the jewelled point of Sophia's lobe fixed.
FRONT_HEIGHT = {
    ('sophia',-1):[(18867,473)],('sophia',1):[(21880,470)],
    ('malik',-1):[(18867,439),(19660,606)],('malik',1):[(21880,439),(8011,609)],
    ('captain',-1):[(1118,631)],('captain',1):[(21880,436),(8011,634)],
    ('mara',1):[(21880,515),(22673,702)]
}

# The upper and lower boundaries of Malik's ear also read clearly on
# the turn. The other performers' hair or hardware covers at least one.
TURN_HEIGHT = {'malik':[(18867,319),(19660,445)]}


def profiles(key,side):
    yield 'front',1254,np.array(RIMS[key,side],float)
    if side<0:
        yield 'turn',896,np.array(NEAR[key],float)


def projection(sample,v,resolution):
    """Return pixel coordinates and their derivatives in bind space."""
    rot = Rotation.from_quat(sample['rotation'])
    center = 1000.*np.array(sample['center'])
    offset = 1000.*np.array(sample['shift'])
    scale = resolution*sample['lens']
    p = rot.apply(v-center)+offset
    flat = resolution*.5+p[:,:2]*[scale,-scale]/-p[:,2:3]
    rows = rot.as_matrix()

    def gradient(i):
        return ((p[:,i]/p[:,2])[:,None]*rows[2]-rows[i])*(scale/p[:,2])[:,None]

    return flat,gradient(0),-gradient(1)


def normals(v,tri):
    p = v[tri]
    face = np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
    n = np.zeros_like(v)
    for t in tri.T:
        np.add.at(n,t,face)
    return n/np.maximum(1e-12,np.linalg.norm(n,axis=1)[:,None])


def skin_outline(flat,edges,side,yrows):
    # Every horizontal scanline crosses the folds in several places.
    # Use only the outermost crossing and retain its edge barycentrics.
    a,b = flat[edges.T]
    out = []
    for y in yrows:
        ids = np.where((a[:,1]<=y)&(b[:,1]>y))[0]
        if len(ids)==0:
            out.append(None)
            continue
        t = (y-a[ids,1])/(b[ids,1]-a[ids,1])
        x = a[ids,0]+(b[ids,0]-a[ids,0])*t
        select = np.argmax(x*side)
        i = ids[select]
        out.append((x[select],*edges[i],t[select]))
    return out


def edges(tris):
    pairs = np.vstack((tris[:,[0,1]],tris[:,[1,2]],tris[:,[0,2]]))
    return np.unique(np.sort(pairs,axis=1),axis=0)


def mounting_clearance(p):
    # Distances in mm from the bilateral rosettes, left receiver and its hook.
    dist = np.linalg.norm(np.c_[abs(p[:,0]),p[:,1:]]-[72.86,1514.65,13.93],axis=1)-4.32
    cap = (p-[-74,1534.7,16.3])*[1.,.68,1.]
    dist = np.minimum(dist,np.linalg.norm(cap,axis=1)-9.)
    hook = np.array([[-71.65,1538.07,12.25],[-71.79,1538.21,12.77],
                     [-71.58,1543.36,11.94],[-71.75,1550.45,10.76],
                     [-73.25,1555.13,6.69],[-74.32,1555.8,1.28],[-76.09,1550.99,-6.99]])
    for a,b in zip(hook,hook[1:]):
        t = np.clip((p-a)@(b-a)/np.sum((b-a)**2),0.,1.)
        dist = np.minimum(dist,np.linalg.norm(p-a-t[:,None]*(b-a),axis=1)-1.15)
    return dist


def cartilage(e,side):
    active = (e.pinna>.085)&(e.v[:,0]*side>0)&(e.neck<.0001)
    dist = np.ones(len(e.v))*99
    if e.key=='sophia':
        # Protect the supports of both versions of the receiver.
        dist[active] = mounting_clearance(e.v[active])
        active &= dist>2.6
    return np.where(active)[0],dist


def elastic(e,ids,dist):
    n = len(ids)
    inv = np.full(len(e.v),-1,dtype=int)
    inv[ids] = np.arange(n)
    tri = e.tri[(inv[e.tri]>=0).any(1)]
    a,b = edges(tri).T
    keep = (inv[a]>=0)|(inv[b]>=0)
    a,b = a[keep],b[keep]
    d = np.linalg.norm(e.v[a]-e.v[b],axis=1)
    k = np.clip(1.65/d,.46,4.2)
    rows = np.arange(len(a))
    incidence = sparse.coo_matrix((np.r_[k,-k],(np.r_[rows,rows],np.r_[a,b])),
                                  shape=(len(a),len(e.v))).tocsr()[:,ids]
    energy = incidence.T@incidence
    normal = sparse.diags(1./np.maximum(.0001,energy.diagonal()))@energy
    # Penalise strain and changes in the local differential coordinates.
    # At the soft attachment and ear gear the bone and the pads take priority.
    pin = .008+.48*smooth(.45,.09,e.pinna[ids])+1.35*smooth(8.,2.6,dist[ids])
    weight = .175**2*energy+3.2**2*(normal.T@normal)+sparse.diags(pin**2)
    return sparse.kron(weight,sparse.eye(3),format='csc'),inv,(a,b)


def edge_constraint(basis,pairs,inv,count):
    """Sparse derivative of each edge vector along a prescribed direction."""
    a,b = pairs
    row = np.repeat(np.arange(len(a)),3)

    def columns(j):
        return (3*inv[j,None]+np.arange(3)).ravel()

    column = np.r_[columns(a),columns(b)]
    # Fixed neighbours have no free column. Their displacement is zero.
    valid = column>=0
    weights = np.r_[basis.ravel(),-basis.ravel()]
    return sparse.coo_matrix((weights[valid],(np.r_[row,row][valid],column[valid])),
                             shape=(len(a),3*count)).tocsr()


def strain(e,ids,inv,current,pairs):
    # Penalise stretching the cartilage. Its local differential may rotate.
    a,b = pairs
    before = e.v[a]-e.v[b]
    after = current[a]-current[b]
    length = np.linalg.norm(before,axis=1)
    size = np.linalg.norm(after,axis=1)
    direction = after/np.maximum(.01,size[:,None])
    error = abs(size/length-1.)
    stiffness = .49+1.44*smooth(.047,.175,error)
    basis = direction*(stiffness/length)[:,None]
    values = stiffness-np.sum(basis*before,axis=1)
    return edge_constraint(basis,pairs,inv,len(ids)),values


def root_tangent(e,ids,inv,pairs):
    # The mobile rim can rotate, but the root keeps the tangent of the scalp.
    a,b = pairs
    length = np.linalg.norm(e.v[a]-e.v[b],axis=1)
    mean = e.n[a]+e.n[b]
    n = mean/np.maximum(.001,np.linalg.norm(mean,axis=1)[:,None])
    fade = smooth(.91,.25,.5*(e.pinna[a]+e.pinna[b]))
    strength = .11+1.35*fade
    basis = n*(strength/length)[:,None]
    tangent = edge_constraint(basis,pairs,inv,len(ids))
    return tangent.T@tangent


def contours(e,ids,side,inv,current,rim_edges):
    # Linearise the silhouette at a fixed row. Moving a vertex up or down
    # the inclined rim also shifts its apparent lateral position.
    rows,cols,data,values = [],[],[],[]
    for view,res,marks in profiles(e.key,side):
        y,x = marks.T
        flat,gx,gy = projection(e.samples[view],current,res)
        scan = skin_outline(flat,rim_edges,side,y)
        heights = FRONT_HEIGHT[e.key,side] if view=='front' else TURN_HEIGHT.get(e.key,())
        for vertex,target in heights:
            k = inv[vertex]
            if k<0:
                continue
            gradient = .38*gy[vertex]
            data.extend(gradient)
            rows.extend([len(values)]*3)
            cols.extend([k*3,k*3+1,k*3+2])
            values.append(.38*(target-flat[vertex,1])+np.dot(gradient,current[vertex]-e.v[vertex]))
        for target,crossing in zip(x,scan):
            if crossing is None:
                continue
            seen,a,b,t = crossing
            if min(e.pinna[a],e.pinna[b])<.4:
                continue
            slope = (flat[b,0]-flat[a,0])/(flat[b,1]-flat[a,1])
            slope = np.clip(slope,-1.4,1.4)
            # Alpha delimits the entire painted rim of Malik's front portrait.
            front = .355 if e.key=='malik' else .255
            weight = (.355 if view=='turn' else front)/np.hypot(1,slope)
            goal = weight*(target-seen)
            for vertex,s in ((a,1-t),(b,t)):
                k = inv[vertex]
                if k<0:
                    continue
                gradient = weight*s*(gx[vertex]-slope*gy[vertex])
                goal += np.dot(gradient,current[vertex]-e.v[vertex])
                data.extend(gradient)
                rows.extend([len(values)]*3)
                cols.extend([k*3,k*3+1,k*3+2])
            values.append(goal)
    constraint = sparse.coo_matrix((data,(rows,cols)),shape=(len(values),3*len(ids)))
    return constraint.tocsr(),np.array(values)


# Branch relief in mm. A shallow superior limb and a shorter, sharper
# inferior limb enclose the triangular fossa. The horizontal crus of
# the helix crosses the bowl separately, beneath both of those limbs.
# Paired landmark rows use the two Creator LOD0 ears in the same order.
CARTILAGE = {
    #              fork    concha  antitragus
    'sophia':    (1.00,    .82,      .76),
    'mara':      (1.09,    .97,      .91),
    'malik':     (1.20,   1.16,     1.37),
    'captain':   (1.14,   1.04,     1.19),
}


def sculpt_branches(key, offset):
    fork, bowl, lower = CARTILAGE[key]
    offset(2.29, [.75*fork,.00,.62*fork], [14364,14367,1296,14361,1297,1365],
           [8385,8387,4367,8383,4368,4436])
    offset(1.88, [1.27*fork,-.24,.61*fork], [1262,19054,14119,14409,13924],
           [4333,22067,8141,8431,7944])
    offset(2.52, [-.93*fork,.04,-.43*fork], [14503,14506,1366,19129,1370],
           [8525,8526,4437,22142,4441])
    offset(2.06, [-.42*fork,.08,-.22*fork], [1093,1092,14076,1171,19002,14010],
           [4164,4163,8099,4242,22015,8034])
    offset(2.15, [.35*fork,.04,-.32], [14259,19050,14364,14367],
           [8283,22063,8385,8387])
    # The foot of the helix lifts out of the crescent of cartilage.
    offset(2.07, [1.42*bowl,-.23,.33*bowl], [14324,1284,14586,14414,14441],
           [8345,4355,8607,8437,8463])
    offset(2.44, [-.48*bowl,-.21,-.13], [14787,1470,14800,19294],
           [8809,4541,8821,22307])
    offset(2.54, [.9*bowl,.28,-.64], [1238,14212,1237,14209],
           [4309,8230,4308,8233])
    # Separate the antitragus from the descending stem. Preserve the
    # lobule itself and the pin on either side of the silver setting.
    offset(2.03, [-.69*lower,-.21,-.46*lower], [1223,18992,14273,1233],
           [4294,22005,8293,4304])
    offset(1.97, [.96*lower,.54*lower,.26], [1225,14198,14199],
           [4296,8220,8219])
    offset(2.30, [-.48*lower,-.10,-.24], [14201,1234,14203,14204],
           [8222,4305,8226,8225])


def restore_relief(e,side,ids,pairs,dist,guess):
    # Geodesic distance separates surfaces which nearly touch at the folds.
    a,b = pairs
    graph = sparse.csr_matrix((np.linalg.norm(e.v[a]-e.v[b],axis=1),(a,b)),
                              shape=(len(e.v),len(e.v)))

    def offset(radius,xyz,near,far):
        seeds = near if side<0 else far
        length = dijkstra(graph,directed=False,indices=seeds,min_only=True,limit=3.8*radius)
        amount = np.exp(-.5*(length[ids]/radius)**2)
        amount *= smooth(.40,.98,e.pinna[ids])*smooth(2.7,8.,dist[ids])
        guess[ids] += amount[:,None]*(np.array(xyz)*[side,1.,1.])
    # Rim roll and the groove immediately inside the free helix.
    offset(3.4,[.12,-.06,.25],[1076,13940,13947,18859,1085,18989,14154,1150],
           [8137,7962,4157,7970,8172,8265,21950,8058])
    offset(2.85,[-.18,.03,-.29],[13936,1093,1092,14076,1171,14011],
           [7956,4164,4163,8099,4242,8033])
    # Antihelix and its upper fork. The bowl is recessed underneath it.
    offset(3.8,[.54,.08,.22],[14368,14120,14259,1276,1277,1278,14313,18997,14190],
           [8390,8140,8283,4347,8319,8379,8331,8303,8212])
    offset(4.5,[-.34,.06,-.33],[1482,19307,19303,1259,18666],
           [4553,22320,22316,4330,21679])
    # Tragus, antitragus and lobule, with an open intertragic notch.
    offset(3.75,[.6,.12,-.23],[14226,14544,1248,14209],[8245,8563,4319,4308])
    offset(3.1,[.39,.18,.16],[18956,14198,18958],[21969,8220,21971])
    offset(2.75,[-.14,-.24,-.08],[14432,14779,1325],[8451,8799,4396])
    offset(4.4,[.32,-.08,.16],[14030,14074,1257,14043,14045],[8054,8096,4328,8064,8069])
    sculpt_branches(e.key,offset)


def relax_strain(e,ids,pairs,guess):
    # Share residual strain near the fixed edge of the mobile cartilage.
    a,b = pairs
    base = np.linalg.norm(e.v[a]-e.v[b],axis=1)
    for _ in range(9):
        edge = guess[a]-guess[b]
        length = np.linalg.norm(edge,axis=1)
        excess = length-np.clip(length,.86*base,1.14*base)
        select = abs(excess)>.0001
        if not np.any(select):
            break
        left,right = a[select],b[select]
        move = np.zeros_like(guess)
        delta = .42*(excess[select]/length[select])[:,None]*edge[select]
        np.add.at(move,left,-delta)
        np.add.at(move,right,delta)
        count = np.bincount(np.r_[left,right],minlength=len(guess))
        guess[ids] += move[ids]/np.maximum(1,count[ids,None])


def fit_side(e,side):
    ids,dist = cartilage(e,side)
    penalty,inv,pairs = elastic(e,ids,dist)
    penalty += root_tangent(e,ids,inv,pairs)
    # Fixed broad phase excludes the other side of the head, well clear
    # of any free edge. Keep the neighbouring scalp as an occluder.
    f = e.tri[(e.v[e.tri,0]*side>32.).all(1)]
    rim_edges = np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]])
    guess = e.v.copy()
    # Re-evaluate the visible edges after each update. Under-relax once
    # the first displacement has established the new outer contour.
    for i in range(5):
        A,b = contours(e,ids,side,inv,guess,rim_edges)
        B,t = strain(e,ids,inv,guess,pairs)
        d = spsolve(penalty+A.T@A+B.T@B,A.T@b+B.T@t,permc_spec='MMD_AT_PLUS_A').reshape(-1,3)
        guess[ids] += (e.v[ids]+d-guess[ids])*(1 if i==0 else .52)
    restore_relief(e,side,ids,pairs,dist,guess)
    relax_strain(e,ids,pairs,guess)
    return ids,guess[ids]


def fit_ears(key,subject,fitted):
    """Fit free cartilage in place after tailor, before the visibility bake.

    Use the same Creator point order for Blender and the player. Preserve
    contacts with skin-mounted items and keep every neck-driven point fixed.
    """
    data = {**subject, 'head_v': fitted}
    eyes = frame_axes(data)
    samples = {name: rest_view(key,fitted,eyes,name=='front')[0]
               for name in ('front','turn')}
    weights = clusters(data)
    bones = data['bones']
    pinna = weights @ np.array(['_Ear' in name for name in bones],float)
    neck = weights @ np.array(['_Neck' in name for name in bones],float)
    points = fitted[:,[0,2,1]] * [1000.,1000.,-1000.]
    tri = data['head_tri'][data['head_mat']==0]
    ear = SimpleNamespace(key=key,v=points,n=normals(points,tri),tri=tri,
                          samples=samples,pinna=pinna,neck=neck)
    for side in (-1,1):
        if (key,side) in RIMS:
            ids,shaped = fit_side(ear,side)
            fitted[ids] = shaped[:,[0,2,1]] * [.001,-.001,.001]

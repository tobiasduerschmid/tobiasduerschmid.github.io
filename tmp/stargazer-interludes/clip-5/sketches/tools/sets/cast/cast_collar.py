"""Draft a fitted pressure seal or dress collar around each actor's shoulder opening."""
import numpy as np
from scipy.interpolate import CubicSpline,PchipInterpolator
from scipy.spatial import cKDTree
from cast_sewing import FRONT,UP,unit,plate,stagger,edge_band,stud
from cut_pose import cloth

# Measured in mm, from the throat to centre back at the neck joint's height.
# The contours are intentionally different. The seal stands clear of Mara's
# neck, Malik's flight suit opens in a V and the Captain's wool closes tightly.
BANDS = {
    'mara':(
        [(11,-96,-24),(45,-87,-16),(78,-62,-5),(98,-14,8),
         (98,29,18),(74,65,26),(43,87,29),(0,92,30)],
        [(22,-84,6),(49,-73,13),(74,-51,23),(88,-14,35),
         (84,30,47),(64,63,55),(38,79,60),(0,86,61)]),
    'malik':(
        [(27,-94,-25),(54,-84,-20),(79,-64,-10),(95,-23,6),
         (99,28,22),(75,68,32),(42,87,34),(0,96,34)],
        [(36,-69,20),(54,-60,29),(70,-43,39),(80,-13,52),
         (80,26,61),(61,58,68),(36,75,71),(0,82,72)]),
    'captain':(
        [(5,-102,-25),(37,-97,-22),(69,-74,-11),(88,-36,3),
         (96,18,26),(76,60,33),(42,83,35),(0,91,36)],
        [(15,-77,20),(37,-69,27),(58,-52,38),(71,-24,52),
         (70,16,64),(56,49,72),(31,63,75),(0,68,76)])
}


def arc(dress,control):
    line = PchipInterpolator(np.arange(len(control)),control)
    right = line(np.linspace(0.,len(control)-1,(len(control)-1)*9+1))
    pair = np.concatenate((right[:-1]*[-1.,1.,1.],right[::-1]))
    return pair*.001+UP*dress.body.at('neck_01')[2]


def rim(dress,jacket):
    z = dress.body.at('neck_01')[2]
    edge = next(ids for ids in cloth.loops(jacket.f) if jacket.v[ids,2].mean()>z-.074
                and np.abs(jacket.v[ids,0]).max()<.145)
    return jacket.v[edge]


def fit(dress,source,target):
    neck = dress.body.at('neck_01')
    def phase(p):
        return np.arctan2(p[:,0]-neck[0],p[:,1]-neck[1])
    low,high = phase(source),phase(target)
    return np.column_stack([np.interp(high,low,q,period=2*np.pi) for q in source.T])


def fit_throat(dress,jacket):
    """Ease the closed coat's upper chest directly into the seam at the throat."""
    edge = rim(dress,jacket)
    base = arc(dress,BANDS[dress.key][0])
    delta = fit(dress,base,edge)-edge-.0015*UP
    front = np.clip((-edge[:,1]-.041)/.029,0.,1.)
    front *= np.clip((.083-np.abs(edge[:,0]))/.032,0.,1.)
    delta *= front[:,None]
    d,i = cKDTree(edge).query(jacket.v,k=5)
    w = np.exp(-(d/.041)**2)/(d+.002)**2
    gain = np.exp(-(d[:,0]/.046)**2)
    shift = (w[...,None]*delta[i]).sum(1)/np.maximum(w.sum(1)[:,None],1.e-8)
    jacket.v += gain[:,None]*shift
    jacket.n = cloth.normals(jacket.v,jacket.f)


def opening(dress,jacket,base,out):
    origin = fit(dress,rim(dress,jacket),base)
    throat = np.linspace(0.,1.,11)[None,:,None]
    seam = (1.-throat)*origin[:,None]+throat*base[:,None]
    seam += out[:,None]*(.0018*np.sin(np.pi*throat)-.00035)
    dress.sheet('Collar to shoulder','Uniform',seam)
    return origin


def graphite_lip(dress,line,radius):
    """Round graphite seal. Resample by distance so tool nicks keep their size."""
    loop = np.vstack((line,line[0]))
    distance = np.cumsum(np.r_[0.,np.linalg.norm(np.diff(loop,axis=0),axis=1)])
    length = distance[-1]
    seam = CubicSpline(distance,loop,bc_type='periodic')
    s = np.arange(0.,length,.0008)
    p = seam(s)
    axis = unit(seam(s,1))
    out = unit(np.cross(UP,axis))
    crown = unit(np.cross(axis,out))
    angle = np.linspace(0.,2.*np.pi,18,endpoint=False)
    section = out[:,None]*np.cos(angle)[:,None]+crown[:,None]*np.sin(angle)[:,None]
    arc = s[:,None]/length
    # Small compression waves and shallow crescent-shaped bites on the outside.
    r = radius+.00007*np.cos(arc*46.*np.pi+angle)+.000044*np.sin(arc*84.*np.pi-angle)
    for centre,bearing,width,depth in ((.014,1.16,1.73,.41),(.071,.34,1.31,.31),
            (.107,1.47,1.4,.36),(.192,.07,2.27,.48),(.703,.28,1.56,.23),
            (.812,.58,1.92,.49),(.843,.9,1.37,.33),(.935,1.02,1.83,.42),(.971,.68,1.29,.31)):
        offset = angle-bearing
        span = ((arc-centre+.5)%1.-.5)*length*1000.+1.63*np.sin(offset)
        d = (span/width)**2+(1.-np.cos(offset))/.118
        r += depth*.001*(.18*np.exp(-d*.31)-1.18*np.exp(-d))
    points = p[:,None]+section*r[:,:,None]
    indices = np.arange(r.size).reshape(r.shape)
    edges = np.stack((indices,np.roll(indices,-1,1)),axis=-1)
    quads = np.concatenate((edges,np.roll(edges,-1,0)[:,:,::-1]),axis=-1)
    dress.collect('Graphite pressure lip','Graphite lip',points.reshape(-1,3),quads.reshape(-1,4))


def gasket(dress,top):
    """The two close, but separate, rolls of the engineer's flexible pressure gasket."""
    center = np.mean(top,axis=0)
    ring = np.vstack((top,np.linspace(top[-1],top[0],17)[1:-1]))
    # Allow for the thickness of the inner rolls where they meet at the opening.
    roll = ring-(ring-center)*[.256,.186,0.]+UP*.009
    roll[-17:] -= np.sin(np.linspace(0.,np.pi,17))[:,None]*(.0034*UP-.0019*FRONT)
    rad = unit((roll-center)*[1.,1.,0.])
    shell = np.stack([roll+UP*z+rad*r for z,r in
                      [(-.054,.011),(-.024,.004),(-.003,.0),(.0,-.003),(-.003,-.010),(-.031,-.022)]],1)
    dress.sheet('Flexible neck seal','Seal',shell,True)
    # Bridge the flexible rings and the canvas at the side of the collar.
    base = top-rad[:len(top)]*.003-UP*.004
    t = np.linspace(.0,1.,8)[None,:,None]
    path = base[:,None]*(1.-t)+roll[:len(top),None]*t
    path -= UP*.0051*np.sin(t*np.pi)
    dress.sheet('Gasket flange','Seal',path)
    for i,(up,delta,radius) in enumerate([(.0,.0,.0053),(-.0088,.0074,.0061),(-.017,.012,.0049)]):
        line = roll+UP*up+rad*delta
        if i:
            dress.cord('Pressure gasket','Rubber' if i!=1 else 'Seal',line,radius,True)
            continue
        graphite_lip(dress,line,radius)
        # The graphite tube has narrow double sleeves where sections join.
        stagger(dress,'Pressure gasket','Welt',line+UP*.003+rad*.0043,.00043,.0027,closed=True)
        theta = np.linspace(.0,2.*np.pi,14,endpoint=False)
        for j in range(5,len(line),11):
            axis = unit(line[(j+1)%len(line)]-line[j-1])
            out = unit(np.cross(axis,UP))
            up = unit(np.cross(out,axis))
            circle = np.cos(theta)[:,None]*out+np.sin(theta)[:,None]*up
            for shift in (-.00063,.00063):
                lip = line[j]+shift*axis+radius*circle
                dress.cord('Gasket sleeves','Welt',lip,.00046,True)


def flight_roll(dress,top,out):
    """Fold the suit's top edge over a padded welt, with a visible return."""
    pad = top-out*.0068+UP*.0013
    # The returned lining gives way to the broad tendon just behind the ear.
    relief = np.exp(-((top[:,1]-.014)/.049)**2)
    pad += .0019*out*relief[:,None]
    t = np.linspace(.0,np.pi,len(pad))
    pad += out*(.00057*np.sin(t*39.))[:,None]
    sleeve = np.stack([pad+out*d+UP*h for d,h in
                       [(.006,-.006),(.0058,.0008),(.004,.0037),(.0015,.0053),
                        (-.001,.0057),(-.004,.0046),(-.0057,.0021),(-.006,-.001),
                        (-.005,-.004),(-.003,-.007),(-.001,-.010),(.003,-.029)]],axis=1)
    # Turn the lining down into the end of the welt where the zip is open.
    end = np.minimum(t,np.pi-t)/.28
    turn = np.clip(1.-end,0.,1.)**2
    sleeve -= turn[:,None,None]*UP*.011
    dress.sheet('Quilted flight collar','Sail',sleeve)
    for i in (0,-1):
        inset = .99*sleeve[i].mean(0)+.01*sleeve[i]+.0013*FRONT
        seam = np.stack([sleeve[i],inset],1)
        dress.sheet('Quilted flight collar','Sail',seam)
    dress.cord('Inner collar welt','Sail',sleeve[:,9],.0029,False)
    dress.cord('Quilted flight collar','Flight piping',sleeve[:,4],.00094,False)
    stagger(dress,'Quilted flight collar','Stitch',sleeve[:,2]+UP*.00064,.00042,.0035)


def keepers(dress,base,top,out):
    """Stitched facing, worn metal tabs and the four punched rivets per retainer."""
    pilot = dress.key=='malik'
    for side in (-1,1):
        reverse = side>0
        def reorder(a):
            return a[::-1] if reverse else a
        lo,hi,n = map(reorder,[base,top,out])
        if pilot:
            s = slice(3,16)
            band = np.stack([lo[s]+(hi[s]-lo[s])*t+n[s]*(.003+r)
                            for t,r in [(.07,-.001),(.09,.0013),(.14,.0017),
                                        (.81,.0017),(.86,.0013),(.90,.0)]],1)
            # Small compressions around the two retaining clips.
            u = np.linspace(-1.,1.,len(band))[:,None]
            v = np.linspace(-1.,1.,band.shape[1])[None,:]
            crease = .0018*np.exp(-((u-.52*v)/.61)**2)+.00047*np.cos(u*5.-v*3.)
            band += n[s,None]*crease[...,None]
            dress.sheet('Ivory neck patches','Linen',band)
            # A small underlap continues the cream patch over the lower
            # edge of the seal and into the binding beside the zipper.
            hem = band[:5,1]
            overlap = np.stack([hem-n[3:8]*.0009,hem-UP*.004,
                                hem-UP*.008+.002*FRONT],axis=1)
            dress.sheet('Ivory neck patches','Linen',overlap)
            hem = np.vstack((band[:,1],band[-1,2:-1],band[::-1,-2],band[0,-3:0:-1]))
            dress.cord('Ivory neck patches','Bone thread',hem,.00078,True)
            inset = np.vstack((band[1:-1,2],band[-2:0:-1,-3]))
            stagger(dress,'Ivory neck patches','Overlock',inset+n[7]*.0004,.00038,.0029,closed=True)
        labels = [(9,.0144,.016)] if pilot else [(8,.021,.0136),(20,.015,.0144)]
        # Follow the seam's arc. A vertical on the bias tilts the clasp the
        # wrong way on the front thirds of the curved stand.
        seam = (lo+hi)*.5
        for i,w,h in labels:
            cross = side*unit(seam[i+2]-seam[i-2])
            a = unit(np.cross(n[i],cross))
            outward = unit(np.cross(cross,a))
            center = seam[i]+outward*(.0067 if pilot else .0038)
            plate(dress,'Seal attachments','Blackened steel',center,cross,outward,w+.002,h+.002,.002)
            material = 'Steel' if pilot else 'Blackened steel'
            if side>0 and i==8 and not pilot:
                material = 'Uniform'
            surface = center+outward*.0017
            plate(dress,'Seal attachments',material,surface,cross,outward,w,h,.0018)
            bottom = surface-a*(h*.5-.00075)+outward*.0018
            ends = np.stack((bottom-cross*(w*.5-.001),bottom+cross*(w*.5-.001)))
            dress.cord('Seal attachments','Oxide',ends,.00048,False)
            for dx in (-1,1):
                for dz in (-1,1):
                    p = surface+cross*dx*(w*.5-.00185)+a*dz*(h*.5-.0017)+outward*.0018
                    stud(dress,'Seal attachments','Oxide' if pilot else 'Skid plate',p,outward,.00111)


def rank(dress,base,top,out):
    """A single gold binding follows the stepped upper edge and both front ends."""
    # A second turned welt lies inside the braid. It softens the neck opening
    # and continues down both sides of the inward-facing placket.
    fold = top-out*.0047+UP*.00275
    lining = np.stack([fold+out*d+UP*z for d,z in
                        [(.002,-.009),(.002,-.001),(0.,.001),(-.003,.0015),
                         (-.005,.0003),(-.006,-.003),(-.006,-.008),(-.003,-.028)]],1)
    dress.sheet('Turned wool return','Night',lining)
    dress.cord('Corded undercollar','Night',fold,.00288,False)
    stagger(dress,'Undercollar stitching','Twill braid',lining[:,3]+UP*.00041,.00039,.0027)
    lips = []
    for i in (0,-1):
        q = np.linspace(0.,1.,33)[:,None]
        lip = (1.-q)*base[i]+q*fold[i]
        lip[:,0] *= 1.-.19*np.sin(q[:,0]*np.pi)
        direction = -np.sign(lip[:,0:1])
        pad = lip+np.column_stack((direction[:,0]*.0031,np.zeros((len(q),2))))
        roll = np.stack([lip+out[i]*.0012,pad+out[i]*.0023,
                         pad-out[i]*.0021,pad-out[i]*.0059,lip-out[i]*.0091],1)
        lips.append(roll[:,1])
        dress.sheet('Bound buttonhole facing','Night',roll)
        dress.cord('Bound buttonhole facing','Twill braid',roll[:,1],.00167,False)
        stagger(dress,'Bound buttonhole facing','Twill braid',
                roll[:,1]+.00169*out[i],.00041,.0027)
    for level,radius in [(.032,.00088),(.106,.00053)]:
        label = 'Brass' if level<.05 else 'Twill braid'
        path = base+(top-base)*level+out*.0028
        dress.cord('Collar braid',label,path[5:-5],radius,False)
    edge = base+.917*(top-base)+out*.00269
    start,end = 6,-7
    up = np.linspace(base[start]+out[start]*.0027,edge[start],19)
    down = np.linspace(edge[end],base[end]+out[end]*.0027,19)
    # The corner is a small pressed radius, clear of the folded facing.
    path = np.vstack((up,edge[start+1:end],down))
    for i in (18,-19):
        path[i] = path[i]*.48+.26*(path[i-1]+path[i+1])
    normals = np.vstack((np.tile(out[start],(19,1)),out[start+1:end],np.tile(out[end],(19,1))))
    edge_band(dress,'Collar braid','Brass',path,normals,.00387,.00186)
    dress.cord('Collar braid','Brushed brass',path+normals*.00186,.00051,False)
    dress.cord('Collar braid','Twill braid',top+out*.0002,.0021,False)
    # One continuous piping around the inner stand. Its two front corners
    # are turned by hand over a 4 mm radius before joining the lower facing.
    path = np.vstack((lips[0][:-1],fold,lips[-1][-2::-1]))
    for i in (32,-33):
        arc = np.linspace(0.,1.,9)[:,None]
        a,b,c = path[i-4],path[i],path[i+4]
        path[i-4:i+5] = (1.-arc)**2*a+2.*(1.-arc)*arc*b+arc**2*c
    dress.cord('Collar facing','Night',path+FRONT*.0012,.00254,False)


def collar(dress,jacket):
    base,top = (arc(dress,control) for control in BANDS[dress.key])
    out = unit(np.cross(UP,np.gradient(.5*(base+top),axis=0)))
    origin = opening(dress,jacket,base,out)
    stand = np.stack([base+(top-base)*h+out*d for h,d in
                      [(-.02,-.002),(.01,.001),(.04,.0026),(.15,.0028),(.56,.0024),
                       (.88,.0025),(.97,.0021),(1.,.001),(1.,-.0022),(.98,-.0048),(.82,-.006)]],1)
    dress.sheet('Collar stand','Uniform',stand)
    shell = np.stack([stand[:,-1],base-out*.008,origin-out*.003],1)
    dress.sheet('Under collar','Lining',shell)
    for i in (0,-1):
        dress.cord('Collar stand','Uniform',stand[i],.0017,False)
    if dress.key=='captain':
        rank(dress,base,top,out)
        return
    pilot = dress.key=='malik'
    trim = 'Flight piping' if pilot else 'Fire seams'
    dress.cord('Collar binding',trim,stand[:,7],.00222,False)
    dress.cord('Collar binding',trim,stand[:,2],.00186,False)
    dress.cord('Collar binding','Seal',top-out*.0052,.0029,False)
    for j in (3,5):
        stagger(dress,'Collar topstitch',trim,stand[:,j]+out*.00039,.00052,.00321,closed=False)
    for i in (1,-2):
        dress.cord('Collar binding',trim,np.linspace(stand[i,2],stand[i,7],18),.00105,False)
    keepers(dress,base,top,out)
    if pilot:
        flight_roll(dress,top,out)
    else:
        gasket(dress,top)

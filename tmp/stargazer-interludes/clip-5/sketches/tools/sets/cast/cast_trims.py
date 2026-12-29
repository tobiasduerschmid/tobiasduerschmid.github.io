"""Seam lines, shoulder straps, uniform braid, clasps and rolled sleeves."""
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from cut_pose import cloth
from cast_harness import Belt


from cast_sewing import Front,unit


def front(dress,coat):
    """Follow the front of the actual cut as it slopes away from the throat."""
    surface = Front(coat)
    neck = dress.body.at('neck_01')[2]
    waist = dress.body.at('spine_02')[2]
    chain = dress.key in ('malik','mara')
    z = np.linspace(waist-.026,neck-.046,86)
    gap = (.007 if chain else .004)+.011*np.clip((z-neck+.119)/.073,0.,1.)
    track = surface.point(gap[:,None]*np.linspace(-1.,1.,7),z[:,None],.0034)
    dress.sheet('Facing','Night',track)
    for side in (-1,1):
        edge = surface.point(gap*side,z,.0049)
        dress.cord('Facing','Stitch',edge,.00128,False)
        if chain:
            edge = edge+[0.,-.0012,0.]
            dress.cord('Fastener','Steel',edge,.0014,False)
            for start in edge[1::2]:
                dress.cord('Fastener','Steel',np.stack([start,start+[-side*.0042,0.,0.]]),.00135,False)
    if chain:
        y = neck-.122
        lock = surface.point(.010*np.linspace(-1,1,5),np.linspace(y-.016,y+.021,11)[:,None],.012)
        dress.sheet('Fastener','Oxide',lock)
        dress.cord('Fastener','Steel',np.vstack((lock[:,0],lock[::-1,-1])),.0017,True)
    if dress.key=='malik':
        for sign in (-1,1):
            x = np.linspace(.010,.131,44)*sign
            yoke = neck-.075-.036*np.sin(np.linspace(0.,np.pi,44))**.57
            line = surface.point(x[:,None],yoke[:,None]+np.linspace(-.019,.019,8),.004)
            dress.sheet('Chest band','Linen',line)
            for j in (0,-1):
                dress.cord('Chest band','Welt',line[:,j],.00105,False)


def shoulders(dress,coat):
    if dress.key=='sophia':
        return
    cap = dress.key=='captain'
    belt = None if cap else Belt(dress,coat)
    for side in (-1,1):
        # Roll over the shoulder from chest to back. Query the cut in angular coordinates.
        point = coat.v[coat.v[:,0]*side>.054]
        z = dress.body.at('spine_04')[2]+.057
        angle = np.arctan2(point[:,1],point[:,2]-z)
        tree = cKDTree(np.column_stack((point[:,0],.181*angle)))
        extent = .185 if cap else 2.43
        t = np.linspace(-extent,extent,27 if cap else 139)
        u = np.linspace(-1.,1.,37 if cap else 13)
        width = .045 if cap else .029
        centre = (.137 if cap else .122)+.010*np.cos(t*1.26)
        x = side*(centre[:,None]+width*u)
        angle = np.broadcast_to(t[:,None],x.shape)
        dist,index = tree.query(np.stack((x,.181*angle),-1),k=9)
        top = point[index]
        radial = np.hypot(top[...,1],top[...,2]-z).max(-1)
        radial = gaussian_filter(radial,(1.6,1.06))
        normal = np.stack([0.*x,np.sin(angle),np.cos(angle)],axis=-1)
        xyz = np.stack([x,0.*x,z+0.*x],axis=-1)+(radial+.0036)[...,None]*normal
        if cap:
            dress.sheet('Shoulder boards','Night',xyz)
            for i in range(1,len(u)-2,4):
                band = xyz[:,i:i+4]+normal[:,i:i+4]*np.array([.0027,.0052,.0052,.0027])[None,:,None]
                dress.sheet('Rank braid','Brass',band)
            for k in (0,-1):
                dress.cord('Rank braid','Brass',xyz[k]+normal[k]*.002,.0016,False)
            continue
        xyz,normal = belt.extend(xyz,normal)
        dress.sheet('Shoulder webbing','Harness',xyz)
        material = 'Webbing' if dress.key=='mara' else 'Night'
        dress.sheet('Harness insert',material,xyz[:,2:-2]+normal[:,2:-2]*.003)
        for i in (3,-4):
            dress.cord('Harness insert','Welt',xyz[:,i]+normal[:,i]*.0035,.0007,False)
        for i in (1,-2):
            dress.cord('Shoulder webbing','Welt',xyz[:,i]+normal[:,i]*.002,.0022,False)
        # Two separate metal loops with a knurled bar, seated on the strap.
        for j in (4,54,69,len(xyz)-12):
            for i in (1,-2):
                rail = xyz[j:j+7,i]+normal[j:j+7,i]*.006
                dress.cord('Shoulder buckles','Oxide',rail,.0037,False)
            for k in (j,j+3,j+6):
                bar = xyz[k,1:-1]+normal[k,1:-1]*.006
                dress.cord('Shoulder buckles','Steel',bar,.0055 if k==j+3 else .0036,False)
                if k!=j+3:
                    continue
                for a,b in zip(bar[1:-2],bar[2:-1]):
                    delta = b-a
                    along = unit(delta)
                    away = normal[k,5]
                    around = unit(np.cross(along,away))
                    angle = np.linspace(0.,2.*np.pi,12,endpoint=False)
                    unit_ring = np.cos(angle)[:,None]*away+np.sin(angle)[:,None]*around
                    dress.cord('Shoulder buckles','Oxide',a+unit_ring*.0055,.00055,True)


def insignia(dress,coat):
    """The work suit's chevrons and the pilot's contrasting yoke wrap the upper arms."""
    if dress.key not in ('mara','malik'):
        return
    flight = dress.key=='malik'
    for side,sign in [('r',-1),('l',1)]:
        shoulder = dress.body.at('upperarm_'+side)
        down = unit(dress.body.at('lowerarm_'+side)-shoulder)
        lateral = unit(np.array([float(sign),0.,0.])-sign*down[0]*down)
        forward = unit(np.cross(down,lateral))*sign
        sleeve = coat.v[coat.v[:,0]*sign>abs(shoulder[0])+.012]
        local = sleeve-shoulder
        a = local@down
        p = np.arctan2(local@forward,local@lateral)
        radius = np.linalg.norm(local-a[:,None]*down,axis=1)
        tree = cKDTree(np.stack([a,.093*p],axis=1))
        u = np.linspace(-1,1,25)
        angle = .60+u*(.55 if flight else .43)
        first = .004+.009*(1.-np.abs(u))
        last = (.087 if flight else .048)+.020*(1.-np.abs(u))
        along = np.linspace(first,last,15)
        q = np.broadcast_to(angle,along.shape)
        _,index = tree.query(np.stack([along,.093*q],-1),k=6)
        r = gaussian_filter(radius[index].max(2),1.3)
        normal = np.cos(q)[...,None]*lateral+np.sin(q)[...,None]*forward
        panel = shoulder+along[...,None]*down+(r+.0018)[...,None]*normal
        trim = 'Linen' if flight else 'Harness'
        dress.sheet('Shoulder facing',trim,panel)
        edge = np.vstack([panel[0],panel[1:-1,-1],panel[-1,::-1],panel[-2:0:-1,0]])
        dress.cord('Shoulder facing','Welt',edge,.002,True)
        if flight:
            patch = panel[3:13,6:-6]+normal[3:13,6:-6]*.0028
            dress.sheet('Flight badge','Uniform',patch)
            dress.cord('Flight badge','Welt',patch[:,6],.0023,False)
        for i in (5,10):
            x = slice(7,-7) if flight else slice(2,-2)
            stripe = panel[i,x]+normal[i,x]*.0048
            dress.cord('Flight badge','Steel' if flight else 'Webbing',stripe,.0018,False)


def cuffs(dress,coat):
    for ring in cloth.loops(coat.f):
        origin = coat.v[ring].mean(0)
        if abs(origin[0])<.195:
            continue
        sign = 'l' if origin[0]>0 else 'r'
        rolled = dress.key=='mara'
        arm = ['upperarm_','lowerarm_'] if rolled else ['lowerarm_','hand_']
        start,end = [dress.body.at(j+sign) for j in arm]
        travel = unit(end-start)
        if rolled and origin[2]<dress.body.at('spine_01')[2]:
            continue
        path = cloth.even_curve(coat.v[ring],.004,True,1.75)
        offset = path-path.mean(0)
        normal = unit(offset-(offset@travel)[:,None]*travel)
        if rolled:
            profile = [(0.,0.),(-.003,.003),(.0,.009),(.009,.013),(.024,.008),(.034,.012),(.046,.007),(.049,.001)]
        else:
            profile = [(0.,.001),(.003,.004),(.025,.004),(.032,.002)]
        grid = np.stack([path-u*travel+n*normal for u,n in profile],axis=1)
        # Start the outward shell under the original cuff. Compute its winding
        # on the axial sleeve section, away from the inside of the turned hem.
        cross = np.cross(np.gradient(path,axis=0),-travel)
        reverse = np.median((cross*normal).sum(1))<0.
        dress.sheet('Sleeve cuff','Uniform',grid,True,reverse)
        binding = 'Brass' if dress.key=='captain' else 'Stitch'
        dress.cord('Cuff edge',binding,grid[:,2]+normal*.0002,.00128,True)
        if dress.key=='captain':
            dress.cord('Cuff edge','Brass',grid[:,2]-.007*travel,.00115,True)

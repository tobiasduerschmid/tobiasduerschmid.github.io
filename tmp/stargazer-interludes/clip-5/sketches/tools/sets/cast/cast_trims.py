"""Seam lines, shoulder straps, uniform braid, clasps and rolled sleeves."""
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from cut_pose import cloth
from cast_sewing import unit,stagger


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


def gather(dress,coat,origin,axis):
    """Ease a rolled upper sleeve onto the biceps. Its lining stays in shade."""
    near = dress.skin-origin
    v = near@axis
    radial = near-v[:,None]*axis
    section = radial[(np.abs(v)<.016)&(np.linalg.norm(radial,axis=1)<.067)]
    center = np.median(section,axis=0)
    p = coat.v-origin
    along = p@axis
    transverse = p-along[:,None]*axis
    width = np.linalg.norm(transverse,axis=1)
    cond = np.clip((along+.109)/.107,0.,1.)*np.clip((.127-width)/.049,0.,1.)
    cond *= np.clip((.079-along)/.039,0.,1.)
    strength = cond*cond*(3.-2.*cond)
    coat.v += strength[:,None]*(.92*center-.236*transverse)
    coat.n = cloth.normals(coat.v,coat.f)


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
        if rolled:
            gather(dress,coat,origin,travel)
        path = cloth.even_curve(coat.v[ring],.004,True,1.75)
        offset = path-path.mean(0)
        normal = unit(offset-(offset@travel)[:,None]*travel)
        if rolled:
            profile = [(0.,0.),(-.003,.002),(.0,.006),(.009,.008),(.021,.005),(.031,.009),(.04,.006),(.049,.001)]
        else:
            profile = [(0.,.001),(.003,.004),(.025,.004),(.032,.002)]
        grid = np.stack([path-u*travel+n*normal for u,n in profile],axis=1)
        # Start the outward shell under the original cuff. Compute its winding
        # on the axial sleeve section, away from the inside of the turned hem.
        cross = np.cross(np.gradient(path,axis=0),-travel)
        reverse = np.median((cross*normal).sum(1))<0.
        dress.sheet('Sleeve cuff','Uniform',grid,True,reverse)
        if rolled:
            inner = [(0.,.001),(-.002,-.002),(-.001,-.007),(.003,-.011),(.021,-.011)]
            lining = np.stack([path-u*travel+n*normal for u,n in inner],axis=1)
            dress.sheet('Cuff lining','Canvas tape',lining,True,not reverse)
            stagger(dress,'Cuff edge','Canvas tape',grid[:,3]+normal*.00032,.00042,.0035,closed=True)
            dress.cord('Cuff edge','Fire seams',grid[:,4],.00115,True)
        binding = 'Brass' if dress.key=='captain' else 'Stitch'
        dress.cord('Cuff edge',binding,grid[:,2]+normal*.0002,.00128,True)
        if dress.key=='captain':
            dress.cord('Cuff edge','Brass',grid[:,2]-.007*travel,.00115,True)

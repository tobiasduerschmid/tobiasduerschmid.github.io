"""Collars cut against each person's own neck and the upper edge of their coat."""
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
from cut_pose import cloth

# Opening angle, rise at the back, drop at the throat, lining clearance, welt thickness.
PROFILE = {'sophia':(.84,.041,.066,.011,.0022),
           'captain':(.119,.063,.059,.009,.004),
           'mara':(.155,.048,.044,.022,.0054),
           'malik':(.249,.062,.059,.012,.0044)}


def round_neck(key,jacket,body,head,inner=False):
    """Two loops, one on the jacket opening, the other just clear of the skin."""
    centre = body.at('neck_01').copy()
    centre[1] -= .012
    edge = next(ids for ids in cloth.loops(jacket.f) if jacket.v[ids,2].mean()>centre[2]-.074
                and np.abs(jacket.v[ids,0]).max()<.145)
    p = jacket.v[edge]-centre
    gap,high,drop,clear,gauge = PROFILE[key]
    if inner:
        gap,high,drop,clear,gauge = .02,high+.012,drop,.009,.003
    angle = np.linspace(-np.pi+gap,np.pi-gap,138)
    out = np.column_stack((np.sin(angle),np.cos(angle),np.zeros(len(angle))))
    ph = np.arctan2(p[:,0],p[:,1])
    bottom = centre+np.column_stack([np.interp(angle,ph,axis,period=2*np.pi) for axis in p.T])
    bottom = gaussian_filter1d(bottom,.95,axis=0,mode='nearest')
    # The front falls away from the chin. The radius follows the true horizontal sections.
    z = centre[2]+high-drop*(.5-.5*np.cos(angle))**3
    z = np.maximum(z,bottom[:,2]+.016)
    skin = head-centre
    radial = np.linalg.norm(skin[:,:2],axis=1)
    valid = (np.abs(skin[:,2])<.084)&(radial>.027)&(radial<.139)
    body_pos = skin[valid,:2]/radial[valid,None]*.068
    tree = cKDTree(np.column_stack([body_pos,skin[valid,2]]))
    samples = np.column_stack([out[:,:2]*.068,z-centre[2]])
    dist,near = tree.query(samples,k=7)
    weights = 1./(dist+.002)**2
    width = (radial[valid][near]*weights).sum(1)/weights.sum(1)
    width = gaussian_filter1d(width,2.4,mode='nearest')+clear
    top = centre+out*width[:,None]
    top[:,2] = z
    return bottom,top,out,gauge


def tab(dress,side,base,top,normal,offset,material,label):
    """Layered fabric tag, with four turned-down edges."""
    rows = [base+(top-base)*t+normal*(offset+rise)
            for t,rise in ((.11,0.),(.13,.0027),(.17,.0035),(.84,.0035),(.90,.0027),(.92,0.))]
    panel = np.stack(rows,axis=1)
    if side>0:
        panel = panel[::-1]
    dress.sheet(label,material,panel)
    seam = np.vstack([panel[:,1],panel[-1,2:-1],panel[::-1,-2],panel[0,-3:0:-1]])
    dress.cord(label,'Steel' if material=='Linen' else 'Oxide',seam,.00065,True)


def lining(dress,base,top):
    """Inner facing bridging the open collar below the throat."""
    rows = []
    height = .79 if dress.key=='mara' else .31
    for u in np.linspace(-.14,height,11):
        r = base+(top-base)*u
        patch = np.linspace(r[0],r[-1],19)
        patch[:,0] *= 1.47
        patch[:,1] += .0012+.004*np.linspace(-1,1,19)**2
        rows.append(patch)
    dress.sheet('Under collar','Night',np.stack(rows))
    dress.cord('Under collar','Harness',rows[-1],.00174,False)


def collar(dress,jacket):
    key = dress.key
    base,top,out,thick = round_neck(key,jacket,dress.body,dress.head)
    # The folded edge has cloth on both sides, so it holds a silhouette at a raking angle.
    section = [(-.07,-.001),(.0,.003),(.23,.0025),(.74,.002),(.96,.0017),
               (1.,.0007),(1.01,-.00035),(.99,-thick),(.35,-thick),(.02,-thick),(-.07,-.001)]
    shape = np.stack([base+(top-base)*u+out*offset for u,offset in section],1)
    dress.sheet('Collar stand','Uniform',shape)
    for edge in [shape[0],shape[-1]]:
        dress.cord('Collar stand','Uniform',edge,.0018,False)
    lining(dress,base,top)
    if key=='captain':
        for h,radius in [(.97,.0025),(.06,.0013)]:
            dress.cord('Collar braid','Brass',base+(top-base)*h+out*.0024,radius,False)
        for i in (2,-3):
            seam = np.linspace(base[i],top[i],13)+out[i]*.003
            dress.cord('Collar braid','Brass',seam,.0022,False)
        return
    for h,radius in [(.96,.0019),(.065,.0015)]:
        dress.cord('Worn edge','Stitch',base+(top-base)*h+out*.0023,radius,False)
    for side in (-1,1):
        s = slice(3,15) if side<0 else slice(-15,-3)
        if key=='malik':
            tab(dress,side,base[s],top[s],out[s],.0029,'Linen','Collar band')
        s = slice(6,12) if side<0 else slice(-12,-6)
        p,q = base[s],top[s]
        tab(dress,side,p*.76+q*.24,p*.24+q*.76,out[s],
            .007 if key=='malik' else .0032,'Steel','Retainers')
    if key=='mara':
        lo,hi,normal,gauge = round_neck(key,jacket,dress.body,dress.head,True)
        dress.sheet('Ribbed lining','Night',np.stack([lo,hi,hi-normal*gauge,lo-normal*gauge],1))
        for i in range(3):
            dress.cord('Gasket','Harness',hi+normal*.002-[0.,0.,.008*i],.005,True)

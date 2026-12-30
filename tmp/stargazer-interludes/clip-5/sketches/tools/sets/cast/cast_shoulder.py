"""Raised rank boards and padded, adjustable restraints over the original shoulder fit."""
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from cast_harness import Belt
from cast_sewing import ACROSS,FRONT,UP,unit,stagger,stud,plate


class Shoulder:
    """Use a radius around the clavicle to follow the jacket from the chest to the back."""
    def __init__(self,dress,coat,side):
        self.side = side
        self.z = dress.body.at('spine_04')[2]+.057
        p = coat.v[coat.v[:,0]*side>.045]
        angles = np.arctan2(p[:,1],p[:,2]-self.z)
        self.tree = cKDTree(np.column_stack((p[:,0]*side,.181*angles)))
        self.radius = np.hypot(p[:,1],p[:,2]-self.z)

    def drape(self,x,theta,depth=.0036,blur=1.4):
        x,theta = np.broadcast_arrays(x,theta)
        _,index = self.tree.query(np.stack((x,.181*theta),-1),k=9)
        radius = gaussian_filter(self.radius[index].max(-1),blur)
        radial = np.stack([0.*x,np.sin(theta),np.cos(theta)],axis=-1)
        xyz = np.stack([x*self.side,0.*x,self.z+0.*x],axis=-1)+(radius+depth)[...,None]*radial
        normal = unit(np.cross(np.gradient(xyz,axis=1),np.gradient(xyz,axis=0)))*self.side
        return xyz,normal


def pad(dress,side):
    """Close the cloth over the trapezius before seating the edge of the rank board."""
    neck = dress.body.at('neck_01')[2]
    x,y = np.meshgrid(np.linspace(.071,.133,20),np.linspace(-.048,.117,37))
    z = neck+.039-.438*(x-.088)-5.9*(y-.037)**2
    # The pad returns under the jacket on three sides. Its inner edge lives
    # inside the collar stand and its front edge under the mounting board.
    z -= .014*np.clip((x-.111)/.021,0.,1.)**1.65
    z -= .013*np.clip((abs(y-.034)-.052)/.029,0.,1.)**1.4
    z -= .015*np.clip((.087-x)/.016,0.,1.)**1.65
    drape = np.stack([x*side,y,z],-1)
    dress.sheet('Shoulder pad','Uniform',drape,reverse=side>0)


def rank(dress,shoulder):
    """Six curved brass plates on a softly padded, edge-stitched navy board."""
    pad(dress,shoulder.side)
    x = np.linspace(.103,.205,73)
    t = np.linspace(-.231,-.058,23)[:,None]
    p,n = shoulder.drape(x,t,.0023,2.86)
    # Cut the board down over the slope at the outer tip and roll the edges.
    border = np.minimum(np.minimum(np.arange(23),np.arange(22,-1,-1))[:,None],
                        np.minimum(np.arange(73),np.arange(72,-1,-1)))
    p += n*np.interp(border,[0,1,2,4],[-.0029,-.0006,.0004,.0012])[:,:,None]
    dress.sheet('Shoulder board','Night',p)
    def perimeter(grid):
        return np.vstack((grid[0],grid[1:-1,-1],grid[-1,::-1],grid[-2:0:-1,0]))
    edge = perimeter(p)
    loops = np.stack([edge,edge-UP*.005,edge-UP*.009],1)
    dress.sheet('Shoulder board','Night',loops,True)
    dress.cord('Shoulder board','Night',edge,.0022,True)
    stagger(dress,'Shoulder board','Twill braid',perimeter(p[1:-1,2:-2]),.00044,.0034,closed=True)
    for j in range(6):
        a = 4+j*11
        mask = np.s_[2:-2,a:a+11]
        rim = np.minimum(np.minimum(np.arange(19),np.arange(18,-1,-1))[:,None],
                         np.minimum(np.arange(11),np.arange(10,-1,-1)))
        shape = np.interp(rim,[0,1,2,3],[.00022,.0021,.0026,.00285])
        across = np.linspace(0.,np.pi,11)
        along = np.linspace(0.,np.pi,19)[:,None]
        shape += .00051*np.sin(along)+.00062*np.sin(across)
        shape += .00016*np.sin(across*4.3+along*.54+j*1.63)
        embossed = p[mask]+n[mask]*shape[...,None]
        dress.sheet('Bars of rank','Gilt edging',embossed)
        inset = embossed[2:-2,2:-2]+n[mask][2:-2,2:-2]*.00012
        dress.sheet('Brushed rank faces','Gold braid',inset)
        dress.cord('Rank bevel','Gilt edging',perimeter(embossed[1:-1,1:-1]),.00074,True)


def bridge(dress,p,n,side):
    """Reinforced leather between the rear strap and the small shoulder pack."""
    center = p+n*.006
    across = ACROSS
    front = unit(FRONT+.24*UP)
    up = unit(np.cross(front,across))
    label = 'Harness bridge'
    plate(dress,label,'Harness',center,across,front,.066,.057,.014,.008)
    plate(dress,label,'Blackened steel',center+.013*front,across,front,.063,.042,.006,.005)
    plate(dress,label,'Welt',center+.019*front,across,front,.042,.023,.005,.004)
    path = []
    for dx,dz in [(-.021,.011),(-.021,.021),(-.017,.031),(-.010,.035),
                  (.010,.035),(.017,.031),(.021,.021),(.021,.011)]:
        path.append(center+across*dx+up*dz+.006*front)
    dress.cord(label,'Blackened steel',np.array(path),.0051,False)
    dress.cord(label,'Steel',np.array(path[2:-2]),.0054,False)
    for s in (-1,1):
        stud(dress,label,'Steel',center+side*s*.026*across+front*.019,front,.0023)


def pin(dress,centre,across,up,normal):
    """Turned clamping roller and fine knurling, with a metal end at either side."""
    radius = .0081
    start = centre+normal*.002
    ring = np.arange(20)*np.pi/10.
    unit_ring = up*np.cos(ring[:,None])+normal*np.sin(ring[:,None])
    profile = [(-.023,.0036),(-.021,.0036),(-.020,.0073),(-.019,.0081),
               (.019,.0081),(.020,.0073),(.021,.0036),(.023,.0036)]
    shell = np.stack([start+a*across+r*unit_ring for a,r in profile],1)
    dress.sheet('Clamping rollers','Steel',shell,True)
    for x in np.linspace(-.018,.018,22):
        circle = start+x*across+radius*unit_ring
        dress.cord('Clamping rollers','Steel',circle,.00024,True)


def clasp(dress,xyz,n,row):
    """A buckle lies flush on the local tangent, with its bar raised above the webbing."""
    pilot = dress.key=='malik'
    m = xyz.shape[1]//2
    outward = unit(n[row,3:-3].mean(0))
    across = unit(xyz[row,-3]-xyz[row,2])
    across *= np.sign(across[0])
    up = unit(np.cross(outward,across))
    across = unit(np.cross(up,outward))
    center = xyz[row,m]+outward*.0116
    label = 'Latch frame'
    for side in (-1,1):
        p = center+side*across*.023
        plate(dress,label,'Blackened steel',p-outward*.0048,across,outward,.0099,.041,.0068,.0024)
        plate(dress,label,'Steel',p+outward*.0015,across,outward,.0066,.039,.0045)
        for h in (-.013,.013):
            stud(dress,label,'Steel',p+up*h+outward*.006,outward,.0012)
    for h in (-.0139,.0139):
        p = center+up*h-.003*outward
        plate(dress,label,'Steel',p,across,outward,.043,.0051,.0071,.0015)
        # A turned webbing loop bears on the top and bottom pins. The
        # small polished rim remains visible between cloth and latch.
        covering = 'Flight webbing' if pilot else 'Webbing'
        angle = np.linspace(-1.29,1.29,13)
        loop = up*np.sin(angle[:,None])+outward*np.cos(angle[:,None])
        cross = np.linspace(-.019,.019,9)
        ribbon = center+up*h+cross[None,:,None]*across+.0041*loop[:,None]
        ribbon += (.0035+.00045*np.cos(cross*231.))[:,None]*outward
        dress.sheet('Clasp webbing',covering,ribbon)
        plate(dress,label,'Steel',p+outward*.0063,across,outward,.041,.0056,.0016)
    if pilot:
        plate(dress,'Pilot quick release','Blackened steel',center-.004*outward,across,outward,.041,.023,.007,.002)
        plate(dress,'Pilot quick release','Skid plate',center+.002*outward,across,outward,.040,.014,.0031)
        slot = center+.0051*outward-up*.002
        plate(dress,'Pilot quick release','Blackened steel',slot,across,outward,.033,.0021,.00091)
        for offset in (-.98,.98):
            axis = center+up*(offset*.0085)+outward*.0039
            dress.cord('Pilot quick release','Steel',np.stack([axis-.020*across,axis+.020*across]),.00123,False)
    else:
        pin(dress,center,across,up,outward)


def shoulder_edge(dress,shoulder):
    """The shoulder reinforcement wraps over the sleeve head and under the main strap."""
    pilot = dress.key=='malik'
    a = np.linspace(0.,1.,26)[:,None]
    b = np.linspace(0.,1.,29)
    x = .129+.083*b+.007*a
    theta = -.242+.53*a-.063*b
    panel,n = shoulder.drape(x,theta,.0042)
    inset = 19 if pilot else 15
    main = 'Uniform' if pilot else 'Harness'
    # Creasing turns across the shoulder as the material passes under
    # the strap. The outer ivory or rust patch rides above this strip.
    tension = .0018*np.sin(16.*b-4.2*a)+.0014*np.cos(9.*b+9.*a)
    panel += n*(tension*np.sin(a*np.pi))[...,None]
    dress.sheet('Reinforced shoulders',main,panel)
    border = panel[:,inset:]+n[:,inset:]*.00165
    facing = 'Linen' if pilot else 'Uniform'
    dress.sheet('Flight shoulders',facing,border)
    # The turned hem returns onto the sleeve under the raised shoulder
    # panel. Its underside is visible in profile and in the lamp carry.
    outside = border[:,-1]
    welt = np.stack([outside,outside-n[:,-1]*.0038,
                     outside-n[:,-1]*.0082-ACROSS*shoulder.side*.0057],1)
    dress.sheet('Flight shoulders',facing,welt)
    trim = 'Flight piping' if pilot else 'Welt'
    for line in (panel[0],panel[-1],border[:,0],border[:,-1]):
        dress.cord('Shoulder welts',trim,line,.00131,False)
    thread = 'Bone thread' if pilot else 'Fire seams'
    for i in (2,-3):
        stagger(dress,'Shoulder welts',thread,border[:,i]+n[:,inset:][:,i]*.00041,.00037,.0033)
    if pilot:
        # The charcoal inset climbs towards the armpit under the teal yoke.
        x = .113+.072*b-.011*a
        theta = -.71+.209*a+.133*b+.069*np.sin(np.pi*b)*a
        cloth,up = shoulder.drape(x,theta,.0027)
        dress.sheet('Flight underarm','Harness',cloth)
        dress.cord('Flight underarm','Welt',cloth[-1],.00182,False)
        stagger(dress,'Flight underarm','Flight piping',cloth[-3]+up[-3]*.00051,.0004,.00333)


def harness(dress,shoulder,belt):
    pilot = dress.key=='malik'
    t = np.linspace(-2.43,2.43,151)[:,None]
    u = np.linspace(-1.,1.,19)
    centre = (.110 if pilot else .106)+.011*np.cos(t*1.26)
    x = centre+.0295*u
    vertices,normals = shoulder.drape(x,t)
    p,n = belt.extend(vertices,normals)
    n = unit(n)
    # The webbing rides on a broad dark pad. Separate its turned edges to
    # show the thickness in the profile of the far shoulder.
    pad = p+n*(.0017*(1.-u**4))[:,None]
    dress.sheet('Shoulder webbing','Harness',pad)
    backing = np.concatenate((pad[:,-1:],pad[:,::-2]-n[:,::-2]*.004,pad[:,:1]),axis=1)
    dress.sheet('Harness lining','Harness',backing)
    for i in (1,-2):
        dress.cord('Shoulder welt','Welt',pad[:,i]+n[:,i]*.0013,.00197,False)
    strip = p[:,3:-3]+n[:,3:-3]*.0059
    mat = 'Flight webbing' if pilot else 'Webbing'
    thread = 'Welt' if pilot else 'Bone thread'
    dress.sheet('Harness tape',mat,strip)
    for i in (0,-1):
        dress.cord('Harness tape',thread,strip[:,i],.00146,False)
    for i in (1,-2):
        stagger(dress,'Harness stitches',thread,strip[:,i]+.00053*n[:,3:-3][:,i],.00053,.0036)
    center = p[:,9]
    neck = dress.body.at('neck_01')[2]
    match = np.array([shoulder.side*.117,-.073,neck-.034])
    row = np.argmin(np.linalg.norm(center-match,axis=1))
    clasp(dress,p,n,row)
    clasp(dress,p,n,7)
    # A narrow keeper bridges the top of the strap without repeating the large clasp.
    stop = np.argmin(np.linalg.norm(center-[shoulder.side*.118,-.023,neck-.004],axis=1))
    # The straps turn under a coloured keeper before they reach the back.
    start = max(row+5,stop-2)
    span = slice(start,start+9)
    shoulder_loop = p[span,2:-2]+n[span,2:-2]*.0102
    shoulder_loop += n[span,2:-2]*np.sin(np.linspace(.0,np.pi,9))[:,None,None]*.0013
    label = 'Uniform' if pilot else 'Webbing'
    dress.sheet('Fold over strap',label,shoulder_loop)
    for j in (0,-1):
        dress.cord('Fold over strap',label,shoulder_loop[j],.00235,False)
        stagger(dress,'Fold over strap',thread,shoulder_loop[j]+.00246*n[span,2:-2][j],.00042,.0031)
    for j in (start+7,len(center)-11):
        normal = unit(n[j,9])
        across = unit(p[j,-1]-p[j,0])
        seat = center[j]+normal*.008
        plate(dress,'Strap guides','Oxide',seat,across,normal,.049,.010,.0042)
        plate(dress,'Strap guides','Steel',seat+normal*.003,across,normal,.045,.006,.0021)
    if not pilot:
        bridge(dress,np.array([.120*shoulder.side,.087,neck-.013]),UP,shoulder.side)


def shoulders(dress,coat):
    belt = None if dress.key=='captain' else Belt(dress,coat)
    for side in (-1,1):
        shoulder = Shoulder(dress,coat,side)
        if belt is None:
            rank(dress,shoulder)
        else:
            shoulder_edge(dress,shoulder)
            harness(dress,shoulder,belt)

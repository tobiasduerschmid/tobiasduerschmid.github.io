"""Surface continuity around the paired lip rolls, cheeks and nasal sill.

Adjustments are defined once in head space in mm. Opposed margins share
a smooth three-dimensional displacement along the full arc of contact.
"""
import numpy as np
from portrait_uv import smooth
from facial_planes import gaussian as bell


def lips(p, amount):
    x,d,h=((p-p[2883])*[1.,-1.,1.]).T.copy()
    w=(p[3111,0]-p[40,0])*.5
    a=abs(x)*(21.5/w)
    front=smooth(-9.,-1.8,d+.013*x*x)
    span=smooth(26.,10.5,a)
    # The seam in profile should sit inside the two rolls by about a
    # millimetre. Keep the teeth and the mucosal side of the rim fixed.
    centre=bell(a,13.4)*front*amount
    roll=2.71*bell(h-.26,2.24)+1.69*bell(h+5.15,2.73)
    roll-=.49*bell(h-7.13,1.85)+1.55*bell(h+11.89,3.64)
    roll+=.72*bell(h+19.5,3.91)
    slope=-.85*bell(h-10.3,4.37)+.57*bell(h+8.3,4.33)
    p[:,1]-=(roll+.39*slope)*centre
    height=-.266*bell(a,2.94)+.39*bell(a-6.24,2.91)
    height+=.29*bell(a-20.36,4.2)-.215*bell(a,18.)
    p[:,2]+=amount*front*bell(h,5.13)*height
    # Preserve a fuller centre on the lower lip, taper at each commissure.
    p[:,0]-=amount*front*.73*np.tanh(x*.12)*bell(a-18.7,6.8)*bell(h,6.2)


def nasal_cartilage(p,amount,mesh):
    # The two projections do not constrain the back of the nostril. Use
    # the continuous interior and anterior roll of the original 3D sculpt,
    # aligning the tip, both wings and the root to the fitted face.
    ref=mesh['head_v'][:24049].astype(float)*1000.
    nose=ref[17088]
    x,d,h=((ref-nose)*[1.,-1.,1.]).T
    width=.5*(x[11424]-x[17468])
    r=14.1/width
    a=abs(x)*r
    lateral=.5*(p[11424,0]-p[17468,0])
    radial=smooth(27.,16.,a)*smooth(-37.,-18.,d)
    margin=smooth(-17.,-8.9,h)*smooth(28.,11.,h)
    blend=amount*radial*margin
    # Scaled in the actor's own coordinate frame, then tied to the
    # fitted alar span. The septum retains its curve in both profiles.
    span=(lateral+.91*amount)/width
    target=p[17088]+[0.,1.68,.21]
    offset=ref-nose
    offset[:,0]*=span
    offset[:,1]*=.864
    offset[:,2]*=1.052
    # End the highlight round the lateral edge of the tip, with a soft
    # rounded transition into the cheek, not a razor edge at the alar base.
    wing=bell(a-11.72,3.13)*bell(h+3.3,4.67)
    side=bell(a-8.64,5.58)*bell(h-8.46,9.32)
    floor=bell(a-7.52,3.87)*bell(h+8.7,2.8)*smooth(-5.,-13.,d)
    offset[:,1]-=1.56*wing+.47*side-.55*bell(x,5.1)*bell(h-13.,6.77)
    offset[:,2]+=.19*floor-.54*wing-.39*bell(a-4.,3.9)*bell(h+4.6,3.22)
    offset[:,0]+=.52*np.tanh(x*.28)*wing
    p+=(target+offset-p)*blend[:,None]


def nose_proportions(p,amount):
    x,d,h=((p-p[17088])*[1.,-1.,1.]).T.copy()
    a=abs(x)*(14.34/abs(x[11424]))
    reach=smooth(-30.,-17.,d)*smooth(-16.,-10.,h)*smooth(31.,16.,h)
    strength=reach*amount
    # Avoid a second crease where the alar cartilage meets the lower
    # sidewall. Round out the wing where it flows into the nostril rim.
    wing=bell(a-10.2,3.92)*bell(h+2.16,3.81)
    bridge=bell(a,5.14)*bell(h-12.9,11.8)
    dome=bell(a,7.35)*bell(h-1.98,4.76)
    sill=bell(a-7.92,4.34)*bell(h+8.42,2.96)*smooth(-6.,-14.,d)
    slope=bell(a-7.24,4.6)*bell(h-5.1,7.39)
    p[:,1]-=strength*(1.46*wing+1.32*slope-2.16*bridge-.788*dome+.228*sill)
    p[:,2]+=strength*(.52*dome+.297*bridge-.12*wing+.88*sill)
    p[:,0]+=strength*np.tanh(x*.24)*(.407*bell(a-7.4,4.6)*bell(h+5.9,4.85)
                                   +.628*slope+.17*wing)


def cheek(p,amount):
    x,d,h=((p-p[16958])*[1.,-1.,1.]).T.copy()
    a=abs(x)
    inside=smooth(-66.,-13.,d)
    away=smooth(-24.,-9.,h)*smooth(25.,7.,h)
    # Blend the mandibular edge in front of the throat, never at the
    # clothing or ear seam. Break the flat shelf below the chin pad.
    crest=bell(a-26.6,11.6)*bell(h-1.83,9.14)*bell(d+18.,17.0)
    centre=bell(a,11.62)*bell(h+4.03,6.91)*bell(d+10.,13.9)
    p[:,2]+=amount*(2.62*crest-1.29*centre)*away
    p[:,0]-=amount*.72*crest*away*np.tanh(x*.18)
    # Soft rising contour of the malar fat pad. Leave the eye seam alone.
    lift=bell(a-32.4,12.9)*bell(h-63.,9.81)*inside*smooth(82.,70.,h)*smooth(8.,21.,a)
    p[:,1]-=amount*1.13*lift
    p[:,2]+=amount*.87*lift


def rolls(key,points,mesh):
    from pretarsal import malar_band
    scale={'sophia':(1.,1.,.932),'mara':(.78,.691,.29),'malik':(.684,.535,.21),'captain':(.57,.552,.1)}[key]
    p=points[:24049]*1000.
    lips(p,scale[0])
    design=p.copy()
    nose_proportions(design,scale[1])
    nasal_cartilage(p,scale[1],mesh)
    blend={'sophia':.294,'mara':.429,'malik':.469,'captain':.348}[key]
    p+=(design-p)*blend
    x,d,h=((p-p[17088])*[1.,-1.,1.]).T.copy()
    a=abs(x)
    r=scale[1]*smooth(-24.,-14.,d)*smooth(-18.,-8.,h)*smooth(21.,8.,h)
    body=bell(a-8.5,7.64)*bell(h+4.7,6.63)
    rim=bell(a-9.8,3.38)*bell(h+7.2,3.47)
    sill=bell(a-8.7,3.76)*bell(h+8.6,3.42)*smooth(-6.,-13.6,d)
    bridge=bell(a-6.27,4.64)*bell(h-10.4,6.26)
    p[:,0]+=r*(.581*body+.281*rim)*np.tanh(x*.19)
    p[:,2]+=r*(.644*body+.75*sill-.389*rim)
    p[:,1]-=r*(.69*rim+.387*sill-.593*bridge)
    if key=='sophia':
        p[:,2]-=.44*bell(h+23.,5.4)*bell(x,18.)*smooth(-22.,-7.,d)
    if key=='sophia':
        # Narrow the septum toward the sill, then let each alar cushion
        # wrap the opening laterally. Preserve the upper bridge.
        cushion=bell(a-9.31,3.76)*bell(h+5.,3.9)*smooth(-17.,-12.,d)
        rim=bell(a-6.08,2.61)*bell(h+5.13,3.04)*smooth(-9.,-5.,d)
        shaft=bell(a-6.4,3.4)*bell(h+6.61,3.96)*smooth(-15.,-10.,d)
        base=bell(a-8.67,3.72)*bell(h+9.02,3.29)*smooth(-5.39,-12.3,d)
        p[:,0]-=np.tanh(x*.46)*(.71*cushion+.55*shaft)
        p[:,1]-=.36*cushion+.86*base+.21*rim
        p[:,2]+=.739*rim+.669*base-.061*cushion
        # Preserve one point of softness under the lip as the smile releases.
        x,d,h=((p-p[2883])*[1.,-1.,1.]).T.copy()
        a=abs(x)
        border=bell(a-18.,6.8)*bell(h,6.72)*smooth(-15.,-5.,d)
        p[:,2]+=(.51+.093*np.tanh(-x*.11))*border
        p[:,1]-=.35*border
    cheek(p,scale[2])
    points[:len(p)]=p*.001
    malar_band(key,points,mesh)
    from curved_border import refine
    refine(key,points,mesh)
    if key=='sophia':
        adjust(points,mesh)
    support_tissue(key,points)
    from jaw_support import refine as refine_mandible
    refine_mandible(key,points,mesh)


def adjust(points,mesh):
    from portrait_uv import frame_axes
    from pretarsal import pad_profile
    centres=frame_axes({'head_v':points,'head_mat':mesh['head_mat'],'head_tri':mesh['head_tri']})
    p=points[:24049]*1000.
    # A continuous, rounded line below the lids. Ease into the cheek
    # beyond the outer canthus and avoid pulling the free edge forward.
    ridge,crease,trough=pad_profile(p,centres).T
    p[:,1]-=.386*ridge-.139*crease+.065*trough
    p[:,2]-=.172*ridge+.024*trough
    x,z,y=((p-p[16958])*[1.,-1.,1.]).T.copy()
    a=abs(x)
    # Lift the rear edge but let the front of the chin turn under.
    outer=smooth(26.,4.,a)
    far=bell(a-21.7,12.4)*bell(y+6.,11.8)*bell(z+24.8,18.4)
    angle=bell(y+9.7,8.61)*bell(z+26.5,18.)
    point=bell(y+4.,6.03)*bell(z+2.7,9.54)
    p[:,1]-=(2.53*point+1.24*angle)*outer
    p[:,2]+=1.76*angle*outer-.982*point*outer+.554*far
    p[:,0]-=.91*np.tanh(x*.11)*far
    # The muscle floor supports both lips. Do not change tooth contact.
    x,z,y=((p-p[2883])*[1.,-1.,1.]).T.copy()
    a=abs(x)
    plane=smooth(-13.5,-5.4,z)*bell(y,6.14)
    p[:,2]+=(.17*bell(x,14.)-.42*bell(a-18.7,4.68))*plane
    lift=bell(y+10.55,3.99)*bell(x,13.7)*smooth(-7.,-2.2,z)
    p[:,2]+=1.16*lift
    p[:,1]-=.47*bell(y+4.69,2.84)*bell(a-7.,7.54)*smooth(.4,4.85,z)
    # Set the column a little lower between the openings. Preserve the
    # nasal bridge and rotate the two rims inwards at their lower edge.
    x,z,y=((p-p[17088])*[1.,-1.,1.]).T.copy()
    a=abs(x)
    plane=bell(y+5.09,4.1)*smooth(-16.1,-6.4,z)
    sill=bell(y+8.54,2.37)*bell(a-8.,4.2)*smooth(-19.,-11.,z)
    medial=bell(x,4.3)*plane
    p[:,2]-=.377*medial-.19*sill
    p[:,1]-=.44*medial+.127*sill
    p[:,0]-=np.tanh(x*.64)*plane*(.39*bell(a-8.18,4.69)+.15*bell(a-11.55,2.37))
    points[:24049]=p*.001

# Short-range support under the genial pad, alar rims and orbital floor.
# The horizontal span and depth are in local millimetres.
def support_tissue(key, points):
    p=points[:24049]*1000.
    x,d,h=((p-p[16958])*[1.,-1.,1.]).T.copy()
    a=abs(x)
    s=key=='sophia'
    # The submental surface turns upward towards the throat. The existing
    # skin weights, corner of the jaw and the entire neckline stay intact.
    chin,flank,roll,low={
        'sophia':(1.188,.741,.329,.682),
        'mara':(.725,.328,.31,-.74),
        'malik':(.716,.187,.392,-1.11),
        'captain':(.214,.316,.352,-.684)
    }[key]
    rear=bell(d+31.,13.43)*bell(h+9.,9.73)*bell(a,27.4)
    edge=bell(d+15.,11.32)*bell(h+4.62,8.21)
    point=bell(a,12.88)*bell(h+2.35,7.11)*bell(d+3.67,6.05)
    line=bell(a-20.83,10.38)*edge
    p[:,2]+=2.98*chin*rear+flank*line-low*point
    p[:,1]-=roll*edge*bell(a,16.81)
    p[:,0]-=.61*flank*np.tanh(x*.17)*line
    # Sidewall of the nose and rotation of the alar rim over its
    # opening. The cartilage rolls in rather than ending on a hard edge.
    x,d,h=((p-p[17088])*[1.,-1.,1.]).T.copy()
    nx=abs(x)/abs(x[11424])
    nz=-d/abs(d[11424])
    root=bell(h-11.4,9.75)*smooth(1.74,.6,nz)*bell(nx,.629)
    shoulder=bell(h-3.11,5.81)*bell(nx-.58,.293)*smooth(1.51,.57,nz)
    rim=bell(h+5.24,2.67)*bell(nx-.48,.258)*bell(nz-.562,.233)
    base=bell(h+9.53,2.64)*bell(nx-.485,.277)*bell(nz-.866,.344)
    wing=bell(h+4.54,4.28)*bell(nx-.67,.264)*bell(nz-.734,.362)
    strength={'sophia':.56,'mara':1.,'malik':1.28,'captain':1.34}[key]
    p[:,2]+=strength*(.801*rim-.501*base)
    p[:,1]+=(1.297 if s else .39)*root-(.523 if s else .241)*shoulder
    p[:,0]+=np.tanh(x*.421)*strength*(.128*wing-.829*base-.617*rim)
    alar=bell(nx-.752,.174)*bell(h+4.45,3.11)*bell(nz-.86,.21)
    bulb=bell(nx,.423)*bell(h+.62,5.32)*smooth(.612,.061,nz)
    lip=bell(nx-.402,.218)*bell(h+6.91,1.91)*bell(nz-.521,.243)
    p[:,1]-=(.286 if s else .571)*alar+(.312 if s else .196)*bulb
    p[:,2]+=(.295 if s else .133)*lip+.28*alar
    p[:,0]+=np.tanh(x*.57)*(.342*alar-.269*lip)
    # Ease pressure at the outer end of the smile and fill the end of
    # the lip cushion. Do not move the inner ridge against the teeth.
    x,d,h=((p-p[2883])*[1.,-1.,1.]).T.copy()
    span=.5*(x[3111]-x[40])
    a=abs(x)/span
    corner=bell(a-.883,.212)*bell(h-.14,5.78)*smooth(-18.,-9.,d)
    if s:
        p[:,2]-=.488*corner
        p[:,1]-=.23*corner
        p[:,0]-=.191*np.tanh(x*.381)*corner
        # The labial ridge carries a narrow highlight above the resting seam,
        # with the lower roll rounding in to meet it. Both roll away
        # medially before reaching the back of the lip.
        free=smooth(-2.95,.82,d)*bell(a,.63)
        belt=bell(h-2.5,1.99)+.877*bell(h+3.57,2.37)
        p[:,1]-=.868*belt*free
        p[:,2]+=.255*bell(h+5.8,3.7)*free
    if key=='mara':
        p[:,2]-=.372*corner
    if key=='malik':
        p[:,2]+=.366*bell(a,.65)*bell(h,8.15)*smooth(-7.44,.51,d)
    if key=='captain':
        p[:,0]-=.693*np.tanh(x*.381)*corner
    points[:24049]=p*.001

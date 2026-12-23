"""Heads and necks. Heads are sculpted 23.7 cm high in the frame of the head bone (right, up, ahead) and then brought to the size of each person.
Landmarks: crown .17, brow .068, eyes .0515, foot of the nose .0045, mouth -.0195, chin -.067; ears from the brow to the foot of the nose."""
from sdf import *
# sizes: his, hers
WHO=os.environ["WHO"]
F=1. if WHO=="woman" else 0.
mid=lambda a,b:a+(b-a)*F
SIZE=np.array((.987,.955,1.0) if F else (1.0,.975,1.0))
S0=float(SIZE.min())
# the neckline: higher behind; in the frame of the neck
RING=dict(r=mid(.0765,.0655),up=-.006,tilt=.026,ahead=-.006)


def flip(q):
    r=q.copy()
    r[:,0]=np.sqrt(r[:,0]**2+2.5e-5)-.002
    return r


seg=rod


def inhead(b,off):
    return local("head",at(b,*off)[None])[0]


def skull(p):
    q=flip(p)
    d=egg(p,(0,.088,-.013),(.0745,.082,.0945))
    return smin(d,egg(p,(0,.082,.045),(.0615,.066,.0515)),.03)


def face(p):
    q=flip(p)
    d=skull(p)
    d=smin(d,egg(q,(0,.03,.0495),(mid(.057,.0535),.066,.0455)),.03)
    d=smin(d,seg(q,(mid(.056,.0505),.022,.0),(mid(.0525,.0432),-.025,.012),mid(.014,.0118),mid(.0145,.0118)),.034)
    d=smin(d,seg(q,(mid(.0525,.0432),-.025,.012),(mid(.0185,.0115),-.0515,mid(.0735,.0715)),mid(.0145,.0122),mid(.0162,.0132)),.028)
    d=smin(d,egg(q,(mid(.036,.0335),.002,.048),(mid(.024,.0245),.036,.03)),.03)
    d=smin(d,egg(p,(0,-.0515,mid(.0795,.0775)),(mid(.0215,.0165),mid(.0165,.0145),mid(.0148,.013))),.014)
    d=smin(d,egg(p,(0,-.0185,.0738),(.0285,.0285,.022)),.02)
    d=smin(d,seg(q,(.03,.026,.0762),(.0555,.035,.036),.0125,.0118),.022)
    d=smin(d,seg(q,(.012,.068,.0885),(.041,.0662,.0735),mid(.0086,.0072),mid(.008,.0068)),.014)
    d=smax(d,-egg(q,(.0305,.0515,.1005),(.0172,.0108,.0145)),.012)
    d=smin(d,egg(q,(.0305,.0505,.0795),(.0137,.0096,.0095)),.004)
    d=smin(d,seg(p,(0,.06,.0905),(0,.0195,mid(.1125,.1105)),mid(.006,.005),mid(.0084,.0072)),.009)
    d=smin(d,egg(p,(0,.0148,mid(.1115,.1095)),(mid(.0092,.0078),.0085,.0085)),.005)
    d=smin(d,egg(q,(mid(.0098,.0082),.0105,.0995),(mid(.0074,.0061),.0064,.0095)),.006)
    d=smin(d,egg(q,(0,-.0146,.0953),(.0205,.0048,.0076)),.004)
    d=smin(d,egg(q,(0,-.0256,.0943),(.0178,.0058,.0077)),.004)
    return smax(d,-seg(q,(0,-.0198,.107),(.0215,-.0208,.0935),.002),.004)


def ear(p):
    q=flip(p)
    c=np.array((.0755,.0335,-.0125))
    u=q-c
    o=np.radians(23)
    a=np.radians(13)
    x=u[:,0]*np.cos(o)+u[:,2]*np.sin(o)
    z=-u[:,0]*np.sin(o)+u[:,2]*np.cos(o)
    y=u[:,1]*np.cos(a)-z*np.sin(a)
    z=u[:,1]*np.sin(a)+z*np.cos(a)
    w=np.stack([x,y,z],-1)
    d=egg(w,(.0015,.0015,0),(.0056,.031,.0178))
    rim=np.hypot((np.hypot((y-.0025)/.0288,z/.0163)-1)*.018,x-.0064)-.0032
    rim=np.where(y<-.017,np.maximum(rim,(-.017-y)),rim)
    d=smin(d,rim,.004)
    inner=np.hypot((np.hypot((y-.002)/.0205,(z+.0015)/.0098)-1)*.012,x-.0056)-.002
    d=smin(d,inner,.003)
    d=smax(d,-egg(w,(.0105,-.002,.0025),(.0068,.0125,.0078)),.004)
    d=smin(d,egg(w,(.002,-.0272,.0035),(.0043,.0078,.007)),.005)
    return smin(d,egg(w,(.003,-.003,.0135),(.0045,.007,.0045)),.004)


def neck(p):
    """In metres: from the head down to where the collar hides it."""
    q=flip(p)
    b1,b2=inhead("neck",(0,0,-.03))[1:]
    w=p*np.array([1.,1.,.97])
    d=rod(w,(0,.005,-.02),(0,b1-.03,b2-.012),mid(.056,.0465),mid(.0615,.0515))
    d=smin(d,seg(q,(mid(.049,.0445),.008,-.022),(.017,b1-.01,b2+mid(.05,.042)),mid(.0105,.0088),mid(.0122,.0102)),.022)
    d=smin(d,seg(q,(.018,.006,-.068),(mid(.028,.025),b1-.02,b2-mid(.05,.043)),mid(.0165,.0142),mid(.024,.0205)),.03)
    d=smin(d,seg(q,(mid(.042,.036),b1+.03,b2-.035),(mid(.125,.108),b1-.045,b2-.04),mid(.028,.024),mid(.034,.028)),.05)
    return d if F else smin(d,egg(p,(0,-.082,.012),(.009,.014,.009)),.02)


def skin(p):
    # over the neckline
    c=p/SIZE
    q=local("neck",worldof("head",p,p)[0])
    a=np.arctan2(q[:,0],q[:,2]-RING["ahead"])
    r=np.hypot(q[:,0]/1.02,q[:,2]-RING["ahead"])
    h=q[:,1]-RING["up"]+RING["tilt"]*np.cos(a)
    n=np.where(h<.045,smax(neck(p),np.maximum(-.012-h,np.where(h<.012,r-RING["r"]+.009,-.05)),.003),neck(p))
    return smin(smin(face(c)*S0,n,.016),ear(c)*S0,.0038)


from scipy.ndimage import gaussian_filter1d
_z=np.linspace(-.16,.14,301)


def edgeof(z,Z,Y,r):
    return np.interp(z,_z,gaussian_filter1d(np.interp(_z,Z,Y),r))


# where the hair ends, from the nape round the ear to the temple
HIS=lambda z:edgeof(z,[-.12,-.085,-.062,-.045,-.034,-.022,-.004,.006,.013,.022,.034,.05],[-.012,-.012,-.008,.004,.024,.05,.062,.05,.028,.034,.078,.098],2.5)
HERS=lambda z:edgeof(z,[-.12,-.08,-.056,-.038,-.022,-.004,.012,.026,.042,.06,.08,.1],[-.03,-.031,-.024,.006,.046,.066,.067,.072,.084,.099,.115,.128],5)


def hair_his(p):
    c=p/SIZE
    q=flip(c)
    d=smin(skull(c)*S0,neck(p),.03)
    y=HIS(q[:,2])
    thick=.0095*np.clip((q[:,1]-y+.004)/.034,0,1)**.6
    low=np.clip((q[:,1]-edge(c[:,2])+.002)/.012,0,1)
    d=d-thick*(1-.75*low*np.where((np.abs(c[:,0])<.034)&(c[:,2]<-.02)&(c[:,1]<edge(c[:,2])+.04),0,1))+.004*np.clip((q[:,2]-.03)/.03,0,1)
    d=np.where(q[:,1]<y-.002,np.maximum(d,y-q[:,1]),d)
    e=np.hypot((q[:,1]-.0325)/.035,(q[:,2]+.0105)/.0205)-1
    return np.maximum(d,np.where(q[:,0]>.04,-e*.018,-1))


BUN=np.array((-.013,.081,-.13))


def hair_hers(p):
    """Combed back smoothly and wound into a soft bun. At its edges it lies flat."""
    c=p/SIZE
    q=flip(c)
    d=smin(skull(c)*S0,neck(p),.03)
    y=HERS(q[:,2])
    u=np.clip((q[:,1]-y)/.075,0,1)
    d=d-(.0012+.0158*u**1.15)
    d=smax(d,(y-q[:,1])*.8,.003)
    e=np.hypot((q[:,1]-.0325)/.0365,(q[:,2]+.0105)/.0215)-1
    d=smax(d,np.where(q[:,0]>.04,-e*.02,-.05),.0035)
    # strands wind round the knot, each lying over the last; the last one closes it
    v=(c-BUN)/1.16
    b=None
    for a0,far,r,span,up in ((.5,.0262,.0208,1.7,-.003),(2.25,.0272,.0226,1.9,.0015),(4.1,.0258,.0216,1.8,-.0005),(5.4,.0105,.0205,1.6,-.0105)):
        pts=[np.array((np.cos(a0+span*(t-.5))*far*1.02,np.sin(a0+span*(t-.5))*far*1.1,up+.007*(t-.5))) for t in (0,.25,.5,.75,1)]
        for k in range(4):
            q_=rod(v,pts[k],pts[k+1],r*(.8,.95,1.02,1.)[k],r*(.95,1.02,1.,.8)[k])
            s_=q_ if k==0 else smin(s_,q_,.004)
        b=s_ if b is None else smin(b,s_,.0055)
    b=smin(b,egg(v,(0,0,-.008),(.02,.021,.019)),.006)*1.16
    tie=np.hypot(np.hypot(v[:,0],v[:,1])-.0235,v[:,2]-.031)*1.16-.0066
    return smin(smin(d,b,.007),tie,.006)


# lower edge of the cap
edge=lambda z:np.interp(z,[-.12,-.08,-.03,.04,.09,.12],[.045,.049,.061,.075,.088,.091])


def dome(p,g=0):
    return smin(egg(p,(0,.092,-.013),(.0855+g,.0925+g,.1065+g)),egg(p,(0,.095,.043),(.0715+g,.081+g,.0635+g)),.035)


def cap(p):
    c=p/SIZE
    y=edge(c[:,2])
    d=smax(dome(c),y-c[:,1],.003)
    d=smax(d,-dome(c,-.021),.003)
    a=np.hypot((c[:,1]-y-.002)/.037,c[:,0]/.031)-1
    d=np.where(c[:,2]<-.02,smax(d,-a*.03,.003),d)
    strap=np.maximum(np.maximum(smax(dome(c,-.0015),-dome(c,-.02),.002),np.abs(c[:,1]-y-.0085)-.0085),c[:,2]+.03)
    return smin(np.minimum(d,strap),egg(c,(0,.186,-.004),(.0065,.004,.0065)),.002)


def brim():
    nu,nv=28,12
    P=[]
    T=[]
    for side in (1,-1):
        o=len(P)
        for j in range(nv+1):
            for i in range(nu+1):
                a=(i/nu-.5)*np.pi*.94
                v=j/nv
                c=np.sin(a),np.cos(a)
                inner=np.array([.078*c[0],.03+.062*c[1]])
                outer=np.array([.077*np.sign(c[0])*abs(c[0])**.82,.05+.106*c[1]**.8])
                x,z=inner+(outer-inner)*v
                P.append((x,.0895-3.4*x*x-.16*max(0,z-.085)-.02*(1-c[1])*v+side*.0021*(1-v**8),z))
        for j in range(nv):
            for i in range(nu):
                k=o+j*(nu+1)+i
                q=[k,k+1,k+nu+2,k+nu+1]
                q=q if side<0 else q[::-1]
                T+=[q[:3],[q[0],q[2],q[3]]]
    P,T=np.array(P)*SIZE,np.array(T)
    fn=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]])
    N=np.zeros_like(P)
    [np.add.at(N,T[:,k],fn) for k in range(3)]
    N/=ln(N)[:,None]
    return (P,T[:,::-1],-N) if N[:len(N)//2,1].mean()<0 else (P,T,N)


PARTS=[("skin",skin,2,(-.17,-.2,-.17),(.17,.2,.135),mid(.0068,.0058)),("hair",hair_hers if F else hair_his,3,(-.105,-.07,-.2),(.105,.2,.11),mid(.0082,.0068))]+([] if F else [("cap",cap,4,(-.1,.03,-.135),(.1,.2,.125),.0074)])

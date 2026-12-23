"""Everything a person wears or is that is no simulated cloth, each in the frame of the bone that carries it: right, up, ahead."""
from head import *
B=list(REST)
st=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
lengthof=lambda a,b:float(ln(REST[a][0]-REST[b][0]))
UP,FORE=lengthof("upperR","foreR"),lengthof("foreR","handR")


def w(n,**k):
    W=np.zeros((n,len(B)))
    [W.__setitem__((slice(None),B.index(b)),v) for b,v in k.items()]
    return W


def fist(p):
    """His right hand round the bar. Wrist at 0, bar along x at (y -.034, z .082); x runs outwards."""
    d=box(p,(0,-.006,.047),(.0385,.0125,.036),.012)
    d=smin(d,egg(p,(-.022,-.016,.032),(.017,.016,.03)),.012)
    d=smin(d,egg(p,(.026,-.013,.034),(.013,.014,.032)),.012)
    for i,(x,l,r) in enumerate(((-.0285,1.0,.0092),(-.0095,1.06,.0095),(.0095,1.0,.009),(.0275,.84,.0079))):
        a=(x,.0055,.078-.004*(i==3))
        b=(x*.97,-.0085,.078+.031*l)
        c=(x*.95,-.0345,.082+.0285*l)
        e=(x*.92,-.0565,.082+.0065*l)
        f=smin(smin(rod(p,a,b,r+.0012,r),rod(p,b,c,r,r*.92),.003),rod(p,c,e,r*.93,r*.84),.003)
        f=np.minimum(f,ball(p,(x,.0055,.0775),r+.0028))
        d=smin(d,f,.0042)
    t=smin(rod(p,(-.026,-.012,.022),(-.046,-.027,.056),.0135,.0112),rod(p,(-.046,-.027,.056),(-.033,-.0525,.078),.0108,.0098),.004)
    t=smin(t,rod(p,(-.033,-.0525,.078),(-.012,-.058,.09),.0096,.0082),.004)
    d=smin(d,t,.008)
    for x in (-.02,-.004,.012):
        d=smin(d,rod(p,(x*.6,.0055,.022),(x*1.5,.0075,.068),.0022,.0025),.006)
    return smin(d,egg(p,(0,-.004,.0),(.0275,.0185,.03)),.016)


def bar(p):
    return np.maximum(np.hypot(p[:,1]+.034,p[:,2]-.082)-.0162,np.abs(p[:,0])-.058)


KN,JOINT=.0755,.036
THUMB=np.array((-.024,-.009,.02))


def openhand(p):
    """Her right hand, flat, back up, a little spread. Wrist at 0, knuckles at z .0755, thumb at -x."""
    # and the forearm behind it, flat towards the wrist
    d=box(p,(0,-.003,.042),(.0335,.0098,.037),.0098)
    q=p*np.array([.88,1.12,1.])
    d=smin(d,smin(rod(q,(0,-.0015,-.105),(0,-.0015,-.05),.0335,.0262),rod(q,(0,-.0015,-.05),(0,-.001,.002),.0262,.0212),.02),.016)
    d=smin(d,egg(p,(-.021,-.0095,.026),(.0145,.0128,.029)),.012)
    d=smin(d,egg(p,(.022,-.0075,.028),(.0115,.0115,.03)),.012)
    d=smin(d,egg(p,(0,-.001,.004),(.0245,.0142,.022)),.016)
    for x,l,a,r in ((-.0262,.0805,-.2,.0086),(-.0088,.0885,-.06,.0088),(.0085,.0825,.07,.0083),(.0245,.066,.23,.0074)):
        s,c=np.sin(a),np.cos(a)
        k=KN-.1*abs(x)-(.003 if x>.02 else 0)
        A=(x,.0005,k-.004)
        C=(x+s*l*.46,-.0005,k+c*l*.46)
        E=(x+s*l*.75,-.0032,k+c*l*.745)
        G=(x+s*l,-.0078,k+c*l*.975)
        f=smin(smin(rod(p,A,C,r*1.03,r*.93),rod(p,C,E,r*.94,r*.85),.002),rod(p,E,G,r*.85,r*.7),.002)
        d=smin(d,f,.0032)
        if x<.02:
            d=smin(d,rod(p,(x*.5,.0052,.02),(x*.97,.0072,k-.01),.0016,.002),.006)
    t=smin(rod(p,THUMB,THUMB+np.array((-.0235,-.003,.031)),.0122,.0097),rod(p,THUMB+np.array((-.0235,-.003,.031)),THUMB+np.array((-.0325,-.0035,.0585)),.0095,.0073),.003)
    return smin(d,t,.0085)


def bareforearm(p):
    d=rod(p*np.array([1,1,1.12]),(0,-FORE*.5,0),(0,-FORE+.012,0),mid(.034,.0315),mid(.0245,.0212))
    d=smin(d,egg(p,(.007,-FORE*.46,.004),(mid(.034,.031),.05,mid(.036,.033))),.03)
    d=smax(d,p[:,1]+mid(.092,.15),.004)
    return smin(d,egg(p,(0,-FORE+.008,0),(mid(.0285,.0238),.026,mid(.0195,.0166))),.02)


CUFFED=mid(.098,.176)


def swept(section,n,ends=None):
    """A band: `section(a)` gives its outline at the angle a as (points,3). `ends` leaves a gap between two angles and closes it."""
    A=np.linspace(0,2*np.pi,n,endpoint=False) if ends is None else np.linspace(ends[0],ends[1],n)
    P=np.stack([section(a) for a in A])
    m=P.shape[1]
    V=P.reshape(-1,3)
    T=[]
    for i in range(n if ends is None else n-1):
        for k in range(m):
            a,b,c,d=i*m+k,i*m+(k+1)%m,((i+1)%n)*m+(k+1)%m,((i+1)%n)*m+k
            T+=[(a,b,c),(a,c,d)]
    if ends is not None:
        for row,flip in ((0,1),(n-1,0)):
            for k in range(1,m-1):
                t=(row*m,row*m+k,row*m+k+1)
                T.append(t[::-1] if flip else t)
    T=np.array(T)
    fn=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]])
    N=np.zeros_like(V)
    [np.add.at(N,T[:,k],fn) for k in range(3)]
    N/=np.maximum(ln(N),1e-9)[:,None]
    c=V.mean(0)
    if (fn*(V[T].mean(1)-np.stack([np.interp(np.arange(len(T)),np.arange(len(T)),np.repeat(P.mean(1)[:,k],2*m)[:len(T)] if ends is None else np.r_[np.repeat(P.mean(1)[:-1,k],2*m),np.repeat(P.mean(1)[[0,-1],k],m-2)]) for k in range(3)],-1))).sum(-1).mean()<0:
        T=T[:,::-1]
        N=-N
    return V,T,N


def cuff_():
    """A sleeve folded over itself: thin above, thick where the fold ends towards the hand."""
    def section(a):
        w1=.0055*np.sin(a+.8)+.0028*np.sin(3*a)
        w2=.0013*np.sin(4*a+1)+.0009*np.sin(7*a)
        R=mid(.0525,.0405)+w2
        h=-CUFFED-w1
        q=np.array([(.0055,.024),(.0082,.02),(.0088,.008),(.0092,-.006),(.0112,-.016),(.0098,-.0225),(.0045,-.0245),(-.0022,-.021),(-.0036,-.006),(-.002,.014)])
        r=R+q[:,0]*1.05+mid(.03,.05)*(q[:,1]+.0)*.35
        return np.stack([r*np.sin(a),h+q[:,1],r*np.cos(a)/1.04],-1)
    return swept(section,34)


def footprint(x,z,grow=0):
    c=np.interp(z,[-.07,-.02,.05,.13,.2],[0,.0,.006,.0,-.012])
    w_=np.interp(z,[-.075,-.055,-.02,.04,.1,.14,.18,.2,.21],[.018,.032,.0345,.0345,.0455,.0475,.0385,.026,.01])
    d=np.abs(x-c)-w_
    e=np.hypot(x,np.minimum(z+.042,0))-.0345
    f=np.hypot((x+.008)/1.,np.maximum(z-.165,0)*1.0)-.0425
    return np.where(z<-.042,e,np.where(z>.165,f,d))-grow


def boot(p):
    y=p[:,1]+.095
    f=footprint(p[:,0],p[:,2])
    top=np.interp(p[:,2],[-.08,-.04,0,.03,.06,.1,.15,.19,.21],[.22,.22,.22,.145,.108,.08,.066,.053,.04])
    round_=np.clip((y-.028)/.05,0,1.6)**2*np.interp(p[:,2],[-.07,.02,.1,.2],[.004,.006,.013,.012])
    low=smax(smax(f+round_,y-top,.03),.012-y,.004)
    shaft=rod(p*np.array([1,1,.94]),(0,-.02,.0),(0,.27,-.0),mid(.0455,.047),mid(.0525,.0555))
    d=smin(low,shaft,.035)
    d=smin(d,egg(p,(0,-.03,-.034),(.036,.05,.036)),.02)
    d=smin(d,rod(p,(0,.005,.036),(-.002,-.032,.088),.03,.03),.03)
    d=smin(d,egg(p,(0,-.052,.15),(.041,.028,.05)),.012)
    return smax(d,p[:,1]-.205,.003)


def sole(p):
    y=p[:,1]+.095
    f=footprint(p[:,0],p[:,2],.0045)
    d=smax(smax(f,y-.024,.003),-y,.003)
    arch=np.hypot((p[:,2]-.012)/.03,y/.012)-1
    spring=.012*np.clip((p[:,2]-.13)/.07,0,1)**2
    d=smax(d,spring-y,.003)
    return smax(d,-arch*.012,.003)


def collar_():
    """A turned-down collar: it stands up from the neckline and falls back over it. Its points lie in front."""
    def section(t):
        a=t
        g=lambda c,w_:np.exp(-((np.abs((a+np.pi)%(2*np.pi)-np.pi)-c)/w_)**2)
        base=RING["up"]-RING["tilt"]*np.cos(a)
        k=RING["r"]
        low=-.006-.022*g(.42,.34)-.014*g(np.pi,1.1)
        wave=.0022*np.sin(a*3+.6)
        q=np.array([(-.004,-.002),(-.0045,.018),(-.0005,.0315),(.006,.0335),(.0125,.026),(.0185+wave,.012),(.0225+wave,low+.004),(.0215+wave,low),(.0185+wave,low+.001),(.0145,.012),(.007,.0245),(.0035,.018),(.004,-.002)])
        r=k+q[:,0]
        return np.stack([1.02*r*np.sin(a),base+q[:,1],RING["ahead"]+r*np.cos(a)],-1)
    return swept(section,44,(.15,2*np.pi-.15))


WAIST=mid(.02,.13)
ACROSS,DEEP=mid(.169,.1285),mid(.128,.0965)


def boxed(c,ax,h):
    """A small block: centre, three directions, half sizes, with bevelled look from its own normals."""
    P=np.array([c+sum(ax[k]*h[k]*g[k] for k in range(3)) for g in ((-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1))])
    T=np.array([(0,2,1),(0,3,2),(4,5,6),(4,6,7),(0,1,5),(0,5,4),(2,3,7),(2,7,6),(1,2,6),(1,6,5),(0,4,7),(0,7,3)])
    N=P-c
    return P,T,N/ln(N)[:,None]


def belt_():
    """Around the waist, with its loops, in the frame of the belly."""
    b=mid(.0175,.0195)
    def section(a):
        q=np.array([(.0045,b),(.0062,b-.004),(.0062,-b+.004),(.0045,-b),(-.004,-b),(-.004,b)])
        wave=.0009*np.sin(5*a)+.0007*np.sin(9*a+1)
        return np.stack([(ACROSS+q[:,0]+wave)*np.sin(a),WAIST+q[:,1]+.0012*np.sin(2*a+.5),(DEEP+q[:,0]+wave)*np.cos(a)-.004],-1)
    parts=[swept(section,52)]
    for a in ((.62,1.9,2.6,3.68,4.4,5.66) if not F else (.5,1.75,2.72,3.75,4.5,5.8)):
        c=np.array(((ACROSS+.0065)*np.sin(a),WAIST,(DEEP+.0065)*np.cos(a)-.004))
        out_=np.array((np.sin(a)/ACROSS,0,np.cos(a)/DEEP))
        out_/=np.linalg.norm(out_)
        parts.append(boxed(c,(np.cross((0,1.,0),out_),np.array((0,1.,0)),out_),(.006,b+.0065,.0032)))
    if not F:
        parts.append(boxed(np.array((0,.02,DEEP+.004)),np.eye(3),(.022,.017,.004)))
    V,T,N=[],[],[]
    k=0
    for v,t,n in parts:
        V.append(v)
        T.append(t+k)
        N.append(n)
        k+=len(v)
    return map(np.concatenate,(V,T,N))


def pouch(p):
    c=np.array((-.176,.03,-.075))
    a=np.radians(-62)
    q=p-c
    u=q[:,0]*np.cos(a)-q[:,2]*np.sin(a)
    v=q[:,0]*np.sin(a)+q[:,2]*np.cos(a)
    r=np.stack([u,q[:,1],v],-1)
    d=box(r,(0,0,0),(.044,.058,.024),.013)
    flap=box(r,(0,.036,-.004),(.049,.027,.0265),.012)
    return np.minimum(smin(d,flap,.0015),egg(r,(0,.014,-.031),(.006,.006,.004)))


def nm(f,lo,hi,h):
    V,T=nets(f,lo,hi,h)
    V=even(f,V,T,3)
    N=grad(f,V,8e-4)
    return V,outward(V,T,N),N


def everything():
    out=[]
    def put(name,V,T,N,m,bone,W):
        X,Y=worldof(bone,V,N)
        out.append((name,X,T,Y,np.full(len(X),m),W,V))
    for n,f,m,lo,hi,h in PARTS:
        V,T,N=nm(f,lo,hi,h)
        b=local("neck",worldof("head",V,N)[0])
        up=st(.03,.12,b[:,1]) if n!="cap" else 1.
        low=st(-.03,.03,b[:,1]) if n!="cap" else 1.
        put(n,V,T,N,m,"head",w(len(V),head=up,neck=(1-up)*low,chest=(1-up)*(1-low)))
    if not F:
        V,T,N=brim()
        put("brim",V,T,N,4,"head",w(len(V),head=1.))
    V,T,N=collar_()
    up=st(-.03,.04,V[:,1])
    put("collar",V,T,N,9,"neck",w(len(V),neck=.35*up,chest=1-.35*up))
    V,T,N=belt_()
    put("belt",V,T,N,9 if F else 7,"belly",w(len(V),belly=1.))
    if not F:
        V,T,N=nm(pouch,(-.27,-.06,-.16),(-.1,.12,.02),.0095)
        put("pouch",V,T,N,7,"pelvis",w(len(V),pelvis=1.))
    pairs=[] if F else [("fore",bareforearm,2,(-.07,-FORE-.03,-.07),(.07,-.06,.07),mid(.011,.0085))]
    pairs+=[("cuff",None,8,None,None,0),("boot",boot,5,(-.08,-.1,-.09),(.08,.235,.23),mid(.012,.0105)),("sole",sole,6,(-.07,-.105,-.09),(.07,-.06,.225),mid(.0098,.0085))]
    pairs+=[("hand",openhand,2,(-.09,-.045,-.15),(.06,.045,.18),.005)] if F else [("hand",fist,2,(-.075,-.085,-.045),(.06,.035,.13),.0058),("bar",bar,10,(-.065,-.06,.055),(.065,-.01,.11),.0072)]
    for n,f,m,lo,hi,h in pairs:
        V,T,N=nm(f,lo,hi,h) if f else cuff_()
        for s in "RL":
            v,t,k=(V,T,N) if s=="R" else mirrored(V,T,N)
            b={"fore":"fore","cuff":"fore"}.get(n,"hand")
            if n in ("boot","sole"):
                v=v*np.array(mid(np.array([.93,1.,.97]),np.array([.89,1.0526,.92])))
                up=st(.0,.09,v[:,1])
                toe=st(.1*(1-.1*F),.165*(1-.1*F),v[:,2])*(1-up)
                W=w(len(v),**{"shin"+s:up,"toes"+s:toe,"foot"+s:1-up-toe})
                L=lengthof("shin"+s,"foot"+s)
                u=up[:,None]
                X,Y=worldof("foot"+s,v,k)
                X2,Y2=worldof("shin"+s,v-np.array([0,L,0]),k)
                X=X*(1-u)+X2*u
                Y=Y*(1-u)+Y2*u
                out.append((n+s,X,t,Y/ln(Y)[:,None],np.full(len(X),m),W,v))
                continue
            if n=="fore":
                e=st(-FORE+.037,-FORE,v[:,1])
                W=w(len(v),**{"hand"+s:e*.5,"fore"+s:1-e*.5})
            elif n=="hand" and F:
                q=v*np.array([1. if s=="R" else -1.,1,1])
                e=st(.016,-.03,q[:,2])
                th=q-THUMB
                along=th@np.array((-.6,-.08,.795))
                away=ln(th-along[:,None]*np.array((-.6,-.08,.795)))
                thumb=st(-.004,.02,along)*st(.03,.014,away)*st(KN+.02,KN+.002,q[:,2]*(q[:,0]>-.036))
                g=st(KN-.013,KN+.011,q[:,2])*(1-thumb)
                j=st(KN+JOINT-.008,KN+JOINT+.008,q[:,2])*(1-thumb)
                W=w(len(v),**{"fore"+s:e,"thumb"+s:thumb*(1-e),"tips"+s:g*j,"fingers"+s:g*(1-j),"hand"+s:np.maximum(0,1-e-thumb*(1-e)-g)})
            elif n=="hand":
                e=st(.02,-.02,v[:,2])
                W=w(len(v),**{"fore"+s:e*.5,"hand"+s:1-e*.5})
            else:
                W=w(len(v),**{b+s:1.})
            put(n+s,v,t,k,m,b+s,W/W.sum(1,keepdims=True))
    return out


if __name__=="__main__":
    L=everything()
    b=0
    VV,TT,NN,MM=[],[],[],[]
    for n,V,T,N,m,W,l in L:
        VV.append(V)
        TT.append(T+b)
        NN.append(N)
        MM.append(m)
        b+=len(V)
    print(WHO,b,"points:",", ".join(f"{x[0]} {len(x[1])}" for x in L if not x[0].endswith("L")))
    V,T,N,m=map(np.concatenate,(VV,TT,NN,MM))
    np.savez(D+"static.npz",V=V,T=T,N=N,m=m,W=np.concatenate([x[5] for x in L]),l=np.concatenate([x[6] for x in L]),names=np.array(sum([[x[0]]*len(x[1]) for x in L],[])))

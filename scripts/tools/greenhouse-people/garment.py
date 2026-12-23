"""Trousers and jacket as cloth at rest, cut from the body with a tailor's allowance, and the pins that hold them."""
import struct
from parts import *
import shapes
R=REST
H=mid(.0172,.0155)
BODY=[(*x,x[0])[:7] for x in (shapes.woman() if F else shapes.man())]
inroom=lambda b,o:at(b,o[2],o[0],o[1])
# where the edges are held, and how much longer the cloth is
HEM,SLEEVE=mid(.3,.285),mid(.25,.205)
LONG_LEG,BLOUSE,LONG_ARM=mid(.012,.022),mid(.03,.05),mid(.012,.016)


def ease(b,y,kind):
    """The allowance over the body, in metres, at a height of a bone."""
    if kind==1:
        return .010 if b=="pelvis" else .011 if b=="belly" else float(np.interp(-y,[0,.15,.37],[.009,.014,.02])) if b[:-1]=="thigh" else float(np.interp(-y,[0,.14,.36],[.02,.021,.03]))
    if b[:-1]=="upper":
        return float(np.interp(-y,[0,.27],[.011,.0165]))
    if b[:-1]=="fore":
        return float(np.interp(-y,[0,.1,.26],[.0165,.0155,.017]))
    return mid(.018,.024) if b in ("pelvis","belly") else float(np.interp(y,[.05,.13,.2,.3],[mid(.017,.022),.015,.011,.009]))


def field(kind):
    C=[(b,inroom(b,a),inroom(b2,c),ra+ease(b,a[1],kind),rb+(ease(b,c[1],kind) if b2==b else .011),b[:-1] in ("thigh","shin","upper","fore")) for b,a,c,ra,rb,g,b2 in BODY if g&kind and g<4]
    def f(p):
        trunk=limbs=None
        for b,a,c,ra,rb,limb in C:
            q=rod(p,a,c,ra,rb)
            if limb:
                limbs=q if limbs is None else smin(limbs,q,.012)
            else:
                trunk=q if trunk is None else smin(trunk,q,.022)
        return smin(trunk,limbs,mid(.028,.026))
    return f


def rim(T,n):
    e=np.sort(np.r_[T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]],1)
    u,c=np.unique(e,axis=0,return_counts=True)
    r=np.zeros(n,bool)
    r[u[c==1].ravel()]=True
    return r


def make(f,keep,lo,hi):
    V,T=nets(f,lo,hi,H)
    V=even(f,V,T,10)
    T=outward(V,T,grad(f,V))
    cut=keep(V)
    T=T[(cut[T]>-H*.45).all(1)]
    u=np.unique(T)
    m=-np.ones(len(V),int)
    m[u]=np.arange(len(u))
    return V[u],m[T],cut[u]


be=lambda V:local("belly",V)[:,1]


def along(b,V):
    return -(V-R[b][0])@R[b][3]


def legs_(V):
    s=np.where(V[:,0]>0,along("shinR",V),along("shinL",V))
    return np.minimum(WAIST+.012-be(V),np.where(s>0,HEM+LONG_LEG-s,1.))


def ring(V):
    n=local("neck",V)
    a=np.arctan2(n[:,0],n[:,2]-RING["ahead"])
    return np.hypot(n[:,0]/1.02,n[:,2]-RING["ahead"]),n[:,1]-RING["up"]+RING["tilt"]*np.cos(a)


def top_(V):
    far=np.minimum(*[rod(V,R["upper"+s][0],R["hand"+s][0],.1,.075) for s in "RL"])
    arm=np.minimum(*[rod(V,R["fore"+s][0],R["hand"+s][0],.085,.075) for s in "RL"])
    d=np.where((arm<0)|((far<0)&(be(V)>WAIST+.1)),9.,be(V)-WAIST-.01+BLOUSE)
    r,h=ring(V)
    d=np.minimum(d,np.where((h>-.05)&(r<.13),r-RING["r"],1))
    for s in "RL":
        d=np.minimum(d,np.where((arm<0)&(rod(V,R["fore"+s][0],R["hand"+s][0]+(R["hand"+s][0]-R["fore"+s][0])*.4,.085)<0)&(along("fore"+s,V)>.05),SLEEVE+LONG_ARM-along("fore"+s,V),9))
    return d


def weights(V,T,bones,rounds):
    ends={"pelvis":(P("pelvis",0,-.05),P("pelvis",0,.05),.13),"belly":(P("belly",0,.0),P("belly",0,.1),.12),"chest":(P("chest",0,.04),P("chest",0,.24),.14),"neck":(P("neck",0,.02),P("neck",0,.08),.06)}
    for s in "RL":
        ends["thigh"+s]=(P("thigh"+s,0,-.07),R["shin"+s][0],.08)
        ends["shin"+s]=(R["shin"+s][0],R["foot"+s][0],.06)
        ends["upper"+s]=(P("upper"+s,0,-.045),R["fore"+s][0],.055)
        ends["fore"+s]=(R["fore"+s][0],R["hand"+s][0],.045)
    W_=np.zeros((len(V),len(B)))
    for b in bones:
        a,c,r=ends[b]
        W_[:,B.index(b)]=1/(np.maximum(rod(V,a,c,r),-.02)+.045)**5
    W_/=W_.sum(1,keepdims=True)
    M=neighbours(T,len(V))
    d=np.asarray(M.sum(1)).ravel()[:,None]
    for _ in range(rounds):
        W_=.5*W_+.5*(M@W_)/d
    return W_


P=lambda b,a,u:at(b,a,0,u)


if __name__=="__main__":
    V1,T1,_=make(field(1),legs_,(-.45,.1,-.26),(.45,1.25,.26))
    V2,T2,_=make(field(2),top_,(-.55,.9,-.26),(.55,1.6,.56))
    n1=len(V1)
    V=np.r_[V1,V2]
    T=np.r_[T1,T2+n1]
    G=np.r_[np.full(n1,1),np.full(len(V2),2)]
    edge=np.r_[rim(T1,n1),rim(T2,len(V2))]
    W_=np.zeros((len(V),len(B)))
    W_[:n1]=weights(V1,T1,["pelvis","belly","thighR","shinR","thighL","shinL"],14)
    W_[n1:]=weights(V2,T2,["belly","chest","neck","upperR","foreR","upperL","foreL"],14)
    e=np.r_[T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]
    key={(int(i),int(j)) for i,j in e}
    nxt={}
    for i,j in key:
        if (j,i) not in key:
            nxt.setdefault(i,[]).append(j)
    loops=[]
    left={k:list(v) for k,v in nxt.items()}
    while left:
        i0=next(iter(left))
        L_=[i0]
        i=left[i0].pop()
        if not left[i0]:
            del left[i0]
        while i!=i0 and i in left:
            L_.append(i)
            j=left[i].pop()
            if not left[i]:
                del left[i]
            i=j
        loops.append(L_)
    pin=[]
    names=[]
    for L_ in sorted(loops,key=len,reverse=True):
        c=V[L_].mean(0)
        s="R" if c[0]>0 else "L"
        o=(0,0)
        if len(L_)<14:
            print("small hole",len(L_),c.round(2))
            continue
        if c[1]<.7:
            bone="shin"+s
            k=mid(.0615,.056)
            f=lambda a:(k*np.sin(a),-HEM,k*np.cos(a)-.002)
        elif abs(c[0])>.12 and c[2]>.15:
            bone="fore"+s
            k=mid(.0375,.0345)
            f=lambda a:(k*np.sin(a),-SLEEVE,k*np.cos(a))
        elif c[1]>1.3:
            bone="chest"
            o=(0,-.012)
            turnit=lambda a:local("chest",worldof("neck",np.array([[1.02*(RING["r"]+.001)*np.sin(a),RING["up"]-RING["tilt"]*np.cos(a)+.014,RING["ahead"]+(RING["r"]+.001)*np.cos(a)]]),np.zeros((1,3)))[0])[0]
            f=lambda a:tuple(turnit(a))
        else:
            bone="belly"
            u=WAIST-.008 if L_[0]<n1 else WAIST+.01
            f=lambda a:((ACROSS-.004)*np.sin(a),u,(DEEP-.004)*np.cos(a)-.004)
        l=local(bone,V[L_])
        ang=np.arctan2(l[:,0]-o[0],l[:,2]-o[1])
        step=ln(V[np.roll(L_,-1)]-V[L_])
        s_=np.r_[0,np.cumsum(step)[:-1]]/step.sum()*2*np.pi
        turn=np.sign(np.sin(np.diff(ang)).sum())
        base=np.angle(np.exp(1j*(ang-turn*s_)).mean())
        names.append((bone,len(L_)))
        for i,t in zip(L_,base+turn*s_):
            pin.append((i,B.index(bone),*f(t)))
    pin=list({p[0]:p for p in pin}.values())
    print(WHO,"trousers",n1,"jacket",len(V2),"held at",names)
    np.savez(D+"cloth.npz",V=V,T=T,G=G,W=W_,edge=edge,pins=np.array(pin))
    X=json.load(open(D+"cycle.json"))
    L=[(B.index(b),*a,*c,ra,rb,g,B.index(b2)) for b,a,c,ra,rb,g,b2 in BODY if g<4]+[(B.index("belly"),-(ACROSS-DEEP-.004),WAIST,-.004,(ACROSS-DEEP-.004),WAIST,-.004,DEEP+.006,DEEP+.006,2,B.index("belly"))]
    with open(D+"cloth.in","wb") as f:
        f.write(struct.pack("5i",len(V),len(T),len(pin),len(L),len(B)))
        V.astype("f4").tofile(f)
        T.astype("i4").tofile(f)
        G.astype("i4").tofile(f)
        for p in pin:
            f.write(struct.pack("2i3f",int(p[0]),int(p[1]),*map(float,p[2:])))
        for l in L:
            f.write(struct.pack("i8f2i",l[0],*map(float,l[1:9]),*l[9:]))
        np.array([R[b] for b in B],"f4").tofile(f)
        f.write(struct.pack("i",len(X)))
        np.array([[x["bones"][b] for b in B] for x in X],"f4").tofile(f)

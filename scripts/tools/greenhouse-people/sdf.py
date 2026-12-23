"""Small tools to sculpt with distance fields. Points are (n,3) float32: x right, y up, z ahead, in metres."""
import json, os, numpy as np
D=os.environ["FIG"]
# at, ahead, right, up
REST={k:np.array(v,np.float64) for k,v in json.load(open(D+"rest.json")).items()}


def at(bone,ahead,right,up):
    b=REST[bone]
    return b[0]+ahead*b[1]+right*b[2]+up*b[3]


# right, up, ahead
def local(bone,p):
    b=REST[bone]
    q=p-b[0]
    return np.stack([q@b[2],q@b[3],q@b[1]],-1)


ln=lambda v:np.sqrt((v*v).sum(-1))


def smin(a,b,k):
    h=np.clip(.5+.5*(b-a)/k,0,1)
    return b+(a-b)*h-k*h*(1-h)


def smax(a,b,k):
    return -smin(-a,-b,k)


def ball(p,c,r):
    return ln(p-np.array(c))-r


def egg(p,c,r):
    r=np.array(r,float)
    q=(p-np.array(c))
    k0=ln(q/r)
    k1=ln(q/(r*r))
    return k0*(k0-1)/np.maximum(k1,1e-9)


def rod(p,a,b,ra,rb=None):
    rb=ra if rb is None else rb
    a,b=np.array(a),np.array(b)
    ab=b-a
    t=np.clip(((p-a)@ab)/(ab@ab),0,1)
    return ln(p-a-t[:,None]*ab)-(ra+(rb-ra)*t)


def box(p,c,h,r=0):
    q=np.abs(p-np.array(c))-(np.array(h)-r)
    return ln(np.maximum(q,0))+np.minimum(q.max(-1),0)-r


def tube(p,path,ends=.02):
    """A limb: `path` lists [centre, half breadth across x, half depth along z, squareness]; sections stand square to the local direction."""
    C=np.array([s[0] for s in path],float)
    R=np.array([[s[1],s[2]] for s in path],float)
    best=None
    L=np.r_[0,np.cumsum(ln(np.diff(C,axis=0)))]
    n=len(C)
    T=np.gradient(C,L,axis=0)
    T/=ln(T)[:,None]
    fine=np.linspace(0,L[-1],max(24,int(L[-1]/.012)))
    from scipy.interpolate import PchipInterpolator as I
    cc=I(L,C)(fine)
    rr=I(L,R)(fine)
    tt=np.gradient(cc,fine,axis=0)
    tt/=ln(tt)[:,None]
    from scipy.spatial import cKDTree
    _,i=cKDTree(cc).query(p)
    s=np.clip(((p-cc[i])*tt[i]).sum(-1)+fine[i],0,L[-1])
    c=I(L,C)(s)
    r=I(L,R)(s)
    t=np.stack([np.interp(s,fine,tt[:,k]) for k in range(3)],-1)
    t/=ln(t)[:,None]
    q=p-c
    x=np.array([1.,0,0])-t*t[:,:1]
    x/=ln(x)[:,None]
    z=np.cross(x,t)
    a=(q*x).sum(-1)/r[:,0]
    b=(q*z).sum(-1)/r[:,1]
    h=(q*t).sum(-1)
    side=(np.hypot(a,b)-1)*np.minimum(r[:,0],r[:,1])*(1+.0*h)
    side=np.where(np.hypot(a,b)>1e-6,(np.hypot(a,b)-1)*np.hypot(a,b)/np.maximum(np.hypot(a/r[:,0],b/r[:,1]),1e-6),-np.minimum(r[:,0],r[:,1]))
    return np.where(np.abs(h)<1e-4,side,np.hypot(np.maximum(side,0),h)+np.minimum(side,0)*(np.abs(h)<.004))


def nets(f,lo,hi,h):
    """Surface nets: a mesh of f=0 with evenly spread points."""
    lo=np.array(lo,float)
    n=np.ceil((np.array(hi)-lo)/h).astype(int)+1
    g=np.stack(np.meshgrid(*[np.arange(k) for k in n],indexing="ij"),-1).reshape(-1,3)
    v=np.concatenate([f(lo+c*h) for c in np.array_split(g,max(1,len(g)//400000))]).reshape(n)
    s=v<0
    P=np.zeros((*(n-1),3))
    N=np.zeros(n-1)
    idx=np.stack(np.meshgrid(*[np.arange(k-1) for k in n],indexing="ij"),-1).astype(float)
    E=[((0,0,0),(1,0,0)),((0,1,0),(1,1,0)),((0,0,1),(1,0,1)),((0,1,1),(1,1,1)),((0,0,0),(0,1,0)),((1,0,0),(1,1,0)),((0,0,1),(0,1,1)),((1,0,1),(1,1,1)),((0,0,0),(0,0,1)),((1,0,0),(1,0,1)),((0,1,0),(0,1,1)),((1,1,0),(1,1,1))]
    cut=lambda o:tuple(slice(o[k],n[k]-1+o[k]) for k in range(3))
    for a,b in E:
        va,vb=v[cut(a)],v[cut(b)]
        x=(va<0)!=(vb<0)
        t=np.where(x,va/np.where(x,va-vb,1),0)
        q=np.array(a)+t[...,None]*(np.array(b)-np.array(a))
        P+=np.where(x[...,None],q,0)
        N+=x
    ok=N>0
    id_=-np.ones(n-1,int)
    id_[ok]=np.arange(ok.sum())
    V=lo+(idx[ok]+P[ok]/N[ok][:,None])*h
    T=[]
    for ax in range(3):
        u,w=[(1,2),(2,0),(0,1)][ax]
        sl=[slice(1,k-1) for k in n]
        sl[ax]=slice(0,n[ax]-1)
        a=np.stack(np.meshgrid(*[np.arange(z.start,z.stop) for z in sl],indexing="ij"),-1).reshape(-1,3)
        b=a.copy()
        b[:,ax]+=1
        sa,sb=s[tuple(a.T)],s[tuple(b.T)]
        m=sa!=sb
        a=a[m]
        flip=sa[m]
        c=[a.copy() for _ in range(4)]
        c[1][:,u]-=1
        c[2][:,u]-=1
        c[2][:,w]-=1
        c[3][:,w]-=1
        q=np.stack([id_[tuple(k.T)] for k in c],-1)
        q=np.where(flip[:,None],q,q[:,::-1])
        T.append(q[:,[0,1,2]])
        T.append(q[:,[0,2,3]])
    return V,np.concatenate(T)


def grad(f,p,e=1e-3):
    g=np.stack([f(p+e*np.eye(3)[k])-f(p-e*np.eye(3)[k]) for k in range(3)],-1)
    return g/np.maximum(ln(g),1e-9)[:,None]


def neighbours(T,n):
    from scipy.sparse import coo_matrix
    a=np.r_[T[:,0],T[:,1],T[:,2]]
    b=np.r_[T[:,1],T[:,2],T[:,0]]
    m=coo_matrix((np.ones(2*len(a)),(np.r_[a,b],np.r_[b,a])),shape=(n,n)).tocsr()
    m.data[:]=1
    return m


def even(f,V,T,rounds=8,project=True):
    """Spread the points evenly over the surface."""
    M=neighbours(T,len(V))
    d=np.asarray(M.sum(1)).ravel()[:,None]
    for _ in range(rounds):
        N=grad(f,V)
        L=M@V/d-V
        V=V+.5*(L-(L*N).sum(-1,keepdims=True)*N)
        if project:
            V=V-f(V)[:,None]*grad(f,V)
    return V


def outward(V,T,N):
    fn=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]])
    return T if ((fn*N[T[:,0]]).sum(-1)>0).mean()>.5 else T[:,::-1]

def mirrored(V,T,N):
    m=np.array([-1.,1,1])
    return V*m,T[:,::-1],N*m


def worldof(bone,V,N):
    b=REST[bone]
    M=np.stack([b[2],b[3],b[1]])
    return b[0]+V@M,N@M

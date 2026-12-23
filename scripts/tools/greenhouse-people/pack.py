"""One file for the page: the body, the folds its clothes have at every moment, and the light of the sky on both. pack.py <shapes>"""
import sys,struct,subprocess,gzip,time
from parts import *
K=int(sys.argv[1])
t0=time.time()
C=np.load(D+"cloth.npz")
S=np.load(D+"static.npz")
Q_=json.load(open(D+"cycle.json"))
nc=len(C["V"])
X=np.memmap(D+"cloth.out","f4","r").reshape(-1,nc,3)
bones=np.array([[f["bones"][b] for b in B] for f in Q_])
R=np.array([REST[b] for b in B])
last=len(Q_)-1
# ten moments a second, a whole round
if F:
    LEAD=150
    M=(last-LEAD)//6
    frame=lambda m:LEAD+6.*m
    EVERY,SEAT=8,.45


# one double step
else:
    beat=np.array([f["beat"] for f in Q_])
    end=np.floor(beat[-1]-.05)
    end-=end%2
    first=end-2
    M=48
    frame=lambda m:float(np.interp(first+2*m/M,beat,np.arange(len(beat))))
    EVERY,SEAT=4,.7


def pose(i):
    k=int(i)
    a=i-k
    b=bones[k]*(1-a)+bones[min(k+1,last)]*a
    m=np.einsum("bki,bkj->bij",b[:,1:],R[:,1:])
    return m,b[:,0]-np.einsum("bij,bj->bi",m,R[:,0])


def cloth(i):
    k=int(i)
    a=i-k
    return np.array(X[k],float)*(1-a)+np.array(X[min(k+1,last)],float)*a


def blend(W_,i):
    m,o=pose(i)
    return np.einsum("vb,bij->vij",W_,m),W_@o


def top4(W_):
    i=np.argsort(-W_,1)[:,:4]
    v=np.take_along_axis(W_,i,1)
    v=np.round(v/v.sum(1,keepdims=True)*255)
    v[:,0]+=255-v.sum(1)
    return i,v


Wc=C["W"]
i4,w4=top4(Wc)
Wc=np.zeros_like(Wc)
np.put_along_axis(Wc,i4,w4/255,1)
Nb=neighbours(C["T"],nc)
dg=np.asarray(Nb.sum(1)).ravel()[:,None]
held=C["edge"]
near_edge=held.astype(float)
for _ in range(9):
    near_edge=np.maximum(held,.5*near_edge+.5*(Nb@near_edge)/dg.ravel())


# below the hip joint
free=np.clip(1-1.6*near_edge,0,1)[:,None]
high=-(C["V"]-np.where(C["V"][:,:1]>0,REST["thighR"][0],REST["thighL"][0]))@REST["thighR"][3]
crease=(np.exp(-((high-.13)/.07)**2)*np.clip((.05-C["V"][:,2])/.06,0,1)*(C["G"]==1))[:,None]
seat=np.where(C["G"]==1,np.clip((.17-high)/.13,0,1),0)
seat=seat*seat*(3-2*seat)
top=np.zeros(nc)
# over her raised shoulders the cloth lies smooth
if F:
    for s_,g_ in (("R",1),("L",-1)):
        sh=REST["upper"+s_][0]
        top=np.maximum(top,np.exp(-(rod(C["V"],at("chest",-.012,g_*.055,.3),sh+np.array([g_*.025,.012,0]),.0)/.085)**2)*(C["G"]==2)*(1-near_edge))


def spread(x,n,k):
    for _ in range(n):
        x=x+k*(Nb@x/dg-x)
    return x


def treat(x):
    """Simulated folds, a little deeper, and none that is hard where the seat meets the thigh."""
    for k in (.5,-.52):
        x=x+np.where(held[:,None],0,k)*(Nb@x/dg-x)
    s=spread(x,14,np.where(held[:,None],0,.5))
    x=x+np.where(C["G"]==1,mid(.4,.95),mid(.55,.9))[:,None]*free*(x-s)
    x=x+np.clip(1.15*crease,0,1)*(spread(x,26,.5)-x)
    return x+np.clip(1.2*top,0,.92)[:,None]*(spread(x,30,np.where(held[:,None],0,.5))-x) if F else x


def loc(i):
    m,o=blend(Wc,i)
    return np.linalg.solve(m,(treat(cloth(i))-o)[...,None])[...,0]


L=np.stack([loc(frame(m)) for m in range(M)])
if F:
    # the last moments lead into the first
    for k in range(1,16):
        a=.5*(1+np.cos(np.pi*k/16))
        L[M-k]=(1-a)*L[M-k]+a*loc(LEAD-6*k)


else:
    at_=lambda b:float(np.interp(b,beat,np.arange(len(beat))))
    for p in range(8):
        a=.5+.5*p/8
        L[p]=a*L[p]+(1-a)*loc(at_(end+2*p/M) if end+2*p/M<beat[-1] else frame(p))
        L[M-1-p]=a*L[M-1-p]+(1-a)*loc(at_(first-2*(p+1)/M))


# the seat fits: it follows the hips
L=L+(L.mean(0)-L)*(SEAT*seat)[None,:,None]


def normals(x,T):
    N=np.zeros_like(x)
    fn=np.cross(x[T[:,1]]-x[T[:,0]],x[T[:,2]]-x[T[:,0]])
    [np.add.at(N,T[:,k],fn) for k in range(3)]
    return N/np.maximum(ln(N),1e-9)[:,None]


Vs,Ns,Ws=S["V"],S["N"],S["W"]
T=np.r_[C["T"],S["T"]+nc]
n=nc+len(Vs)
name=np.r_[np.full(nc,"cloth"),S["names"]]
cuffs=np.char.startswith(name,"cuff")&(not F)


def posed(m):
    i=frame(m)
    a,o=blend(Wc,i)
    x=np.einsum("vij,vj->vi",a,L[m%M])+o
    b,o2=blend(Ws,i)
    y=np.einsum("vij,vj->vi",b,Vs)+o2
    k=np.einsum("vij,vj->vi",b,Ns)
    return np.r_[np.c_[x,normals(x,C["T"])],np.c_[y,k/np.maximum(ln(k),1e-9)[:,None]]]


# only one of the two men has cuffs, so they darken nothing
nd=112
g=(np.arange(nd)+.5)/nd
y=1-2*g
a=np.pi*(1+5**.5)*np.arange(nd)
dirs=np.stack([np.cos(a)*np.sqrt(1-y*y),y,np.sin(a)*np.sqrt(1-y*y)],-1)
sky=np.where(y>-.1,.35+.65*np.clip(y,0,1),0)
times=np.arange(0,M,EVERY)
fr=[posed(m) for m in times]
To=T[~cuffs[T].any(1)]
with open(D+"ao.in","wb") as f:
    f.write(struct.pack("4i",n,len(To),len(fr),nd))
    To.astype("i4").tofile(f)
    np.c_[dirs,sky].astype("f4").tofile(f)
    np.array(fr,"f4").tofile(f)


def folds(f):
    """What a painter makes of folds: their valleys are deeper than the light alone would leave them, their ridges catch it."""
    x,k=f[:nc,:3],f[:nc,3:]
    fine=((x-Nb@x/dg)*k).sum(1)
    wide=((x-spread(x,7,.5))*k).sum(1)
    v=np.tanh(fine/.0011)*.5+np.tanh(wide/.0045)*.6
    return spread(v[:,None],1,.5)[:,0]


CREASE=np.stack([folds(f) for f in fr])
subprocess.run([D+"light"],cwd=D,check=True)
O,seen=np.fromfile(D+"ao.out","f4").reshape(2,len(fr),n)
O=np.where(cuffs,.45+.5*O,O)
seen=np.where(cuffs,1,seen)
Na=neighbours(T,n)
da=np.asarray(Na.sum(1)).ravel()
O=np.stack([.5*s+.5*(Na@s)/np.maximum(da,1) for s in O])
O[:,:nc]=np.clip(O[:,:nc]+CREASE*mid(.12,.17)*free[:,0],.03,1)
keep=(seen.max(0)>0)[T].any(1)|(T<nc).any(1)
T=T[keep]
used=np.unique(T)
m_=-np.ones(n,int)
m_[used]=np.arange(len(used))
T=m_[T]
ncl=int((used<nc).sum())
u=used[:ncl]
us=used[ncl:]-nc
full=np.stack([np.interp(np.arange(M),np.r_[times,M],np.r_[O[:,v],O[0,v]]) for v in range(nc)],1)
A=np.concatenate([L[:,u],full[:,u,None]*.05],-1).reshape(M,-1)
# the first moment is the still picture
start=np.ones(M)
start[[0,1,2,M-1,M-2]]=(4,2,1.5,2,1.5) if F else 1
mean=np.average(A,0,start**2)
U,s,Vt=np.linalg.svd((A-mean)*start[:,None],full_matrices=False)
shapes=Vt[:K]
co=(A-mean)@shapes.T
sd=co.std(0)+1e-9
co/=sd
mo=shapes*sd[:,None]
STEP=np.maximum(mid(3.6e-4,5.5e-4),np.abs(mo).max(1)/127)
mo8=np.round(mo/STEP[:,None])
err=((co*STEP)@mo8+mean-A).reshape(M,-1,4)[...,:3]
print(WHO,"moments",M,"points",len(used),"cloth",ncl,"error mm: typical",f"{np.sqrt((err**2).sum(-1).mean())*1e3:.2f}","at the start",f"{np.sqrt((err[0]**2).sum(-1).mean())*1e3:.2f}","worst",f"{np.sqrt((err**2).sum(-1).max())*1e3:.1f}")
mean=mean.reshape(-1,4)
Q=2e-4
pos=np.r_[mean[:,:3],Vs[us]]
so=np.r_[mean[:,3]/.05,O[:,nc:].mean(0)[us]]
mat=np.r_[np.where(C["G"][u]==1,0,1),S["m"][us]].astype("u1")
is4,ws4=top4(Ws[us])
bi=np.r_[i4[u],is4]
bw=np.r_[w4[u],ws4]
bi=np.where(bw>0,bi,0).astype("u1")
bw=bw.astype("u1")
only=np.array([1 if not F and x.startswith(("cuff","fore")) else 0 for x in name[used]],"u1")
zz=lambda v:((v<<1)^(v>>31))
r=lambda v:np.round(v/Q).astype(int)
# neighbours lie close together: only the steps between them
def planes(v):
    v=zz(np.diff(v,axis=0,prepend=0*v[:1])).astype("<u2")
    return b"".join(v[:,k].copy().view("u1").reshape(-1,2).T.tobytes() for k in range(v.shape[1]))


tri=T.astype(int)
order=np.argsort(tri.min(1),kind="stable")
tri=np.array([np.roll(t,-int(t.argmin())) for t in tri[order]])
td=np.c_[np.diff(tri[:,0],prepend=0),tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]]
blocks={"at":planes(r(pos)),"rest":planes(r(C["V"][u])),"bones":bi.T.tobytes(),"weights":bw.T.tobytes(),"sky":np.round(np.clip(so,0,1)*255).astype("u1").tobytes(),"material":mat.tobytes(),"near":only.tobytes(),"shapes":mo8.reshape(K,-1,4).transpose(0,2,1).astype("i1").tobytes(),"triangles":b"".join(zz(td[:,k]).astype("<u2").view("u1").reshape(-1,2).T.tobytes() for k in range(3)),"moments":np.round(np.clip(co*4096,-32767,32767)).astype("<i2").tobytes()}
info=json.dumps({"points":len(used),"cloth":ncl,"triangles":len(tri),"shapes":K,"moments":M,"unit":Q,"steps":[round(float(v),7) for v in STEP],"sky":.05,"blocks":{k:len(v) for k,v in blocks.items()}}).encode()
info+=b" "*((-len(info)-4)%4)
z=gzip.compress(struct.pack("<I",len(info))+info+b"".join(blocks.values()),9,mtime=0)
open(D+WHO+".fig","wb").write(z)
print("packed",len(z)//1024,"KB:",{k:len(gzip.compress(v,9))//1024 for k,v in blocks.items()},f"{time.time()-t0:.0f} s")

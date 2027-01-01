#!/usr/bin/env python3
"""Carries one person's MetaHuman face rig to another neutral head of the same mesh (deformations, after Sumner & Popović 2004), without Unreal.

  carry_rig.py test <from> <to>            carries <from>'s rig to <to>'s own neutral head and holds it against the rig Epic made for <to>
  carry_rig.py film <key> <form folder> <out>  carries <key>'s Epic rig to the film's accepted shape: writes film/crew-check/rig/dump/<out>/

How: one smooth map of space takes the old neutral head (skin, teeth, eyeballs, small parts) to the new one, point on point. Joints move with it; those Epic sets on a
skin point stay on that point. Every control's surface on the old head is sent through the same map: what touched before (lids, lips, lid on globe) touches after.
The joints keep Epic's turns, their shifts are sized by the map near them; the blend shape of each channel is then what is missing between joints and wanted surface.
Lengths: centimetres, DNA space. Behaviour tables (controls, products, maps), skin weights and joint rotations are Epic's, untouched."""
import json,shutil,sys
from pathlib import Path
import numpy as np
HERE=Path(__file__).resolve();CLIP=HERE.parents[4];DUMP=CLIP/'film/crew-check/rig/dump'
SURFACE=Path('/Users/Shared/Epic Games/UE_5.9/Engine/Plugins/MetaHuman/MetaHumanCharacter/Content/Face/IdentityTemplate/surface_joints_face.json')
MESHES=9
import os
SMOOTH=float(os.environ.get('CARRY_SMOOTH','30'))      # how gently the map follows the difference of two heads (0: point on point)
def quat(d):
    a,b,c=np.moveaxis(np.radians(np.asarray(d,float))/2,-1,0);sx,sy,sz,cx,cy,cz=np.sin(a),np.sin(b),np.sin(c),np.cos(a),np.cos(b),np.cos(c)
    return np.stack([sx*cy*cz-cx*sy*sz,cx*sy*cz+sx*cy*sz,cx*cy*sz-sx*sy*cz,cx*cy*cz+sx*sy*sz],-1)
def times(a,b):
    ax,ay,az,aw=np.moveaxis(a,-1,0);bx,by,bz,bw=np.moveaxis(b,-1,0);return np.stack([aw*bx+ax*bw+ay*bz-az*by,aw*by-ax*bz+ay*bw+az*bx,aw*bz+ax*by-ay*bx+az*bw,aw*bw-ax*bx-ay*by-az*bz],-1)
def matrix(q):
    x,y,z,w=np.moveaxis(q,-1,0);return np.stack([1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y),2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x),2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y)],-1).reshape(*q.shape[:-1],3,3)
class Rig:
    def __init__(s,folder):
        s.folder=Path(folder);s.dna=json.loads((s.folder/'dna.json').read_text());a=s.a=lambda n:np.fromfile(s.folder/(n+'.bin'),s.dna['array'][n][0])
        s.raw=len(s.dna['raw']);s.inputs=s.raw+s.dna['counts']['psd']+18;p=q=r=0;s.groups=[]
        for lod0,ni,no,nv in a('group.head').reshape(-1,4):
            s.groups.append((a('group.in')[p:p+ni].astype(int),a('group.out')[q:q+no].astype(int),(r,r+nv,ni)));p+=ni;q+=no;r+=nv
        s.value=a('group.value').astype(float);s.parent=a('joint.parent').astype(int);s.t=a('joint.t').reshape(-1,3).astype(float);s.q0=quat(a('joint.r').reshape(-1,3));s.J=len(s.t);s.shape_in=a('shape.in').astype(int)
        s.products={}
        for row,col,v in zip(a('psd.row').astype(int),a('psd.col').astype(int),a('psd.value')): s.products.setdefault(row,[[],1.]);s.products[row][0].append(col);s.products[row][1]*=v
        s.pos=[a(f'mesh{m}.position').reshape(-1,3).astype(float) for m in range(MESHES)];s.first=np.r_[0,np.cumsum([len(p) for p in s.pos])];s.points=int(s.first[-1]);s.neutral=np.vstack(s.pos)
        cnt=np.concatenate([a(f'mesh{m}.skin.count') for m in range(MESHES)]).astype(int);s.sj=np.concatenate([a(f'mesh{m}.skin.joint') for m in range(MESHES)]).astype(int);s.sw=np.concatenate([a(f'mesh{m}.skin.weight') for m in range(MESHES)]).astype(float);s.sp=np.repeat(np.arange(s.points),cnt);s.at=np.r_[0,np.cumsum(cnt)[:-1]];s.sw/=np.add.reduceat(s.sw,s.at)[s.sp]
        s.shapes=[([],[]) for _ in s.shape_in]
        for m in range(MESHES):
            ids,mv=a(f'mesh{m}.shape.at').astype(int),a(f'mesh{m}.shape.delta').reshape(-1,3).astype(float);k=0
            for ch,n in zip(a(f'mesh{m}.shape.channel').astype(int),a(f'mesh{m}.shape.count').astype(int)): s.shapes[ch][0].append(ids[k:k+n]+s.first[m]);s.shapes[ch][1].append(mv[k:k+n]);k+=n
        s.shapes=[(np.concatenate(i) if i else np.zeros(0,int),np.concatenate(d) if d else np.zeros((0,3))) for i,d in s.shapes];s.place()
    def place(s): s.bind=s.chain(None);s.Bi=np.swapaxes(matrix(s.bind[1]),1,2)
    def evaluate(s,controls):
        """controls: {number of raw control: value} -> all inputs of the rig (the neck at rest)"""
        x=np.zeros(s.inputs)
        for i,v in controls.items():x[i]=v
        c=np.clip(x,0,1);new={r:min(1,g*np.prod(c[f])) for r,(f,g) in s.products.items()}
        for r,v in new.items():x[r]=v
        return x
    def delta(s,x):
        d=np.zeros(9*s.J)
        for i,o,(a,b,ni) in s.groups:
            if b>a and x[i].any():d[o]+=s.value[a:b].reshape(len(o),ni)@x[i]
        return d.reshape(-1,9)
    def chain(s,d):
        """places, turns, sizes of all joints in the head's space (Unreal's order: a scaled parent never shears its child)"""
        l=s.t if d is None else s.t+d[:,:3];q=s.q0 if d is None else times(s.q0,quat(d[:,3:6]));z=np.ones((s.J,3)) if d is None else 1+d[:,6:]
        if not hasattr(s,'levels'):
            depth=np.zeros(s.J,int)
            for j in range(s.J):depth[j]=0 if s.parent[j]==j else depth[s.parent[j]]+1
            s.levels=[np.where(depth==k)[0] for k in range(depth.max()+1)]
        T,Q,S=l.copy(),q.copy(),z.copy()
        for lev in s.levels[1:]:
            p=s.parent[lev];T[lev]=T[p]+np.einsum('nij,nj->ni',matrix(Q[p]),l[lev]*S[p]);Q[lev]=times(Q[p],q[lev]);S[lev]=S[p]*z[lev]
        return T,Q/np.linalg.norm(Q,axis=1)[:,None],S
    def blend(s,d):
        """per point the matrix (3x3) and shift that the joints apply to the bind pose"""
        T,Q,S=s.chain(d);A=np.einsum('nij,nj,njk->nik',matrix(Q),S,s.Bi);b=T-np.einsum('nij,nj->ni',A,s.bind[0]);w=s.sw[:,None]
        return np.add.reduceat(w*A.reshape(-1,9)[s.sj],s.at).reshape(-1,3,3),np.add.reduceat(w*b[s.sj],s.at)
    def shaped(s,x,skip=None):
        p=s.neutral.copy()
        for c in np.flatnonzero(x[s.shape_in]):
            if c!=skip:i,d=s.shapes[c];np.add.at(p,i,x[s.shape_in[c]]*d)
        return p
    def surface(s,x):
        A,b=s.blend(s.delta(x));return np.einsum('nij,nj->ni',A,s.shaped(x))+b
class Warp:
    """smooth map of space with the values B at the places A: cubic kernel on a sample, the small rest near by"""
    def __init__(s,A,B,sample,smooth=SMOOTH):
        from scipy.spatial import cKDTree
        s.c=A[sample];s.o=s.c.mean(0);D=(B-A)[sample];n=len(s.c);K=s.kernel(s.c);P=np.c_[np.ones(n),(s.c-s.o)/10];M=np.block([[K-smooth*np.eye(n),P],[P.T,np.zeros((4,4))]]);s.w=np.linalg.solve(M,np.r_[D,np.zeros((4,3))])
        s.tree=cKDTree(A);s.rest=(B-A)-s.raw(A)
    def kernel(s,x):
        out=np.empty((len(x),len(s.c)))
        for a in range(0,len(x),4000): out[a:a+4000]=np.sqrt(np.maximum(0,((x[a:a+4000,None]-s.c[None])**2).sum(2)))
        return out
    def raw(s,x):
        out=np.empty((len(x),3))
        for a in range(0,len(x),4000):
            y=x[a:a+4000];k=np.sqrt(np.maximum(0,(y*y).sum(1)[:,None]+(s.c*s.c).sum(1)[None]-2*y@s.c.T));out[a:a+4000]=k@s.w[:len(s.c)]+np.c_[np.ones(len(y)),(y-s.o)/10]@s.w[len(s.c):]
        return out
    def move(s,x,own=None):
        """how far places x go; `own`: the points they came from, whose small rest they keep"""
        m=s.raw(x)
        if own is not None:return m+s.rest[own]
        d,i=s.tree.query(x,k=4);w=1/(d+1e-4)**2;return m+(s.rest[i]*(w/w.sum(1)[:,None])[...,None]).sum(1)
def shut(rig,src,blink_reach=None):
    """shut lids: Epic's shut lids of the old head, moved by one smooth field that follows the two corners and the globe, so that the rims still meet and clear the globe.
    Returns, per side, the raw controls that shut it, the share of each point (1 near the eye) and the field."""
    lid,_=rims();A,B=src.neutral,rig.neutral;out=[]
    for side,s in((0,'R'),(1,'L')):
        m=4 if side==0 else 3;g=slice(rig.first[m],rig.first[m+1]);ca=(A[g].max(0)+A[g].min(0))/2;cb=ca+(B[g]-A[g]).mean(0);up,lo=lid[side];ends=[up[0],up[-1]];apex=ca+[0,0,1.45]
        at=np.array([A[ends[0]],A[ends[1]],apex]);mv=np.array([B[ends[0]]-A[ends[0]],B[ends[1]]-A[ends[1]],cb-ca])
        def field(x,at=at,mv=mv): w=np.exp(-((x[:,None]-at[None])**2).sum(2)/(2*.75**2))+1e-9;return (w[...,None]*mv).sum(1)/w.sum(1)[:,None]
        far=np.linalg.norm(A-ca,axis=1);u=np.clip((far-1.75)/.95,0,1);share=1-u*u*(3-2*u)
        if blink_reach is None:
            share[A[:,2]<ca[2]-.3]=0
        else:
            # Keep the solved contact on both margins. In the surrounding
            # skin blend back into ordinary expression motion. A cut by
            # depth behind the globe can turn the temple inside out.
            from scipy.spatial import cKDTree
            rim = cKDTree(A[np.r_[up,lo]])
            distance = rim.query(A)[0]
            t = np.clip((distance-.10)/(blink_reach-.10), 0, 1)
            share *= 1-t*t*(3-2*t)
        # nothing that lies on the globe while the eye is open may dip into it when it shuts (the skin of the lid stays .3 mm and more above it)
        q=B[g];q=q[q[:,2]<q[:,2].max()-.4];K=np.linalg.lstsq(np.c_[2*q,np.ones(len(q))],(q**2).sum(1),rcond=None)[0];c,R=K[:3],np.sqrt(K[3]+(K[:3]**2).sum());outside=np.linalg.norm(B-c,axis=1)>R+.012
        def closed(p,i,c=c,R=R,outside=outside,field=field):
            x=p+field(p);r=np.linalg.norm(x-c,axis=1);lift=R+.02+.03*np.logaddexp(0,(r-R-.02)/.03);return np.where((outside[i]&(x[:,2]>c[2]))[:,None],c+(x-c)*(lift/r)[:,None],x)
        out.append(({i for i,n in enumerate(rig.dna['raw']) if n.endswith('eyeBlink'+s)},share,closed))
    return out
def pick(A,rig,n=2200):
    """sample: dense at lids and lips, the eyeballs and teeth thin"""
    r=np.random.default_rng(3);f=rig.first;P=[]
    skin=np.arange(f[0],f[1]);front=A[skin,2]>4;from_=lambda i,k:r.choice(i,min(k,len(i)),False)
    P+=[from_(skin[front],int(n*.7)),from_(skin[~front],int(n*.1)),from_(np.arange(f[1],f[2]),int(n*.08)),from_(np.arange(f[3],f[4]),int(n*.06)),from_(np.arange(f[4],f[5]),int(n*.06))];P=np.unique(np.concatenate(P));keep=[];from scipy.spatial import cKDTree
    pairs=cKDTree(A[P]).query_pairs(.05);drop={b for a,b in pairs};return np.array([p for i,p in enumerate(P) if i not in drop])
def carry(old,B,say=print,blink_reach=None):
    """old: Rig; B: new neutral points (all nine meshes). Changes `old` into the carried rig, returns the wanted surface of each channel for checks"""
    A=old.neutral.copy();warp=Warp(A,B,pick(A,old));src=Rig(old.folder);J0=src.bind[0]
    # joints: with the map; joints Epic puts on a skin point stay on it; the globes' joints go with the middle of the globe
    Jn=J0+warp.move(J0);names=old.dna['joint']
    for e in json.loads(SURFACE.read_text())['joint_correspondence']:
        if e['joint_name'] in names:
            j=names.index(e['joint_name']);v=e['vID']
            if v<old.first[1] and np.linalg.norm(J0[j]-A[v])<.02:Jn[j]=B[v]+(J0[j]-A[v])
    for side,m in(('L',3),('R',4)):
        a=slice(old.first[m],old.first[m+1]);mv=(B[a]-A[a]).mean(0)
        for j,n in enumerate(names):
            if n.startswith(f'FACIAL_{side}_Eye') and np.linalg.norm(J0[j]-src.bind[0][names.index(f'FACIAL_{side}_Eye')])<.05:Jn[j]=J0[j]+mv
    Q=matrix(src.bind[1]);t=np.empty_like(src.t)
    for j in range(old.J):p=old.parent[j];t[j]=Jn[j] if p==j else Q[p].T@(Jn[j]-Jn[p])
    old.t=t;old.neutral=B.copy();old.place()
    # shifts of joints: sized by how the map stretches the head round each joint
    h=.4;size=np.stack([(warp.raw(J0+h*np.eye(3)[k])-warp.raw(J0-h*np.eye(3)[k]))/(2*h) for k in range(3)],2)+np.eye(3);par=np.array([Q[p] if p!=j else np.eye(3) for j,p in enumerate(old.parent)]);local=np.einsum('nji,njk,nkl->nil',par,size,par)
    V=old.value.copy()
    for i,o,(a,b,ni) in old.groups:
        if b<=a:continue
        M=src.value[a:b].reshape(len(o),ni);N=M.copy();byj={}
        for r,x in enumerate(o):
            if x%9<3:byj.setdefault(x//9,{})[x%9]=r
        for j,rows in byj.items():
            full=np.zeros((3,ni))
            for k,r in rows.items():full[k]=M[r]
            new=local[j]@full
            for k,r in rows.items():N[r]=new[k]
        V[a:b]=N.ravel()
    old.value=V
    lids=shut(old,src,blink_reach)
    # channels from the simplest to those that need many controls at once: each shape is what still misses
    order=[]
    def factors(i,seen=()): return {i} if i<old.raw else set().union(*[factors(f) for f in old.products[i][0]]) if i in old.products else set()
    for c,i in enumerate(old.shape_in):
        f=factors(int(i))
        if len(src.shapes[c][0]) and f:order.append((len(f),c,f))
        elif len(src.shapes[c][0]): old.shapes[c]=(src.shapes[c][0],src.shapes[c][1])
    order.sort();neck=[c for n,c,f in order if any('neck' in src.dna['raw'][k].lower() for k in f)]
    odd=[]
    for old_c in range(len(old.shapes)):
        if any(c==old_c for _,c,_ in order):old.shapes[old_c]=(np.zeros(0,int),np.zeros((0,3)))
    for k,(n,c,f) in enumerate(order):
        x=src.evaluate({i:1. for i in f});g=x[src.shape_in[c]]
        if g<.3:odd.append((c,round(float(g),3)));old.shapes[c]=src.shapes[c];continue
        S0=src.surface(x);touched=np.zeros(old.points,bool);touched[src.shapes[c][0]]=True
        A1,b1=old.blend(old.delta(x));P=old.shaped(x);i=np.where(touched)[0];want=S0[i]+warp.move(S0[i],i)
        for who,share,field in lids:
            if who&f:want=want+share[i][:,None]*(field(S0[i],i)-want)
        back=np.linalg.solve(A1[i],(want-b1[i])[...,None])[...,0]
        d=(back-P[i])/max(g,1e-6);big=np.linalg.norm(d,axis=1)>1e-5;old.shapes[c]=(i[big],d[big])
        if k%100==0:say(f'{k}/{len(order)} channels',flush=True)
    print('channels that their own controls do not open (kept as Epic made them):',[(old.dna['shape'][c],g) for c,g in odd])
    L=np.array([np.linalg.norm(d,axis=1).max() if len(d) else 0 for i,d in old.shapes])*10;L0=np.array([np.linalg.norm(d,axis=1).max() if len(d) else 0 for i,d in src.shapes])*10;w=np.argsort(L0-L)[:6]
    print('largest shapes, mm (carried, Epic):',[(old.dna['shape'][c],L[c].round(1),L0[c].round(1)) for c in w])
    return src,warp,order
def write(rig,out,like):
    out=Path(out);out.mkdir(parents=True,exist_ok=True)
    for f in Path(like).iterdir():
        if f.is_file():shutil.copyfile(f,out/f.name)
    dna=json.loads((out/'dna.json').read_text())
    def put(name,v): t=dna['array'][name][0];v=np.asarray(v).astype(t);v.tofile(out/(name+'.bin'));dna['array'][name]=[t,int(v.size)]
    put('joint.t',rig.t);put('group.value',rig.value)
    for m in range(MESHES):
        a,b=rig.first[m],rig.first[m+1];put(f'mesh{m}.position',rig.neutral[a:b]);ch,cn,at,de=[],[],[],[]
        for c,(i,d) in enumerate(rig.shapes):
            k=(i>=a)&(i<b)
            if k.any():ch.append(c);cn.append(int(k.sum()));at.append(i[k]-a);de.append(d[k])
        put(f'mesh{m}.shape.channel',ch);put(f'mesh{m}.shape.count',cn);put(f'mesh{m}.shape.at',np.concatenate(at) if at else []);put(f'mesh{m}.shape.delta',np.concatenate(de) if de else np.zeros((0,3)))
    (out/'dna.json').write_text(json.dumps(dna))
def compare(rig,truth,src,title):
    """same controls on both: distance of the surfaces, beside how far the control moves the skin"""
    n=rig.first[1];rows=[]
    face=[i for i,r in enumerate(rig.dna['raw']) if '.q' not in r and 'neck' not in r.lower()]
    for i in face:
        x=rig.evaluate({i:1.});a,b,c=[r.surface(x)[:n]-r.neutral[:n] for r in(rig,truth,src)];mv=np.linalg.norm(b,axis=1);k=mv>.02*1
        if not k.any():continue
        e=np.linalg.norm(a-b,axis=1)*10;e0=np.linalg.norm(c-b,axis=1)*10;rows.append((rig.dna['raw'][i].replace('CTRL_expressions.',''),mv.max()*10,np.sqrt((e[k]**2).mean()),e.max(),np.sqrt((e0[k]**2).mean()),e0.max(),np.sqrt((mv[k]**2).mean())*10))
    R=np.array([r[1:] for r in rows]);print(f'{title}: {len(rows)} controls alone at 1; skin that moves more than .2 mm')
    print(f'  move, root mean square          {np.sqrt((R[:,5]**2).mean()):.2f} mm\n  carried against Epic, rms        {np.sqrt((R[:,1]**2).mean()):.2f} mm, median of the largest {np.median(R[:,2]):.2f}, worst {R[:,2].max():.2f} ({rows[R[:,2].argmax()][0]})\n  the other person\'s moves as they are {np.sqrt((R[:,3]**2).mean()):.2f} mm, median of the largest {np.median(R[:,4]):.2f}, worst {R[:,4].max():.2f}')
    for r in sorted(rows,key=lambda r:-r[3])[:12]:print('   ',f'{r[0]:28} moves {r[1]:5.1f}  off rms {r[2]:.2f} most {r[3]:.2f}  (uncarried {r[4]:.2f}, {r[5]:.2f})')
    return rows
def rims(key='sophia'):
    m=json.loads((CLIP/f'sketches/assets/clip5/faces/{key}.json').read_text());out=[]
    raw=np.frombuffer((CLIP/f'sketches/assets/clip5/faces/{key}.bin').read_bytes(),'<f4',m['position'][1],m['position'][0]).reshape(-1,3)
    for r in m['rings'][:2]:
        r=np.array(r);x=raw[r];a,b=np.argmax(abs(x[:,0])),np.argmin(abs(x[:,0]));lo,hi=sorted((a,b));one,two=r[lo:hi+1],np.r_[r[hi:],r[:lo+1]];out.append((one,two) if x[lo:hi+1,1].mean()>raw[two][:,1].mean() else (two,one))
    return out,m['aperture']
def gaps(rig,name,pairs):
    x=rig.evaluate({rig.dna['raw'].index('CTRL_expressions.'+name):1.});p=rig.surface(x);from scipy.spatial import cKDTree
    up,lo=pairs;d,_=cKDTree(p[lo]).query(p[up]);return d*10,p
def contacts(rig,src):
    """shut lids and closed lips on the carried rig, beside Epic's own on the old head: gaps along the rim (mm), lids over the globe"""
    lid,lip=rims();globe=lambda r,p,side:(lambda c:np.linalg.norm(p-c,axis=1)*10)(r.neutral[r.first[4 if side==0 else 3]:r.first[5 if side==0 else 4]].mean(0))
    for side,s in((0,'R'),(1,'L')):
        for r,n in((src,'Epic, old head'),(rig,'carried')):
            g,p=gaps(r,'eyeBlink'+s,lid[side]);ids=np.concatenate(lid[side]);d=globe(r,p[ids],side);print(f'  eyeBlink{s} {n:15} gap upper to lower rim: median {np.median(g):.2f} largest {g.max():.2f} mm; rims from the middle of the globe {d.min():.2f} .. {np.median(d):.2f} mm')
def agree(rig,src):
    """how each expression moves the skin on the carried rig beside the old head"""
    n=rig.first[1];face=[i for i,r in enumerate(rig.dna['raw']) if '.q' not in r and 'neck' not in r.lower()];rows=[]
    for i in face:
        x=rig.evaluate({i:1.});a,b=[(r.surface(x)-r.neutral)[:n] for r in(rig,src)];m=np.linalg.norm(b,axis=1);k=m>.02
        if k.any():e=np.linalg.norm(a-b,axis=1)*10;rows.append((rig.dna['raw'][i][17:],m.max()*10,np.sqrt((e[k]**2).mean()),e.max()))
    rows.sort(key=lambda r:-r[3]);R=np.array([r[1:] for r in rows]);print(f'{len(rows)} controls at 1: moves on the new head differ from the old by {np.sqrt((R[:,1]**2).mean()):.2f} mm rms, median largest {np.median(R[:,2]):.2f}, worst {R[0,2]:.2f}');[print('   ',f'{a:28} moves {b:5.1f} differs rms {c:.2f} most {d:.2f}') for a,b,c,d in rows[:14]]
if __name__=='__main__':
    mode=sys.argv[1]
    if mode=='self':
        r=Rig(DUMP/sys.argv[2]);x=r.evaluate({r.dna['raw'].index('CTRL_expressions.jawOpen'):1.});p=r.surface(x);print(np.abs(r.surface(np.zeros(r.inputs))-r.neutral).max(),np.linalg.norm(p-r.neutral,axis=1).max()*10,'mm jaw open')
    if mode=='test':
        a,b=Rig(DUMP/sys.argv[2]),Rig(DUMP/sys.argv[3]);src,_,_=carry(a,b.neutral.copy());compare(a,b,src,f'{sys.argv[2]} carried to {sys.argv[3]}')
    if mode=='film':
        key,folder,out=sys.argv[2:5];rig=Rig(DUMP/key);sys.path.insert(0,str(CLIP/'sketches/tools/sets/likeness'));import form
        P=(form.head(key)['points']+np.fromfile(Path(folder)/f'{key}-form.bin','<f4').reshape(-1,3))*100
        if len(P)!=rig.points:raise SystemExit('other points')
        A=rig.neutral;f=rig.first;B=P.copy();skin=slice(0,f[1]);from scipy.spatial import cKDTree
        front=np.where(A[skin,2]>4)[0];tree=cKDTree(A[front])
        for m in(2,5,6,7,8):                                        # small parts go where the skin round them went
            i=np.arange(f[m],f[m+1]);d,k=tree.query(A[i],k=24);w=np.clip(1-(d/.6)**2,0,1)**2/(d**2+.0025);w=w+1e-9*(np.arange(24)==0);w/=w.sum(1)[:,None];B[i]=A[i]+((B[front]-A[front])[k]*w[...,None]).sum(1)
        src,warp,order=carry(rig,B,blink_reach=0.90 if key=='sophia' else None);contacts(rig,src);write(rig,DUMP/out,DUMP/key);agree(rig,src)

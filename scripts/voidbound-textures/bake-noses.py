# The far side of the noses, from paintings of the same heads from the front, in the light and colours of the first ones.
#   node scripts/voidbound-textures/nose-places.mjs PLACES
#   python3 scripts/voidbound-textures/bake-noses.py PLACES FRONTS
# FRONTS holds engineer.png, captain.png, pilot.png and hana.png: 724 units square, the head in the pose that
# js/voidbound/nose-paintings.mjs gives. Writes assets/voidbound/noses.webp, a column for each in that order.
import json, sys; from pathlib import Path; import numpy as np; from PIL import Image, ImageFilter
places,fronts=map(Path,sys.argv[1:3]); assets=Path(__file__).parents[2]/'assets/voidbound'
crew=Image.open(assets/'crew.webp').convert('RGB'); side=crew.height
who={n:crew.crop((side*k,0,side*(k+1),side)) for k,n in enumerate(('engineer','captain','pilot'))}; who['hana']=Image.open(assets/'hana.webp').convert('RGB')
K=3; HALF=66; N=2*HALF*K
def raster(P,tri,size,ox,oy,k):   # nearest triangle per pixel: index and barycentric weights
    zb=np.full((size,size),-1e9); idx=np.full((size,size),-1); bar=np.zeros((size,size,3)); X=(P[:,0]-ox)*k; Y=(P[:,1]-oy)*k; Z=P[:,2]
    for t,(a,b,c) in enumerate(tri):
        x0,x1=min(X[a],X[b],X[c]),max(X[a],X[b],X[c]); y0,y1=min(Y[a],Y[b],Y[c]),max(Y[a],Y[b],Y[c])
        if x1<0 or y1<0 or x0>size-1 or y0>size-1: continue
        d=(X[b]-X[a])*(Y[c]-Y[a])-(X[c]-X[a])*(Y[b]-Y[a])
        if abs(d)<1e-9: continue
        i0,i1,j0,j1=max(0,int(x0)),min(size-1,int(x1)+1),max(0,int(y0)),min(size-1,int(y1)+1); yy,xx=np.mgrid[j0:j1+1,i0:i1+1]
        w1=((xx-X[a])*(Y[c]-Y[a])-(X[c]-X[a])*(yy-Y[a]))/d; w2=((X[b]-X[a])*(yy-Y[a])-(xx-X[a])*(Y[b]-Y[a]))/d; w0=1-w1-w2; ok=(w0>=-1e-6)&(w1>=-1e-6)&(w2>=-1e-6); z=w0*Z[a]+w1*Z[b]+w2*Z[c]; s=(slice(j0,j1+1),slice(i0,i1+1)); ok&=z>zb[s]
        if ok.any(): zb[s][ok]=z[ok]; idx[s][ok]=t; bar[s][ok]=np.stack([w0,w1,w2],-1)[ok]
    return zb,idx,bar
def grab(im,x,y):
    a=np.asarray(im).astype(np.float32); k=a.shape[0]/724; x=np.clip(x*k-.5,0,a.shape[1]-1.01); y=np.clip(y*k-.5,0,a.shape[0]-1.01); i,j=x.astype(int),y.astype(int); u,v=(x-i)[...,None],(y-j)[...,None]; return (a[j,i]*(1-u)+a[j,i+1]*u)*(1-v)+(a[j+1,i]*(1-u)+a[j+1,i+1]*u)*v
def gauss(a,s):
    r=int(3*s); g=np.exp(-.5*(np.arange(-r,r+1)/s)**2); g/=g.sum(); f=lambda m,ax:np.apply_along_axis(lambda v:np.convolve(np.pad(v,r,'edge'),g,'valid'),ax,m); return f(f(a,0),1)
atlas=Image.new('RGB',(4*N,N))
for n,first in who.items():
    d=json.load(open(places/f'{n}.json')); take=fronts/f'{n}.png'; cx,cy=(v+HALF for v in d['area'][:2]); P=np.array(d['points']); T=np.array(d['indices']).reshape(-1,3); A,F=P[:,:3],P[:,3:]; ox,oy=cx-HALF,cy-HALF
    near=T[(np.abs(F[T].mean(1)[:,0]-cx)<HALF+12)&(np.abs(F[T].mean(1)[:,1]-cy)<HALF+12)&(F[T].mean(1)[:,2]>F[:,2].max()-150)]
    zb,idx,bar=raster(F,near,N,ox,oy,K); hit=idx>=0; at=np.zeros((N,N,3)); at[hit]=(A[near[idx[hit]]]*bar[hit][...,None]).sum(1)
    a0=A[near].reshape(-1,3); x0,y0=a0[:,0].min()-2,a0[:,1].min()-2; M=int(3*max(a0[:,0].max()-x0,a0[:,1].max()-y0))+8; za,_,_=raster(A,near,M,x0,y0,3)
    q=za[np.clip(((at[...,1]-y0)*3).round().astype(int),0,M-1),np.clip(((at[...,0]-x0)*3).round().astype(int),0,M-1)]; seen=hit&(at[...,2]>q-3)
    yy,xx=np.mgrid[0:N,0:N]; front=grab(Image.open(take).convert('RGB'),ox+(xx+.5)/K,oy+(yy+.5)/K); old=grab(first,at[...,0],at[...,1])
    # How much of the first painting a piece of this one covers: skin seen at a flat angle tells nothing about its colour.
    gx=np.gradient(at[...,0],axis=1)*K; gy=np.gradient(at[...,1],axis=0)*K; w=np.where(seen,np.clip((gx-.35)/.4,0,1)*np.clip(gy/.5,0,1),0.); L=lambda c:c@np.array([.3,.59,.11]); r=L(old)/np.maximum(L(front),6); md=np.median(L(old)[seen]); w*=(r>.45)*(r<1.35)*(L(old)>.35*md)*(L(old)<1.55*md)
    m=np.asarray(Image.fromarray((w*255).astype(np.uint8)).filter(ImageFilter.MinFilter(9))).astype(float)/255; lg=np.log((old+8)/(front+8)); num=np.zeros_like(lg); den=np.zeros((N,N))
    for s,share in ((13,1),(28,.05),(60,.002),(110,1e-5)): num+=share*np.stack([gauss(lg[...,c]*m,s) for c in range(3)],-1); den+=share*gauss(m,s)
    gain=np.exp(num/np.maximum(den,1e-12)[...,None]); out=np.clip((front+8)*gain-8,0,255); im=Image.fromarray(out.astype(np.uint8)); k=list(who).index(n); atlas.paste(im,(k*N,0))
    print(n,'gain',gain[seen].mean(0).round(2),'hidden share',round(1-seen[hit].mean(),2))
atlas.save(assets/'noses.webp',quality=88,method=6)

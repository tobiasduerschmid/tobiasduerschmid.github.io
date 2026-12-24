# The teeth and the shut lids of a painted face as relief maps for everybody.
#   python3 scripts/voidbound-textures/bake-face-parts.py TEETH.png LIDS.png
# Both are 2896 pixels square and show Sophia from the front: once with an open mouth, once with shut eyes. The
# measurements below are pixels of those paintings. Writes assets/voidbound/face-parts.webp, laid out as described in
# js/face-engine/face-parts.mjs.
import sys; from pathlib import Path; import numpy as np; from PIL import Image, ImageFilter
teeth_file,lids_file=sys.argv[1:3]
A=lambda f:np.asarray(Image.open(f).convert('RGB')).astype(np.float32)
def grab(a,x,y):
    i=np.clip(np.floor(x).astype(int),0,a.shape[1]-2); j=np.clip(np.floor(y).astype(int),0,a.shape[0]-2); u,v=(x-i)[...,None],(y-j)[...,None]; return (a[j,i]*(1-u)+a[j,i+1]*u)*(1-v)+(a[j+1,i]*(1-u)+a[j+1,i+1]*u)*v
def smooth(m,s): r=int(3*s)+1; g=np.exp(-.5*(np.arange(-r,r+1)/s)**2); g/=g.sum(); f=lambda q,ax:np.apply_along_axis(lambda v:np.convolve(np.pad(v,r,'edge'),g,'valid'),ax,q); return f(f(m,0),1)
L=lambda c:c@np.array([.3,.59,.11],np.float32); st=lambda a,b_,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b_-a),0,1)); out=np.zeros((384,512,3),np.float32); out[...,0]=127
teeth=A(teeth_file); CELL,H=48,72
for row,(bounds,edge,down) in enumerate((([1334,1364,1401,1442,1506,1571,1612,1645,1671],1532,-1),([1368,1395,1430,1466,1503,1541,1579,1611,1637],1609,1))):
    xs=np.interp((np.arange(8*CELL)+.5)/CELL,np.arange(9),bounds); hs=(np.arange(H)+.5)-12   # h: pixels from the bite into the gum
    X,Y=np.meshgrid(xs,edge+down*hs); c=grab(teeth,X,Y); l=L(c); red=(c[...,0]-c[...,1])/np.maximum(c[...,0],1)
    # Teeth are light and hardly red. The gum is red, the mouth behind the edges is dark.
    tooth=st(70,105,l)*st(.42,.30,red); solid=np.asarray(Image.fromarray((tooth*255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5))).astype(np.float32)/255
    first=np.array([np.argmax(np.convolve(solid[:,k]>.5,np.ones(5),'same')>=4) if (solid[:,k]>.5).sum()>8 else 26 for k in range(8*CELL)]).astype(np.float32); first=np.array([np.median(first[max(0,k-1):k+2]) for k in range(len(first))])
    # In this wide open mouth the front teeth stand far below their neighbours. Speech shows the row from closer to level: move each tooth towards the bite and take the point off the canines.
    want=[21,17,16.5,first[4*CELL-24],first[4*CELL+24],16.5,17,21] if row==0 else None
    if want:
        moved=[]
        for t in range(8):
            q=slice(t*CELL,(t+1)*CELL); low=np.percentile(first[q],8); soft=.6 if t in (1,6) else 1.; new=want[t]+np.minimum((first[q]-low)*soft,15); by=np.round(first[q]-new).astype(int)
            for k in range(CELL):
                x=t*CELL+k; src=np.clip(np.arange(H)+by[k],0,H-1); l[:,x]=l[src,x]; solid[:,x]=solid[src,x]; red[:,x]=red[src,x]
            first[q]=new
    cover=np.clip(np.arange(H)[:,None]+.5-first[None],0,1); gum=np.where(np.arange(H)[:,None]>first[None]+14,smooth(1-solid,1.2),0)*(red>.3)
    base=np.median(l[(solid>.8)&(np.arange(H)[:,None]>first[None]+6)]); out[row*H:(row+1)*H,:8*CELL]=np.stack([np.clip(l/base*127,0,255),cover*255,np.clip(gum,0,1)*255],-1); print('row',row,'median light',round(float(base)),'edge rows',first[::24].astype(int))
lids=A(lids_file)
line=[(np.array([1100,1120,1140,1160,1180,1200,1220,1240,1260,1280,1300,1320,1340,1360]),np.array([1021,1027.5,1031.5,1034.5,1037,1038.5,1039,1038.3,1036.3,1033.3,1029.3,1025.2,1021.8,1020.5]),1237.5,119.5),(np.array([1605,1620,1640,1660,1680,1700,1720,1740,1760,1780,1800,1820,1840,1860,1875]),np.array([1021,1020,1020,1021.3,1024,1027,1029.3,1030.2,1029.8,1028,1025,1021,1016,1008.5,1002]),1741,121)]
for e,(lx,ly,mid,half) in enumerate(line):
    u=((np.arange(256)+.5)/256*2-1)*1.25; v=np.arange(168)+.5-120; X=mid+u[None]*half+0*v[:,None]; Y=np.interp(X,lx,ly)+v[:,None]; l=L(grab(lids,X,Y)); im=Image.fromarray(l.clip(0,255).astype(np.uint8))
    skin=np.asarray(im.filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.MinFilter(9))).astype(np.float32); skin=smooth(skin,5); below=st(-2.5,1.5,v)[:,None]
    lash=np.clip((1-l/np.maximum(skin,1)-.10)/.62,0,1)*below*(1-st(40,47,v)[:,None]); ratio=np.clip(l/np.maximum(smooth(l,16),1),.6,1.5); ratio=1+(ratio-1)*(1-st(-9,-3,v)[:,None])
    out[160:328,256*e:256*e+256]=np.stack([ratio*127,lash*255,0*lash],-1)
Image.fromarray(out.clip(0,255).astype(np.uint8)).save(Path(__file__).parents[2]/'assets/voidbound/face-parts.webp',lossless=True,method=6)

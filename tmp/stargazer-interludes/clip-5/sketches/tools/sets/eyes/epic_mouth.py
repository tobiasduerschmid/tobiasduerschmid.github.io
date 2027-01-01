#!/usr/bin/env python3
"""Epic's teeth, gum and tongue maps for the player's mouth.
faces/mouth-uv.bin: float32 u, v for the 4,246 mouth points (24,049 to 28,294 of every head; Epic's own mesh, same order). Where Epic's chart is cut
through a point, the point keeps the place that most of its faces use; faces that then span the cut are listed as `torn` (inner side only).
faces/mouth-scan.jpg: T_Teeth_BaseColor (sRGB). faces/mouth-tilt.png: T_Teeth_Normal and half of T_Teeth_DetailNormal (Epic's strengths 1 and .5), x y.
  python3 sketches/tools/sets/eyes/epic_mouth.py"""
import json,numpy as np
from collections import Counter
from pathlib import Path
from PIL import Image
C=Path(__file__).resolve().parents[4]; D=C/'film/metahuman/export/sophia/rig/data'; T=C/'film/metahuman/export/shared/teeth'; F=C/'sketches/assets/clip5/faces'
c=np.fromfile(D/'teeth_lod0_mesh.corner.uint32','<u4').reshape(-1,3); at=np.fromfile(D/'teeth_lod0_mesh.face_at.uint32','<u4'); uv=np.fromfile(D/'teeth_lod0_mesh.uv.float32','<f4').reshape(-1,2)
at=at if at[-1]==len(c) else np.r_[at,len(c)]; use=[Counter() for _ in range(4246)]
for p,t,_ in c: use[p][t]+=1
pick=np.array([u.most_common(1)[0][0] for u in use]); P=np.fromfile(D/'teeth_lod0_mesh.position.float32','<f4').reshape(-1,3)
torn=[(a,b) for a,b in zip(at[:-1],at[1:]) if (np.abs(uv[pick[c[a:b,0]]]-uv[c[a:b,1]]).max()>.004)]
print('faces',len(at)-1,'torn',len(torn)); q=np.array([P[c[a:b,0]].mean(0) for a,b in torn]); print('torn faces y, z (cm)',np.percentile(q[:,1],[0,50,100]),np.percentile(q[:,2],[0,50,90,100]))
U=uv[pick].copy(); flag=np.zeros(4246,'<f4')
for a,b in torn: flag[c[a:b,0]]=1
np.c_[U,flag].astype('<f4').tofile(F/'mouth-uv.bin')
Image.open(T/'T_Teeth_BaseColor.png').convert('RGB').save(F/'mouth-scan.jpg',quality=93,subsampling=0)
n=np.asarray(Image.open(T/'T_Teeth_Normal.png').convert('RGB').resize((2048,2048)),float); d=np.asarray(Image.open(T/'T_Teeth_DetailNormal.png').convert('RGB').resize((2048,2048)),float)
xy=np.clip((n[...,:2]-127.5)+.5*(d[...,:2]-127.5),-127,127)+127.5; Image.fromarray(np.dstack([xy,np.full(xy.shape[:2],255.)]).round().astype('uint8')).save(F/'mouth-tilt.png',optimize=True)
for f in ('mouth-uv.bin','mouth-scan.jpg','mouth-tilt.png'): print(f,(F/f).stat().st_size)

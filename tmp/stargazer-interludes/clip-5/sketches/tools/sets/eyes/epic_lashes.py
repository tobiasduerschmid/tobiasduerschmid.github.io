#!/usr/bin/env python3
"""Epic's lash groom, fitted to this person's MetaHuman, as strands the player can carry: faces/<key>-lashes.bin.
Every lash is bound to the place on the lid's rim (ring points a, b and the share between them) nearest to its root on the head it was fitted to
(round 1 of the shape), so it follows every later shape step, blink and rig. Shape, length and width of the lash stay Epic's. Guides are left out.
Float32: [count, points], then per lash a, b, t, upper, side, out (0 nose to 1 temple), root's offset from the rim (3), then per point x, y, z from the root and width (metres).
  python3 sketches/tools/sets/eyes/epic_lashes.py sophia     from the clip-5 folder, 1 s"""
import json,sys,numpy as np
from pathlib import Path
key=sys.argv[1]; C=Path(__file__).resolve().parents[4]; F=C/'sketches/assets/clip5/faces'
m=json.load(open(F/f'{key}.json')); B=(F/f'{key}.bin').read_bytes()
head=np.frombuffer(B,'<f4',m['position'][1],m['position'][0]).reshape(-1,3)+np.fromfile(C/f'film/crew-check/form2/base/{key}-form.bin','<f4').reshape(-1,3)
z=np.load(next((C/f'film/metahuman/export/{key}/groom').glob('eyelashes-*.npz'))); c=z['counts']; at=np.r_[0,np.cumsum(c)[:-1]]; out=[]; N=12
for i,(s,n) in enumerate(zip(at,c)):
    if z['guide'][i]: continue
    p=z['points'][s:s+n].astype(float); w=z['width'][s:s+n].astype(float); best=(9,)
    for side,ring in enumerate(m['rings'][:2]):
        q=head[ring]
        for k in range(len(ring)):
            e=q[(k+1)%len(ring)]-q[k]; t=np.clip((p[0]-q[k])@e/max(1e-15,e@e),0,1); d=np.linalg.norm(p[0]-q[k]-t*e)
            if d<best[0]: best=(d,side,k,t,q[k]+t*e)
    _,side,k,t,foot=best; half=len(m['rings'][0])/2; pos=k+t; part=pos/half; upper=part>1; x=2-part if upper else part; o=x if side else 1-x
    if o<.32: continue                      # none grow over the last fifth beside the nose; there her lid was reshaped and Epic's hang loose
    root=(p[0]-foot)*(1 if upper else .6)     # lower rim: from the back edge to the lashes .9 mm (optical coherence tomography), Epic's stand 1.5 below ours
    a=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; u=np.linspace(0,a[-1],N); q=np.c_[[np.interp(u,a,p[:,j]) for j in range(3)]].T; ww=np.interp(u,a,w)
    out.append(np.r_[m['rings'][side][k],m['rings'][side][(k+1)%len(m['rings'][side])],t,upper,side,o,root,np.c_[q-p[0],ww].ravel()])
A=np.array(out,'<f4'); np.r_[np.array([len(A),N],'<f4'),A.ravel()].astype('<f4').tofile(F/f'{key}-lashes.bin')
for u in (1,0): k=A[:,3]==u; print('upper' if u else 'lower',k.sum(),'root off the rim mm',(np.linalg.norm(A[k,6:9],axis=1)*1e3).mean().round(2),'mean offset',(A[k,6:9].mean(0)*1e3).round(2),'out',A[k,5].min().round(2),A[k,5].max().round(2),'width µm',np.percentile(A[k][:,12::4]*1e6,[5,50,95]).round())

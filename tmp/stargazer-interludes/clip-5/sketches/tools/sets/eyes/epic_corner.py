#!/usr/bin/env python3
"""The mesh MetaHuman calls `cartilage` (the pink lining round the globe, with crescent fold and caruncle beside the nose) as triangles over the
points the player's heads already carry: points 33,459 to 33,844 of every head, in the order of Epic's own mesh (checked: correlation of x .999).
  python3 sketches/tools/sets/eyes/epic_corner.py      writes film/crew-check/eyes/r3/epic-parts/eye-corner.bin (uint16 triplets).
Not in the player: on the archetype's points the ring pokes out at the temple and lies behind the bag of the skin beside the nose; it fits with her own rig"""
import numpy as np
from pathlib import Path
C=Path(__file__).resolve().parents[4]; D=C/'film/metahuman/export/sophia/rig/data'
corner=np.fromfile(D/'cartilage_lod0_mesh.corner.uint32','<u4').reshape(-1,3)[:,0]; at=np.fromfile(D/'cartilage_lod0_mesh.face_at.uint32','<u4'); tri=[]
if at[-1]!=len(corner): at=np.r_[at,len(corner)]
for a,b in zip(at[:-1],at[1:]):
    f=corner[a:b]; tri+=[(f[0],f[k],f[k+1]) for k in range(1,len(f)-1)]
(np.array(tri)+33459).astype('<u2').tofile(C/'film/crew-check/eyes/r3/epic-parts/eye-corner.bin'); print(len(tri),'triangles')

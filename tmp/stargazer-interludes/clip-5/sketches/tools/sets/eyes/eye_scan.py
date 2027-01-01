#!/usr/bin/env python3
"""Packs Epic's scanned iris and white of the eye into one picture for the player: faces/eye-scan.png, 2048 x 1024, no colour space.
Left tile, iris (rim at .467 of the tile, pupil at .13): red = brightness of the fibres against their ring's mean (.5 = mean), green and
blue = tilt x (right) and y (up) of T_Iris_A_N, which belongs to the pattern of T_Iris001_01_D (correlation of their fine structure .78).
Right tile, white seen along the axis (edge of the cornea at .165, Epic's `Cornea Size`): sRGB colour divided by the white at the centre, times .8.
  python3 sketches/tools/sets/eyes/eye_scan.py        from the clip-5 folder, 2 s"""
import numpy as np
from pathlib import Path
from PIL import Image
C=Path(__file__).resolve().parents[4]; E=C/'film/metahuman/export/shared/eye'
D=np.asarray(Image.open(E/'T_Iris001_01_D.png').convert('RGB'),float).mean(2); N=np.asarray(Image.open(E/'Iris/T_Iris_A_N.png').convert('RGB'),float)
y,x=np.mgrid[0:1024,0:1024]; r=np.hypot(x-511.5,y-511.5)/1024; bins=np.clip((r*200).astype(int),0,140)
mean=np.array([D[bins==b].mean() if (bins==b).any() else 1 for b in range(141)]); mean=np.convolve(np.pad(mean,8,'edge'),np.ones(17)/17,'valid')
level=D/np.maximum(8,mean[bins]); iris=np.dstack([np.clip(level*127.5,0,255),N[...,0],255-N[...,1]])     # DirectX green points down
S=np.asarray(Image.open(E/'T_EyeSclera_D.png').convert('RGB').resize((1024,1024),Image.LANCZOS),float); white=S[470:554,470:554].mean((0,1))
sclera=np.clip(S/white*.8*255*(1),0,255)
out=C/'sketches/assets/clip5/faces/eye-scan.png'; Image.fromarray(np.hstack([iris,sclera]).round().astype('uint8')).save(out,optimize=True); print(out,out.stat().st_size)

"""The lived-in side of the galley, across the table from the service wall."""
from math import cos, sin, pi

import numpy as np
from studio import cells


def tendril(s,at,seed):
    for i in range(4):
        angle=i*2.39+seed
        r=np.linspace(0,1,13)
        k=.096+.057*sin(seed+i)
        path=np.array(at)+np.stack([k*r*cos(angle),.31*r-.18*r**2+.07*r*sin(seed*i),k*r*sin(angle)],-1)
        s.tube('Shoot','Ivy',path,.0037-.002*r,count=6)
        for j in range(3,13):
            yaw=angle+2.39*j
            t=np.linspace(0,1,10).reshape(-1,1)
            v=np.linspace(-1,1,7)
            side=np.sin(t*pi)**.68*v
            leaf=path[j]+np.stack([t*.059*cos(yaw)-.019*side*sin(yaw),
                t*.043-.036*t**2+.013*abs(side)**1.5+.042*t*cos(.42*j),
                t*.059*sin(yaw)+.019*side*cos(yaw)],-1)
            faces=cells(10,7,False)
            s.mesh('Leaf','Ivy' if j%2 else 'Leaf',leaf,np.concatenate([faces,faces[:,::-1]]))


def throw(s):
    # A single run of cloth across the seat and down the front in soft folds.
    u,v=np.meshgrid(np.linspace(0,1,61),np.linspace(0,1,43),indexing='ij')
    wave=.013*np.sin(38*v+u*2.3)+.016*np.sin(16*v-u*1.4)+.007*np.sin(70*v+u*4)
    t=np.minimum(1,u*1.39)
    d=np.maximum(0,(u-.633)*2.71)
    cloth=np.stack([2.71-.522*t+.092*d-wave*d,.67+.069*(1-t)-.501*d**1.42+wave,
        1.395+.582*v-.17*u+.017*np.sin(u*13+v*8)],-1)
    s.mesh('Woven blanket','Slub',cloth,cells(61,43,False)[:,::-1])
    for j in [2,4,36,39]:
        s.tube('Woven stripe','Binding',cloth[:,j,:],.0038,count=5)
    for j in range(43):
        p=cloth[-1,j]
        s.tube('Fringe','Slub',[p,p+[.002,-.018,.002],p+[.001*cos(j),-.047+.009*sin(j),.008*sin(j)]],
               .0016,count=5)


def keepsake(s,y,z,w,h):
    # A set of tiny lacquered seascapes, seen through luminous cabinet glass.
    s.bar('Print • frame','Satin brass',[2.737,y,z],(.031,h+.016,w+.016))
    s.bar('Print • mount','Cabin linen',[2.718,y,z],(.009,h+.005,w+.005))
    s.bar('Print • air','Dusk',[2.712,y,z],(.006,h*.91,w*.91))
    s.bar('Print • sea','Ink',[2.708,y-h*.21,z],(.004,h*.42,w*.91))
    for index in range(15):
        a=.85*index/14-.425
        crest=h*(.076+.091*sin(1.4+index*.31+z*6)+.013*sin(index))
        s.bar('Print • mountain','Ink',[2.706,y+crest*.5-.006,z+w*a],(.004,abs(crest)+.012,w*.061))
    s.globe('Print • sun','Cabin linen',[2.705,y+.258*h,z+.177*w],[.003,.054*h,.054*h],count=16)


def living_quarters(s):
    s.group('15 • Bench')
    s.material('Ink',0x1c2e46,rough=.57)
    s.material('Dusk',0xd38d60,rough=.51,light=.076)
    s.material('Ivy',0x285834,rough=.54,grain=580)
    s.material('Leaf',0x619451,rough=.51,grain=510)
    s.bar('Seat base','Night alloy',[2.513,.291,.435],(.552,.567,3.247),radius=.049)
    for i in range(4):
        z=-.747+i*.784
        s.bar('Bench seat','Quilt',[2.502,.576,z],(.561,.124,.76),radius=.053)
        s.bar('Bench back','Quilt',[2.732,.833,z],(.098,.429,.75),radius=.043)
        for j in range(6):
            s.bar('Channel','Slub',[2.688,.844,z-.315+.127*j],(.042,.32,.124),radius=.02)
        s.bar('Locker','Blue alloy',[2.234,.315,z],(.044,.317,.677),radius=.022)
        s.bar('Handle','Clear steel',[2.205,.386,z],(.02,.023,.156))
    s.bar('Shelf','Night alloy',[2.73,1.137,.574],(.315,.093,2.919),radius=.033)
    s.bar('Tray rim','Clear steel',[2.575,1.193,.574],(.017,.037,2.919))
    for j,mat in enumerate(['Quilt','Cord • supply','Night alloy','Binding','Slub']):
        h=.238+.073*cos(j*4.06)
        z=.347+j*.058
        s.bar('Book • cover',mat,[2.704,1.18+h/2,z],(.176,h,.051))
        s.bar('Book • deckle','Cabin linen',[2.718,1.18+h/2,z],(.146,h-.011,.044))
        for f in [.227,.676,.728]:
            s.bar('Book • band','Satin brass',[2.614,1.183+h*f,z],(.007,.009,.047))
    for j in range(2):
        p=np.array([2.704,1.184,.884+.233*j])
        s.turn('Hydroponics','Worn ivory',p,[(0,0),(.057,0),(.069,.021),(.075,.099),
            (.076,.123),(.069,.127),(.065,.127),(.063,.112),(0,.116)],count=36)
        tendril(s,p+[0,.113,0],j*2.85)
    s.bar('Garden canopy','Blue alloy',[2.731,1.668,1.003],(.251,.037,.616),radius=.018)
    s.bar('Garden tube','Cold white',[2.707,1.648,1.003],(.057,.011,.511))
    s.light('Sprout light',[2.651,1.606,1.003],0xffe1a1,.67,.051,.101,aim=[2.77,1.27,1.04])
    for j in range(3):
        keepsake(s,1.47+.041*cos(4.27*j),1.49+.252*j,.204,.154+.069*j)
    throw(s)

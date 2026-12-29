"""Short central post, reels, four lenticular booms and articulated tip fittings."""
import numpy as np
from atelier import Surface, ring, section, unit, Z
from canopy import HANG, WIDTH, TAU, CUTOUT, basis, on_sheet


def pedestal(iron,bright,joints,lamps):
    path=np.array([[131.,1.82],[132.,2.28],[134.,2.04],[135.,1.42],[141.,1.62],
                   [144.,1.85],[145.,2.24],[147.,2.62],[148.,2.58],[150.,3.49],
                   [153.,5.21],[157.,7.13],[159.,8.98],[HANG,9.03],[HANG+4.,7.9],
                   [HANG+5.,2.82],[HANG+5.9,1.84],[HANG+6.4,.1]])
    z,r=path.T
    iron.grid(ring(r[:,None],z[:,None],np.arange(64)*TAU/64),closed=True)
    for level,radius in path[1:-1]:
        bright.hoop(Z*level,Z,radius+.04,.112,segments=64,sides=6)
    for i in range(12):
        angle=i*TAU/12
        line=ring(r[:-1]+.14,z[:-1],angle+.18*(z[:-1]-131.)/32.)
        joints.cord(line,.185,side=ring(1.,0.,angle))
        for offset in [-1.,1.]:
            iron.cord([ring(1.96,134.,angle),ring(5.48,154.,angle+.12*offset),
                       ring(11.2,161.,angle+.17*offset)],.15,sides=8)
        lamps.bead(ring(8.55,HANG+3.9,angle),.29,axis=Z,sides=8)
    return Z*HANG


def cleat(joints,bright,tip,at):
    across=unit(tip-at)
    pole=unit(np.cross(across,Z))
    # A tiny swivel and pair of short tension adjusters at each membrane
    # corner. Nothing is suspended from lines to the hull.
    joints.hoop(at,pole,.69,.21,sides=7)
    bright.hoop(at,pole,.855,.072,sides=5)
    joints.bead(tip,.77,axis=pole,sides=10)
    for hand in [-1.,1.]:
        offset=hand*pole*.29
        p=at+offset+across*.52
        q=tip+offset-across*.33
        mid=(p+q)*.5
        joints.cord([q,mid],.221,sides=9)
        bright.cord([p,mid,q],.133,sides=8)
        bright.hoop(mid,across,.23,.059,sides=5)


def roll(edge,root,iron,bright,joints,lamps):
    axis,width=basis(edge)
    centre=root+axis*12.15
    drum=np.array([-3.34,-2.94,-2.36,2.36,2.94,3.34])
    iron.cord(centre+drum[:,None]*width,[1.01,3.27,2.78,2.78,3.27,1.01],sides=32,side=axis)
    for side in [-1,1]:
        for level,radius in [(2.93,3.35),(3.23,1.13)]:
            bright.hoop(centre+width*side*level,width,radius,.128,segments=44)
        for k in range(12):
            phi=k*TAU/12
            tip=centre+width*side*2.97+(axis*np.cos(phi)+Z*np.sin(phi))*2.96
            joints.cord([centre+width*side*3.12,tip],.077,sides=6)
            lamps.bead(tip,.124,sides=6)
    for t in [-1.,1.]:
        p=root+axis*7.+width*t*3.
        q=root+axis*16.+width*t*1.91
        joints.cord([p,centre+width*t*3.53,q],.57)
        bright.cord([p+Z*.69,centre+width*t*3.59+Z*.75,q+Z*.65],.19)
    for k in range(6):
        pos=centre+axis*(3.7+.84*k)
        iron.hoop(pos,axis,1.66,.223)
        bright.hoop(pos,axis,1.86,.093)


def boom(edge,root,carbon,joints,bright,lamps):
    axis,side=basis(edge)
    along=np.array([14.,20.,28.,41.,193.,WIDTH-14.,WIDTH-6.,WIDTH])
    width=np.array([1.54,1.54,1.41,1.38,1.23,.89,.96,.93])
    path=root+along[:,None]*axis
    # A closed double tube recovers a stiff lens-shaped cross section when
    # released from its reel. Its longitudinal flanges catch the star.
    carbon.cord(path,width,sides=18,side=Z,flatten=.67)
    for sign in [-1.,1.]:
        flange=path+width[:,None]*side*sign
        bright.cord(flange,.115,sides=6,side=Z,flatten=.51)
    for j in [25.,36.,CUTOUT+7.3,WIDTH-16.,WIDTH-9.,WIDTH-6.,WIDTH-2.6]:
        centre=root+j*axis
        r=np.interp(j,along,width)
        joints.cord([centre-axis*.93,centre+axis*.93],r+.22,sides=12,side=Z,flatten=.72)
        for t in [-1.,1.]:
            bright.hoop(centre+t*.9*axis,axis,r+.23,.13,sides=6)
    wrist=root+axis*(WIDTH-5.)
    for sign in (-1,1):
        bar=side*sign
        q=wrist+bar*2.2
        joints.cord([wrist-axis*7.,q,wrist+axis*3.],.32,sides=8)
        lamps.bead(q,.37,axis=bar,long=1.22,sides=10)
        quadrant=edge if sign>0 else (edge-1)%4
        end=0. if sign>0 else 1.
        cleat(joints,bright,q,on_sheet(quadrant,end,1.))
        pin=root+axis*(CUTOUT+7.3)+bar*1.58
        cleat(joints,bright,pin,on_sheet(quadrant,end,0.))
    for stop in [32.,CUTOUT+7.3,WIDTH-1.23]:
        lamps.bead(root+axis*stop+Z*1.64,.31,axis=Z,sides=10)


def mechanism():
    group=section('02   /   Corner booms and deployment reels')
    iron,bright,joints,lamps,carbon=(Surface() for _ in range(5))
    root=pedestal(iron,bright,joints,lamps)
    for k in range(4):
        roll(k,root,iron,bright,joints,lamps)
        boom(k,root,carbon,joints,bright,lamps)
    return [
        iron.finish(group,'Reels and load-bearing collar','Oxide'),
        bright.finish(group,'Flanges and bearings','Polish'),
        joints.finish(group,'Post, pivots and corner cleats','Old bronze'),
        lamps.finish(group,'Telltales','Work lights'),
        carbon.finish(group,'Four lenticular booms','Carbon composite')]

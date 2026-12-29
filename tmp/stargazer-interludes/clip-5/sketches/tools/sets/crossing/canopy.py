"""Four quadrants of aluminised film on deployable booms, in metres.

A large fictional extrapolation of the NASA Langley four-quadrant design.
The load paths, in-plane batten strips and centre relief follow the hardware.
A hull this size and the interstellar trajectory are the film's invention.
"""

import numpy as np

from atelier import Surface, ring, section, Z

TAU = 2*np.pi
HANG = 164.
WIDTH = 2180.  # centre to each tip; opposite corners span 4.36 km
CUTOUT = 51.
CLEARANCE = 6.4
FILM = 'Deposited aluminium'
TAPE = 'Reinforcement tape'


def basis(edge):
    angle = np.pi*.5*edge
    return ring(1., 0., angle), ring(1., 0., angle+np.pi*.5)


def height(x, y, edge):
    # Longitudinal pack folds intersect transverse ones. Concentrate shorter
    # ridges near each load point. A half-metre rise over kilometres is flat
    # to the eye. The changing angle of the highlights reveals the tension.
    fan = 0.
    for u, v in [(x, y), (WIDTH-x, y), (x, WIDTH-y)]:
        d = np.hypot(u, v)
        fan += np.sin(28*np.arctan2(v, u)+.015*d+edge)*np.exp(-d/367.)
    folds = .123*np.sin((x-y)*.078+.22*np.sin(x*.026)+edge)
    folds += .081*np.sin((x+y)*.13+.73*np.cos(y*.017+edge))
    compression = .092*np.sin(x*.058+edge)*np.cos(y*.039+edge)
    pressure = .56*np.sin(x*np.pi/WIDTH)*np.sin(y*np.pi/WIDTH)
    return HANG+folds+compression+pressure+.27*fan


def on_sheet(edge, t, radial):
    # Every quadrant is an independent triangle, truncated at the spacecraft.
    # Relieve all three edges by a shallow curve between their attachment pins.
    f = t*4*(1-t)
    radius = CUTOUT+radial*(WIDTH-CUTOUT-17.4)-f*(7+28*radial**2)
    offset = CLEARANCE+4*radial*(1-radial)*9.6
    x, y = np.asarray(radius*(1-t)+offset), np.asarray(radius*t+offset)
    a, b = basis(edge)
    return x[..., None]*a+y[..., None]*b+height(x, y, edge)[..., None]*Z


def cloth(edge):
    sheet = Surface()
    # A few extra rows close to the hub keep the tiny ripples round the
    # central pins. The live edition removes coplanar triangles after packing.
    t = np.linspace(0., 1., 281)
    radial = np.linspace(1., 0., 229)[:, None]**1.26
    sheet.grid(on_sheet(edge,t,radial))
    return sheet


def perimeter(edge, binding, trim):
    along = np.linspace(0.,1.,281)
    outward = np.linspace(0.,1.,229)**1.26
    for border in [on_sheet(edge,along,0.),on_sheet(edge,along,1.),
                   on_sheet(edge,0.,outward),on_sheet(edge,1.,outward)]:
        binding.cord(border,.87,sides=6,side=Z,flatten=.16)
        trim.cord(border+.14*Z,.106,sides=5,side=Z)
    # Multiple joined rolls form a long strip. Most welds are subpixel, but
    # every wide reinforcement band has real geometry on both faces.
    a,b=basis(edge)
    u=np.linspace(0.,1.,119)
    for n in range(1,19):
        reach=n/19
        end=1.-reach
        origin=CLEARANCE+10.4
        x=origin+u*end*(WIDTH-82.)
        y=np.full_like(x,origin+reach*(WIDTH-82.))
        land=x[:,None]*a+y[:,None]*b+height(x,y,edge)[:,None]*Z
        binding.cord(land,.41,sides=5,side=Z,flatten=.23)


def repair(edge, at, span, angle, patch, lip):
    # A repair is a bonded foil patch with a feathered perimeter.
    a,b=basis(edge)
    u=np.linspace(-1.,1.,26)
    centre, side = np.cos(angle),np.sin(angle)
    x,y=np.meshgrid(u*span[0],u*span[1])
    x,y=at[0]+x*centre-y*side,at[1]+x*side+y*centre
    p=x[:,:,None]*a+y[:,:,None]*b+height(x,y,edge)[:,:,None]*Z
    for sign in [-1.,1.]:
        panel=p+sign*.139*Z
        patch.grid(panel)
        for path in [panel[0],panel[-1],panel[:,0],panel[:,-1]]:
            lip.cord(path,.113,sides=5,side=Z,flatten=.6)


def sail():
    group=section('01   /   Four independent membranes')
    binding, trim, patch = Surface(), Surface(), Surface()
    leaves=[]
    for k in range(4):
        leaves.append(cloth(k).finish(group,f'Quadrant   {k+1}',FILM))
        perimeter(k,binding,trim)
    for k,at,span,angle in [(0,(252.,111.),(19.,8.),.24),
                            (0,(840.,312.),(27.,12.),-.28),
                            (3,(341.,171.),(11.,7.),.57),
                            (2,(345.,1148.),(22.,18.),-.16)]:
        repair(k,at,span,angle,patch,trim)
    return [*leaves,
        binding.finish(group,'Edge tapes and joined strips',TAPE),
        trim.finish(group,'Crimped borders','Polish'),
        patch.finish(group,'Cold-welded repairs','Splice foil')]

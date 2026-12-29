"""A planted evening and the wild coast. A single scene collection holds what survives unchanged."""
import numpy as np
from numpy import sin, pi
from lotus import Lotus, HERO, NEAR, BED, FAR
from sand import level, scatter
from stage import create_scene, light, lens, named_group, place
from supper import lay

FOREGROUND, FRONT, MIDDLE, DISTANCE = 'Portrait','First ripple','Field','Beyond'
DETAIL = {FOREGROUND:HERO, FRONT:NEAR, MIDDLE:BED, DISTANCE:FAR}


def breed(library, material):
    for tier, detail in DETAIL.items():
        for i in range(3):
            flower = Lotus(88+i*9,detail=detail)
            flower.pitch = [.55, .25, .44][i]
            flower.spin = [-.42,.37,.09][i]
            library.add(f'{tier} {i}',flower.grow(),material,bundle='flowers')
    for i in range(2):
        plant = Lotus(471+i,kind=11,age=9,detail=NEAR if i==0 else BED)
        library.add(f'Coral {i}',plant.grow(),material,bundle='flowers')


def ranked(x,z):
    """Hero details follow distance from the probe and the profile camera's possible paths."""
    close = min(np.hypot(x-1.5,z+1.),np.hypot(x+2.15,z-.95))
    if close<.96:
        return FOREGROUND
    if close<3.65:
        return FRONT
    if close<8.42:
        return MIDDLE
    return DISTANCE


def settle(library,group,plant,x,z,rng,*,size,yaw,lean):
    at = place(x, level(x,z)-.009, z)
    tilt = (rng.uniform(-.17,.10)*lean,rng.uniform(-.26,.24)*lean,yaw)
    width = rng.uniform(.88,1.06)*size
    library.instance(group,plant,at,scale=(width,width,rng.uniform(.84,1.16)*size),rotation=tilt)


def keepers(library, scene):
    random = np.random.default_rng(845)
    white = named_group(scene,'44 | Seven years')
    closed = named_group(scene,'44 | Eleven years')
    for row in range(10):
        for s in range(-19,20):
            x = s*.692+random.uniform(-.16,.16)+.34*(row%2)
            z = 2.29-.92*row-.018*x*x+.19*sin(x*.6)+random.uniform(-.13,.13)
            name = f'{ranked(x,z)} {random.integers(0,3)}'
            size = random.uniform(.68,1.03)
            yaw = random.uniform(-1.5,1.5)
            if row%3==1:
                name = 'Coral 0' if abs(x)<4 and z>-.85 else 'Coral 1'
                size *= .8
            group = closed if row%3==1 else white
            settle(library,group,name,x,z,random,size=size,yaw=yaw,lean=.52)


def wild(library, scene):
    rng = np.random.default_rng(164)
    zones = {tier:named_group(scene,'66 | '+tier) for tier in DETAIL}
    for row in range(-34,16):
        for j in range(-35,36):
            x = .374*j + .18*(row%2) + rng.uniform(-.107,.107)
            z = .41*row + .37*sin(.47*x+row*.4) + rng.uniform(-.125,.125)
            if abs(x)<10.4 and abs(z + 12.3 - 3.4*(x/9.58)**2)<1.3:
                continue
            if rng.random()<.081:
                continue
            tier = ranked(x,z)
            name = f'{tier} {rng.integers(0,3)}'
            size = rng.uniform(.434,.88)*(.97+.18*sin(.6*x+z*1.1))
            yaw = rng.uniform(-pi,pi)
            settle(library,zones[tier],name,x,z,rng,size=size,yaw=yaw,lean=1.32)


def illumination(scene):
    optics = named_group(scene,'44 | Something bright above')
    lens(scene,optics,(4.74,4.11,3.70),(.48,2.31,-7.04),fov=44.4,aperture=.35,focus=10.14)
    lens(scene,optics,(-6.21,2.07,3.5),(1.85,2.14,-7.96),fov=45.,aperture=.26,focus=11.95,main=False)
    light(optics,'Last dusk',(-7.,8.,-16.),kind='SUN',target=(.4,1.,-6.),tint=(.68,.44,1.),intensity=.51)
    light(optics,'First light',(5.5,19.4,-14.6),kind='SPOT',target=(-.52,2.6,-4.84),
          tint=(.76,.903,1.),intensity=5621.,wide=.182,edge=.63,shadow=2048,size=.23)
    light(optics,'Second light',(-6.,19.1,-13.45),kind='SPOT',target=(-6.1,1.1,-8.4),
          tint=(.69,.831,1.),intensity=3645.,wide=.142,edge=.68,shadow=1024,size=.18)
    light(optics,'Third light',(11.8,16.,-8.3),kind='SPOT',target=(5.63,.69,-8.9),
          tint=(.77,.91,1.),intensity=3046.,wide=.097,edge=.76,shadow=1024,size=.15)


def probe(scene):
    optics = named_group(scene,'66 | The probe turns back')
    lens(scene,optics,(2.08,3.60,3.29),(-.05,0.,-3.98),fov=48.4,aperture=.226,focus=5.47)
    lens(scene,optics,(-3.5,1.68,3.4),(.56,.45,-2.5),fov=46.,aperture=.162,focus=4.12,main=False)
    light(optics,'Probe lens',(-1.7,4.7,4.64),kind='SPOT',target=(1.3,.7,-6.8),
          tint=(.59,.75,1.),intensity=292.,wide=.628,edge=.86,shadow=2048,size=.116)


def gathering(library, materials):
    evening = create_scene(44,(.012,.025,.123))
    after = create_scene(66,(.00091,.00235,.0048))
    beach = scatter(library,evening,materials)
    after.collection.children.link(beach)
    lay(library,evening,after)
    breed(library,materials['flower'])
    keepers(library,evening)
    wild(library,after)
    illumination(evening)
    probe(after)

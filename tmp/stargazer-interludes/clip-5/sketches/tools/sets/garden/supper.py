"""One long table, grown in an arc. The plates stay put when the city empties."""
import numpy as np
from mathutils import Vector
from numpy import cos, sin, pi
from sculpt import Sculpt, axis, mix, patch, xyz
from stage import ORIGIN, light, make_material, named_group
from practicals import rake

TABLE = .62
CENTRE = 12.3
LAMP_STATIONS = (-.90, -.60, -.30, 0., .30, .60, .90)
METAL = (.46, .207, .037)
WEAR = (.056, .095, .078)


def arc(s, side=0., up=0.):
    """Blender coordinates measured from the calendar. Positive side faces the lens."""
    yaw = np.arctan2(6.8*s, 9.58)
    return xyz(9.58*s - side*sin(yaw), CENTRE-3.4*s*s - side*cos(yaw), TABLE+up)


def patina(t, scale=1.):
    grain = .52+.31*sin(t*37.*scale)+.11*cos(t*92.)+.06*cos(t*263.)
    return mix(WEAR, METAL, grain)


def tabletop():
    top, veins = Sculpt(), Sculpt()
    # Rounded ends grow out of the cross-section, tapering into two curved lips.
    t, v = patch(260, 72, True)
    s = 2*t-1
    cap = np.sqrt(np.maximum(.0001, 1.-s**30))
    profile = cos(2*pi*v)
    side = 1.16*profile*cap
    high = -.087 + .087*np.sign(sin(2*pi*v))*np.abs(sin(2*pi*v))**.31
    high += .009*np.cos(34*pi*t)*v**2+.044*profile**12
    surface = arc(s,side,high)
    polish = .51+.29*sin(v*128+sin(s*20.)*.65)+.16*cos(s*135+v*3.)
    shell = mix((.018,.043,.049), (.164,.298,.218),polish)
    top.surface(surface,mix(shell, METAL,profile**12*.84),wrapped=True)
    t = np.linspace(-.971,.971,193)
    width = np.sqrt(1.-t**30)
    for sign in (-1.,1.):
        for outer in (.82, .98, 1.13):
            y = sign*(outer+.024*cos(54*t))*width
            z = .017*(outer-.82)*3.2 + .0019*sin(t*42.)
            veins.tube(arc(t,y,z),.008+.008*(outer-.82),patina(t,outer)[:,None],sides=8,ref=(0.,0.,1.))
        for n in range(2):
            rail = arc(t, sign*1.15*width, -.116+.052*sin(93.*t+n*pi))
            veins.tube(rail,.016,patina(t,n+.2)[:,None],sides=9,ref=(0.,0.,1.))
    return top, veins


def stem():
    support = Sculpt()
    t, theta = patch(31, 42, True)
    section = 2*pi*theta
    radius = .115+.345*(t**4+(1.-t)**6)
    radius *= 1.+.21*cos(section*7+t*6.)
    support.surface(xyz(radius*cos(section), radius*sin(section), -2.3+2.18*t),
                    mix(WEAR,METAL,.58+.33*sin(section*7+6.*t)),wrapped=True,outward=-1)
    t = np.linspace(.02,1.,24)
    for j in range(7):
        sweep = 2*pi*j/7 + .78*t
        spine = axis(sweep)*(.10+.23*(1.-t)**3+.68*t**4+.13*sin(t*pi))[:,None]
        spine[:,2] = -2.17+2.063*t
        support.tube(spine,.033+.048*t**4+.063*(1.-t)**4,patina(t)[:,None],sides=8)
    return support


def dish():
    bowl = Sculpt()
    t,v = patch(26,58,True)
    r = .046+.219*sin(pi*t)**.82
    a = 2*pi*v
    rim = sin(pi*t)**6
    y = .154*rim + .042*t + .017*cos(7*a)*rim
    r *= 1.+.051*cos(7*a+.32)
    p = xyz(1.06*r*cos(a),.84*r*sin(a),y)
    glaze = mix((.025,.19,.186),(.75,.594,.312),np.minimum(1.,t*1.72))
    color = mix(glaze, (.97,.896,.728),np.clip((t-.54)*4.,0.,1.))
    bowl.surface(p,mix(color, METAL, .98*np.exp(-850.*(t-.50)**2)),wrapped=True,outward=-1)
    disc=np.stack((p[-1],p[-1]*np.array([.001,.001,1.])))
    bowl.surface(disc, (.9,.76,.61),wrapped=True,outward=-1)
    return bowl


def meal(seed):
    meal = Sculpt()
    random = np.random.default_rng(seed)
    for i in range(13):
        t,v = patch(8,4)
        turn = i*2.4
        radius = random.uniform(.087,.21)*t
        y = .08+random.uniform(.14,.235)*t-.034*t*t
        leaf = xyz(radius*cos(turn),radius*sin(turn),y)
        leaf += axis(turn+pi/2)*(.04*(2*v-1)*sin(pi*t)**.58)[...,None]
        tint = random.choice([(.098,.329,.16),(.41,.63,.131),(.57,.17,.027)])
        meal.surface(leaf,mix((.016,.057,.019),tint,t),mask=(0,1,0))
    for i in range(12):
        p = axis(i*2.4)*random.uniform(.02,.136)
        p[2]=random.uniform(.165,.241)
        r = random.uniform(.026,.047)
        tint = random.choice([(.88,.106,.019),(.34,.058,.062),(.914,.492,.062)])
        meal.bead(p,(r,r,.98*r),tint,sides=10,steps=5)
    return meal


def drift():
    """Thin sediment follows the actual lacquer surface and catches behind the ridges."""
    drift = Sculpt()
    t,v = patch(356,55)
    s = 1.94*t-.97
    cap = np.sqrt(np.maximum(.0001,1.-s**30))
    section = .041 + .435*v
    profile = cos(2*pi*section)
    high = -.087 + .087*sin(2*pi*section)**.31 + .044*profile**12
    high += .009*cos(17*pi*(1+s))*section**2
    weight = .34 + .21*sin(57*s+9*v)+.13*sin(92*s-18*v)+.24*cos(v*43-s*94)
    weight += .11*cos(177.*s-v*.56)+.065*sin(89.*v+387.*s)
    grain = .34+.32*weight+.12*cos(361*s+v*56)
    high += .022*weight - .0013
    drift.surface(arc(s,1.16*profile*cap,high),mix((.14,.112,.061),(.61,.57,.458),grain))
    return drift


def sediment():
    """A low mound of sand in the now empty scallop shells."""
    silt = Sculpt()
    t,v = patch(16,36,True)
    a = v*2*pi
    r = .224*t
    depth = .061+.011*t+.007*cos(a*3)*t+.004*sin(14*t+8*a)*t
    point = xyz(r*cos(a)*1.06,r*sin(a)*.84,depth)
    tint = .39+.23*sin(7*t+6*a)+.11*cos(51*t+4*a)
    silt.surface(point,mix((.34,.21,.076),(.65,.61,.52),tint),wrapped=True)
    return silt


def luminaire():
    cage, pearl = Sculpt(), Sculpt()
    t = np.linspace(0.,1.,34)
    for i in range(12):
        a = 2*pi*i/12 + .68*t
        r = .057+.145*sin(pi*t)**1.4
        p = axis(a)*r[:,None]
        p[:,2] = .47+.515*t
        cage.tube(p,.008+.006*(1.-sin(pi*t)),patina(t,i+1)[:,None],sides=9)
    for i in range(6):
        a = 2*pi*i/6+1.08*t
        radius = .047+.164*(1.-t)**3+.06*t**3
        p = axis(a)*radius[:,None]
        p[:,2] = -.018+.561*t
        cage.tube(p,.018+.018*(1.-t)**9,patina(t,i+2)[:,None],sides=10)
    for height,width in [(.041,.191),(.114,.132),(.47,.09),(.51,.117),(.971,.076),(.997,.056)]:
        p = axis(np.linspace(0.,2*pi,58))*width
        p[:,2] = height
        cage.tube(p,.014, METAL,sides=9,ref=(0,0,1))
    cage.bead((0.,0.,1.023),(.03,.03,.069), METAL,sides=12)
    pearl.bead((0.,0.,.732),(.169,.169,.26),(1.,.438,.073),sides=42,steps=25)
    return cage, pearl


def craft(library):
    lacquer = make_material('Teal lacquer', roughness=.30,metal=.24,bump=.12)
    bronze = make_material('Old ridges', roughness=.38,metal=.64,bump=.154)
    porcelain = make_material('Dish glaze', roughness=.208,metal=.111,bump=.084)
    fresh = make_material('Fruits', roughness=.33,transmission=.17,bump=.11)
    silt = make_material('Years of silt',roughness=.94,bump=.55)
    lamp = make_material('Burning nacre',roughness=.26,glow=6.1)
    cloud = make_material('Veiled nacre',roughness=.64,metal=.16,bump=.33)
    table, inlay = tabletop()
    cage, pearl = luminaire()
    models = [('Crescent',table,lacquer),('Ribs',inlay,bronze),('Foot',stem(),bronze),
              ('Scallop',dish(),porcelain),('Pendant',cage,bronze),('Glow',pearl,lamp),('Dark',pearl,cloud)]
    models += [('Slips of sand',drift(),silt),('Sediment',sediment(),silt)]
    for name, model, paint in models:
        library.add(name,model,paint,bundle='supper')
    for i in range(4):
        library.add(f'Taste {i}',meal(529+i),fresh,bundle='supper')


def lay(library, evening, after):
    craft(library)
    shared = named_group(evening, '44 & 66 | Nothing was moved')
    after.collection.children.link(shared)
    for name in ('Crescent','Ribs'):
        library.instance(shared,name,ORIGIN)
    for s in np.linspace(-.908,.908,7):
        library.instance(shared,'Foot',ORIGIN+Vector(arc(s)))
    supper = named_group(evening,'44 | Supper')
    empty = named_group(after,'66 | Cold lamps')
    library.instance(empty,'Slips of sand',ORIGIN)
    for station,s in enumerate(LAMP_STATIONS):
        location = ORIGIN+Vector(arc(s))
        library.instance(shared,'Pendant',location)
        library.instance(supper,'Glow',location).visible_shadow=False
        library.instance(empty,'Dark',location)
        x, y, z = arc(s,0,.733)
        boosted = rake(supper,station,(x,z,-y))
        light(supper,'Pearl lamp',(x,z,-y),tint=(1.,.304,.045) if boosted else (1.,.391,.095),
              intensity=21.8 if boosted else 14.19,size=.198,falloff=6.8)
    random = np.random.default_rng(801)
    for i, s in enumerate(np.linspace(-.951,.951,24)):
        for side in (-1.,1.):
            position = ORIGIN+Vector(arc(s+random.uniform(-.008,.008),side*random.uniform(.45,.69), .001))
            scale = random.uniform(.816,1.25)
            rotation = (0.,0.,random.uniform(-.69,.74))
            library.instance(shared,'Scallop',position,rotation=rotation,scale=scale)
            library.instance(supper,f'Taste {i%4}',position,rotation=rotation,scale=scale)
            library.instance(empty,'Sediment',position,rotation=rotation,scale=scale)

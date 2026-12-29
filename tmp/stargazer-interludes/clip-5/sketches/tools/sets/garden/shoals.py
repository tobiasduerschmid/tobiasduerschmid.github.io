"""Two schools in profile. Axial stations are the same as Clip 4's reef-shoal.mjs."""
import ast
import numpy as np
from numpy import pi, sin, cos
from scipy.interpolate import PchipInterpolator
from sculpt import Sculpt, axis, mix, patch, xyz
from stage import ROOT, named_group, place


def sections():
    path = ROOT/'borrowed/clip-4/js/reef-shoal.mjs'
    data = path.read_text().split('const spine = ')[1].split(';')[0].strip()
    return np.array([[0.,.0004,.0004,0.,0.]]+
                    [[r[0]+.459,*r[1:],*([0.]*(5-len(r)))] for r in ast.literal_eval(data)])


def flank(obj, pigment, lean):
    t, v = patch(94, 44, True)
    curve = sections()
    x = t*curve[-1, 0]
    width, height, crest, sweep = PchipInterpolator(curve[:,0], curve[:,1:])(x).transpose(2,0,1)
    y = sin(2*pi*v)
    sail = crest*np.where(y>0, 1., .47)*y**7
    z = height*y + sail
    along = x-.459+sweep*np.abs(y)**1.5+.68*np.abs(sail)
    stripe = np.exp(-1430.*(z-.011+.22*(along+.09)**2)**2)
    back = np.clip((z+.091)/.205, 0, 1)
    fin = np.clip((along-.312)*23., 0, 1)
    body = mix((.968,.795,.393),pigment,.22+.78*back)
    body *= (.96+.158*cos(61*along+11*z)-.38*back**3)[...,None]
    body = mix(body, (.74,.91,.91), .88*stripe)
    tail = np.asarray(pigment)*(.37+.51*(.5+.5*cos(37*np.arctan2(z, along-.31))))[...,None]
    profile = xyz(-along,width*cos(v*2*pi)+lean*t**2, z)
    obj.surface(profile, mix(body,tail,fin), mask=xyz(.0,.0, stripe*.7), wrapped=True)
    tip = profile[-1]
    mirrored = tip[(22-np.arange(len(tip)))%44]
    obj.surface(np.stack((tip[:12], mirrored[:12])), pigment)
    obj.surface(np.stack((tip[33:], mirrored[33:])), pigment)


def lensfish(pigment, lean):
    obj = Sculpt()
    flank(obj, pigment, lean)
    for side in (-1,1):
        body = .017*lean
        for wide, radii, color in [(.052,(.044,.021,.046),(.001,.004,.012)),
                                   (.061,(.037,.016,.036),(.87,.42,.06)),
                                   (.068,(.024,.014,.024),(.003,.011,.023)),
                                   (.079,(.004,.006,.004),(.99,.98,.66))]:
            x, z = (.352,.035) if wide>.076 else (.343,.024)
            obj.bead((x,side*wide+body,z),radii,color,sides=21,steps=12)
        s = np.linspace(0, 1, 21)
        rim = xyz(.286-.05*sin(pi*s),side*(.046+.028*sin(pi*s)),.088-.17*s)
        obj.tube(rim, .0031, (.22,.079,.014), sides=8)
        t,v = patch(17,10)
        foil = xyz(.19-.214*t+.033*v, side*(.056+.112*t), .028-.062*t-.08*v*t)
        obj.surface(foil, mix(pigment,(.99,.74,.384),.22+.145*cos(46*v)), mask=(0.,0.,.58), outward=side)
    return obj


def passing(library, scene, material, interval):
    shoals = named_group(scene, '36 | Return every two or three years')
    library.add('Cold flank',lensfish((.006,.29,.818),-.057),material,bundle='seventh')
    library.add('Honey flank',lensfish((1.,.33,.009),.056),material,bundle='seventh')
    rng = np.random.default_rng(627)
    for period, name, high, angle in [(2,'Cold flank',1.164,.18),(3,'Honey flank',1.61,pi-.34)]:
        for year in range(period,7,period):
            center = (year-4)*interval
            above = (year==4) or (year==3)
            for i,(x,y,z,size) in enumerate([(0,0,-.17,.415),(-.233,.121,-.31,.236),(.213,-.118,-.47,.206)]):
                x = x*(-1 if above else 1) + rng.uniform(-.039,.031)
                y = y*rng.uniform(.71,1.3) + .026*sin(2*year)
                z += rng.uniform(-.15,.24)
                if i:
                    size *= rng.uniform(.68,1.24)
                at = place(center+x,high+y,z)
                euler = (.115*sin(year*1.5),.14*cos(year*2.+x*7),angle+x+rng.uniform(-.16,.28))
                label = f'Year {year} | {name}'
                library.instance(shoals,name,at,scale=(size,size,1.23*size if period==2 else size),rotation=euler,label=label)

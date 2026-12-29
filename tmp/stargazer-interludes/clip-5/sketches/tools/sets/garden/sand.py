"""Sand carried into the sheltered reef, laid down in waves around the growing beds."""
import numpy as np
from numpy import cos, sin, pi
from sculpt import Sculpt, axis, mix, patch, xyz
from stage import ORIGIN, named_group, place


def ripples(x, z):
    phase = 20.7*z + 5.6*x + 1.6*sin(x*2.3-z*1.4) + .64*sin(6*x+1.5*z)
    side = .42+.43*sin(x*1.7-.62*z)
    return .61*cos(phase) + .18*cos(phase*2+.86) + .33*side*cos(phase*.77+x*3.)


def level(x, z):
    """Height over garden datum at a local x,z in player coordinates."""
    slope = .068*np.minimum(z, 3.) + .046*sin(z*.65+x*.19)
    terrace = .095*cos(z*2.91 + .028*x*x)*np.minimum(1., np.abs(z)*.5)
    slope += terrace + .025*cos(x*1.9+.73*z) + .018*sin(x*.95-z*2.6)
    slope += .019*ripples(x, z)
    crest = np.clip((np.abs(x)-13.)/4., 0., 1.)+np.clip((np.abs(z+6.)-13.5)/2., 0., 1.)
    return slope - 1.65*crest


def ground():
    def span(low, high, start, end, n):
        return np.r_[np.linspace(low, start, int(10*(start-low)), endpoint=False),
                     np.linspace(start, end, n),
                     np.linspace(end, high, int(10*(high-end)))[1:]]
    x, z = np.meshgrid(span(-18,18,-4.1,4.1,235), span(-22,11,-2.03,2.94,268), indexing='ij')
    folds = ripples(x, z)
    salt = .48*sin(3*x+z+.45*sin(1.9*z)) + .31*cos(5*z-1.8*x) + .35*sin(7*x+9.2*z)
    colors = mix((.473,.39,.265), (.84,.80,.645), (.42+.12*salt+.23*folds))
    bed = Sculpt()
    bed.surface(xyz(x, -z, level(x,z)), colors, uv=(x, z), outward=-1)
    return bed


def grass(seed, n):
    random = np.random.default_rng(seed)
    clump = Sculpt()
    for k in range(n):
        t, v = patch(19 if n>=20 else 9, 3)
        w = 2.*v-1.
        long = random.uniform(.082,.38)
        angle = random.uniform(0.,2*pi)
        width = random.uniform(.006,.026)
        root = .08*axis(angle)*random.random()
        height = long*t-.04 - .15*long*t*t
        angle += .73*sin(t*2.9+1.5*k)
        points = root+axis(angle)*(.48*long*t*t)[...,None]
        points += axis(angle+pi/2)*(w*width*(1.-.97*t**5))[...,None]
        points += xyz(.08*t**2, -.02*t*t, height+.009*w*w*sin(t*4.9))
        stem = (.008,.039,.024)
        streak = random.choice([(.33,.57,.148),(.17,.36,.22),(.054,.338,.246)])
        color = mix(stem, streak, t**1.2*(1.-.25*w**5))
        clump.surface(points, color, mask=(0.,1.,0.))
    return clump


def shell(seed):
    """Variegated remains of a spiral, with thick growth ridges down the lip."""
    obj = Sculpt()
    t, u = patch(50, 14, True)
    phi = t*5.7*pi
    sweep = u*2.*pi
    body = (.035+.61*t**2)*(.99+.057*cos(176.*t))
    width = .42*body
    outline = .56*body+width*cos(sweep)
    p = xyz(outline*cos(phi), outline*sin(phi), .51*(1.-t)+width*sin(sweep))
    pigment = .48+.25*sin(28*sweep+seed)*cos(23*phi+seed) + .12*sin(phi*7)
    obj.surface(p, mix((.12, .081, .049),(.78,.62,.418),pigment), wrapped=True)
    return obj


def scatter(library, scene, materials, close=False):
    group = named_group(scene, '36 | Small things caught between roots' if close else '44 & 66 | Beds')
    for j in range(3):
        if 'Shoots '+str(j) not in library.index:
            library.add('Shoots '+str(j), grass(142+j, 16+4*j), materials['leaves'])
            library.add('Spiral '+str(j), shell(810+j), materials['shell'])
    random = np.random.default_rng(503)
    for j in range(122 if close else 260):
        x, z = random.uniform(-3.8, 3.8), random.uniform(-2.3, 2.1)
        if not close:
            x, z = random.uniform(-13., 13.), random.uniform(-12., 7.8)
        disturbed = abs(x) < 2.8 and abs(z) < .66
        name = ('Spiral ' if j%4 == 0 else 'Shoots ')+str(j%3)
        scale = random.uniform(.029,.157) if j%4 == 0 else random.uniform(.28,1.15)
        if disturbed and j%4 != 0:
            scale *= .31
        tilt = random.uniform(-.5,.5)
        location = place(x, level(x,z)-(.11*scale if j%4==0 else .015*scale), z)
        library.instance(group, name, location, scale=scale, rotation=(tilt, tilt*.7, j*2.4))
    if 'Sand' not in library.index:
        library.add('Sand', ground(), materials['sand'])
    library.instance(group, 'Sand', ORIGIN)
    return group

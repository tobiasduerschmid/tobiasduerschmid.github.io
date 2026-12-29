"""An oak in centimetres. Bark relief, loose flakes, lichen and distant leaves."""
import numpy as np
from numpy import cos, sin, pi
from sculpt import Sculpt, mix, patch, unit, xyz


RADIUS = 4.43


def fract(v):
    return v-np.floor(v)


def rand(x,z):
    return fract(sin(37.116*x+133.81*z)*26719.536)


def noise(x,z):
    a,b = np.floor(x),np.floor(z)
    u,v = x-a,z-b
    u,v = u*u*(3.-2.*u),v*v*(3.-2.*v)
    bottom = (1.-u)*rand(a,b)+u*rand(a+1.,b)
    top = (1.-u)*rand(a,b+1.)+u*rand(a+1.,b+1.)
    return bottom+v*(top-bottom)


def cracks(x,z):
    """Difference between the two nearest grain distances, under the growth warp."""
    a,b = np.floor(x),np.floor(z)
    first,second = np.full(np.shape(x),10.),np.full(np.shape(x),11.)
    for i in (-1,0,1):
        for j in (-1,0,1):
            u,v = a+i,b+j
            dx = x-u-.13-.74*rand(u,v)
            dz = z-v-.13-.74*rand(v,u)
            d = dx*dx+dz*dz
            second = np.minimum(second,np.maximum(d,first))
            first = np.minimum(first,d)
    return np.clip(6.4*(np.sqrt(second)-np.sqrt(first)),0.,1.)


def relief(s,z):
    vein = s+.24*sin(z*.7+s*.61)+.21*noise(1.8*s,.8*z)+.091*noise(s*5.3,z*2.6)
    vein += .047*noise(12.*s,7.*z)+.016*noise(28.*s,19.*z)
    lateral = z+.67*noise(s*2.,.9*z)+.13*sin(6.73*s)+.108*noise(s*8.6,z*7.4)
    large = cracks(vein*1.61,lateral*.41)
    small = cracks(vein*4.63,lateral*1.11)
    grain = noise(vein*19.,z*4.3)
    fibre = noise(vein*41.,z*16.8)
    scale = noise(vein*3.11,lateral)
    raised = .89*large**.35+.18*small**.49+.49*scale+.18*grain+.08*fibre
    height = (.118+.11*noise(s*.82,z*.3))*(raised-1.27)
    height += .056*noise(1.6*vein,1.3*lateral)+.009*sin(7.*vein+.47*lateral)
    return height,large,small,scale,grain,fibre


def trunk(s,z,height):
    angle = s/RADIUS
    radius = RADIUS+height+.04*sin(z*1.8+.69*angle)+.053*cos(angle*4.+.9*z)
    return xyz(radius*sin(angle)+.044*z,RADIUS-radius*cos(angle),z)


def point(s,z,above=0.):
    return trunk(s,z,relief(s,z)[0]+above)


def bark():
    core = Sculpt()
    u,v = patch(538,482)
    # The near half of the circumference carries most of the detail.
    arc = np.interp(u,[0.,.105,.9,1.],[-12.5,-4.37,8.52,2*pi*RADIUS-12.5])
    z = np.interp(v,[0.,.075,.91,1.],[-8.4,-4.4,4.81,9.31])
    h,large,small,scale,grain,fibre = relief(arc,z)
    base = mix((.067,.035,.024),(.359,.242,.129),scale)
    lichens = noise(arc*.53,z*.47)+.49*noise(2.*arc,3.*z)+.32*fibre
    film = np.clip((lichens-1.07)*3.94,0.,1.)
    age = mix(base,(.201,.232,.127),film)
    grain_light = (.28+.72*np.sqrt(large))*(.35+.52*small+.44*grain+.19*fibre)
    core.surface(trunk(arc,z,h),age*grain_light[...,None],
                 mask=xyz(large,grain,film),uv=(u,v))
    return core


def flakes():
    random = np.random.default_rng(3123)
    skin = Sculpt()
    t,v = patch(9,5)
    w = 2*v-1.
    for _ in range(427):
        s = random.uniform(-2.8,6.4)
        z = random.uniform(-4.1,4.4)
        yaw = random.uniform(-.29,.26)
        high = random.uniform(.074,.57)
        width = high*random.uniform(.061,.273)
        long = high*(t-.5)
        across = width*w*(.15+sin(t*pi)**.34)
        x = s+across+long*yaw
        up = z+long+.022*w*sin(4.*t+s)
        adv = random.uniform(.021,.113)*t**2-.014+.003*sin(8.*w+4.*t)
        h,large,_,_,_,_ = relief(x,up)
        tone = random.uniform(.63,1.12)*(.86+.17*sin(5.7*w+7.*s))
        edge = mix((.124,.057,.028),(.389,.256,.136),.24+.32*w**4+.33*t)
        skin.surface(trunk(x,up,h+adv),edge*tone[...,None],outward=-1,
                     mask=xyz(large,.16+w*w*.63,0.))
    return skin


def lichen():
    random = np.random.default_rng(418)
    moss = Sculpt()
    t,v = patch(6,5)
    w = 2*v-1.
    groups = random.uniform((-2.77,-3.94),(6.59,4.58),(91,2))
    for s,z in groups:
        if abs(z)<1.61 and abs(s-2.84)<.71:
            continue
        for i in range(random.integers(9,27)):
            a = i*2.39996+.31*random.random()
            r = .014*np.sqrt(i)*random.uniform(.64,2.46)
            bulb = random.uniform(.026,.129)
            wide = bulb*(.13+.63*t**.79)*(1.-.43*t**8)
            long = r+bulb*(t-.23)
            x = s+long*cos(a)-wide*w*sin(a)
            up = z+long*sin(a)+wide*w*cos(a)
            dx = np.array([s+r*cos(a),z+r*sin(a)])
            h = relief(*dx)[0]-.011+.037*t+.017*w*w*t+.009*t**.37*sin(7.*w+5.*a)
            color = mix((.074,.088,.035),(.39,.437,.235),.81*t+.17*w**6)
            moss.surface(trunk(x,up,h),color*random.uniform(.52,1.17),mask=(.6,.5,1.))
        for _ in range(random.integers(1,7)):
            mid = point(s+random.uniform(-.13,.13),z+random.uniform(-.17,.17),.025)
            r = random.uniform(.015,.029)
            moss.bead(mid,(r,r,.86*r),(.47,.253,.071),steps=4,sides=8)
    return moss


def foliage():
    """Overlapping backlit leaves at different depths. Clear sky shows through the gaps."""
    leaves = Sculpt()
    random = np.random.default_rng(527)
    u,v = patch(9,4)
    w = 2*v-1.
    for i in range(79):
        origin = random.uniform((2.1,15.,-15.),(33.,53.,16.))
        for _ in range(42):
            axis = unit(random.normal(size=3))
            right = unit(np.cross(axis,(0.,0.,1.)))
            bend = np.cross(right,axis)
            stem = origin+random.normal(size=3)*[2.49,2.3,2.56]
            length = random.uniform(.85,3.26)
            fringe = .78+.17*cos(u*24.1+.49*w)
            extent = .28*length*w*sin(u*pi)**.71*fringe
            height = length*(.116*u**2+.063*w*w*sin(pi*u)+.04*sin(5.*u))
            points = stem+(length*u)[...,None]*axis+extent[...,None]*right+height[...,None]*bend
            pigment = mix((.003,.01,.003),(.073,.082,.016),random.random()**2)
            color = pigment*(.61+.38*u+.21*w*w)[...,None]
            leaves.surface(points,color*random.uniform(.31,.98))
    return leaves

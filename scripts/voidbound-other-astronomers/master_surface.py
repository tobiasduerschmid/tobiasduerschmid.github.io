"""Fine surface modelling in each control mesh's own coordinate system.

All dimensions are in film units. The functions return a signed distance
along the rest normal. Gradients are projected onto the true tangent plane
so that an animated specular highlight can follow even a shallow groove.
"""
from math import tau

import numpy as np
from numpy import sin, cos, exp, hypot, arctan2

from master_basalt import basalt, boulder
from master_geometry import unit, dot, shading, subdivide, preserve_winding
from master_nacre import dwelling


def cuts(family, part):
    """Allow another pass on optical parts, close hands and small foreground props."""
    if family == 'recording-camera':
        return 2
    if (family, part.name) in {('builder', 'near2'), ('suit', 'hull'), ('suit', 'sleeve'),
                               ('suit', 'other'), ('reef-road', 'hoop-0'), ('ship-pod', '0')}:
        return 2
    if family in ('glass-plate', 'tide-things', 'builder-band'):
        return 2
    if family.startswith('lantern-') and part.name in ('panes-nacre', 'panes-clear', 'globes', 'slits'):
        return 2
    return 1


def model(family, part, source):
    """Refine one part. Leave references to other motion, light and grade data intact."""
    if family == 'reef-ground':
        return seabed(part) if part.name == 'sand' else basalt(part)
    if family == 'reef-life' and part.name.startswith('boulder-'):
        return boulder(part)
    if family == 'reef-city' and part.name.startswith('old-'):
        return dwelling(part)
    for _ in range(cuts(family, part)):
        part = subdivide(part)
    relief = PROFILES[family](part.name, source)
    if relief is None:
        return part
    return sculpt(part, relief)


def sculpt(part, relief):
    p, n = part.positions, part.normals
    step = np.float32(np.ptp(p, axis=0).max()*1e-5)
    gradient = np.column_stack([(relief(*(p+axis).T) - relief(*(p-axis).T)) / (2*step)
                                for axis in np.eye(3, dtype=np.float32)*step])
    slope = gradient - n*dot(gradient, n)[:, None]
    slope *= np.minimum(1., .30 / np.maximum(1e-12, np.linalg.norm(slope, axis=1)))[:, None]
    relief_height = relief(*p.T)
    # Keep touching skins on opposite sides of a material seam exactly together.
    relief_height[seams(part.faces, len(p))] = 0
    next_positions = (p+n*relief_height[:, None]).astype(np.float32)
    return part.with_layers(position=preserve_winding(p, next_positions, part.faces),
                            normal=unit(n-slope).astype(np.float32))


def seams(faces, count):
    a, b, c = faces.astype(np.int64).T
    lo, hi = np.minimum, np.maximum
    ids = np.concatenate([lo(i, j)*count + hi(i, j) for i, j in ((a, b), (b, c), (c, a))])
    keys, use = np.unique(ids, return_counts=True)
    edge = keys[use != 2]
    return np.unique(np.concatenate(np.divmod(edge, count)))


def smooth(a, b, t):
    u = np.clip((t-a)/(b-a), 0, 1)
    return u*u*(3-2*u)


def hump(t):
    return exp(-t*t)


def swimmer(x, y, z):
    """Paired sensory folds with bent cartilage rays that taper into the wing tips."""
    u = abs(x)
    leading = -.713 + 1.581*u**1.45 + .022*sin(3.1*u)*(1-u)
    trailing = .713 + .155*u - .4185*sin(np.pi*u)
    v = (trailing-z)/np.maximum(.015, trailing-leading)
    wing = smooth(.12,.26,u)*smooth(.84,.63,u)*smooth(-.11,-.04,y)*smooth(.96,.8,z)
    spine = .55 + .45*sin(5.2*u)
    band = tau*(9.35*v-.062*sin(8*u+v*3)-.5)
    rib = (.5+.5*cos(band))**4 - .31
    crest = smooth(-1.04,-.91,z)*smooth(-.32,-.55,z)*smooth(-.02,.022,y)
    line = (u-.029-.008*sin(8*z+2*y))/.008
    return .00132*wing*spine*rib + .00113*crest*(hump(line)-.5*hump(line-1.4))


def suit(name, _):
    if name == 'hull':
        def welt(x, y, z):
            rib = (abs(x) - .25 - .075*cos(z*4.5))/.024
            band = (.5+.5*cos(19*z-8*abs(x)))**4
            return .0018*(hump(rib)-.5*hump(rib+1)) + .00066*band*smooth(.9,.55,z)
        return welt
    if name in ('sleeve', 'other'):
        def pleat(x, y, z):
            join = smooth(-.27,-.34,y)*smooth(-.66,-.51,z)
            return join*.00064*cos(180*(z+.11*sin(6*abs(x))+.26*y))
        return pleat
    return lambda x, y, z: .00018*sin(184*x)*cos(98*z+76*y)


def recorder(name, _):
    if name == 'shell':
        def grooves(x, y, z):
            axis = arctan2(y,x)
            shoulder = smooth(.004,.048,z)*smooth(.307,.25,z)*smooth(.48,.31,abs(x))
            return .00095*shoulder*cos(36*axis-23*z)*(.5+.5*cos(12*axis-8*z))
        return grooves
    if name == 'black':
        def knurl(x, y, z):
            active = smooth(.225,.239,hypot(x,y))*smooth(.29,.257,hypot(x,y))
            return .00043*active*(cos(66*arctan2(y,x))+cos(260*z))
        return knurl
    # Preserve the lens curve, diaphragm opening and exact grip radii.
    return None


def sampler(name, _):
    if name in ('glass', 'core'):
        return None
    if name.startswith('dish'):
        return lambda x,y,z: .000057*smooth(.010,.023,hypot(x,z))*cos(12*arctan2(z,x))
    return lambda x,y,z: .00027*cos(72*y+5*arctan2(z,x))*smooth(.035,.14,hypot(x,z))


def polar(x, y, z):
    """Curved ice strata with fine break lines and the waviness of trapped silt."""
    veer = 4*y+1.8*sin(1.19*z-.78*x)+.62*sin(3*x+1.43*z)
    flake = cos(3.8*x+2.8*z)*sin(3.4*z-2.75*y)
    return .028*sin(veer)+.022*flake-.022*(.5+.5*cos(veer*1.63))**3


def ice(name, _):
    if name.startswith(('spear', 'pillar')):
        return lambda x,y,z: (.0014 if name.startswith('spear') else .007)*cos(17*y+6*x)*sin(11*z-7*x)
    return lambda x,y,z: .0016*cos(16*x+3*y)*sin(24*z+9*x)


def pressure_shell(x, y, z):
    """Twelve-fold pitch continues around each radial launch sector."""
    a = arctan2(z,x)
    ribs = (.5 + .5*cos(96*a))**3
    rings = (.5 + .5*cos(4.35*y + .2*cos(24*a)))**5
    return smooth(1,4,hypot(x,z))*(.008*ribs-.009*rings)


def plate(name, _):
    # The central optical contact must remain planar.
    return lambda x,y,z: .000064*smooth(.14,.147,hypot(x,y))*cos(96*arctan2(y,x))


def socket(x, y, z):
    return .00019*cos(86*x+9*sin(8*z))*sin(67*y+41*z)


def workshop(name, _):
    if name in ('net', 'combs'):
        return None
    if name == 'shell':
        return lambda x,y,z: .0019*cos(48*arctan2(z,x)+sin(18*y))*sin(35*y)
    if name == 'harp':
        return lambda x,y,z: .00097*cos(42*y+11*z)*sin(25*x-12*z)
    return lambda x,y,z: .00054*cos(24*arctan2(z,x)+17*y)*sin(33*y)


def listener(name, _):
    if 'light' in name or name in ('panes', 'marks'):
        return None
    if name == 'rose':
        return lambda x,y,z: .00066*sin(62*hypot(x,y)+.7*cos(12*arctan2(y,x)))
    return lambda x,y,z: .00042*cos(34*y+18*x)*sin(27*x-15*z)


def lantern(name, _):
    """Turned bronze, scribed concentric scales, softly cupped nacre."""
    if name in ('sky', 'panes-clear', 'slits', 'server-plate', 'plates', 'globes'):
        return None
    if name == 'panes-nacre':
        return lambda x,y,z: .0037*cos(y*5.5+.55*sin(12*arctan2(z,x)))
    if name == 'great-ring' or name.startswith('rings-'):
        return lambda x,y,z: .00085*cos(84*hypot(x,y)+.67*sin(24*arctan2(y,x)))
    if name in ('caps', 'ribs', 'ceiling', 'floor'):
        return lambda x,y,z: .00187*cos(48*arctan2(z,x)+.83*sin(5*y))*sin(21*y)
    return lambda x,y,z: .00043*sin(53*x+7*y)*cos(34*z-5*x)


def town(name, _):
    if name.startswith('links'):
        return lambda x,y,z: .007*cos(9*y-2*x)*sin(5*z+x)
    def scales(x, y, z):
        a = arctan2(z,x)
        cup = .6*cos(27*a+1.1*sin(4*y))+.4*cos(11*y+.6*sin(9*a))
        return .011*smooth(.2,1,hypot(x,z))*cup
    return scales


def rock(x, y, z):
    flake = cos(2.1*x-1.4*z+.9*sin(y))*sin(1.8*z+.7*x)
    return .035*flake+.019*sin(3*y+1.3*x+.58*sin(z))


def seabed(part):
    """Current-cut sand waves, with a shallow upstream face and a steeper lee."""
    # Four samples per original 42 cm grid step. Keep the horizontal positions
    # and exposed perimeter fixed where the bed meets the trench and islands.
    bed = subdivide(subdivide(part))
    p = bed.positions.copy()
    x, y, z = p.T
    current = .37*x+.18*z+.64*sin(.28*z-.11*x)
    bank = .015*sin(1.51*current+.35*cos(.91*z))+.007*cos(.46*z-.21*x)
    arc = 6.85*x+2.13*z+1.63*sin(.73*z+.29*x)+.55*sin(2.1*current+.53*z)
    shoal = .53+.27*cos(.83*x+.31*z)+.20*sin(.41*x-1.26*z)
    ridges = .023*shoal*(sin(arc)+.28*sin(2*arc+.6))
    lift = (bank+ridges)*smooth(.67, .94, bed.normals[:, 1])
    lift[seams(bed.faces, len(p))] = 0
    y += lift
    normals = shading(p, bed.faces)
    # A few packed boundary points have no complete quad on either side.
    unused = ~normals.any(axis=1)
    normals[unused] = bed.normals[unused]
    return bed.with_layers(position=p, normal=normals)


def organism(name, _):
    if name.startswith(('kelp', 'fan', 'tuft')):
        return lambda x,y,z: .00117*cos(49*x+23*z+4*sin(4*y))
    if name.startswith(('plate', 'sponge', 'branch')):
        return lambda x,y,z: .00123*sin(92*y+3*sin(12*z-7*x))*cos(62*x-12*y)
    return lambda x,y,z: .0057*rock(10*x,10*y,10*z)*16


def road(name, _):
    if name.startswith('seed'):
        return lambda x,y,z: .0039*cos(9*arctan2(z,x)+.89*sin(4*y))*smooth(.13,.34,hypot(x,z))
    return lambda x,y,z: .0031*cos(72*arctan2(z,x)-.27*sin(y*14))*sin(16*y)


def hull(name, source):
    part = source['meshes'][int(name)]
    if part['surface'] in ('glass', 'lamp', 'name'):
        return None
    scale = part['half']
    dx, dy, dz = part['middle']
    def panels(x, y, z):
        # Project into ship coordinates so a groove can span adjacent bays.
        u, v, w = scale*x+dx, scale*y+dy, scale*z+dz
        belt = (.5+.5*cos(.68*u))**4
        seam = (.5+.5*cos(1.3*(v-w)+.73*sin(.68*u)))**5
        return min(.00019, .019/scale)*(.35-belt-.53*seam)
    return panels


def pod(x, y, z):
    nose = smooth(-.97,-.88,y)*smooth(.8,.64,y)
    rail = .5+.5*cos(25*abs(x)+9*sin(1.9*y+z))
    return .00057*nose*(rail**5-.37*cos(26*y-3.1*z))


def shells(name, _):
    if name.startswith('stone'):
        return lambda x,y,z: .0036*cos(16*x-7*y+sin(14*z))*sin(22*z+13*y)
    if name == 'ribbed':
        return lambda x,y,z: .0024*smooth(.04,.21,hypot(x,z))*cos(27*arctan2(z,x)+.51*sin(19*x))
    return lambda x,y,z: .0021*sin(44*hypot(z,y)+6*arctan2(z,y)+8*x)


def same(profile):
    return lambda _name, _source: profile


PROFILES = {
    'builder': same(swimmer), 'recording-swimmer': same(swimmer), 'suit': suit,
    'builder-band': lambda name, _: None if name.endswith('Lens') else socket,
    'recording-camera': recorder, 'deep-eye': sampler,
    'deep-ceiling': same(polar), 'deep-wall': same(polar), 'deep-ice': ice,
    'deep-works': same(lambda x,y,z: .00077*sin(26*y+8*x)*cos(34*z-11*x)),
    'glass-plate': plate, 'glass-bench': lambda name, _: socket if name in ('bench', 'lamp', 'room') else None,
    'glass-grown': same(socket), 'glass-world': workshop, 'building-girder': same(socket),
    'listeners-fan': listener, 'lantern-inside': lantern, 'lantern-outside': lantern,
    'reef-city': town, 'reef-life': organism, 'reef-road': road,
    'ship': hull, 'ship-pod': same(pod), 'vessel': same(pressure_shell),
    'launch-cradle': lambda name, _: rock if name == 'ground' else pressure_shell,
    'solar-weaver': same(lambda x,y,z: .0007*sin(42*hypot(x,y))*cos(12*arctan2(y,x))),
    'tide-things': shells,
}

FAMILIES = PROFILES.keys() | {'reef-ground'}

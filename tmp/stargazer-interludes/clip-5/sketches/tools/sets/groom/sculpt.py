"""Refine the portrait silhouettes in millimetres, then write metres on the cast."""
import bpy
from mathutils.bvhtree import BVHTree
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree

from growth import Locks, hair
from chignon import high_knot, loop_shape, flyaways, side_curls
from parting import silk, swept_locks, temple_sweep
from barber import crest, fade, feather, front_fringe, temple_transition, twists
from beard import chin_tuft, exposed, moustache, jawline, pilot_stubble, sideburns
from hairline import baby_hair, border, loose_paths, revise


class Skin:
    """A ray along the face finds the outer surface of each individual skull."""
    def __init__(self, head):
        self.head = head
        self.mesh = BVHTree.FromPolygons(head.v, head.tri, all_triangles=True)

    def bind(self, roots):
        """Barycentric anchors on the exact outside head triangles, in original point order."""
        nearest = [self.mesh.find_nearest(p) for p in roots]
        xyz = np.asarray([p for p,_,_,_ in nearest])
        triangles = self.head.tri[[i for _,_,i,_ in nearest]]
        if triangles.max()>24048:
            raise ValueError('Facial hair must bind to the face')
        a,b,c = np.moveaxis(self.head.v[triangles],1,0)
        ab,ac,aq = b-a,c-a,xyz-a
        normal = np.cross(ab,ac)
        divisor = np.maximum(1.e-21,(normal*normal).sum(axis=1))
        s = (np.cross(aq,ac)*normal).sum(axis=1)/divisor
        t = (np.cross(ab,aq)*normal).sum(axis=1)/divisor
        weights = np.clip(np.stack((1-s-t,s,t),axis=1),0.,1.)
        weights /= weights.sum(axis=1)[:,None]
        return triangles, weights

    def seat(self, part):
        """Bring wispy roots down to exact skin after combing on the smoothed skull."""
        p = part.points
        q = p[:,0]-self.head.origin
        use = (q[:,1]<-.035) | ((q[:,2]>.008)&(q[:,1]<.015))
        root = p[use,0]
        contacts = [self.mesh.find_nearest(row) for row in root]
        target = np.array([np.asarray(at)-np.asarray(out)*.00024 for at,out,_,_ in contacts])
        delta = target-root
        delta[np.linalg.norm(delta,axis=1)>.009] = 0.
        ramp = 1.-hair.smooth(np.linspace(0,1,p.shape[1])/.15)
        p[use] += delta[:,None,:]*ramp[None,:,None]

    def front(self, x, z):
        origin = (float(x)*.001, -.260, float(z)*.001)
        pos, normal, _, _ = self.mesh.ray_cast(origin, (0, 1, 0))
        if pos is None:
            raise ValueError(f'No skin beneath {x}, {z} mm')
        return np.asarray(pos)*1000, np.asarray(normal)

    def depth(self, x, z):
        coords = zip(x.ravel(), z.ravel())
        return np.asarray([self.front(a,b)[0][1] for a,b in coords]).reshape(x.shape)


# Fine hairs follow the painted brow, leaving the skin between roots visible.
# Profiles are x and z in mm, full thickness, hair length, count, strand radius.
BROWS = {
    'sophia': ((12,18,33,42,51), (1573.2,1574.8,1576.6,1576.1,1572.5), 3.8, 4.8, 318, 29),
    'mara': ((11,21,34,46,54), (1625.5,1629.7,1633.,1633.3,1629), 5.1, 6.8, 436, 35),
    'malik': ((13,21,36,48,58), (1775.4,1776.95,1778.95,1779.1,1776.45), 6.7, 5.6, 472, 32),
    'captain': ((14,24,38,48,58), (1695.32,1697.56,1700.45,1700.14,1696), 6.5, 7.1, 610, 40),
}


def brows(key, skin, rng):
    """The inner hairs fan up and outward, the tails lie down together."""
    xx, height, width, length, n, radius = BROWS[key]
    ridge = CubicSpline(xx, height)
    t = np.linspace(0, 1, 7)[None, :]
    side = rng.choice([-1., 1.], n)
    s = rng.beta(1.3, 1.65, n)
    near = hair.smooth((.32-s)/.32)
    spread = width * (.87+.25*np.sin(3*s)-.56*hair.smooth((s-.55)/.45))
    start = xx[0] + s*(xx[-1]-xx[0]-1.)
    root = rng.normal(0, .34, n) * spread
    x0 = start[:,None]
    length = length*rng.uniform(.61, 1.23, n)
    step = length * (1-.57*near) * (1-.72*hair.smooth((s-.75)/.25))
    x = x0 + (step[:,None]*t)*(1-.34*near[:,None]*(1-t))
    z = ridge(x) + root[:,None]*(1-.48*t) + (.3*side)[:,None]
    # Lift the thicker inner shoulder, leaving each taper close to skin.
    # The slightly different rhythm of the two arches is intentional.
    if key in ('sophia','malik','captain'):
        rise = {'sophia':.64,'malik':.46,'captain':.53}[key]
        z += rise*np.exp(-((x-32.)/17.)**2)*np.where(side[:,None]<0.,1.,.61)
    z += (near*length*.54 + rng.normal(.26,.64,n))[:,None]*t
    z += (np.sin(t*2.72) * rng.normal(.64,.36,(n,1)))
    x *= side[:,None]
    lift = (rng.uniform(.46,1.12,(n,1))*np.sin(t*2.47) + .23*t - .10)
    y = skin.depth(x,z) - lift
    pts = .001*np.stack((x,y,z),axis=-1)
    silver = None
    if key=='captain':
        silver = np.broadcast_to((rng.random(n)<.14)[:,None], x.shape)
    result = Locks('Brows', pts, hair.TAPER(7, radius*1.e-6, .17), silver)
    if key=='sophia':
        # The fine inner fans rise with the brow. Leave a few long hairs
        # at the outer tip while progressively reducing their diameter.
        result.width = .94-.28*near-.48*hair.smooth((s-.57)/.41)
    return result


def sophia_fringe(skin, rng):
    """Loose parting and the inward sweep just above the bridge of the nose."""
    locks = []
    # x, z, distance from forehead. Guides follow the bone rather than a plane.
    paths = [
        (45,.95,[(-4,1623,-2),(-1,1611,1),(5,1597,3),(6,1584,5),(1,1572,6),(-6,1568,5)]),
        (22,.65,[(1,1624,-1),(4,1614,2),(8,1602,4),(9,1586,5),(6,1575,5),(1,1570,6)]),
        (32,1.6,[(6,1625,-2),(10,1614,2),(15,1599,4),(17,1588,4),(15,1577,5),(10,1571,4)]),
        (51,2.65,[(8,1624,-1),(13,1618,2),(21,1606,4),(24,1593,5),(23,1581,6),(19,1575,5)]),
        (48,2.6,[(-6,1623,-1),(-14,1614,1),(-17,1603,3),(-22,1590,5),(-28,1580,5),(-35,1578,4)]),
    ]
    for side in (-1., 1.):
        for i in range(8):
            # Small irregular groups at either temple fade out toward the sideburns.
            anchor = side*(10+i*4.2)
            offset = rng.uniform(-1.0, 2.5)
            paths.append((rng.integers(19,45), rng.uniform(1.1,3.4), [
                (anchor,1624-i*.8,-2),(anchor+side*4,1615-i*.65,.35),
                (anchor+side*12,1604-i*.8,2.5),(anchor+side*16,1591-i,3.5),
                (anchor+side*(17+offset),1584-i*1.8,5.2),(anchor+side*(21+offset),1577-i*2.8,6.)]))
    # Looser stems fan over the outer brows. On the shorter side of the
    # part a few reach the cheek, where the warm rim passes through them.
    for side in (-1.,1.):
        for i in range(9):
            f = i/8.
            guide = [(8.+11.*f,1625.,-.6),(18.+12.*f,1617.,1.6),
                     (29.+13.*f,1605.,3.7),(35.+16.*f,1594.,5.3),
                     (38.+19.*f,1581.,6.+5.*f),(40.+21.*f,1571.-10.*f,7.+6.*f)]
            paths.append((36,1.63,[(x*side,z,away) for x,z,away in guide]))
    # The part breaks into very small groups with strips of forehead
    # visible between them. Shorter wisps overlap the longer outer ones.
    fringe = [
        (23,.62,[(7,1628,-1),(3,1616,2),(2,1606,5),(4,1591,7),(3,1578,8),(-2,1571,8)]),
        (27,.84,[(5,1627,-1),(8,1616,2),(9,1604,4),(12,1591,6),(10,1576,7),(5,1569,6)]),
        (31,.95,[(11,1629,-1),(15,1617,3),(19,1605,6),(22,1592,7),(22,1579,8),(20,1571,8)]),
        (32,1.3,[(-1,1626,-1),(-8,1614,3),(-12,1605,5),(-16,1593,6),(-20,1583,7),(-25,1579,5)]),
        (22,1.2,[(-3,1626,-1),(-6,1617,2),(-9,1607,5),(-12,1593,5),(-16,1584,5),(-19,1576,4)])]
    for side in (-1.,1.):
        for i in range(13):
            f = i/12.
            g = [(1.+6.*f,1627.,-1.),(11.+11.*f,1617.,3.),
                 (22.+13.*f,1605.,6.),(27.+19.*f,1591.,7.+3.*f),
                 (32.+19.*f,1579.-4.*f,7.+7.*f),(36.+22.*f,1576.-22.*f,7.+11.*f)]
            fringe.append((32,1.02+.62*f,[(4.+side*x,z,away) for x,z,away in g]))
    m = 23
    scatter = np.random.default_rng(77923)
    for i,(count, width, guide) in enumerate(paths+fringe):
        # Preserve the original roots and the later brow sampler.
        comb = rng if i<len(paths) else scatter
        count = max(5,round(count*.53))
        path = CubicSpline(np.linspace(0,1,len(guide)),guide,axis=0)
        span = np.linspace(0,1,m)[None,:]*comb.uniform(.79,1.027,(count,1))
        coords = path(span) + comb.normal(0,1,(count,1,3))*np.array([width,.69,width*.41])
        coords += hair.noise(comb,count,m,.41,2)
        x,z,away = np.moveaxis(coords,-1,0)
        x = np.clip(x, -66, 66)
        y = skin.depth(x,z) - away
        locks.append(np.stack((x,y,z),axis=-1)*.001)
    return Locks('Fringe',np.concatenate(locks),hair.TAPER(m,3.64e-5,.17))


def soft_trim(locks, head):
    """Cut at a gradual slope above the highest part of the real collar."""
    p = locks.points
    back = hair.smooth((p[...,1]+.026)/.079)
    floor = head.at('neck_01')[2] + .023 + back*.026 + (.012 if head.key=='mara' else .002)
    below = p[...,2] < floor
    trim = below.any(axis=1)
    if trim.any():
        amount = np.maximum(1,below[trim].argmax(axis=1)-1)/(p.shape[1]-1)
        p[trim] = hair.trim(p[trim],amount)


def part_for_radio(points, side_radius, centre, radius):
    """Comb the locks clear of the earpiece where they overlap the padding."""
    offset = points - centre
    x = hair.smooth((-points[...,0] - side_radius)/.006)
    reach = np.linalg.norm(offset[...,1:],axis=-1)
    repel = np.maximum(0.,radius-reach)*x
    direction = hair.unit(offset[...,1:])
    points[...,1:] += repel[...,None]*direction


def fit_sweep(part,scalp,skin,rng):
    revise(scalp,part,rng)
    if part.name in {'Coils','Fade','Twists'}:
        # Keep tight curls together at the line instead of isolated tufts.
        q = part.points[:,0] - scalp.E
        low,shift = border(scalp.b.key,q)
        margin = {'Twists':.0061,'Coils':.0028,'Fade':.0012}[part.name]
        stray = (q[:,1]<-.052)&(q[:,2]<low+.62*shift+margin)
        part.points = part.points[~stray]
        if part.exposure is not None:
            part.exposure = part.exposure[~stray]
    skin.seat(part)


def fit_loose_hair(part,scalp,rng):
    key = scalp.b.key
    if key=='malik':
        part.points = hair.trim(part.points,rng.uniform(.28,.72,len(part.points)))
    elif key=='captain':
        height = np.maximum(.00075,scalp.dist(part.points)*.43)
        part.points = scalp.lay(part.points,height)
        part.silver *= .28
    elif key=='mara':
        # Preserve the curl, but avoid occasional isolated hairs standing straight out.
        span = np.linalg.norm(part.points-part.points[:,:1],axis=-1).max(axis=1)
        part.points = part.points[span<.052]


def flare_knot(points,origin):
    """The high knot opens into a broad, asymmetric fan above the band."""
    hair_bun = points-origin
    flare = hair.smooth((hair_bun[...,2]-.068)/.075)
    points[...,0] += flare*(.58*hair_bun[...,0]-.018)
    points[...,2] += flare*(.012+.09*hair_bun[...,2])


def fit_groups(head,groups,scalp,skin,rng):
    """Set the length and silhouette of the existing hair before adding detail."""
    for part in groups:
        if part.name=='Moustache':
            yield moustache(skin,rng)
            yield chin_tuft(skin,rng)
            continue
        if part.name in {'Stubble','Jaw','Chin','Sideburns'}:
            part = exposed(part,head,skin)
            if part.name=='Stubble':
                part = pilot_stubble(part,skin,np.random.default_rng(7801))
            if part.name=='Sideburns':
                part = sideburns(part,skin,np.random.default_rng(9251))
        elif part.name in {'Sweep','Waves','Coils','Fade'}:
            fit_sweep(part,scalp,skin,rng)
        elif part.name in {'Tendrils','Ringlets','Underlayer'}:
            soft_trim(part,head)
            if head.key=='mara':
                part_for_radio(part.points,.066,(-.089,-.009,1.591),.042)
            elif head.key=='sophia':
                part_for_radio(part.points,.070,(-.078,-.003,1.533),.014)
        elif head.key=='mara' and part.name in {'Chignon','Loops','Halo'}:
            flare_knot(part.points,head.origin)
        elif part.name=='Flyaways':
            fit_loose_hair(part,scalp,rng)
        yield part


def finish(head, groups, skin):
    rng = np.random.default_rng(81711)
    scalp = hair.Scalp(head)
    yield from fit_groups(head,groups,scalp,skin,rng)
    if head.key=='captain':
        wave = crest(scalp,rng)
        skin.seat(wave)
        yield wave
        wisps = feather(scalp,wave,np.random.default_rng(12663))
        skin.seat(wisps)
        yield wisps
        yield jawline(skin,rng)
    if head.key=='malik':
        yield fade(scalp,rng)
        curl = twists(scalp,np.random.default_rng(8067))
        fit_sweep(curl,scalp,skin,np.random.default_rng(38473))
        yield curl
    if head.key in {'captain','malik'}:
        line = front_fringe(scalp,rng,border)
        skin.seat(line)
        yield line
    if head.key!='malik':
        yield temple_transition(scalp,rng)
    if head.key in {'sophia','mara'}:
        folds = swept_locks(scalp,np.random.default_rng(76021))
        yield folds
        yield temple_sweep(scalp,np.random.default_rng(39110))
        wisps = rng if head.key=='sophia' else np.random.default_rng(31998)
        yield baby_hair(scalp,wisps)
        yield loose_paths(head,rng)
    if head.key=='mara':
        yield high_knot(scalp,np.random.default_rng(25107))
        loops = side_curls(scalp,np.random.default_rng(18665))
        soft_trim(loops,head)
        yield loops
    if head.key=='sophia':
        yield sophia_fringe(skin,rng)
        stylist = np.random.default_rng(97351)
        yield loop_shape(scalp,stylist)
        yield flyaways(scalp,stylist)
        yield silk(scalp,folds,stylist)
    yield brows(head.key, skin, rng)


def root_shadow(head, groups):
    """A fine opaque undercoat fitted directly to dense scalp triangles.

    This keeps the silhouette solid as real-time LOD thins the outer locks.
    The undercoat recedes below the skin several mm before the hairline.
    """
    names = {'Sweep','Underlayer','Waves','Coils','Fade'}
    roots = np.concatenate([part.points[:,0] for part in groups if part.name in names])
    close = cKDTree(roots)
    tri = head.tri
    q = head.v - head.origin
    low,change = border(head.key,q)
    margin = q[:,2]-low-change
    keep = tri[(margin[tri].max(axis=1)>.002)]
    keep = keep[close.query(head.v[keep].mean(1))[0] < .0064]
    idx, remap = np.unique(keep.ravel(),return_inverse=True)
    p = head.v[idx]
    faces = remap.reshape(-1,3)
    normal = np.zeros_like(p)
    corners = p[faces]
    area = np.cross(corners[:,1]-corners[:,0],corners[:,2]-corners[:,0])
    for k in range(3):
        np.add.at(normal,faces[:,k],area)
    offset = {'malik':.016,'captain':.021}.get(head.key,.010)
    if head.key == 'mara':
        # Let the roots of the swept fringe set the edge at the forehead.
        # Keep the opaque backing under the knot and behind the headset.
        side, back = q[idx,:2].T
        forehead = hair.smooth((-.047-back)/.032)
        front = forehead*(1.-hair.smooth((abs(side)-.044)/.021))
        offset += front*(.0084 + .0026*np.sin(153.*side+.4))
    if head.key=='captain':
        side,back,up = q[idx].T
        above_ear = hair.smooth((abs(side)-.071)/.012)*hair.smooth((.024-abs(back+.014))/.013)
        offset += .022*above_ear*hair.smooth((.026-abs(up))/.015)
    support = .007-close.query(p)[0]
    thick = np.clip(np.minimum(margin[idx]-offset,support)*.39,-.0032,.00118)
    edges = faces[:,[0,1,1,2,2,0]].reshape(-1,2)
    rim, count = np.unique(np.sort(edges,axis=1),axis=0,return_counts=True)
    thick[np.unique(rim[count==1])] = -.0028
    p = p+hair.unit(normal)*thick[:,None]
    return p, faces

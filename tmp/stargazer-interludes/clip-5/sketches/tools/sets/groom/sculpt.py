"""Refine the portrait silhouettes in millimetres, then write metres on the cast."""
import bpy
from mathutils.bvhtree import BVHTree
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree

from growth import Locks, hair
from chignon import loop_shape, flyaways, silk
from barber import crest, fade, front_fringe, temple_transition
from beard import chin_tuft, exposed, moustache, jawline
from hairline import baby_hair, border, loose_paths, revise, swept_locks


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
    'sophia': ((12,18,33,42,51), (1572.8,1574.4,1576.3,1575.9,1572.4), 3.8, 4.8, 318, 29),
    'mara': ((11,21,34,46,54), (1625.5,1629.7,1633.,1633.3,1629), 5.1, 6.8, 436, 35),
    'malik': ((13,21,36,48,58), (1775.2,1776.6,1778.5,1778.7,1776.4), 6.7, 5.6, 472, 32),
    'captain': ((14,24,38,48,58), (1695,1697,1700,1700,1696), 6.5, 7.1, 610, 40),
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
    z += (near*length*.54 + rng.normal(.26,.64,n))[:,None]*t
    z += (np.sin(t*2.72) * rng.normal(.64,.36,(n,1)))
    x *= side[:,None]
    lift = (rng.uniform(.46,1.12,(n,1))*np.sin(t*2.47) + .23*t - .10)
    y = skin.depth(x,z) - lift
    pts = .001*np.stack((x,y,z),axis=-1)
    silver = None
    if key=='captain':
        silver = np.broadcast_to((rng.random(n)<.14)[:,None], x.shape)
    return Locks('Brows', pts, hair.TAPER(7, radius*1.e-6, .17), silver)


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
    m = 23
    for count, width, guide in paths:
        count = max(5,round(count*.44))
        path = CubicSpline(np.linspace(0,1,len(guide)),guide,axis=0)
        span = np.linspace(0,1,m)[None,:]*rng.uniform(.79,1.027,(count,1))
        coords = path(span) + rng.normal(0,1,(count,1,3))*np.array([width,.69,width*.41])
        coords += hair.noise(rng,count,m,.41,2)
        x,z,away = np.moveaxis(coords,-1,0)
        x = np.clip(x, -66, 66)
        y = skin.depth(x,z) - away
        locks.append(np.stack((x,y,z),axis=-1)*.001)
    return Locks('Fringe',np.concatenate(locks),hair.TAPER(m,3.1e-5,.11))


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


def finish(head, groups, skin):
    rng = np.random.default_rng(81711)
    scalp = hair.Scalp(head)
    for part in groups:
        if part.name=='Moustache':
            yield moustache(skin,rng)
            yield chin_tuft(skin,rng)
            continue
        if part.name in {'Stubble','Jaw','Chin','Sideburns'}:
            part = exposed(part,head,skin)
        if part.name in {'Sweep','Waves','Coils','Fade'}:
            revise(scalp,part,rng)
            if part.name in {'Coils','Fade'}:
                # Keep tight curls together at the line instead of isolated tufts.
                q = part.points[:,0] - head.origin
                low,shift = border(head.key,q)
                stray = (q[:,1]<-.052)&(q[:,2]<low+.59*shift+.0014)
                part.points = part.points[~stray]
            skin.seat(part)
        if part.name in {'Tendrils','Ringlets','Underlayer'}:
            soft_trim(part,head)
            if head.key=='mara':
                part_for_radio(part.points,.066,(-.089,-.009,1.591),.042)
            if head.key=='sophia':
                part_for_radio(part.points,.070,(-.078,-.003,1.533),.014)
        if head.key=='mara' and part.name in {'Chignon','Loops','Halo'}:
            # The high knot opens into a broad, asymmetric fan above the band.
            hair_bun = part.points - head.origin
            flare = hair.smooth((hair_bun[...,2]-.068)/.075)
            part.points[...,0] += flare*(.52*hair_bun[...,0]-.023)
            part.points[...,2] += flare*(.014+.09*hair_bun[...,2])
        if part.name=='Flyaways' and head.key=='mara':
            # Preserve the curl, but avoid occasional isolated hairs standing straight out.
            span = np.linalg.norm(part.points-part.points[:,:1],axis=-1).max(axis=1)
            part.points = part.points[span<.052]
        yield part
    if head.key=='captain':
        wave = crest(scalp,rng)
        skin.seat(wave)
        yield wave
        yield jawline(skin,rng)
    if head.key=='malik':
        yield fade(scalp,rng)
    if head.key in {'captain','malik'}:
        line = front_fringe(scalp,rng,border)
        skin.seat(line)
        yield line
    if head.key!='malik':
        yield temple_transition(scalp,rng)
    if head.key in {'sophia','mara'}:
        yield swept_locks(scalp,rng)
        if head.key=='sophia':
            yield baby_hair(scalp,rng)
        yield loose_paths(head,rng)
    if head.key=='sophia':
        yield sophia_fringe(skin,rng)
        stylist = np.random.default_rng(97351)
        yield loop_shape(scalp,stylist)
        yield flyaways(scalp,stylist)
        yield silk(scalp,stylist)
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
    support = .007-close.query(p)[0]
    thick = np.clip(np.minimum(margin[idx]-offset,support)*.39,-.0032,.00118)
    edges = faces[:,[0,1,1,2,2,0]].reshape(-1,2)
    rim, count = np.unique(np.sort(edges,axis=1),axis=0,return_counts=True)
    thick[np.unique(rim[count==1])] = -.0028
    p = p+hair.unit(normal)*thick[:,None]
    return p, faces

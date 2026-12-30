"""Rest-shape corrections in the actor's sagittal frame, in millimetres.

The marked lower centre of the *painting* was originally attached to vertex
16958. On the full head that point is on the front of the mental pad. A band
of living tissue continues another 10 to 20 mm to its lowest visible point.
Use the painted outline for the underside. Keep the dental contacts, tongue,
collar interface and the true spherical eye surfaces.
"""
from typing import NamedTuple

import numpy as np
from profiles import refine

from portrait_uv import frame_axes, smooth


class Portrait(NamedTuple):
    socket: float         # Medial translation of each globe
    temple: float         # Reduction at the lateral canthus
    width: float          # Scale about the centre of the lip seam
    depth: float          # Setback of the prominent lower vermilion
    height: float         # Scale about the opposed wet margins
    chin: float           # Rise of the lowest point of the chin
    projection: float     # Forward excursion of the mental pad
    angle: float          # Width change at the jaw angle, each side


# Measurements from the two calibrated portrait cameras. Position of the
# iris and the canthi are separate constraints. In particular they move in
# opposite directions on Mara and Malik.
PORTRAITS = {
    'sophia': Portrait(2.415, 4.33, .968, .12, .981, 13.28, 2.67, -1.8),
    'mara': Portrait(-1.895, 3.5, .944, .41, .956, 9.42, 1.6, -.14),
    'malik': Portrait(-1.666, 3.89, .965, 1.54, .914, 8.1, 1.4, -.22),
    'captain': Portrait(1.578, 5.47, .937, .36, .913, 9.15, 2.5, 1.19),
}


def sockets(points,eyes,parts,design):
    for sign,part,c in zip((-1,1),parts,eyes):
        # Transport the globe rigidly. Close the outer corner following its
        # present arc around the eyeball, never by flattening the globe.
        points[part,0] -= sign*design.socket
        p = points[:24049]
        x,d,z = ((p-c)*[sign,-1,1]).T.copy()
        orbit = smooth(-19.,-8.,x)*smooth(29.,15.,x)
        orbit *= smooth(22.,9.,abs(z))*smooth(-7.,4.,d)*smooth(31.,20.,d)
        inner = smooth(-14.,-3.,x)
        delta = design.socket*inner+(design.temple-design.socket)*smooth(1.,15.,x)
        move = orbit*delta
        p[:,0] -= sign*move
        relative = move-design.socket*orbit
        # Spread a change of radius into the outer socket. The nasolacrimal
        # fold is anterior to the sphere, and retains its own curvature.
        sweep = np.sqrt(np.maximum(.01,d*d+x*x-(x-relative)**2))-d
        amount = .84*smooth(0.,5.,d)*smooth(17.,10.,abs(z))
        p[:,1] -= amount*np.clip(sweep,-1.8,3.3)


def lips(p,design):
    x,d,z = ((p-p[[2905,2883]].mean(0))*[1.,-1.,-1.]).T.copy()
    radius = abs(x[6135])
    # The full cheek participates in the last few mm of the corner.
    area = smooth(radius+20.,radius-1.,abs(x))*smooth(-29.,-9.,d)
    area *= smooth(-20.,-8.,z)*smooth(29.,12.,z)
    p[:,0] += (design.width-1.)*x*area
    # Keep the existing lip-to-lip contact when the roll is compressed.
    support = area*smooth(-8.,1.2,d)
    distance = np.sign(z)*np.maximum(0.,abs(z)-.95)
    p[:,2] += (1.-design.height)*distance*support
    p[:,1] += design.depth*smooth(-4.,5.,z)*support


def mandible(p,design):
    x,d,z = ((p-p[16958])*[1.,-1.,-1.]).T.copy()
    pad = smooth(68.,16.,abs(x))
    jaw = z+.0055*x*x
    rise = smooth(-22.,14.,jaw)*smooth(79.,33.,jaw)
    rise *= smooth(-92.,-25.,d)*(.24+.76*pad)
    p[:,2] += design.chin*rise
    p[:,1] -= design.projection*pad*smooth(-36.,-.5,d)*smooth(-22.,-1.,z)*smooth(39.,14.,z)
    # The posterior corner articulates beside the ear. Keep its falloff
    # away from the collar edge, ear canal and underside of the tongue.
    edge = smooth(29.,54.,abs(x))*smooth(81.,66.,abs(x))
    edge *= smooth(-70.,-33.,z)*smooth(18.,-8.,z)*smooth(-123.,-64.,d)
    p[:,0] += np.sign(x)*design.angle*edge


def ear_angle(p,root,opening,raise_lobe):
    """Swing the helix about the anterior attachment of the ear.

    The outer rim is missing in the front view but already nearly right in
    the turn. A rigid swing brings it forward as it travels out, preserving
    the folds and carrying the canal only a small fraction of the way.
    """
    x,d,h = ((p-p[16958])*[1.,-1.,1.]).T.copy()
    radius,depth,height = root
    u,v = abs(x)-radius,d-depth
    hinge = smooth(-12.,7.,u)*smooth(14.,-4.,v)*smooth(-60.,-30.,v)
    hinge *= smooth(-41.,-20.,h-height)*smooth(46.,28.,h-height)
    angle = np.deg2rad(opening)*hinge
    c,s = np.cos(angle),np.sin(angle)
    p[:,0] += np.sign(x)*((c-1.)*u-s*v)
    p[:,1] -= s*u+(c-1.)*v
    p[:,2] += raise_lobe*hinge*smooth(4.,-23.,h-height)


def jaw_and_neck(p):
    """The sternomastoids broaden smoothly behind the angle of Malik's jaw.

    The lower edge fades out by the crew seal. The change reaches up to
    the masseter, keeping the squared jaw separate from the forward throat.
    """
    x,d,h = ((p-p[16958])*[1.,-1.,1.]).T.copy()
    cheek = smooth(25.,57.,abs(x))*smooth(80.,62.,abs(x))
    cheek *= smooth(-103.,-61.,d)*smooth(2.,-29.,d)
    cheek *= smooth(-9.,11.,h)*smooth(51.,29.,h)
    muscle = smooth(13.,63.,abs(x))*smooth(99.,68.,abs(x))
    muscle *= smooth(-198.,-147.,d)*smooth(-39.,-95.,d)
    muscle *= smooth(-47.,-19.,h)*smooth(53.,14.,h)
    p[:,0] += np.sign(x)*(6.6*muscle-.19*cheek)
    p[:,1] += 2.8*muscle*smooth(-107.,-151.,d)


def cheek_planes(key, data, p):
    """Calibrate the jaw in both portrait lenses without scaling the eyes.

    The frontal silhouette samples the back of the masseter, while the
    turned silhouette samples a strip towards the front of the cheek.
    Keep the lip roll, tooth rows, ear attachments and collar undisturbed.
    """
    from tissues import clusters
    x,d,h = ((p-p[16958])*[1.,-1.,1.]).T.copy()
    side = np.sign(x)
    a = abs(x)
    mobile = clusters(data) @ np.array(['_Ear' in b or '_Neck' in b for b in data['bones']],float)
    free = smooth(.42,.0,mobile[:len(p)])*smooth(-116.,-72.,d)*smooth(-13.,3.,h)
    edge = smooth(29.,52.,a)*smooth(84.,61.,a)
    outer = smooth(-20.,-57.,d)*smooth(102.,58.,h)*edge
    front = smooth(26.,45.,a)*smooth(-6.,-29.,d)*smooth(-78.,-46.,d)
    rise = smooth(64.,27.,h)*smooth(-6.,18.,h)
    # Allow the oblique contour to project a little ahead of the
    # mandibular angle. Width and depth are measured in millimetres.
    if key=='sophia':
        width = -2.26*outer
        depth = 1.14*front*rise
    elif key=='mara':
        width = -1.76*outer
        depth = 1.24*front*rise
    elif key=='malik':
        width = -.94*outer
        depth = -1.35*front*rise
    else:
        width = -1.77*outer
        depth = 2.23*front*rise
    p[:,0] += free*side*width
    p[:,1] -= free*depth


# Recess behind the bony angle, breadth of the pad, and the rise of
# the submental fold. The latter separates the chin from the throat.
ANGLE = {
    'sophia':  (1.79,.28,2.14),
    'mara':    (2.04,.36,2.48),
    'malik':   (2.63,1.84,1.45),
    'captain': (1.52,1.11,1.74),
}


def chin_line(key, p):
    """Follow the short plane below the mandible, in front of the neck."""
    x,d,h = ((p-p[16958])*[1.,-1.,1.]).T.copy()
    taper, breadth, lift = ANGLE[key]
    side = abs(x)
    angle = h-.0096*x*x-.151*d
    # The support ends before the chin centre, mouth and ear canal.
    back = smooth(-16.,-47.,d)*smooth(-113.,-75.,d)
    fold = smooth(-25.,-1.,angle)*smooth(28.,4.,angle)
    fold *= smooth(-36.,-14.,h)*smooth(55.,27.,h)
    rim = smooth(-2.,-14.,d)*smooth(-91.,-49.,d)
    pocket = smooth(35.,52.,side)*smooth(86.,58.,side)
    pad = smooth(8.,27.,side)*smooth(62.,39.,side)
    p[:,0] -= np.sign(x)*fold*(back*pocket*taper+rim*pad*breadth)
    p[:,2] += (rim+.43*back)*fold*lift
    p[:,1] += smooth(-14.,-47.,d)*smooth(-83.,-62.,d)*fold*lift*.44


def tailor(key,data):
    points = data['head_v']*1000.
    eyes = frame_axes(data)
    parts = [np.unique(data['head_tri'][data['head_mat']==slot]) for slot in [4,3]]
    design = PORTRAITS[key]
    sockets(points,eyes,parts,design)
    lips(points[:24049],design)
    mandible(points[:24049],design)
    # Retain the overbite and keep both dental arches and the tongue in
    # register. The distance to the lip seal differs for each fitted muzzle.
    bite = {'sophia':.94,'mara':1.28,'malik':1.73,'captain':-1.46}
    points[24049:28295,2] += bite[key]
    refine(key,points)
    if key=='malik':
        jaw_and_neck(points[:24049])
        ear_angle(points[:24049],(75.,-105.,88.),6.8,3.2)
    if key=='sophia':
        ear_angle(points[:24049],(63.,-87.,65.),12.7,1.25)
    cheek_planes(key,data,points[:24049])
    chin_line(key, points[:24049])
    return points*.001

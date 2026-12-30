"""The fine outer hair of Sophia's pinned knot and the light tips of her brows.

The knot sits against the back of the skull. Its outer loops are swept back
over the ear and end at different depths. All lengths are in millimetres.
"""
import numpy as np
from mathutils.bvhtree import BVHTree

from accents import Sweep
from clumps import ramp, respace
from guide_spacing import soften


def arch(group, origin, samples):
    """Thin the close-set roots and turn only the tips, retaining the bind."""
    p = (group.points-origin)*1000.
    x,y,z = np.moveaxis(p,-1,0)
    start = x[:,0].copy()
    side = np.sign(start)
    far_arch = side>0.
    radius = abs(start)
    n,m = x.shape
    rng = np.random.default_rng(64261)
    t = np.linspace(0.,1.,m)[None]
    fan = ramp((33.-radius)/18.)
    tail = ramp((radius-35.)/12.)
    core = ramp((radius-11.)/7.)*ramp((44.-radius)/11.)
    # Sparse leaders and much finer neighbours make the ends discontinuous
    # in silhouette. The shorter brow has a steeper return on its inside.
    leader = rng.random(n)<(.16+.055*fan)
    dark = np.where(far_arch,.64,.46)
    taper = 1.-dark*core-(.31+.074*far_arch)*fan-.07*tail
    taper *= rng.uniform(.73,1.09,n)
    width = np.where(leader,.83+.08*tail,np.clip(taper,.18,.96))
    group.width = np.clip(width*group.width,.13,1.13)
    group.exposure = np.where(leader,.94,1.39)*rng.uniform(.88,1.13,n)
    # Individual shafts at the head of the brow rise and overlap the
    # following row. At the arch their direction becomes more horizontal.
    phase = np.sin(.93*radius+.65*z[:,0])
    tip = (.59*fan-.17*tail+.285*phase+.26*core)*np.where(far_arch,1.23,.95)
    tip += rng.normal(.0,.24,n)*np.where(leader,1.,.63)
    sweep = ramp(t/.92)
    z += sweep*tip[:,None]
    z += (.21*core)[:,None]*np.sin(3.2*t)
    x += sweep*(side*(.21-.75*fan+.17*phase))[:,None]
    y -= sweep*(.19+.11*phase)[:,None]
    soften(p,samples[group.name][1])
    group.points[:,1:] = origin+.001*p[:,1:]


def fitted_knot(scalp, group, step, samples):
    """Tuck the high roll under the rear coil and leave room for a soft puff."""
    points = (group.points-scalp.origin)*1000.
    x,y,z = np.moveaxis(points,-1,0)
    t = np.linspace(0.,1.,points.shape[1])[None]
    free = ramp(t/.23)
    # Press the wider top of the pinned coil inward. The ear and the
    # fringe have their own guides. Keep clear of both fittings.
    back = free*ramp((y-18.)/49.)*ramp((-x-14.)/45.)
    high = back*ramp((z-35.)/82.)
    low = back*ramp((z+46.)/29.)*ramp((19.-z)/33.)
    contour = np.sin(.106*z+.157*y)+.57*np.cos(.116*x-.186*z)
    tuck = free*ramp((z-68.)/62.)*ramp((abs(x)-17.)/38.)
    front = ramp((-y-19.)/46.)
    high_fold = free*ramp((z-78.)/39.)*ramp((x-9.)/32.)*ramp((36.-y)/79.)
    puff = free*front*ramp((x-34.)/29.)*ramp((z-19.)/34.)*ramp((99.-z)/39.)
    x += high*(8.31+1.24*contour)-low*(1.02+.86*contour)
    x -= np.sign(x)*tuck*(4.91+.76*contour)
    y += low*(6.33+1.37*contour)-high*(4.72+.71*contour)
    z -= high*(8.61+.99*contour)+tuck*(2.86+.79*front)
    # The outer veil bows out, then falls back into the longer sweep.
    x -= high_fold*2.41
    z -= high_fold*(3.71+.42*contour)
    x += puff*(2.43+.72*contour)
    y -= puff*(1.36+.47*contour)
    proposal = scalp.origin+.001*points
    proposal[:,0] = group.points[:,0]
    scalp.tension(group,proposal)
    # The inside of a returning loop can tighten sharply as the outer
    # sweep moves. Round the bend once for both sets of knot spacing.
    local = (group.points-scalp.origin)*1000.
    soften(local,samples[group.name][1])
    group.points[:,1:] = scalp.origin+.001*local[:,1:]
    respace(group.points,step)
    # Vary the reflection by small groups along each fold. Their
    # response is driven by the actual lights on the dressed actor.
    if group.name in ('Parting','Silk','Twist'):
        tilt = np.sin(.19*y+.17*z)+.53*np.sin(.43*y-.37*x)
        if group.name=='Twist':
            group.exposure = np.ones(len(x))
            cover = back*ramp((-x-51.)/32.)*ramp((z+32.)/39.)
            gain = np.max(cover*(.09+.19*tilt),axis=1)
        else:
            gain = np.max(puff*(.61+.36*tilt),axis=1)
        group.exposure = np.minimum(1.95,group.exposure*(1.+gain))


def comb(scalp, groups, step, samples):
    for group in groups:
        if group.name=='Brows':
            arch(group,scalp.origin,samples)
        if group.name in {'Twist','Halo','Crown wisps','Sweep','Silk','Parting','Flyaways','Wisps'}:
            fitted_knot(scalp,group,step,samples)


def loose_ends(scalp,groups,samples,step,neutral,triangles):
    """Short groups turn across the longer sweep, keeping skin at their roots."""
    brush = Sweep('sophia',scalp.origin,groups,samples,step)
    brush.rng = np.random.default_rng(23781)
    # The lower return leads into the bun in small overlapping C curves.
    brush.fan('Sweep',
              [(-65,9,40),(-80,21,28),(-91,44,17),(-100,72,7),
               (-101,91,-9),(-92,99,-25),(-89,83,-33),(-81,65,-32)],
              [(-70,7,56),(-86,17,57),(-96,40,65),(-105,67,60),
               (-107,87,42),(-104,91,28),(-92,91,22),(-83,78,29)],
              5,45,space=3.28,flex=3.88,width=.86,light=1.24)
    # Fine loops break the upper roll into smaller, irregular groups.
    brush.fan('Sweep',
              [(-56,19,75),(-78,36,78),(-95,54,77),(-107,68,60),
               (-106,87,39),(-99,93,20),(-96,87,12),(-91,81,7)],
              [(-34,9,99),(-55,24,123),(-72,41,127),(-84,63,117),
               (-92,77,105),(-96,81,91),(-95,80,76),(-87,66,59)],
              5,36,space=2.93,flex=4.51,width=.76,light=1.23)
    # Shorter ends fan back across the long shoulder of the coil.
    brush.fan('Twist',
              [(-57,31,54),(-86,48,67),(-96,57,59),(-107,69,42),
               (-106,88,21),(-99,98,19),(-96,105,32),(-91,98,46)],
              [(-49,31,77),(-77,54,91),(-89,69,85),(-98,77,78),
               (-102,89,64),(-99,95,52),(-96,98,44),(-92,98,44)],
              6,25,space=3.36,flex=4.14,width=1.01,light=1.42)
    # Several curling ends untwist at the high shoulder, where the
    # long sweep is tucked into the chignon. Keep their timing uneven.
    brush.fan('Twist',
              [(-56,17,65),(-86,27,72),(-99,39,60),(-109,63,41),
               (-117,87,28),(-109,105,38),(-94,110,42),(-91,99,38)],
              [(-35,17,85),(-59,34,117),(-84,46,121),(-94,54,118),
               (-95,65,113),(-91,78,108),(-87,90,99),(-87,101,83)],
              6,18,space=3.33,flex=3.93,width=.88,light=1.23)
    # A finer return over the forward shoulder releases the free ends
    # before the tips turn downwards alongside the unaltered fringe.
    brush.fan('Parting',
              [(8,-69,93),(21,-78,109),(35,-81,112),(49,-81,101),
               (62,-73,85),(69,-67,68),(76,-61,51),(75,-59,36)],
              [(4,-86,75),(20,-92,84),(34,-91,79),(47,-90,69),
               (57,-88,55),(64,-84,41),(65,-81,23),(61,-81,13)],
              6,55,space=2.54,flex=2.42,width=.76,light=1.54)
    brush.fan('Parting',
              [(22,-67,89),(41,-78,101),(51,-79,96),(62,-79,84),
               (71,-71,71),(79,-66,56),(83,-59,37),(82,-53,21)],
              [(19,-83,76),(39,-89,85),(55,-85,77),(67,-76,65),
               (77,-69,51),(81,-65,38),(77,-63,24),(71,-60,13)],
              4,43,space=2.62,flex=2.82,width=.61,light=1.58)
    result = brush.finish()
    lines = result['points']
    # Turn the outer ribbons under their neighbours along the high
    # contour. Finer tips rise just above it and then slip back inside.
    ends = (lines-scalp.origin)*1000.
    x,y,z = np.moveaxis(ends,-1,0)
    free = ramp(brush.t/.31)
    fall = brush.rng.uniform(.76,1.19,(len(lines),1))
    upper = ramp((z-29.)/56.)
    folded = ramp((-x-31.)/51.)*free*fall
    front = ramp((x-19.)/37.)*free*fall
    x += folded*(2.64+3.04*upper)-front*(1.09+6.51*upper)
    y += front*(.87+2.51*upper)-folded*(1.14+2.44*upper)
    z -= folded*(1.83+4.21*upper)+front*(.73+4.32*upper)
    lines[:,1:] = scalp.origin+ends[:,1:]*.001
    result['width'] *= .88
    skin = BVHTree.FromPolygons(neutral,triangles,all_triangles=True)
    slack = (1.-ramp(brush.t/.31))[:,None]
    for line in lines:
        point,normal,_,_ = skin.find_nearest(line[0]+brush.rng.normal(0.,.00069,3))
        root = np.asarray(point)-.00014*np.asarray(normal)
        line += slack*(root-line[0])
    return result


def close_curls(group,step,samples):
    """Preserve tip curvature at both knot spacings."""
    p = 1000.*group.points
    soften(p,samples[group.name][1])
    group.points[:,1:] = p[:,1:]*.001
    respace(group.points,step)

"""Light admitted through the actual combed volume, in head rest space.

Each sampled point has a soft occlusion and a direction toward the open
part of the hemisphere. Both rotate with the actor, and the same probes
are retained by the player's light packet. Cycles traces the hair itself.
"""
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates


# Millimetres. The field resolves curls, while smoothing individual shafts.
PITCH = 1.4
RANGE = 13


def sample_points(group):
    return np.asarray(group.points*1000.,dtype='f4')


def deposit(grid,lower,group):
    """Splat projected shaft area. Longer segments cross several cells."""
    radius = group.radius*1000.
    span = radius[:-1]+radius[1:]
    p = (sample_points(group)-lower)/PITCH
    d = np.diff(p,axis=1)
    length = np.linalg.norm(d,axis=-1)
    steps = int(np.clip(np.ceil(np.quantile(length,.85)),1,9))
    mass = length*span/(PITCH*PITCH*steps)
    if group.width is not None:
        mass *= group.width[:,None]
    for fraction in (np.arange(steps,dtype='f4')+.5)/steps:
        cell = np.rint(p[:,:-1]+d*fraction).astype('i4')
        np.add.at(grid,tuple(np.moveaxis(cell,-1,0)),mass)


def transmission(grid,axis,density_scale):
    """Optical thickness on each side of a point, with a finite path length."""
    density = np.moveaxis(grid,axis,0)
    c = np.cumsum(density,axis=0)
    before = c.copy()
    before[RANGE:] -= c[:-RANGE]
    ahead = c.take(np.minimum(np.arange(len(c))+RANGE,len(c)-1),axis=0)-c
    before -= .5*density
    ahead += .5*density
    # More than one filament follows each baked guide, including companions
    # in the Blender comb. Clear clump edges keep their specular reflection.
    behind = np.moveaxis(np.exp(-density_scale*before),0,axis)
    front = np.moveaxis(np.exp(-density_scale*ahead),0,axis)
    return behind,front


def encode(a,bent):
    """One 16-bit word per point. The direction has two octahedral coordinates."""
    unit = bent/np.maximum(np.sum(abs(bent),axis=-1,keepdims=True),1.e-8)
    u,v,w = np.moveaxis(unit,-1,0)
    s = np.where(u<0.,-1.,1.)
    t = np.where(v<0.,-1.,1.)
    x = np.where(w<0.,s*(1.-abs(v)),u)
    y = np.where(w<0.,t*(1.-abs(u)),v)
    i = np.rint(15.5+15.5*x).astype('<u2')
    j = np.rint(15.5+15.5*y).astype('<u2')
    k = np.rint(np.clip(63.*a,0.,63.)).astype('<u2')
    return i+(j<<5)+(k<<10)


def shelter(key,locks,attached):
    hair = [group for group in locks if group.name not in attached]
    lower = np.floor(1000.*np.min([p.points.min((0,1)) for p in hair],axis=0))-5*PITCH
    upper = np.ceil(1000.*np.max([p.points.max((0,1)) for p in hair],axis=0))+5*PITCH
    grid = np.zeros(np.ceil((upper-lower)/PITCH).astype(int),'f4')
    for group in hair:
        deposit(grid,lower.astype('f4'),group)
    grid = gaussian_filter(grid,1.18)
    mean = np.zeros_like(grid)
    field = []
    for axis in range(3):
        behind,front = transmission(grid,axis,2.25 if key=='malik' else .81)
        mean += (behind+front)/6.
        field.append(front-behind)
    out = {}
    for group in hair:
        p = sample_points(group)
        cells = np.moveaxis((p-lower.astype('f4'))/PITCH,-1,0)
        light = map_coordinates(mean,cells,order=1)
        bent = np.stack([map_coordinates(f,cells,order=1) for f in field],axis=-1)
        out[group.name] = encode(light,bent)
    return out

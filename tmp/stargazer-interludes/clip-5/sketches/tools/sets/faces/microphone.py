"""Recover the jaw pigment behind the two painted microphone positions."""
import numpy as np
from scipy.sparse import diags

from diffusion import diffuse
from portrait_uv import smooth
from reflectance import field, projected


# Normalized coordinates in Mara's two calibrated portraits.
BOOM = {
    'front': ((.388, .354), (.452, .341)),
    'turn': ((.479, .426), (.551, .412)),
}


def microphone_distance(uv, view):
    a, b = np.asarray(BOOM[view])
    t = np.clip((uv-a)@(b-a)/np.dot(b-a,b-a), 0., 1.)
    return np.linalg.norm((uv-a)-t[:,None]*(b-a), axis=1)


def jaw_samples(view, basis, exposure):
    """Match the inverse illumination used by the two skin shaders."""
    name, path, uv, visible = view
    radiance, alpha = projected(path, uv)
    stops = np.clip(basis@np.asarray(exposure[name]), -.97, .84)
    pigment = radiance*np.exp2(-.78*stops)
    distance = microphone_distance(uv, name)
    # Ignore the capsule, the shadow of its lip and cold reflected highlights.
    keep = np.clip(visible,0.,1.)*alpha*smooth(.022,.030,distance)
    skin = smooth(.065,.13,pigment[:,0])*smooth(.016,.071,pigment[:,0]-pigment[:,1])
    weight = keep**2*skin
    return distance, weight, pigment*weight[:,None]


def recover_jaw(operator, points, normals, views, exposure, base):
    """Inpaint the common blind spot along the skin, never across the mouth."""
    # Restrict the solve to the projected boom and the front of the mandible.
    # Along the perimeter preserve the existing whole-head estimate.
    basis = field(normals)
    a, b = [jaw_samples(view,basis,exposure) for view in views]
    amount = smooth(.057,.027,np.maximum(a[0],b[0]))*smooth(.039,.073,points[:,2])
    rows = np.flatnonzero((amount>0.) & (operator.diagonal()>0.))
    patch = operator[rows,:][:,rows]
    patch -= diags(patch.sum(axis=1).A1)
    # A weak prior regularizes any disconnected, entirely unseen triangles.
    prior = .0004
    confidence = prior+a[1][rows]+b[1][rows]
    measured = a[2][rows]+b[2][rows]+prior*np.asarray(exposure['mid'])
    fill = diffuse(patch,measured/confidence[:,None],confidence,2.1)
    result = base.copy()
    result[rows] += (fill-base[rows])*amount[rows,None]
    return result

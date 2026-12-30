"""Carry the fitted shapes of the finished films onto the full articulated cast.

Both exports retain Creator's 33,845 point indexing. The earlier engine cut at
the collar, then packed a subset of the points. Reconstruct that correspondence
from topology. No closest-point transfer is used for the face, mouth or eyes.
"""
import base64
from functools import lru_cache
import json
from pathlib import Path

import numpy as np
from scipy.linalg import orthogonal_procrustes
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[4]
SOURCE = ROOT/'film/assets/faces/sources'
CAST = ROOT/'film/blender/cast/source'
FILM = json.loads((ROOT.parents[2]/'js/voidbound/head-data.mjs').read_text()
                  .split('export default ',1)[1].strip().rstrip(';'))
NAMES = {'sophia':'SophiaKo','mara':'MaraChawla','malik':'MalikWright','captain':'MinhoKo'}
ROLE = {'sophia':'hana','mara':'engineer','malik':'pilot','captain':'captain'}


def smooth(a,b,x):
    f = np.clip((x-a)/(b-a),0.,1.)
    return f*f*(3.-2.*f)


def studio(points):
    return points[:,[0,2,1]]*[1000.,-1000.,-1000.]+[0.,1590.,-40.]


def model(points):
    return (points-[0.,1590.,-40.])[:,[0,2,1]]*[.001,-.001,-.001]


def reference(key):
    name = 'sophia' if key=='sophia' else ROLE[key]
    with np.load(SOURCE/(name+'-base.npz')) as src:
        return studio(src['v'])


def unpack(blob,fmt):
    return np.frombuffer(base64.b64decode(blob),fmt).reshape(-1,3)


@lru_cache(maxsize=1)
def retained():
    # The engine uses Mara's collar line for the whole cast.
    first = reference('mara')
    with np.load(CAST/'MaraChawla.npz') as src:
        tri = src['head_tri']
    keep = np.zeros(len(first),bool)
    keep[:28295] = True
    keep[28955:30495] = True
    cropped = tri[(keep & (first[:,1]<135))[tri].all(1)]
    ids,faces = np.unique(cropped,return_inverse=True)
    if not np.array_equal(faces.reshape(-1,3)[:,::-1],unpack(FILM['triangles'],'<u2')):
        raise ValueError('The film and the performance no longer share head topology')
    return ids


def similarity(rest,bind):
    # The facial kit is in one size. The cast in the room are different
    # heights. Reject the collar and the stretched part of the nape.
    good = (rest[:,1]<83)&(np.arange(len(rest))<24049)
    for _ in range(3):
        src,tar = rest[good].mean(0),bind[good].mean(0)
        r,h = orthogonal_procrustes(rest[good]-src,bind[good]-tar)
        scale = h/np.sum((rest[good]-src)**2)
        error = np.linalg.norm((rest-src)@r*scale+tar-bind,axis=1)
        good &= error<.67
    if np.sum(good)<12500 or np.linalg.det(r)<.99:
        raise ValueError('Inconsistent registration of the actor')
    return src,tar,r,scale


@lru_cache(maxsize=4)
def template(key):
    film = ROLE[key]
    ids = retained()
    with np.load(CAST/(NAMES[key]+'.npz')) as source:
        before = source['head_v'].astype(float)
    bind = studio(before)
    original = reference(key)
    src,tar,r,scale = similarity(original,bind)
    sculpt = unpack(FILM['models'][film],'<i2')*.01
    # Preserve the complete neck, including the original seam under the coat.
    delta = np.zeros_like(original)
    delta[ids] = sculpt-original[ids]
    weight = smooth(126.,89.,original[:,1])
    result = bind+delta@r*scale*weight[:,None]
    # Sclerae are spheres and rotate as a unit. A non-rigid deformation
    # applied to them directly would flatten the corneal bulge.
    for first in (28955,29725):
        band = slice(first,first+770)
        result[band] = bind[band]+np.mean(result[band]-bind[band],axis=0)
    after = model(result)
    local = (result-tar)@r.T/scale+src
    lens = FILM['cameras'][film]
    return before,after,local,lens


@lru_cache(maxsize=4)
def fit(key):
    from articulation import LipContact
    if __package__:
        from .auricle import fit_ears
    else:
        from auricle import fit_ears
    from contour import tailor
    from nasal_vault import restore_vault
    before,after,local,lens = template(key)
    with np.load(CAST/(NAMES[key]+'.npz')) as source:
        fields = ['head_tri','head_mat','head_w_val','head_w_row','head_w_col','bones']
        subject = {name:source[name] for name in fields}
    subject['head_v'] = after
    fitted = tailor(key,subject)
    fit_ears(key,subject,fitted)
    restore_vault(key,before,fitted,subject['head_tri'][subject['head_mat']==0])
    from facial_planes import support
    from facial_relief import rolls
    from mandibular import shape

    subject['head_v'] = fitted
    contact = LipContact(subject)
    contact.rest(fitted)
    shape(key,subject)
    with np.load(CAST/(NAMES[key]+'.npz')) as source:
        support(key,fitted,source)
        rolls(key,fitted,source)
    LipContact(subject).rest(fitted)
    return before,fitted,local,lens


@lru_cache(maxsize=4)
def printed(key):
    """Coordinates of the older three-quarter painting on the *neutral* skin."""
    _,_,p,lens = template(key)
    axes = np.asarray(lens['axes']).reshape(3,3)
    c = p@axes+lens['origin']
    middle = np.asarray(lens['eye'])[:2]
    q = middle+(c[:,:2]-middle)/(1.-c[:,2:3]/lens['eye'][2])
    guides = np.asarray(lens['guides'])
    for a in range(0,len(p),1024):
        i = slice(a,a+1024)
        d = (p[i,None]-guides[None,:,:3])/lens['radius']
        q[i] += (1./np.sqrt(1.+np.sum(d*d,axis=2)))@guides[:,3:5]
    return q/724.


@lru_cache(maxsize=4)
def attachment(key):
    before,after,_,_ = fit(key)
    return cKDTree(before[:24049]),(after-before)[:24049]


def deform(key,positions):
    """Extend the face displacement to hair roots, pins and jewellery in metres."""
    tree,change = attachment(key)
    result = np.array(positions,dtype=float,copy=True)
    for a in range(0,len(result),16384):
        pts = result[a:a+16384]
        d,ids = tree.query(pts,k=14)
        gain = smooth(.056,.012,d[:,0])
        w = 1./(d*d+.00025**2)
        w /= w.sum(axis=1,keepdims=True)
        pts += np.einsum('ij,ijk->ik',w,change[ids])*gain[:,None]
    return result


if __name__=='__main__':
    for key in NAMES:
        start,end,_,view = fit(key)
        dist = np.linalg.norm(start-end,axis=1)*1000.
        print(key,'mm',np.round(np.percentile(dist[:24049],[50,95,100]),3),
              'eye edge',np.round(printed(key)[821]*2896.,1))

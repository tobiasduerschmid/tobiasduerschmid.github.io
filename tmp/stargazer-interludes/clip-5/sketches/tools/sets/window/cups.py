"""Fit the captured luminous organs to the actors at this pose.

A cup follows one patch of the undeformed dorsal skin. Recover its barycentric
coordinates and carry them to the corresponding triangle in the held take.
"""
import json
import numpy as np
from scipy.spatial import cKDTree
from coordinates import CACHE, positions, paint, triangles
from optics import Graph

NUMBERS = {38:(3,1.),44:(8,5.4),46:(14,3.8)}


def unit(v):
    return v/np.maximum(1e-9,np.linalg.norm(v,axis=-1,keepdims=True))


def dot(a,b):
    return (a*b).sum(axis=-1)


def attachment(stage, desc, where):
    rest = stage.read(desc['rest'],3)
    up = stage.read(desc['up'],3)
    dorsal = (up[:,1]>.12) & (stage.read(desc['uv'],2)[:,0]<.634)
    indices = stage.read(desc['index'],3,'<u4')
    patches = indices[dorsal[indices].all(axis=1)]
    centers = rest[patches].mean(axis=1)
    _, nearest = cKDTree(centers).query(where,k=16)
    candidates = patches[nearest]
    a,b,c = np.moveaxis(rest[candidates],2,0)
    e, f, g = b-a, c-a, where[:,None]-a
    ee,ff,ef = dot(e,e),dot(f,f),dot(e,f)
    ge,gf = dot(g,e),dot(g,f)
    det = np.maximum(ee*ff-ef*ef,1e-18)
    u,v = (ff*ge-ef*gf)/det,(ee*gf-ef*ge)/det
    w = np.clip(np.stack([1-u-v,u,v],axis=-1),0,1)
    w /= w.sum(axis=-1,keepdims=True)
    delta = (rest[candidates]*w[...,None]).sum(axis=2)-where[:,None]
    best = np.arange(len(where)),np.argmin(dot(delta,delta),axis=1)
    faces, weights = candidates[best],w[best]

    def project(field):
        values = stage.read(desc[field],3)
        return positions((values[faces]*weights[...,None]).sum(axis=1))

    return project('position'),unit(project('normal'))


def spectrum(data, number, phase):
    def fade(t):
        t = np.clip(t,0,1)
        return t*t*(3.-2.*t)

    strength, lot, beat, hue = data[:,4:].T
    wake = fade(((lot+.7548*number)%1-.40)/.10)
    power = .035+wake*(.10+1.9*((beat+.5698*number)%1)**5)
    breath = .8+.2*np.sin(phase*(.4+.9*hue)+40*beat)
    mix = fade((hue-.35)/.55)[:,None]
    colours = (1.-mix)*[.05,.60,1.]+mix*[.10,1.,.76]
    return colours*(strength*power*breath*3.75)[:,None]


def jewel_mesh(where, normal, size, glow):
    """Give every cup a dark collar, a curved lens and a bright centre."""
    u = unit(np.cross(normal,np.where(abs(normal[:,2:])>.86,[0,1,0],[0,0,1])))
    v = np.cross(normal,u)
    steps = 12
    phase = np.arange(steps)*2*np.pi/steps
    radial = u[:,None,:]*np.cos(phase)[None,:,None]+v[:,None,:]*np.sin(phase)[None,:,None]
    profile = np.array([[0,.53,2.86],[.47,.45,1.7],[.91,.16,.48],[1.04,.092,.08],
                        [1.20,.10,.024],[1.42,-.14,0.]])
    # The dome's first ring is a shared apex.
    count = len(where)
    per = 1+(len(profile)-1)*steps
    mount = where+normal*.00026
    verts = np.empty((count,per,3))
    light = np.empty_like(verts)
    verts[:,0] = mount+normal*(size*profile[0,1])[:,None]
    light[:,0] = glow*profile[0,2]
    j = np.arange(steps)
    faces = [np.column_stack([j*0,1+j,1+(j+1)%steps])]
    for i,(radius,h,value) in enumerate(profile[1:]):
        a = 1+steps*i
        verts[:,a:a+steps] = mount[:,None,:]+size[:,None,None]*(radius*radial+h*normal[:,None,:])
        light[:,a:a+steps] = glow[:,None,:]*value
        if i:
            outer = a+j
            adjacent = a+(j+1)%steps
            faces.extend([np.column_stack([outer-steps,outer,adjacent]),
                          np.column_stack([outer-steps,adjacent,adjacent-steps])])
    local = np.concatenate(faces)
    indices = (local[None]+np.arange(count)[:,None,None]*per).reshape(-1,3)
    mesh = triangles('Light organs',verts.reshape(-1,3),indices)
    paint(mesh,'Spectrum',light.reshape(-1,3))
    return mesh


def lens_material():
    g = Graph('Opaline glass • Living light',(.003,.012,.015),.22,.44)
    g.set('Coat Weight',.68)
    g.illuminate(g.attribute('Spectrum'),1.18)
    return g.finish()


def fit(stage, body, detail):
    number, phase = NUMBERS[body['material']]
    file = CACHE.parent/'window'/'cups.json'
    data = np.array(json.loads(file.read_text())[str(number)])
    where = stage.read(detail['position'],3)[::4]
    if not np.allclose(where,data[:,:3],atol=1.e-6):
        raise ValueError('The pattern no longer matches the recorded skin. Capture cups.mjs and transfer.mjs again.')
    points, normals = attachment(stage,stage.info['meshes'][body['mesh']],where)
    return jewel_mesh(points,normals,data[:,3],spectrum(data,number,phase))

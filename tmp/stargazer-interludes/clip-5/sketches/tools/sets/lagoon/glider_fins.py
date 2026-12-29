"""Radial fins of the glider. Store the hinges in a second projection."""
import numpy as np
from scipy.interpolate import PchipInterpolator
from math import pi
from studio import cells, TAU
from glider_body import flank, crown, keel


def fan(stage, name, material, ribs, surface, coarse=False):
    rays, steps = (ribs, 6) if coarse else (ribs*5, 25)
    u, v = np.meshgrid(np.linspace(0, 1, rays+1), np.linspace(0, 1, steps))
    xyz = surface(u, v, ribs)
    uv = np.stack([u, v], -1).reshape(-1, 2)
    stage.mesh(name, material, xyz, cells(steps, rays+1, False), uv)
    if coarse:
        return
    # The shafts of the fin are round and tapered and project above the web.
    spines = xyz[:, ::5].transpose(1,0,2)
    direction = np.gradient(spines, axis=1)
    a = np.cross(direction, np.gradient(spines, axis=0))
    a /= np.linalg.norm(a, axis=2, keepdims=True).clip(.000000001)
    b = np.cross(direction, a)
    b /= np.linalg.norm(b, axis=2, keepdims=True).clip(.000000001)
    count = 7
    phi = np.arange(count)*TAU/count
    radius = .00014+.00103*(1-np.linspace(0, 1, steps))**1.3
    strength = np.ones(ribs+1)
    strength[0] = 2.22 if 'Wing' in name else 1.39
    offsets = (a[:, :, None]*np.cos(phi)[:, None]+b[:, :, None]*np.sin(phi)[:, None])
    spokes = spines[:, :, None]+offsets*(radius*strength[:, None])[:, :, None, None]
    tile = cells(steps, count)
    faces = np.stack([tile+i*steps*count for i in range(len(spines))]).reshape(-1, 4)
    uv = np.broadcast_to(np.stack([u[:, ::5].T, v[:, ::5].T], -1)[:, :, None], spokes.shape[:3]+(2,))
    stage.mesh(name+' rods', 'Ray', spokes, faces, uv.reshape(-1,2))


def corrugation(u, v, count):
    return np.sin(pi*v)*np.cos(count*TAU*u)*.00113


def caudal(u, v, count):
    # Upper leaf is shorter. The lower one can still kick when the body has cleared the surface.
    notch = np.abs(2*u-.95)
    length = .081+.104*notch**2.26+.018*u**12+.017*(1-u)**14
    split = .0028*(np.cos(TAU*u*count)-1)
    z = .291+.045*notch*notch*v*(1-v)+(length+split)*v
    y = .003+(.5-u)*(.026+.188*v+.104*notch*v**1.32+.067*u**7*v)
    x = corrugation(u,v,count)+.009*np.sin(y*16)*v**2
    return np.stack([x,y,z], -1)


def dorsal(u, v, count, high):
    if high:
        length = PchipInterpolator([0,.05,.16,.32,.6,.9,1],[.033,.057,.062,.034,.022,.009,.003])(u)
        start, end, edge, direction = -.108, .177, crown, 1
    else:
        length = PchipInterpolator([0,.13,.41,.92,1],[.032,.045,.029,.012,.003])(u)
        start, end, edge, direction = .049, .225, keel, -1
    z = start+(end-start)*u
    y = edge(z)+direction*(-.004+v*(length+.0027*np.cos(TAU*count*u)))
    return np.stack([corrugation(u,v,count),y,z+(.045+.021*np.sin(pi*u))*v], -1)


def wing(u, v, count, side):
    # Lengths along the leading ray. The wrist is just behind the gill cover.
    span = PchipInterpolator([0,.08,.19,.36,.62,.9,1],[.458,.481,.441,.376,.294,.187,.085])(u)
    sweep = PchipInterpolator([0,.15,.46,.78,1],[.096,.208,.302,.315,.272])(u)
    r = v*(span+.0044*np.cos(TAU*u*count))
    x = side*(.077+r-.004*u+.016*np.sin(pi*v))
    y = .009-.054*u+.107*r+.043*np.sin(pi*u)*np.sin(pi*v)+.033*v**4+2*corrugation(u,v,count)
    z = -.228+.054*u+sweep*v+.052*v**3
    return np.stack([x,y,z], -1)


def ventral(u,v,count,side):
    root = flank(-.072+.051*u,-.79-.22*u,side)
    x = root[...,0]+side*(.069-.054*u)*v
    y = root[...,1]-(.064-.04*u)*v+.006*np.sin(pi*v)+corrugation(u,v,count)
    z = root[...,2]+(.156-.088*u)*v
    return np.stack([x,y,z], -1)


def fins(stage, coarse=False):
    fan(stage, 'Tail', 'Silk', 23, caudal, coarse)
    fan(stage, 'Crest', 'Silk', 17, lambda a,b,c:dorsal(a,b,c,True), coarse)
    fan(stage, 'Keel', 'Silk', 11, lambda a,b,c:dorsal(a,b,c,False), coarse)
    for side in [-1,1]:
        fan(stage,'Wing '+str(side),'Opal',20,lambda a,b,c:wing(a,b,c,side),coarse)
        if not coarse:
            fan(stage,'Pelvic '+str(side),'Silk',9,lambda a,b,c:ventral(a,b,c,side))

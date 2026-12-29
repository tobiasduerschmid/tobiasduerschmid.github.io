"""Trace parallel rays through a periodic set of wave slopes into a light mask."""
import bpy
import numpy as np
from scipy.ndimage import gaussian_filter

LEVEL = 3.83
SPAN = 6.4
# Integers make each wave meet itself at the edge of the optical sample.
WAVES = [(3,5,.059),(-9,7,.046),(14,-2,.037),(-2,15,.027),(1,-21,.021),
         (27,9,.013),(-34,-23,.009),(52,-6,.006),(72,9,.0045)]


def waves(x, y):
    h, sx, sy = (np.zeros_like(x) for _ in range(3))
    frequency = np.pi*2/SPAN
    for i, (a,b,pitch) in enumerate(WAVES):
        phase = frequency*(a*x+b*y)+.76*i**2
        tilt = pitch/np.hypot(a,b)
        h += tilt*np.sin(phase)/frequency
        amp = tilt*np.cos(phase)
        sx += a*amp
        sy += b*amp
    return h, sx, sy


def deflection(sun, x, y):
    # Snell's law. The mean direction is already carried by the sun light.
    h, a, b = waves(x,y)
    eta = 1/1.334
    inv = np.reciprocal(np.sqrt(a*a+b*b+1))
    cosine = (sun.z-sun.x*a-sun.y*b)*inv
    q = (eta*cosine-np.sqrt(1-eta*eta*(1-cosine*cosine)))*inv
    distance = (LEVEL+h)/(eta*sun.z-q)
    u = (-eta*sun.x-a*q)*distance
    v = (-eta*sun.y-b*q)*distance
    return x+u-u.mean(), y+v-v.mean()


def bright_net(sun, side=512):
    # Accumulate in strips to keep the entire light calculation under 50 MB.
    counts = np.zeros(side*side, np.float32)
    axis = (np.arange(side*3, dtype=np.float32)+.5)*SPAN/(side*3)
    for ix in range(4):
        x, y = np.meshgrid(axis,axis[ix::4])
        a, b = deflection(sun,x,y)
        u = (a*side/SPAN).astype(np.int32)%side
        v = (b*side/SPAN).astype(np.int32)%side
        counts += np.bincount((v*side+u).ravel(), minlength=len(counts))
    luma = gaussian_filter(counts.reshape(side, side), 1.39, mode='wrap')
    return luma/max(1e-5,luma.mean())


def mask(sun):
    net = bright_net(sun)
    value = np.clip(net*.30,0,1)
    rgba = np.dstack([value,value,value,np.ones_like(value)]).astype(np.float32)
    image = bpy.data.images.new('Sun • Snell caustics', width=len(net), height=len(net))
    image.colorspace_settings.name = 'Non-Color'
    image.pixels.foreach_set(rgba.ravel())
    image.update()
    image.pack()
    return image

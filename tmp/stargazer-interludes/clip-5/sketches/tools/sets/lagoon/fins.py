"""The two closest swimmers, with real gill covers and segmented fins.
The copper backs and silvery scales follow the same contours as film-lensfish.mjs.
"""
import bpy
import numpy as np
from coordinates import positions, triangles, layer
from optics import Graph
from tide import smooth


def field(x, y, copper):
    hue = smooth(-.109, .13, y-.016*np.sin(6*x))
    back = np.array([.009, .12, .21])*(1-copper)+np.array([.37, .086, .018])*copper
    orange = np.array([1.08,.215,.011])
    rim = orange*copper+np.array([.009,.12,.21])*(1-copper)
    shell = mix([.90,.76,.51], rim, smooth(.12,.76,hue))
    shell = mix(shell, back, smooth(.55,.91,hue))
    arch = .72+.28*np.cos(7*x+.45)
    band = np.exp(-(75*(y-.045*arch+.022))**2)
    scale = np.cos(462*x-2.04*np.cos(262*y)-24*y)
    glint = smooth(.68,1.,scale)*(.5+.5*np.sin(262*y))
    line = .56+.42*np.sin(53*x-6*y)
    ray = .73+.27*(.5+.5*np.cos(45*np.arctan2(y, np.maximum(.006,x-.31))))**3
    skin = shell*(.87+.18*line+.67*glint-.12*scale)[...,None]
    skin += band[...,None]*np.array([.78,.79,.56])*.76
    return mix(skin, (orange+.029)*ray[...,None], smooth(.315,.36,x))


def mix(a, b, t):
    return (1-t[...,None])*a+t[...,None]*b


def school(x, y, gold):
    fin = np.array([.93,.245,.018] if gold else [.09,.37,.48])
    stripe = np.exp(-850*(y-.012+.22*(x+.09)**2)**2)
    eye = np.hypot(y-.028,x+.337)
    pupil = 1-smooth(.018,.044,eye)
    iris = 1-smooth(.002,.009,abs(eye-.036))
    gill = 1-smooth(.003,.011,abs(x+.227+.048*np.sin(16*y)))
    glint = 1-smooth(.002,.012,np.hypot(y-.041,x+.35))
    spots = np.cos(208*x+1.7*np.sin(167*y))
    base = mix(fin,[.84,.93,.74],.58*(1-smooth(-.115,.053,y))+.30*stripe)
    base = mix(base,fin,smooth(.305,.41,x))
    shade = (.93+.11*spots)*(.88+.42*iris-.5*gill)*(1-.997*pupil)*(1-.49*smooth(.036,.14,y))
    return base*shade[...,None]+np.array([.87,.94,1.])*glint[...,None]


def foil(name, key):
    """Material coordinates run down the length and height of the physical scales."""
    x, y = np.meshgrid(np.linspace(-.5,.6,768), np.linspace(-.22,.22,320))
    rgb = field(x,y,.79 if key==11 else .93) if key < 23 else school(x,y,key==23)
    colour = bpy.data.images.new(name, width=x.shape[1], height=x.shape[0], float_buffer=False)
    colour.colorspace_settings.name = 'Non-Color'
    values = np.dstack([np.clip(rgb, 0, 1), np.ones_like(x)]).astype(np.float32)
    colour.pixels.foreach_set(values.ravel())
    colour.update()
    colour.pack()
    return colour


def scales(key):
    gold = key != 24
    title = {11:'Amber • flank', 17:'Copper • flank', 23:'Gold shoal', 24:'Silver shoal'}[key]
    g = Graph(title, (.95,.46,.11) if gold else (.08,.41,.63), rough=.30, metal=.19)
    palette = g.node('TexImage', 'Scales and luminous stripe', image=foil(title,key))
    g.link(g.uv('Flank'), palette.inputs['Vector'])
    tone = palette.outputs['Color']
    g.set('Base Color', tone)
    g.set('Coat Weight', .27)
    g.set('Thin Film IOR', 1.55)
    g.set('Thin Film Thickness', 435 if gold else 220)
    g.set('Normal', g.bump(tone,.00032,.34))
    g.illuminate(tone, .21 if key<23 else .39)
    return g.finish()


def body(stage, name, key, desc):
    p = stage.read(desc['position'], 3).copy()
    x, y, z = p.T
    if key < 23:
        x += (-.057 if key==11 else .086)*np.sin(5.4*z)*smooth(.05, .46, z)
    else:
        x += .086*np.sin(z*5.)*smooth(-.17,.55,z)
    faces = stage.read(desc['index'], 3, '<u4')
    mesh = triangles(name, positions(p), faces)
    uv = np.column_stack([(z+.5)/1.1,(y+.22)/.44])
    layer(mesh, 'Flank', uv, faces)
    return mesh


def eye_and_fin(key, info):
    part = key-6 if key > 16 else key
    title = {12:'Iris • obsidian',13:'Iris • gold',14:'Catchlight',15:'Gill seam',16:'Fan • copper'}[part]
    g = Graph(title, info['base'], info.get('rough',.31), info.get('metal',0))
    if part in (12,13):
        g.set('Coat Weight', .81)
        g.set('Coat Roughness', .14)
    if part == 16:
        g.thin(.37,(.97,.78,.63))
        g.illuminate((1,.22,.032), .13)
    if part == 14:
        g.radiance((1.5,1.8,2.9),1.3)
    return g.finish()

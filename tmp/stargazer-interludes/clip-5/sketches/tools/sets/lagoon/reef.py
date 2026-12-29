"""Preserve each linked colony and the growth measurements of Clip 4's reef."""
import numpy as np
from coordinates import positions, triangles, paint
from optics import Graph
from tide import smooth


NAMES = dict(boulder='Basalt', branch='Antler coral', fan='Sea fan', plate='Jade plate',
             sponge='Sponge', tuft='Sea grass', kelp='Kelp', mound='Pink coral')
LEAVES = {'kelp', 'tuft'}


def colony(stage, name, info, desc):
    p = stage.read(desc['position'], 3).copy()
    life = stage.read(desc['life'], 4)
    light = stage.read(desc['light'], 4)
    x = life[:, 0]
    if info['species'] in LEAVES:
        bend = x*x*(.85+.47*np.sin(.4-.8*x))
        p[:,0] += .18*bend
        p[:,2] += .035*np.sin(x*7+.37)*bend
    growth = np.clip(x+.115*np.sin(p[:,1]*15+life[:,2]*1.4),0,1)
    v = .37+.63*light[:,0]
    volume = (.71+.45*life[:,1]+.25*life[:,2])*v
    faces = stage.read(desc['index'], 3, '<u4')
    # Several colonies contain zero-length triangles where fronds meet.
    # Cycles needs valid loops for custom normal calculation.
    a,b,c = faces.T
    faces = faces[(a!=b) & (b!=c) & (a!=c)]
    normals = None if info['species'] in LEAVES else positions(stage.read(desc['normal'],3))
    mesh = triangles(name, positions(p), faces, normals)
    paint(mesh, 'Growth', np.stack([smooth(.03,1,growth),volume,life[:,2]],axis=1))
    return mesh


def tissue(info):
    species = info['species']
    g = Graph(NAMES[species], info['secondary'], rough=.79)
    growth, occlusion, detail = g.separate(g.attribute('Growth'))
    variation = g.node('ObjectInfo').outputs['Random']
    seed = g.math('ADD', g.math('MULTIPLY',variation,.74), g.math('MULTIPLY',detail,.26))
    base = g.mix(info['root'], info['secondary'], seed)
    rgb = g.mix(base, info['tip'], growth, label='New shoots')
    local = g.node('TexCoord').outputs['Object']
    texture = g.noise(local, 114 if species in LEAVES else 88, 3, .63, 'Cell walls')
    value = g.math('MULTIPLY', occlusion, g.math('ADD', .85, g.math('MULTIPLY',texture,.46)))
    tone = g.scale(rgb, value)
    g.set('Base Color', tone)
    g.set('Normal', g.bump(texture,.0018,.43))
    glow = .03 if species=='boulder' else (.34 if species in LEAVES else .66)
    strength = g.math('MULTIPLY', glow, g.math('ADD',.11,g.math('MULTIPLY', growth,growth)))
    g.illuminate(tone, strength)
    return g.finish()

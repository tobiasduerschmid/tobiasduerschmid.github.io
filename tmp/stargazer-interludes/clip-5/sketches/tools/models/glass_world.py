"""Things from the builders' world that only the photographs in the archive show: the furnace with its sphere of air, a house that is being grown, and the instrument of glass strings.
blend.sh light glass_world.py

Metres, in the film's frame (y up). Each stands on y = 0."""
import math

import bpy
import numpy as np

import glass_grown as grow
from glass_kit import dress
from pack import pack

tau = 2*math.pi; rnd = np.random.default_rng(9)

def tubes(name, ways, thick, stuff, sides=2):
    """Thin wires that need no joints."""
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = thick; c.bevel_resolution = sides-1
    for way in ways: way = np.asarray(way, float); s = c.splines.new('POLY'); s.points.add(len(way)-1); s.points.foreach_set('co', np.c_[way[:, 0], -way[:, 2], way[:, 1], np.ones(len(way))].astype('f4').ravel())
    ob = bpy.data.objects.new(name, c); bpy.context.collection.objects.link(ob); return finished(ob, stuff)

def sheet(name, points, faces, stuff):
    me = bpy.data.meshes.new(name); p = np.asarray(points, float); me.from_pydata(np.c_[p[:, 0], -p[:, 2], p[:, 1]].tolist(), [], [tuple(f) for f in faces]); ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); return finished(ob, stuff)

def finished(ob, stuff):
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    if ob.type == 'CURVE': bpy.ops.object.convert(target='MESH')
    m = ob.modifiers.new('triangles', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier=m.name); me = ob.data; me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.materials.clear(); me.materials.append(bpy.data.materials.get(stuff) or bpy.data.materials.new(stuff))
    if not me.uv_layers: me.uv_layers.new(name='uv')
    return ob


def furnace():
    """Six legs that come out of the ground like roots and hold a sphere of 2.1 m at its waist; under it an open ring, and in it the mouth of the flame. The middle of the sphere is at (0, 1.75, 0)."""
    limbs = []
    for k in range(6):
        a = (k+.5)*tau/6; d = np.array([math.cos(a), math.sin(a)]); at = lambda r, y, w: (d[0]*r, y, d[1]*r, w); b = (k+1.5)*tau/6; e = np.array([math.cos(b), math.sin(b)]); h = (d+e)/np.linalg.norm(d+e)
        limbs.append(grow.smooth([at(1.075, 1.72, .014), at(1.10, 1.30, .026), at(1.02, .84, .034), at(1.12, .38, .044), at(1.50, .10, .055), at(2.05, -.10, .030)]))
        limbs.append(grow.smooth([at(1.03, .86, .024), (h[0]*.88, 1.13, h[1]*.88, .017), (e[0]*1.03, .86, e[1]*1.03, .024)])); limbs.append(grow.smooth([at(1.02, .82, .020), at(.70, .80, .014), at(.42, .86, .016)]))
    for y, r, w in ((1.72, 1.08, .020), (.86, 1.02, .018), (.86, .42, .017)): limbs.append(grow.ring((0, y, 0), (1, 0, 0), (0, 0, 1), r, r, w, 96))
    return grow.grown('furnace', limbs, .0075, 60000)

def burner():
    limbs = [grow.smooth([(0, .80, 0, .05), (0, 1.0, 0, .030), (0, 1.13, 0, .052), (0, 1.17, 0, .056)])]
    for a in np.arange(6)*tau/6: limbs.append(grow.smooth([(.42*math.cos(a), .86, .42*math.sin(a), .013), (.2*math.cos(a), .84, .2*math.sin(a), .012), (0, .92, 0, .02)]))
    for side in (-1, 1):
        x = side*.46
        for z in (-.27, .27): limbs.append(grow.smooth([(x*2.6, .02, z*1.8, .022), (x*1.35, .05, z*1.1, .016), (x, .12, z, .014), (x, .46, z, .012)]))
        for y in (.12, .46): limbs.append(np.array([(x, y, -.27, .012), (x, y, 0, .011), (x, y, .27, .012)]))
    return grow.grown('burner', limbs, .005, 26000)
def combs(): return tubes('combs', [[(side*.46+dx, .12, z), (side*.46+dx, .46, z)] for side in (-1, 1) for z in np.linspace(-.25, .25, 21) for dx in (-.02, .02)], .0035, 'bright')


HIGH = 9.2
def body(t):
    """How wide the house is at a height T from 0 to 1: three round storeys that narrow into a spire."""
    return (.35+1.9*np.sin(np.pi*np.clip(t/.80, 0, 1)**.72)**.8*(1-.38*t)+.20*np.cos(t*tau*3.0)*np.exp(-((t-.42)/.30)**2))*(1-np.clip((t-.62)/.38, 0, 1)**1.4*.96)
def on(a, t, out=0.): r = body(np.asarray(t, float))+out; return np.stack(np.broadcast_arrays(r*np.cos(a), HIGH*np.asarray(t, float)+.5, r*np.sin(a)), -1)
def ribs():
    limbs = []; t = np.linspace(0, 1, 60)
    for k in range(12): limbs.append(np.c_[on(k*tau/12, t), .052-.034*t])
    for t0, w in ((.10, .05), (.30, .045), (.48, .040), (.66, .030)): r = float(body(np.array(t0))); limbs.append(grow.ring((0, HIGH*t0+.5, 0), (1, 0, 0), (0, 0, 1), r, r, w, 96))
    for k in range(5): a = k*tau/5+.3; limbs.append(grow.smooth([(*on(a, .06), .06), (1.5*math.cos(a), .35, 1.5*math.sin(a), .085), (2.2*math.cos(a), -.2, 2.2*math.sin(a), .13)]))
    return grow.grown('ribs', limbs, .017, 70000)
def net():
    """The wire on which the shell will close: rings, uprights and two families of spirals, so that it is all triangles."""
    t = np.linspace(.03, .95, 90); ways = [on(k*tau/48, t) for k in range(48) if k % 4]; ways += [on(np.linspace(0, tau, 97), np.full(97, y)) for y in np.linspace(.05, .93, 46)]
    ways += [on(k*tau/24+s*t*tau*.55, t) for k in range(24) for s in (-1, 1)]; return tubes('net', ways, .0055, 'bright')
def shell():
    """What has grown so far. It closes from below and from the ribs towards the middle of each field, with an uneven edge."""
    na, nt = 432, 260; a = np.linspace(0, tau, na+1); t = np.linspace(.035, .93, nt+1); A, H = np.meshgrid(a, t); wave = sum(np.cos(A*n*1.+p)*np.sin(H*m+q)*w for n, m, p, q, w in ((3, 9, .4, 1., .10), (7, 21, 1.7, .3, .07), (13, 37, 2.2, 2., .05), (29, 90, .3, 1.1, .03), (61, 170, 2., .6, .018)))
    rib = np.abs(((A/tau*12+.5) % 1)-.5)*2; floor_ = np.min([np.abs(H-q) for q in (.10, .30, .48, .66)], 0)/.10; front = .58+.42*np.exp(-(rib/.20)**2)+.20*np.exp(-(floor_/.30)**2)+wave*1.3-.12*np.cos(A-1.2)
    keep = H[:-1, :-1]+.0*H[:-1, :-1] < front[:-1, :-1]*.62; ripple = .010*np.sin(H*HIGH*46+1.5*np.sin(A*5))+.03*np.sin(np.pi*np.clip(rib, 0, 1)); p = on(A, H, ripple); index = np.arange((nt+1)*(na+1)).reshape(nt+1, na+1); faces = np.stack([index[:-1, :-1], index[1:, :-1], index[1:, 1:], index[:-1, 1:]], -1)[keep]
    # Round openings on every side, by which they come and go.
    middle = p.reshape(-1, 3)[faces].mean(1); doors = [on(np.array((k+.5)*tau/12), np.array(y)) for y in (.20, .40) for k in range(0, 12, 3)]; faces = faces[np.min([np.linalg.norm(middle-d, axis=1) for d in doors], 0) > .42]
    return sheet('shell', p.reshape(-1, 3), faces, 'pale')


def harp():
    """Two arches that lean towards each other over a common root. The strings run from the one to the other: js/glass-photos.mjs draws them, with the same curve."""
    limbs = []
    for s in (-1, 1):
        arch = [(s*(1.55+.55*math.sin(q)), 3.3*math.sin(q), 1.35*math.cos(q), .075-.030*math.sin(q)) for q in np.linspace(0, math.pi, 40)]; limbs.append(np.array(arch)); limbs.append(np.array([(x+s*.16*math.sin(i/39*math.pi), y+.13*math.sin(i/39*math.pi), z, w*.5) for i, (x, y, z, w) in enumerate(arch)])); limbs += [np.array([(*arch[i][:3], .022), (arch[i][0]+s*.16*math.sin(i/39*math.pi), arch[i][1]+.13*math.sin(i/39*math.pi), arch[i][2], .018)]) for i in range(4, 36, 3)]
        for z in (-1.35, 1.35): limbs.append(grow.smooth([(s*1.55, .02, z, .08), (s*1.9, -.12, z*1.25, .11), (s*2.5, -.3, z*1.5, .10)])); limbs.append(grow.smooth([(s*1.55, .02, z, .07), (s*.8, .05, z*.72, .055), (0, .02, z*.55, .06)]))
    limbs.append(np.array([(0, .02, z, .055) for z in np.linspace(-.75, .75, 12)])); return grow.grown('harp', limbs, .014, 60000)

if __name__ == '__main__':
    parts = dict(furnace=furnace(), burner=burner(), combs=combs(), ribs=ribs(), net=net(), shell=shell(), harp=harp())
    for name, ob in parts.items(): dress(ob, reach=.3, rays=12)
    pack('glass-world', parts, about=dict(high=HIGH))

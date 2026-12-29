"""What lies on the sand of js/tide.mjs: worn stones, a whorled shell and one half of a ribbed one. Each is 1 across, its middle at the ground.

    tools/models/blend.sh light tools/models/tide_things.py"""
import bpy
import numpy as np
from mathutils import Vector, noise
from pack import pack


def thing(name, points, faces):
    mesh = bpy.data.meshes.new(name); mesh.from_pydata([tuple(p) for p in points], [], faces); mesh.update()
    mesh.polygons.foreach_set('use_smooth', [True]*len(mesh.polygons))
    ob = bpy.data.objects.new(name, mesh); bpy.context.collection.objects.link(ob); return ob


def stone(name, seed, wide):
    """Broken once, then rolled in the surf for a long time: flat faces with round edges, one or two old chips."""
    random = np.random.default_rng(seed)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=1); ob = bpy.context.object; ob.name = name
    cuts = [(Vector(random.normal(size=3)).normalized(), random.uniform(.60, .92)) for _ in range(9)]
    for v in ob.data.vertices:
        way = v.co.normalized(); far = 1.
        for n, d in cuts:
            along = way.dot(n)
            if along > .05: far = -np.logaddexp(-far*14, -min(d/along, 3)*14)/14
        far += .05*noise.noise(way*2.1 + Vector((seed, 0, 0))) + .014*noise.noise(way*7 + Vector((0, seed, 0)))
        v.co = Vector(np.array(way)*far*np.array(wide)*.5)
    ob.data.polygons.foreach_set('use_smooth', [True]*len(ob.data.polygons)); return ob


def whorl():
    """A tube that winds round its axis and grows by the same share with every turn. Growth lines run round the tube."""
    turns, along, around = 5.2, 230, 16; points = []
    for i in range(along + 1):
        t = i/along; a = t*turns*2*np.pi; grown = np.exp(1.55*(t - 1)*turns/2.6); swell = 1 + .035*np.sin(a*9)**3 + .015*np.sin(a*31)
        for j in range(around):
            b = j/around*2*np.pi; r = .30*grown*swell*(1 + .10*np.exp(-((b - .9)/.35)**2))
            out = .29*grown + r*np.cos(b); down = -1.35*grown + r*1.12*np.sin(b)
            points.append((out*np.cos(a), out*np.sin(a), down))
    faces = [(i*around + j, i*around + (j + 1) % around, (i + 1)*around + (j + 1) % around, (i + 1)*around + j) for i in range(along) for j in range(around)]
    points = np.array(points); points -= (points.max(0) + points.min(0))/2
    # It lies on its side.
    points = points[:, [2, 1, 0]]*(1, 1, -1); return thing('whorl', points/np.ptp(points[:, 0]), faces)


def ribbed():
    """Twenty-two ribs leave one point. The shell is thin, so it has an inside that is smoother than its back."""
    ribs, rows, columns = 22, 18, 132; points = []
    for side in (0, 1):
        for i in range(rows + 1):
            t = i/rows
            for j in range(columns + 1):
                s = j/columns*2 - 1; a = s*1.12; edge = 1 - .10*abs(s)**4; r = t**.85*edge
                wave = np.cos((j/columns*ribs)*2*np.pi)
                height = .30*np.sin(np.pi*min(1, t**.62*.98))*(1 - .55*s*s) + (.018 if side == 0 else .010)*wave*t + .004*np.sin(t**.8*70)*(side == 0)
                points.append((r*np.sin(a), r*np.cos(a) - .5 + .012*wave*(t > .97), height - side*(.004 + .014*(1 - t))))
    row, sheet = columns + 1, (rows + 1)*(columns + 1); faces = []
    for i in range(rows):
        for j in range(columns):
            a = i*row + j; faces += [(a, a + row, a + row + 1, a + 1), (a + sheet, a + sheet + 1, a + sheet + row + 1, a + sheet + row)]
    rim = [i*row for i in range(rows + 1)] + [rows*row + j for j in range(1, row)] + [i*row + columns for i in range(rows - 1, -1, -1)]
    faces += [(a, a + sheet, b + sheet, b) for a, b in zip(rim, rim[1:])]
    points = np.array(points); return thing('ribbed', points/np.ptp(points[:, 0]), faces)


bpy.ops.wm.read_factory_settings(use_empty=True)
pack('tide-things', { 'stone-0':stone('stone-0', 3, (1, .78, .52)), 'stone-1':stone('stone-1', 8, (1, .66, .60)), 'stone-2':stone('stone-2', 14, (1, .86, .42)), 'whorl':whorl(), 'ribbed':ribbed() })

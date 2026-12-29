"""The receiver of the Listeners: the hub with its rose, the mast that lifts it out of the sea, one ray of the wing, and what lives on it.

Nothing here was forged or screwed together. They let mineral and metal grow on a frame of wire, so every joint flows into the next like bone:
the frame is built of simple bars, and one skin is drawn over all of it. The middle of the hub is the origin, the wing stands in the plane of
x and z, and its face looks along -y. js/listeners-fan.mjs unfolds the rays."""
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2]/'clip-3/live/tools/hangar'))
import shapes                                                                            # noqa: E402
from shapes import Shop, disc, rounded                                                   # noqa: E402
from pack import pack                                                                    # noqa: E402

LENGTH = 11.0                           # of the longest ray, from its joint to the glass at its tip
STATIONS = [1.5, 3.0, 4.5, 6.0, 7.5, 9.0, 10.2]         # where the cords of the web grow out of a ray
RAYS = 26
bpy.ops.wm.read_factory_settings(use_empty=True)
plain = bpy.data.materials.new('plain'); chance = np.random.default_rng(12)
rose, stem, panes, marks, growth = Shop(), Shop(), Shop(), Shop(), Shop()
polar = lambda radius, degrees: (radius*math.sin(math.radians(degrees)), radius*math.cos(math.radians(degrees)))


def ring(shop, radius, thick, height, steps=120):
    """A round bar in a circle that lies on a sheet."""
    a = np.linspace(0, 2*np.pi, 24, endpoint=True)
    shop.turned('ring', [(radius+thick*math.cos(t), height+thick*math.sin(t)) for t in a], plain, steps, sharp=80)

def limb(shop, a, b, middle, end, bend=(0, 0, 0)):
    """A bar like a bone: thin in the middle, thick where it meets the others."""
    a, b = np.array(a, float), np.array(b, float); t = np.linspace(0, 1, 15)[:, None]
    way = a*(1-t)+b*t+np.array(bend)*4*t*(1-t); shop.hose('limb', way, (middle+(end-middle)*np.abs(2*t[:, 0]-1)**2.6), plain, 12)

def face(front):
    """One side of the hub: three rings, twelve spokes that divide into arches, twelve round eyes, and panes of nacre behind."""
    at = ((0, -.30*front, 0), (front, 0, 0), (0, -front, 0)); s, glass = rose.sheet(*at), panes.sheet(*at)
    ring(s, 1.42, .105, 0); ring(s, .98, .050, .03); ring(s, .40, .062, .05, 72)
    slots = [rounded([(x-.045, -.15), (x+.045, -.15), (x+.045, .15), (x-.045, .15)], .04, 5) for x in (-.085, .085)]
    s.slab('boss', disc(0, 0, .37, 72), -.04, .10, plain, .03, slots)
    for x in (-.085, .085): marks.sheet(*at).slab('mark', rounded([(x-.044, -.149), (x+.044, -.149), (x+.044, .149), (x-.044, .149)], .04, 5), .0, .055, plain, .012)
    glass.slab('great pane', disc(0, 0, 1.36, 96), -.055, -.045, plain, 0, [disc(0, 0, .30, 48)])
    for k in range(12):
        a = 30*k
        limb(s, (*polar(.40, a), .05), (*polar(.98, a), .03), .020, .042, (0, 0, .025))
        limb(s, (*polar(.98, a), .03), (*polar(1.42, a), .0), .022, .050, (0, 0, .02))
        # Every spoke divides half way out into the two sides of a pointed arch, as in the windows of their houses.
        for side in (-1, 1):
            way = [(*polar(.56+.36*t**.8, a+15+side*15*(1-t)**.7), .032+.01*math.sin(math.pi*t)) for t in np.linspace(0, 1, 18)]
            s.hose('arch', way, .013+.010*np.abs(np.linspace(-1, 1, 18))**3, plain, 10)
        # The eye between two spokes hangs in four fine threads.
        c, d = polar(1.20, a+15); eye = s.at(c, d, .01); ring(eye, .098, .018, 0, 40)
        for t in (0, 90, 180, 270):
            q = math.radians(t-a-15); limb(s, (c+.10*math.sin(q), d+.10*math.cos(q), .01), (c+.205*math.sin(q), d+.205*math.cos(q), .015), .009, .022)

def hub():
    for front in (1, -1): face(front)
    side = rose.sheet((0, .26, 0), (1, 0, 0), (0, -1, 0)); side.turned('drum', [(1.19, 0), (1.17, .26), (1.19, .52)], plain, 96, sharp=80)
    for k in range(RAYS):
        a = math.radians(-84+168*k/(RAYS-1)); x, z = 1.36*math.sin(a), 1.36*math.cos(a); limb(rose, (x, -.31, z), (x, .31, z), .042, .075)
    for a in np.radians(np.linspace(104, 256, 12)): limb(rose, (1.38*math.sin(a), -.31, 1.38*math.cos(a)), (1.38*math.sin(a), .31, 1.38*math.cos(a)), .06, .11)

def mast():
    """The stem: twelve strands turn round a core and open under the hub like the roots of a tree upside down, until they are its rim."""
    stem.turned('core', [(.40, -24), (.33, -14), (.25, -3.1), (.24, -2.0), (.42, -1.2), (.30, -1.02)], plain, 40, sharp=80)
    for k in range(12):
        a = math.radians(30*k+15); way = []
        for z in np.linspace(-24, -2.3, 110): r = .31+.012*max(0, -z-3)+.035*math.exp(-((z+5.6)/.35)**2)+.04*math.exp(-((z+11.8)/.45)**2); b = a+.10*(z+2.3); way.append((r*math.cos(b), r*math.sin(b), z))
        x = 1.36*math.cos(a); y = .27*math.copysign(1, math.sin(a)); z1 = -math.sqrt(max(.02, 1.42**2-x*x)); end = way[-1]
        for t in np.linspace(0, 1, 26)[1:]:
            s = t*t*(3-2*t); way.append((end[0]*(1-s)+x*s, end[1]*(1-s)+y*s, end[2]*(1-t)+z1*t))
        n = len(way); thick = np.full(n, .050); thick[-26:] = .050+.045*np.linspace(0, 1, 26)**2; stem.hose('strand', way, thick, plain, 10)
    # Loops to hold on to, for whoever cares for the rose.
    for side in (-1, 1):
        for z in (-3.9, -4.7, -6.8, -7.7): stem.hose('loop', shapes.path([(side*.28, 0, z-.26), (side*.56, 0, z-.21), (side*.68, 0, z), (side*.56, 0, z+.21), (side*.28, 0, z+.26)], .04), .030, plain, 10)

def ray(light=False):
    """Grown from the joint to the tip: a blade with a spine on both sides, swollen where a cord of the web leaves it, with the rings of its growth."""
    along = np.unique(np.r_[np.linspace(0, LENGTH-.10, 24 if light else 150), np.concatenate([np.array(s)+np.linspace(-.3, .3, 5 if light else 13) for s in STATIONS])])
    around = np.linspace(0, 2*np.pi, 12 if light else 28, endpoint=False); points = []
    for z in along:
        t = z/LENGTH; thin = (1-t)**1.25; knot = sum(math.exp(-((z-s)/.13)**2) for s in STATIONS); tip = math.exp(-((z-LENGTH+.10)/.11)**2)
        wide = .024+.100*thin+.016*knot*(1+2*thin)+.052*tip; deep = .028+.145*thin+.010*knot*(1+2*thin)+.048*tip; wide += .045*math.exp(-(z/.22)**2)
        c, s = np.cos(around), np.sin(around); x = wide*np.sign(c)*np.abs(c)**.72; y = deep*np.sign(s)*np.abs(s)**1.3*(1-.12*np.exp(-(c/.5)**2))
        # The front carries a groove for the row of glass.
        y = np.where(s < 0, y*(1-.22*np.exp(-(c/.24)**2)*(1-tip)), y); grown = 1+.010*np.sin(z*44+2*np.sin(z*3.1)+1.5*np.cos(around))+.012*np.sin(z*7.3+2*around)
        points.append(np.c_[x*grown, y*grown, np.full(len(around), z)])
    points = np.array(points); rows, n = points.shape[:2]
    du, dv = np.roll(points, -1, 1)-np.roll(points, 1, 1), np.gradient(points, along, axis=0); normal = np.cross(du, dv); normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    faces, normals, uvs = [], [], []
    for r in range(rows-1):
        for i in range(n):
            j = (i+1) % n; corner = ((r, i), (r, j), (r+1, j), (r+1, i)); faces.append([a*n+b for a, b in corner]); normals += [normal[a, b] for a, b in corner]
            uvs += [((i+(b == j))/n*.6, along[a]) for a, b in corner]
    shop = Shop(); shop.put(shapes._mesh('blade', points.reshape(-1, 3), faces, normals, uvs), plain); tip = shop.at(0, 0, LENGTH)
    # Three sepals hold the glass at the tip.
    for k in range(3):
        a = math.radians(120*k+30); way = shapes.path([(r*math.cos(a), r*math.sin(a), z) for r, z in ((.050, -.16), (.098, -.08), (.104, .02), (.072, .13), (.012, .30))], .015)
        way = way[::8] if light else way; tip.hose('sepal', way, np.interp(np.linspace(0, 1, len(way)), [0, .5, 1], [.030, .017, .004]), plain, 5 if light else 10)
    glass = Shop().at(0, 0, LENGTH); glass.turned('drop', [(0, -.13), (.040, -.115), (.074, -.07), (.084, -.01), (.072, .06), (.040, .11), (0, .13)], plain, 24, sharp=80)
    return shop.welded('ray'), Shop(made=glass.made).welded('drop')

def pits(light=False):
    """The skin of the wing that sees: a row of small domes of glass along the front of a ray, closer to each other and finer towards the tip."""
    shop, z = Shop(), .75
    while z < LENGTH-.35:
        t = z/LENGTH; size = .034-.014*t; deep = (.028+.145*(1-t)**1.25)*.74
        shop.sheet((0, -deep, z), (1, 0, 0), (0, -1, 0)).turned('pit', [(size, -.012), (size*.86, size*.38), (size*.5, size*.68), (0, size*.80)] if not light else [(size, 0), (0, size*.75)], plain, 5 if light else 10, sharp=80); z += .150-.055*t
    return shop.welded('pits')

def settled():
    """Limpets and tubes in a few patches on the stem, where the water is slow. The rest is kept clean."""
    for _ in range(26):
        z = -3.4-9*chance.random()**.8; a = chance.normal(.8, 1.5); r = .355+.012*max(0, -z-3); out = np.array([math.cos(a), math.sin(a), 0]); middle = np.array([r*out[0], r*out[1], z]); along = np.cross((0, 0, 1), out); kind = chance.random()
        for _ in range(chance.integers(4, 14)):
            turn = chance.normal(0, .10)/r; o = out*math.cos(turn)+along*math.sin(turn); at = np.array([r*o[0], r*o[1], z+chance.normal(0, .16)]); lean = o+chance.normal(0, .2, 3); size = chance.uniform(.018, .048)
            s = growth.sheet(at-o*.01, np.cross((0, 0, 1), o), lean/np.linalg.norm(lean))
            if kind < .6: s.turned('limpet', [(size*1.25, -.01), (size*.85, size*.7), (size*.42, size*1.15), (size*.30, size*1.10), (size*.12, size*.55), (0, size*.5)], plain, 9, sharp=50)
            else:
                bend = chance.normal(0, .05, (2, 2)); far = chance.uniform(.08, .22); way = shapes.path([(0, 0, 0), (*bend[0]*.4, far*.4), (*bend.sum(0)*.8, far)], .03); s.hose('tube', way, np.linspace(size*.42, size*.5, len(way)), plain, 7)


def standing(name, mesh):
    ob = bpy.data.objects.new(name, mesh); bpy.context.collection.objects.link(ob); return ob

def grown(name, mesh, grain, triangles, smooth):
    """One skin over everything that was built here. Corners fill up and joints flow, as mineral does that settles from water."""
    ob = standing(name, mesh.copy()); bpy.context.view_layer.objects.active = ob
    skin = ob.modifiers.new('skin', 'REMESH'); skin.mode = 'VOXEL'; skin.voxel_size = grain; skin.use_smooth_shade = True
    even = ob.modifiers.new('even', 'SMOOTH'); even.factor = .5; even.iterations = smooth
    fewer = ob.modifiers.new('fewer', 'DECIMATE'); bpy.context.view_layer.update()
    many = sum(len(p.vertices)-2 for p in ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.polygons); fewer.ratio = min(1, triangles/many)
    bpy.context.view_layer.update(); mesh = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(ob)
    mesh.polygons.foreach_set('use_smooth', np.ones(len(mesh.polygons), bool)); print(name, many, '->', len(mesh.polygons), flush=True); return standing(name, mesh)

def lit(ob, others, rays=40, reach=1.6):
    """Writes into every point how much it sees of the open water (red) and of the panes that shine from inside (green)."""
    points, faces, shining = [], [], []
    for one, glows in [(ob, False)]+others:
        first = len(points); points += [v.co.copy() for v in one.data.vertices]; new = [tuple(first+i for i in p.vertices) for p in one.data.polygons]; faces += new; shining += [glows]*len(new)
    tree = BVHTree.FromPolygons(points, faces); k = np.arange(rays)+.5; z = np.sqrt(1-k/rays); r = np.sqrt(k/rays); a = k*2.39996; way = [Vector((r[i]*math.cos(a[i]), r[i]*math.sin(a[i]), z[i])) for i in range(rays)]
    seen = np.zeros((len(ob.data.vertices), 4), np.float32); seen[:, 3] = 1
    for i, v in enumerate(ob.data.vertices):
        turn = v.normal.to_track_quat('Z', 'Y'); start = v.co+v.normal*.012; open_ = glow = 0
        for d in way:
            _, _, face, far = tree.ray_cast(start, turn @ d, 6.)
            if face is None or far > reach and not shining[face]: open_ += 1
            elif shining[face]: glow += 1
        seen[i, 0] = open_/rays; seen[i, 1] = glow/rays
    layer = ob.data.color_attributes.new('shade', 'FLOAT_COLOR', 'POINT'); layer.data.foreach_set('color', seen.ravel())


hub(); mast(); settled(); blade, drop = ray(); blade_light, _ = ray(True)
glass = standing('panes', panes.welded('panes')); frame, trunk = rose.welded('frame'), stem.welded('trunk')
head = grown('rose', frame, .0125, 90000, 5); foot = grown('stem', trunk, .024, 40000, 4); head_light = grown('rose-light', frame, .0125, 26000, 5); foot_light = grown('stem-light', trunk, .024, 9000, 4)
lit(head, [(glass, True), (foot, False)]); lit(foot, [(glass, True), (head, False)], 24); lit(head_light, [(glass, True)]); lit(foot_light, [(glass, True)], 24)
parts = { 'rose':head, 'stem':foot, 'panes':glass, 'marks':standing('marks', marks.welded('marks')), 'growth':standing('growth', growth.welded('growth')),
    'ray':standing('ray', blade), 'drop':standing('drop', drop), 'pits':standing('pits', pits()),
    'rose-light':head_light, 'stem-light':foot_light, 'ray-light':standing('ray-light', blade_light), 'pits-light':standing('pits-light', pits(True)) }
bpy.context.view_layer.update()
pack('listeners-fan', parts, about={ 'length':LENGTH, 'stations':STATIONS, 'rays':RAYS })
if len(sys.argv) > 1: bpy.ops.wm.save_as_mainfile(filepath=sys.argv[1])

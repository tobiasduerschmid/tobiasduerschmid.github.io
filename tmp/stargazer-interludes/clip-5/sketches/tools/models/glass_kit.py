"""What the models of the glass share: the shapes and small parts of clip 3's hangar, surfaces that travel in the corners of the triangles, and the darkness in corners.

A surface here is a row of numbers, not a material: colour, roughness, metal, wear and age go into two colour attributes, `skin` and `finish`, so that a whole bench is one mesh and one draw call.
js/glass-metal.mjs reads them and adds scratches, stains and rubbed edges."""
import sys
from pathlib import Path

sys.dont_write_bytecode = True; sys.path.insert(0, str(Path(__file__).resolve().parents[3]/'clip-3/live/tools/hangar'))

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import shapes
from fittings import Shelf
from shapes import Shop

# colour (linear), roughness, metal, how much its edges are rubbed, how much green age lies on it
SURFACES = dict(steel=((.33, .335, .34), .34, 1., .3, 0.), alloy=((.50, .50, .49), .30, 1., .3, 0.), chrome=((.62, .62, .61), .12, 1., .1, 0.), iron=((.15, .145, .14), .46, 1., .5, 0.),
    black=((.014, .0145, .016), .42, .25, .9, 0.), dark=((.032, .035, .040), .46, .1, .9, 0.), blue=((.058, .092, .120), .44, .0, 1., 0.), grey=((.17, .175, .175), .46, .0, .9, 0.),
    brass=((.55, .36, .13), .30, 1., .3, 0.), screw=((.30, .295, .285), .30, 1., .2, 0.), hole=((.003, .003, .003), .9, 0., 0., 0.), rubber=((.016, .016, .017), .68, 0., 0., 0.),
    plastic=((.022, .022, .024), .38, 0., .3, 0.), foam=((.020, .021, .024), .95, 0., 0., 0.), orange=((.46, .17, .030), .48, 0., 1., 0.), copper=((.60, .25, .12), .28, 1., .2, 0.),
    bronze=((.30, .165, .075), .40, 1., .8, 0.), oldbronze=((.115, .072, .042), .52, 1., 1., 0.), webbing=((.18, .15, .10), .92, 0., 0., 0.))
LAMPS = ('warm', 'cold', 'amber', 'green', 'slit')

class Stock:
    def __getattr__(self, name):
        if name not in SURFACES and name not in LAMPS: raise AttributeError(name)
        material = bpy.data.materials.get(name) or bpy.data.materials.new(name); setattr(self, name, material); return material

def start():
    bpy.ops.wm.read_factory_settings(use_empty=True); stock = Stock(); return stock, Shelf(stock)

def welded(shop, name, detail=0.):
    """Everything that was built in a shop as one object of triangles."""
    ob = Shop().put(shop.welded(name)); m = ob.modifiers.new('triangles', 'TRIANGULATE'); m.keep_custom_normals = True; bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.modifier_apply(modifier=m.name); return ob

def read(source, field, many, kind='f4'): a = np.empty(many, kind); source.foreach_get(field, a); return a

def dress(ob, others=(), reach=.12, rays=40):
    """Writes the surfaces of all parts into the corners, and how much of the sky each corner sees, with OTHERS standing around it."""
    me = ob.data; many = len(me.loops); of = read(me.loops, 'vertex_index', many, 'i4'); points = read(me.vertices, 'co', 3*len(me.vertices)).reshape(-1, 3)
    normal = read(me.corner_normals, 'vector', 3*many).reshape(-1, 3); slot = np.repeat(read(me.polygons, 'material_index', len(me.polygons), 'i4'), 3); rnd = np.random.default_rng(5)
    rows = [SURFACES.get(m.name, SURFACES['black']) for m in me.materials]; skin = np.array([(*np.sqrt(c), metal) for c, rough, metal, worn, aged in rows], 'f4')[slot]
    finish = np.array([(rough, 1., worn, aged) for c, rough, metal, worn, aged in rows], 'f4')[slot]
    corners, triangles = [], []
    for one in (ob, *others):
        p = read(one.data.vertices, 'co', 3*len(one.data.vertices)).reshape(-1, 3); triangles.append(read(one.data.loops, 'vertex_index', len(one.data.loops), 'i4').reshape(-1, 3)+sum(map(len, corners))); corners.append(p)
    tree = BVHTree.FromPolygons(np.concatenate(corners).tolist(), np.concatenate(triangles).tolist()); ways = rnd.normal(size=(rays, 3)); ways /= np.linalg.norm(ways, axis=1, keepdims=True)
    key = np.round(np.c_[points[of]*2e4, normal*9]).astype('i8'); _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True); open_ = np.empty(len(first))
    for n, i in enumerate(first):
        way = ways+normal[i]*1.02; at = Vector(points[of[i]]+normal[i]*4e-4); hit = 0.
        for w in way:
            d = tree.ray_cast(at, Vector(w), reach)[3]
            if d is not None: hit += 1-(d/reach)**.7
        open_[n] = 1-hit/rays
    finish[:, 1] = open_[back.ravel()]
    for name, values in (('skin', skin), ('finish', finish)): me.color_attributes.new(name, 'FLOAT_COLOR', 'CORNER').data.foreach_set('color', values.ravel())
    me.uv_layers.remove(me.uv_layers[0]); print(ob.name, len(me.polygons), 'triangles,', len(first), 'corners lit', flush=True); return ob

def only(shop, *names):
    """Takes the parts with these materials out of a shop and gives them a shop of their own."""
    mine = [ob for ob in shop.made if ob.material_slots[0].material.name in names]
    for ob in mine: shop.made.remove(ob)
    return Shop(made=mine)

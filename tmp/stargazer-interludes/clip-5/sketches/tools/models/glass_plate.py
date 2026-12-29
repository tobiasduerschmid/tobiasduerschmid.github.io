"""A plate of the archive: 300 x 300 x 18 mm of glass, its edges melted round, with small chips where it has been set down for ages.   blend.sh light glass_plate.py"""
import bpy
import bmesh  # bpy brings it along
import numpy as np
from mathutils import Matrix, Vector

from pack import pack

bpy.ops.wm.read_factory_settings(use_empty=True)
rnd = np.random.default_rng(7)

def solid(name, build):
    mesh = bpy.data.meshes.new(name); m = bmesh.new(); build(m); m.to_mesh(mesh); m.free(); ob = bpy.data.objects.new(name, mesh); bpy.context.collection.objects.link(ob); return ob

def slab(wide, high, thick, round_=.0016, corner=.0035):
    def build(m):
        bmesh.ops.create_cube(m, size=1.); bmesh.ops.scale(m, vec=(wide, thick, high), verts=m.verts)
        upright = [e for e in m.edges if abs((e.verts[0].co-e.verts[1].co).normalized().y) > .9]; bmesh.ops.bevel(m, geom=upright, offset=corner, segments=5, profile=.5, affect='EDGES')
        rims = [e for e in m.edges if len(e.link_faces) == 2 and abs(e.link_faces[0].normal.y) > .9 != (abs(e.link_faces[1].normal.y) > .9)]; bmesh.ops.bevel(m, geom=rims, offset=round_, segments=4, profile=.5, affect='EDGES')
    return solid('slab', build)

def chip(ob, at, size, flat):
    """Glass breaks in shells: a shallow piece of a ball, with ripples around the place where it was hit."""
    def build(m):
        bmesh.ops.create_icosphere(m, subdivisions=4, radius=1.)
        for v in m.verts: r = np.hypot(v.co.x, v.co.z); v.co *= 1+.020*np.sin(r*23)+.03*np.sin(v.co.x*5+v.co.z*3)
        bmesh.ops.scale(m, vec=Vector(size), verts=m.verts); bmesh.ops.rotate(m, matrix=Matrix.Rotation(flat, 3, 'Y'), verts=m.verts); bmesh.ops.translate(m, vec=Vector(at), verts=m.verts)
    tool = solid('tool', build); cut = ob.modifiers.new('chip', 'BOOLEAN'); cut.object = tool; cut.operation = 'DIFFERENCE'; cut.solver = 'EXACT'
    bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_apply(modifier=cut.name); bpy.data.objects.remove(tool)

plate = slab(.300, .300, .018)
for at, size, flat in (((.1492, -.0098, .1375), (.0052, .0032, .0085), .1), ((-.1420, -.0102, -.1505), (.0090, .0036, .0040), 0.), ((-.1503, .0085, .052), (.0022, .0030, .0048), .2), ((.071, -.0096, .1506), (.0036, .0022, .0021), 0.)):
    chip(plate, at, size, flat)
clean = slab(.300, .300, .018); clean.name = 'clean'
for ob in (plate, clean):
    for face in ob.data.polygons: face.use_smooth = True
    ob.data.set_sharp_from_angle(angle=.5); m = ob.modifiers.new('normals', 'WEIGHTED_NORMAL'); m.keep_sharp = True; m.weight = 100
pack('glass-plate', { 'plate':plate, 'clean':clean })

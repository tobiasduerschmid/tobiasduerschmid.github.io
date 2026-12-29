"""Cuts the solid of builder_form.py into triangles, thins them out and hangs them on the bones: assets/models/builder.*

    blend.sh light builder_mesh.py          the grown animal and the light one for schools"""
import time
import bpy
import bmesh                 # comes with bpy, so after it
import numpy as np
from skimage.measure import marching_cubes
import builder_form as form, builder_rig as rig, builder_charts as charts
from pack import pack

def shell(fine, low=(0, -.62, -1.34), high=(1.01, .20, 2.79), block=40):
    """The skin of the right half in triangles of the size FINE. Only blocks near the skin are worked out."""
    low, high = np.array(low, float), np.array(high, float); wide = fine*block
    counts = np.ceil((high - low)/wide).astype(int)
    corner = np.stack(np.meshgrid(*[np.arange(n) for n in counts], indexing='ij'), -1).reshape(-1, 3)*wide + low
    # A block can hold skin when a coarse net of points in it comes near enough.
    net = np.stack(np.meshgrid(*[np.linspace(0, wide, 9)]*3, indexing='ij'), -1).reshape(-1, 3)
    d = form.field((corner[:, None] + net).reshape(-1, 3)).reshape(len(corner), -1)
    keep = (d.min(1) < wide*.16) & (d.max(1) > -wide*.16)
    grid = np.stack(np.meshgrid(*[np.arange(block + 1)*fine]*3, indexing='ij'), -1).reshape(-1, 3)
    points, faces, many = [], [], 0
    for c in corner[keep]:
        values = form.field(c + grid).reshape((block + 1,)*3)
        if values.min() > 0 or values.max() < 0: continue
        v, f, _, _ = marching_cubes(values, 0.)
        points.append(v*fine + c); faces.append(f + many); many += len(v)
    points = np.concatenate(points); faces = np.concatenate(faces)
    key = np.round((points - low)/fine*64).astype(np.int64); _, first, to = np.unique(key, axis=0, return_index=True, return_inverse=True)
    points, faces = points[first], to.ravel()[faces]
    good = (faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 0] != faces[:, 2])
    return points, largest(len(points), faces[good])

def largest(n, faces):
    """Leaves out crumbs that hang on nothing."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    _, part = connected_components(coo_matrix((np.ones(len(faces)*2), (faces[:, [0, 1]].T.ravel(), faces[:, [1, 2]].T.ravel())), (n, n)), directed=False)
    return faces[part[faces[:, 0]] == np.bincount(part).argmax()]

def thinned(points, faces, many, longest, finger):
    """About MANY triangles that keep the form, more in the hands and along the rims than their size asks for.
    No edge is longer than LONGEST, because the wings are flat at rest and bend when they swim, and none on a hand longer than FINGER."""
    mesh = bpy.data.meshes.new('half'); mesh.from_pydata(points.tolist(), [], faces.tolist()); ob = bpy.data.objects.new('half', mesh); bpy.context.collection.objects.link(ob)
    part = ob.modifiers.new('fewer', 'DECIMATE'); part.ratio = many/len(faces)
    x = np.minimum(points[:, 0], .9995); rim = np.minimum(points[:, 2] - np.array([form.lead(u) for u in x]), np.array([form.trail(u) for u in x]) - points[:, 2])
    hand = (points[:, 1] < -.10) & (points[:, 2] < -.38); edge = (points[:, 1] > -.06) & (abs(rim) < .012) & (x > .1)
    snout = points[:, 2] < -.86
    plain = ob.vertex_groups.new(name='plain')
    for share, which in ((1, ~hand & ~edge), (.5, hand), (.35, snout), (.30, edge)): plain.add(np.flatnonzero(which).tolist(), share, 'REPLACE')
    part.vertex_group = 'plain'; part.vertex_group_factor = 1
    lean = bmesh.new(); lean.from_object(ob, bpy.context.evaluated_depsgraph_get()); bpy.data.objects.remove(ob); bmesh.ops.triangulate(lean, faces=lean.faces)
    for _ in range(4):
        wide = [e for e in lean.edges if e.calc_length() > (finger if max(v.co.z for v in e.verts) < -.62 and max(v.co.y for v in e.verts) < -.14 else longest)]
        if not wide: break
        bmesh.ops.subdivide_edges(lean, edges=wide, cuts=1); bmesh.ops.triangulate(lean, faces=lean.faces, quad_method='SHORT_EDGE', ngon_method='BEAUTY')
    lean.verts.index_update(); p = np.array([v.co[:] for v in lean.verts]); f = np.array([[v.index for v in t.verts] for t in lean.faces]); lean.free()
    edges = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); once, count = np.unique(edges, axis=0, return_counts=True)
    rim = np.unique(once[count == 1]); rim = rim[p[rim, 0] < .02]; p[rim, 0] = 0
    inner = np.ones(len(p), bool); inner[rim] = False; p[inner] = form.settle(p[inner], 2); return p, f

def whole(p, f):
    """Both halves, joined along the middle."""
    middle = p[:, 0] == 0; other = np.arange(len(p)); other[~middle] = len(p) + np.arange((~middle).sum())
    both = np.concatenate([p, p[~middle]*[-1, 1, 1]]); return both, np.concatenate([f, other[f][:, ::-1]]), np.concatenate([np.ones(len(p)), -np.ones((~middle).sum())]), np.concatenate([np.arange(len(p)), np.flatnonzero(~middle)])

def body(name, p, f):
    n = form.normal(p, .003); n[p[:, 0] == 0, 0] = 0
    shares = rig.weights(p); both, all_faces, side, of = whole(p, f)
    turned = n[of]*np.stack([side, side*0 + 1, side*0 + 1], 1); turned /= np.linalg.norm(turned, axis=1, keepdims=True)
    to_blender = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)       # pack.py turns it back
    mesh = bpy.data.meshes.new(name); mesh.from_pydata(to_blender(both).tolist(), [], all_faces.tolist()); mesh.normals_split_custom_set_from_vertices(to_blender(turned).tolist())
    bones, held = rig.strongest(shares[of], side)
    flat = charts.unrolled(p, f); layer = mesh.uv_layers.new(name='skin'); layer.data.foreach_set('uv', np.concatenate([flat, flat[:, ::-1]]).astype(np.float32).ravel())
    for title, values in (('bones', bones), ('held', held)): mesh.color_attributes.new(title, 'FLOAT_COLOR', 'POINT').data.foreach_set('color', values.astype(np.float32).ravel())
    ob = bpy.data.objects.new(name, mesh); bpy.context.collection.objects.link(ob); return ob

def about():
    return { 'bones':[{ 'name':n, 'parent':p, 'at':np.round(o, 5).tolist(), 'axes':np.round(a.T, 5).tolist(), 'long':round(float(l), 5) } for n, p, o, a, l in form.BONES] }

if __name__ == '__main__':
    began = time.time(); points, faces = shell(.0032); print(len(faces), 'triangles', round(time.time() - began), 's', flush=True)
    # How finely: 2, 1 and 0 for one near by, and the same for schools. The leaner ones are thinned out of the finest.
    fine = thinned(points, faces, 22000, .042, .014); print('fine', len(fine[1])*2, round(time.time() - began), 's', flush=True)
    objects = { 'near2':body('near2', *fine) }
    for name, many, longest, finger in (('near1', 7500, .075, .05), ('near0', 2700, .13, .09), ('far2', 1900, .15, .12), ('far1', 850, .24, .2), ('far0', 370, .5, .5)): objects[name] = body(name, *thinned(*fine, many, longest, finger))
    print(round(time.time() - began), 's'); pack('builder', objects, about())

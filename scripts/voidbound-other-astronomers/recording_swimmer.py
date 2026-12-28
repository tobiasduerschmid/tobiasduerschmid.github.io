"""Close-up double of the builder who holds the camera in the two sighting mirrors.

    uv run --no-project --python 3.13 --with bpy==5.2.6 --with numpy --with scipy --with numba python scripts/voidbound-other-astronomers/recording_swimmer.py

Start with the shipped builder.bin and builder.json. Split and sculpt the skin in
Blender, then rebind it in the original rest pose for the film's live animation.
"""
import json
import sys
from pathlib import Path

import bpy
import bmesh
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import builder_form as form
import builder_rig as rig
from pack import MODELS, pack


def subdivision():
    """Weld the skin across the texture seams but keep UVs on individual corners."""
    meshes = json.loads((MODELS/'builder.json').read_text())['meshes']
    near = next(row for row in meshes if row['name'] == 'near2')
    data = (MODELS/'builder.bin').read_bytes()

    def read(part):
        size = part.get('size', 1)
        return np.frombuffer(data, part['type'], part['count']*size, part['offset'])

    xyz = read(near['attributes']['position']).reshape(-1, 3)
    uv = read(near['attributes']['uv']).reshape(-1, 2)/65535.
    corners = read(near['index'])
    vertices, at = np.unique(xyz, axis=0, return_inverse=True)
    mesh = bpy.data.meshes.new('camera operator')
    mesh.from_pydata(vertices.tolist(), [], at.ravel()[corners].reshape(-1, 3).tolist())
    mesh.uv_layers.new(name='skin').uv.foreach_set('vector', uv[corners].astype(np.float32).ravel())
    skin = bmesh.new()
    skin.from_mesh(mesh)
    # Split long membrane edges, and keep the smaller folds on the crown and
    # all twelve fingers. The slender tail already has enough cross-sections.
    def fine(edge):
        p = (edge.verts[0].co+edge.verts[1].co)*.5
        hand = p.y < -.11 and p.z < -.56
        crown = abs(p.x) < .13 and p.z < -.53
        return edge.calc_length() > (.006 if hand or crown else .020 if p.z < .91 else .045)

    bmesh.ops.subdivide_edges(skin, edges=[edge for edge in skin.edges if fine(edge)], cuts=1)
    bmesh.ops.triangulate(skin, faces=skin.faces[:], quad_method='SHORT_EDGE')
    if any(not edge.is_manifold for edge in skin.edges):
        raise ValueError("The camera operator must retain a closed skin.")
    skin.to_mesh(mesh)
    skin.free()
    return mesh


def relief(points):
    """Raised cartilage, a shallow scallop between rays and fluted sensory ridges."""
    x, y, z = points.T
    u = np.clip(abs(x), 0, .9995)
    v = np.fromiter(map(form.chord, u, z), dtype=float, count=len(points))
    wing = rig.step(.14, .27, u)*(1-rig.step(.57, .87, u))*rig.step(-.08, -.02, y)
    ridge = np.zeros_like(u)
    for i, ray in enumerate(form.RAYS):
        centre = ray+.012*np.sin(5.2*u+1.9*i)+.030*np.sin(np.pi*u)*(ray-.35)
        d = (v-centre)/(.019+.019*(1-u))
        ridge += form.STRENGTH[i]*(np.exp(-d*d)-.20*np.exp(-.28*d*d))

    # Continue the paired lobes of the existing crown down the neck. Blend
    # out before reaching the arms, the shoulder joint and the tip of the head.
    crown = rig.step(-1.05, -.95, z)*(1-rig.step(-.77, -.44, z))*rig.step(-.06, -.01, y)
    arc = u + .015*np.sin(11*z+16*y)
    flute = np.exp(-((arc-.042)/.012)**2)-.5*np.exp(-((arc-.061)/.01)**2)
    return .0023*wing*ridge + .0028*crown*flute


def sculpt(mesh):
    pos = np.empty((len(mesh.vertices), 3), np.float32)
    mesh.vertices.foreach_get('co', pos.ravel())
    rest = form.settle(pos, 2)
    normal = form.normal(rest, .002)
    # A smooth displaced normal avoids little triangular glints in a moving mirror.
    slope = np.column_stack([(relief(rest+axis)-relief(rest-axis))/.003 for axis in .0015*np.eye(3)])
    tangent = slope-normal*np.sum(slope*normal, axis=1, keepdims=True)
    turned = normal-tangent
    turned /= np.linalg.norm(turned, axis=1, keepdims=True)
    surface = rest+relief(rest)[:, None]*normal

    def blender(values):
        return np.stack([values[:, 0], -values[:, 2], values[:, 1]], axis=1).astype(np.float32)

    mesh.vertices.foreach_set('co', blender(surface).ravel())
    mesh.update()
    mesh.normals_split_custom_set_from_vertices(blender(turned).tolist())
    # Discrete bone IDs cannot be averaged by a subdivision modifier. Rebind the
    # new vertices to the same arm and finger bones as the rest of the crew.
    right = rest.copy()
    right[:, 0] = abs(right[:, 0])
    bones, held = rig.strongest(rig.weights(right), np.sign(rest[:, 0]))
    for title, values in [('bones', bones), ('held', held)]:
        layer = mesh.color_attributes.new(title, 'FLOAT_COLOR', 'POINT')
        layer.data.foreach_set('color', values.astype(np.float32).ravel())
    return mesh


if __name__ == '__main__':
    body = bpy.data.objects.new('mirror swimmer', sculpt(subdivision()))
    bpy.context.collection.objects.link(body)
    pack('recording-swimmer', {'operator': body})

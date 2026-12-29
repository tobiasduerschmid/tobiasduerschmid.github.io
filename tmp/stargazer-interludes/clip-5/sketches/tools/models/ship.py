"""The Stargazer for the live painter: ship.py [rough]. Runs in Blender 5.3.1 (blend.sh gpu), because its Cycles bakes the light.

Writes assets/models/ship.bin and .json, packed as js/ship-file.mjs unpacks it. Metres; x along the keel from stern to bow, y up, z to starboard. "rough" (blend.sh light) reckons the light from the size and the distance of the lamps without asking what stands between, which takes seconds instead of minutes.
Every corner carries the light that never changes: how much of the sky above and of the ground below it sees, and the light of the ship's own lamps and windows.
  marks = tone, wear, grime, open below      lamps = red, green, blue (the root of a twelfth of the light), open above"""
import sys
import time
from pathlib import Path

sys.dont_write_bytecode = True; sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np

import ship_armour
import ship_works
from ship_mesh import Yard
from ship_squeeze import MODELS, Squeezed

BREAKS = np.array([260, 440, 600, 760, 960, 1200])      # the model is cut across the keel, so that the card can leave out what is not in the picture
# What the baked light meets: colour of the surface, and how strongly it shines by itself.
KINDS = dict(plates=((.42, .42, .42), None), works=((.16, .16, .17), None), bronze=((.50, .30, .12), None), deck=((.24, .23, .22), None), name=((.1, .1, .1), None), glass=((.02, .02, .02), (1., .52, .18, 6.)), lamp=((.1, .1, .1), (1., .54, .19, 9.)))


def bake(heaps, spots, samples):
    """Light for every corner: {surface: (open above, open below, lamps)}."""
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene; scene.render.engine = 'CYCLES'; c = scene.cycles; prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'; prefs.get_devices()
    for device in prefs.devices: device.use = device.type == 'METAL'
    c.device = 'GPU'; c.samples = samples; c.max_bounces = 3; c.diffuse_bounces = 3; c.use_denoising = False; c.sample_clamp_indirect = 4; objects = {}
    for name, (places, normals, _, _, quads) in heaps.items():
        me = bpy.data.meshes.new(name); n, m = len(places), len(quads); me.vertices.add(n); me.vertices.foreach_set('co', places.astype('f4').ravel()); me.loops.add(4*m); me.loops.foreach_set('vertex_index', quads.astype('i4').ravel())
        me.polygons.add(m); me.polygons.foreach_set('loop_start', np.arange(m, dtype='i4')*4); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.ones(m, bool)); me.normals_split_custom_set_from_vertices(normals.astype('f4')); me.color_attributes.new('light', 'FLOAT_COLOR', 'POINT')
        ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob); objects[name] = ob; mat = bpy.data.materials.new(name); mat.use_nodes = True; nodes, links = mat.node_tree.nodes, mat.node_tree.links; nodes.clear(); out = nodes.new('ShaderNodeOutputMaterial'); diffuse = nodes.new('ShaderNodeBsdfDiffuse')
        colour, shine = KINDS[name.split()[0]]; diffuse.inputs[0].default_value = (*colour, 1); links.new(diffuse.outputs[0], out.inputs[0]); me.materials.append(mat)
        if shine: glow = nodes.new('ShaderNodeEmission'); glow.name = 'shine'; glow.inputs[0].default_value = (*shine[:3], 1); glow.inputs[1].default_value = 0; add = nodes.new('ShaderNodeAddShader'); links.new(diffuse.outputs[0], add.inputs[0]); links.new(glow.outputs[0], add.inputs[1]); links.new(add.outputs[0], out.inputs[0])
    lamps = []
    for place, way, power, wide in spots:
        from mathutils import Vector
        lamp = bpy.data.lights.new('spot', 'SPOT'); lamp.energy = 0; lamp.color = (1., .60, .26); lamp.spot_size = wide; lamp.spot_blend = 1.; lamp.shadow_soft_size = .5; ob = bpy.data.objects.new('spot', lamp); ob.location = place; ob.rotation_euler = Vector(way).to_track_quat('-Z', 'Y').to_euler(); scene.collection.objects.link(ob); lamps.append((lamp, power))
    world = scene.world = bpy.data.worlds.new('sky'); world.use_nodes = True; nodes, links = world.node_tree.nodes, world.node_tree.links; background = nodes['Background']; way = nodes.new('ShaderNodeTexCoord'); part = nodes.new('ShaderNodeSeparateXYZ'); links.new(way.outputs['Generated'], part.inputs[0]); mix = nodes.new('ShaderNodeCombineXYZ')
    # Red is what comes from above and green what comes from below, so one bake gives both.
    up = nodes.new('ShaderNodeMath'); up.operation = 'GREATER_THAN'; up.inputs[1].default_value = 0; links.new(part.outputs[1], up.inputs[0]); down = nodes.new('ShaderNodeMath'); down.operation = 'LESS_THAN'; down.inputs[1].default_value = 0; links.new(part.outputs[1], down.inputs[0]); links.new(up.outputs[0], mix.inputs[0]); links.new(down.outputs[0], mix.inputs[1]); links.new(mix.outputs[0], background.inputs[0])
    def look(ob):
        bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob; ob.data.color_attributes.active_color_index = 0; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
        a = np.empty(4*len(ob.data.vertices), 'f4'); ob.data.color_attributes[0].data.foreach_get('color', a); return a.reshape(-1, 4)[:, :3].copy()
    result = {}; wanted = [name for name in objects if KINDS[name.split()[0]][1] is None]; began = time.time(); background.inputs[1].default_value = 1; c.diffuse_bounces = c.max_bounces = 1
    for name in wanted: result[name] = [look(objects[name])]; print('open', name, round(time.time()-began), 's', flush=True)
    background.inputs[1].default_value = 0; c.diffuse_bounces = c.max_bounces = 3; c.samples = samples*16
    for name in objects:
        if KINDS[name.split()[0]][1]: objects[name].data.materials[0].node_tree.nodes['shine'].inputs[1].default_value = KINDS[name.split()[0]][1][3]
    for lamp, power in lamps: lamp.energy = power
    for name in wanted: result[name].append(look(objects[name])); print('lamps', name, round(time.time()-began), 's', flush=True)
    floor(objects['deck'], heaps['deck'][2])
    return {name: (sky[:, 0], sky[:, 1], quiet(light, heaps[name])) for name, (sky, light) in result.items()}


def floor(ob, flat, wide=1024, high=544):
    """The light on the floor of the hangar as a picture of its own, because the shadows of people are finer than its corners."""
    import bpy
    me = ob.data; layer = me.uv_layers.new(name='floor'); index = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', index); layer.uv.foreach_set('vector', np.clip(flat[index], 0, 1).astype('f4').ravel())
    im = bpy.data.images.new('floor', wide, high, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; tree = me.materials[0].node_tree; node = tree.nodes.new('ShaderNodeTexImage'); node.image = im; tree.nodes.active = node
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='IMAGE_TEXTURES', margin=4)
    a = np.empty(wide*high*4, 'f4'); im.pixels.foreach_get(a); light = a.reshape(high, wide, 4)[..., :3]; light = light/np.maximum(light.max(-1, keepdims=True)/12, 1); kept = bpy.data.images.new('floor light', wide, high); kept.colorspace_settings.name = 'Non-Color'
    kept.pixels.foreach_set(np.concatenate([np.sqrt(np.clip(light, 0, 12)/12), np.ones((high, wide, 1))], -1).astype('f4').ravel()); kept.file_format = 'WEBP'; kept.filepath_raw = str(MODELS.parent/'textures/ship-deck-light.webp'); kept.save()


def quiet(light, heap):
    """Takes the last grains out of baked light: corners of one surface that belong together and are lit alike share their light with their neighbours."""
    places, normals, _, _, quads = heap; pairs = np.concatenate([quads[:, [k, (k+1) % 4]] for k in range(4)]); a, b = np.concatenate([pairs, pairs[:, ::-1]]).T
    for _ in range(3):
        alike = np.exp(-np.abs(np.log((light[a].sum(1)+.02)/(light[b].sum(1)+.02)))*2.2)*((normals[a]*normals[b]).sum(1) > .97); total = np.ones(len(light)); shared = light.astype(float).copy(); np.add.at(total, a, alike); np.add.at(shared, a, light[b]*alike[:, None]); light = shared/total[:, None]
    return light


def reckoned(heaps):
    """Nearly the same without Cycles: every lamp and window shines by its size, distance and direction. Corners that a plate covers count as dark, see grime."""
    from scipy.spatial import cKDTree
    shining = []
    for name in ('lamp', 'glass'):
        places, normals, _, marks, quads = heaps[name]; p = places[quads]; cross = .5*np.cross(p[:, 2]-p[:, 0], p[:, 3]-p[:, 1]); size = np.linalg.norm(cross, axis=1); keep = size > .03
        colour = np.array(KINDS[name.split()[0]][1][:3])*KINDS[name.split()[0]][1][3]; shining.append(np.column_stack([p.mean(1), normals[quads[:, 0]], size[:, None]*colour*(.25+1.5*marks[quads[:, 0], :1] if name == 'lamp' else .6)])[keep])
    lamps = np.concatenate(shining).astype('f4'); (s0, s1), low, high, face, deep = ship_armour.MOUTH, ship_works.LOW, ship_works.HIGH, ship_works.FACE, ship_works.DEEP
    inside = lambda p, more=0.: (p[:, 0] > s0-1-more) & (p[:, 0] < s1+1+more) & (p[:, 1] > low-1-more) & (p[:, 1] < high+1+more) & (p[:, 2] > face-deep-1) & (p[:, 2] < face-2)
    hall, tree = lamps[inside(lamps[:, :3], 3.)], cKDTree(lamps[:, :3]); result = {}
    def received(p, n, lamps): way = lamps[..., :3]-p[:, None]; far = (way**2).sum(-1)+.3; way /= np.sqrt(far)[..., None]; return np.einsum('ij,ijk->ik', np.clip((way*n[:, None]).sum(-1), 0, 1)*np.clip(-(way*lamps[..., 3:6]).sum(-1), 0, 1)/(np.pi*far), np.broadcast_to(lamps[..., 6:], (*far.shape, 3)))
    for name, (places, normals, _, marks, _) in heaps.items():
        if KINDS[name.split()[0]][1]: continue
        p, n = places.astype('f4'), normals.astype('f4'); room = inside(p, 3.5); light = np.zeros((len(p), 3), 'f4'); shut = 1-.8*np.clip(marks[:, 2]*1.25, 0, 1)**1.5
        for part in np.array_split(np.nonzero(~room)[0], 1+len(p)//40000): light[part] = received(p[part], n[part], lamps[tree.query(p[part], 24, distance_upper_bound=1e9)[1]])
        for part in np.array_split(np.nonzero(room)[0], 1+room.sum()//4000): light[part] = received(p[part], n[part], hall[None])
        light[room] += np.array((.20, .095, .03))*(.5+.5*np.clip((high-p[room, 1:2])/(high-low), 0, 1)); depth = np.where(room, .30*np.exp(-np.clip(face-p[:, 2], 0, None)/22), 1.); result[name] = (.5+.5*n[:, 1])*shut*depth, (.5-.5*n[:, 1])*shut*depth, light*np.where(room, 1-.45*(1-shut), shut)[:, None]
    return result


def write(heaps, light):
    file = Squeezed(); surface = lambda name: name.split()[0]; heaps = {name: (*heap[:2], heap[2]-np.floor(min(heap[2].min(), 0)), *heap[3:]) for name, heap in heaps.items()}
    # One surface, large and small, shares one measure for the places on its texture.
    reaches = {surface(name): float(np.ceil(max(heap[2].max() for other, heap in heaps.items() if surface(other) == surface(name)))) for name in heaps}
    for name, (places, normals, flat, marks, quads) in heaps.items():
        above, below, lamps = light.get(name, (np.ones(len(places)), np.ones(len(places)), np.zeros((len(places), 3)))); reach = reaches[surface(name)]
        # What is too bright for the file becomes darker, but keeps its colour.
        lamps = lamps/np.maximum(lamps.max(1, keepdims=True)/12, 1); first = places[quads[:, 0]]
        cell = 10*((first[:, 2] < -8) & (first[:, 1] < 84))+(np.digitize(first[:, 0], BREAKS) if name in ('plates', 'works', 'plates small', 'works small') else 0)
        for k in np.unique(cell): file.mesh(places, normals, flat/reach, [np.column_stack([marks[:, :3], below]), np.column_stack([np.sqrt(np.clip(lamps, 0, 12)/12), above])], quads[cell == k][:, [0, 1, 2, 0, 2, 3]], surface=surface(name), small=name.endswith('small'), port=bool(k >= 10), reach=reach)
    file.write('ship', what='The Stargazer, made by tools/models/ship.py', frame='metres; x along the keel from stern to bow, y up, z to starboard', mouth=dict(along=ship_armour.MOUTH, high=(ship_works.LOW, ship_works.HIGH), face=ship_works.FACE, deep=ship_works.DEEP))


def main(rough=False):
    began = time.time(); yard = Yard(); ship_armour.hull(yard); spots = ship_works.build(yard); print(yard.triangles(), round(time.time()-began), 's', flush=True)
    heaps = {name: heap.arrays() for name, heap in yard.heaps.items() if heap.many}; write(heaps, reckoned(heaps) if rough else bake(heaps, spots, 48))

if __name__ == '__main__': main('rough' in sys.argv)

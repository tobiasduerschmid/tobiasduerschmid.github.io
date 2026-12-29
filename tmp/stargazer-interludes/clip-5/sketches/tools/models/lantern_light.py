"""The light in the lantern that never changes: blend.sh gpu lantern_light.py [rays = 96]

Writes assets/textures/lantern-glow.webp. Red is the light of the small lamps, green the light of the great glass, blue the light that comes through the water from outside.
Every channel holds the root of the light, divided by the brightest value that `lantern-glow.json` names, so that the film can give each source its own colour and strength."""
import json
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE)); sys.dont_write_bytecode = True

import bpy
import numpy as np

import lantern_room as room

RAYS = int(sys.argv[-1]) if sys.argv[-1].isdigit() else 96; SIZE, TEXTURES = room.LIGHT, HERE.parents[1]/'assets/textures'
for ob in list(bpy.data.objects): bpy.data.objects.remove(ob)
outside, more, inside, extra, layout = room.everything(); start = time.time()



def paint(name, colour, through=0.):
    """A dull surface. THROUGH: how much of the light goes on to its other side."""
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); out = t.nodes.new('ShaderNodeOutputMaterial'); dull = t.nodes.new('ShaderNodeBsdfDiffuse'); dull.inputs[0].default_value = (*[colour]*3, 1); shader = dull.outputs[0]
    if through:
        other = t.nodes.new('ShaderNodeBsdfTranslucent'); other.inputs[0].default_value = (*[colour]*3, 1); mix = t.nodes.new('ShaderNodeMixShader'); mix.inputs[0].default_value = through; t.links.new(shader, mix.inputs[1]); t.links.new(other.outputs[0], mix.inputs[2]); shader = mix.outputs[0]
    t.links.new(shader, out.inputs[0]); return m

def shining(name, strength):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); out = t.nodes.new('ShaderNodeOutputMaterial'); e = t.nodes.new('ShaderNodeEmission'); e.inputs[1].default_value = strength; t.links.new(e.outputs[0], out.inputs[0]); return m

metal, shell, plate, stone, ink = paint('metal', .22), paint('shell', .55, .45), paint('plate', .25, .5), paint('stone', .4), paint('ink', .02)
baked = []
for name, heap in { **outside, **inside }.items():
    ob = heap.mesh(name, layout); ob.data.materials.append({ 'panes-nacre':shell, 'plates':plate, 'stone':stone }.get(name, metal)); baked.append(ob)
extra['sky'].mesh('sky').data.materials.append(ink)

# Each source is a light of its own: globes for the lamps, a disc for the great glass, the water outside.
sources = { 'lamps':[], 'glass':[] }
for lamp in room.ABOUT['lamps']:
    x, y, z = lamp['at']; bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=lamp['radius']*.7, location=(x, -z, y)); ob = bpy.context.object; ob.data.materials.append(shining('lamp', 40.)); sources['lamps'].append(ob)
bpy.ops.mesh.primitive_circle_add(vertices=96, radius=4.2, fill_type='NGON', location=(0, room.GLASS_AT+.06, 0), rotation=(np.pi/2, 0, 0)); disc = bpy.context.object; disc.data.materials.append(shining('glass', 1.)); sources['glass'].append(disc)

scene = bpy.context.scene; scene.render.engine = 'CYCLES'; c = scene.cycles; c.samples = RAYS; c.max_bounces = 5; c.diffuse_bounces = 5; c.use_adaptive_sampling = False
prefs = bpy.context.preferences.addons['cycles'].preferences
try: prefs.compute_device_type = 'METAL'; prefs.get_devices(); [setattr(d, 'use', d.type != 'CPU') for d in prefs.devices]; c.device = 'GPU'
except TypeError: pass
world = bpy.data.worlds.new('water'); scene.world = world; world.use_nodes = True; t = world.node_tree; t.nodes.clear(); out = t.nodes.new('ShaderNodeOutputWorld'); bg = t.nodes.new('ShaderNodeBackground'); t.links.new(bg.outputs[0], out.inputs[0])
at = t.nodes.new('ShaderNodeTexCoord'); part = t.nodes.new('ShaderNodeSeparateXYZ'); height = t.nodes.new('ShaderNodeMapRange'); t.links.new(at.outputs['Generated'], part.inputs[0]); t.links.new(part.outputs[2], height.inputs[0])
height.inputs[1].default_value, height.inputs[2].default_value, height.inputs[3].default_value, height.inputs[4].default_value = -1., 1., .12, 1.; t.links.new(height.outputs[0], bg.inputs[0])

bpy.ops.object.select_all(action='DESELECT')
for ob in baked: ob.select_set(True)
bpy.context.view_layer.objects.active = baked[0]; bpy.ops.object.join(); whole = bpy.context.object; whole.data.uv_layers.active = whole.data.uv_layers['light']; whole.data.uv_layers['light'].active_render = True

def bake(name):
    for key, obs in sources.items():
        for ob in obs: ob.hide_render = key != name
    bg.inputs[1].default_value = 1. if name == 'water' else 0.
    picture = bpy.data.images.new(name, SIZE, SIZE, alpha=False, float_buffer=True); picture.colorspace_settings.name = 'Non-Color'
    for m in whole.data.materials:
        node = m.node_tree.nodes.get('bake') or m.node_tree.nodes.new('ShaderNodeTexImage'); node.name = 'bake'; node.image = picture; m.node_tree.nodes.active = node
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={ 'DIRECT', 'INDIRECT' }, margin=3, margin_type='EXTEND'); v = np.empty(SIZE*SIZE*4, np.float32); picture.pixels.foreach_get(v); print(name, f'{time.time()-start:.0f} s', flush=True); return v.reshape(SIZE, SIZE, 4)[..., :3].mean(-1)

channels, most = [], []
for name in ('lamps', 'glass', 'water'): v = np.maximum(bake(name), 0); top = float(np.quantile(v[v > 0], .998)); channels.append(np.sqrt(np.minimum(v/top, 1))); most.append(top)
picture = bpy.data.images.new('light', SIZE, SIZE, alpha=False); picture.colorspace_settings.name = 'Non-Color'
picture.pixels.foreach_set(np.concatenate([np.stack(channels, -1), np.ones((SIZE, SIZE, 1))], -1).astype(np.float32).ravel()); scene.render.image_settings.file_format = 'WEBP'; scene.render.image_settings.quality = 82; scene.view_settings.view_transform = 'Raw'
# The model and the picture belong together, so both are written at the same moment.
room.written(outside, more, inside, extra, layout)
picture.filepath_raw = str(TEXTURES/'lantern-glow.webp'); picture.file_format = 'WEBP'; picture.save(quality=82)
(TEXTURES/'lantern-glow.json').write_text(json.dumps({ 'most':most })+'\n'); print('lantern-glow', most, (TEXTURES/'lantern-glow.webp').stat().st_size/1e6, 'MB', f'{time.time()-start:.0f} s')

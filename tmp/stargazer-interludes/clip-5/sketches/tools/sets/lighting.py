"""A moving camera needs practical lighting on the set, all the way round."""
from math import pi
import bpy
from mathutils import Vector

from coordinates import UP, local, matrix, xyz
from optics import rgba


def lamp(item, group, parent):
    kind=dict(PointLight="POINT",SpotLight="SPOT",DirectionalLight="SUN",RectAreaLight="AREA").get(item['type'])
    if not kind:return
    info=item['light']
    power=info['power']
    rgb=info['color']
    length=max(1,*rgb)
    label=item.get('name') or ('Filament' if power<1 else 'Sunbeam' if kind=='SPOT' else
                               'Amber' if rgb[0]>rgb[-1] else 'Blue return')
    light=bpy.data.lights.new(label,kind)
    light.color=[v/length for v in rgb]
    light.energy=length*power*({'SUN':1.,'SPOT':10.7,'AREA':1.8,'POINT':10.4}[kind])
    if kind in {'POINT','SPOT'}:
        light.shadow_soft_size=info.get('size',min(.5,.062+.022*power**.5))
        if info.get('distance',0)>0:
            light.use_custom_distance=True
            light.cutoff_distance=info['distance']
    if kind=='SPOT':
        light.spot_size=2*info['angle']
        light.spot_blend=info['penumbra']
    obj=bpy.data.objects.new(label,light)
    group.objects.link(obj)
    obj.parent=parent
    obj.matrix_basis=local(item['matrix'])
    if info.get('aim') is not None:
        vec=xyz(info['aim'])-obj.location
        if vec.length>.0001:obj.rotation_euler=vec.to_track_quat('-Z','Y').to_euler()
    obj['watts per unit']=length*({'SUN':1.,'SPOT':10.7,'AREA':1.8,'POINT':10.4}[kind])
    obj['source power']=power
    return obj


def ocean(scene, stage):
    w=bpy.data.worlds.new('Deep water')
    scene.world=w
    w.use_nodes=True
    n=w.node_tree.nodes
    back=stage.info.get('back') or [.004,.002,.023]
    info=next((item['light'] for item in stage.info['items'] if item['type']=='HemisphereLight'),None)
    if info:
        ambient=[v*info['power']*.189 for v in info['color']]
    else:
        ambient=[max(.002,v) for v in back]
    background=n.get('Background')
    camera=n.new('ShaderNodeLightPath')
    camera.location=(-480,160)
    mix=n.new('ShaderNodeMixRGB')
    mix.location=(-214,117)
    background.location=(45,90)
    n.get('World Output').location=(350,90)
    mix.inputs[1].default_value=rgba(ambient)
    mix.inputs[2].default_value=rgba(back)
    w.node_tree.links.new(camera.outputs['Is Camera Ray'],mix.inputs[0])
    w.node_tree.links.new(mix.outputs[0],background.inputs[0])


def look(scene, stage):
    scene.render.engine='CYCLES'
    # The stars and plankton are self-luminous but do not illuminate the
    # whole room. Use the actual lamps for importance sampling.
    for material in bpy.data.materials:
        material.cycles.emission_sampling='NONE'
    scene.cycles.use_light_tree=False
    scene.cycles.volume_step_rate=2.
    scene.cycles.volume_max_steps=128
    scene.render.use_simplify=True
    scene.cycles.texture_limit_render='4096'
    scene.cycles.samples=48
    scene.cycles.use_denoising=True
    scene.cycles.adaptive_threshold=.018
    scene.cycles.max_bounces=6
    scene.cycles.diffuse_bounces=2
    scene.cycles.volume_bounces=1
    scene.cycles.glossy_bounces=3
    scene.cycles.transparent_max_bounces=16
    scene.cycles.sample_clamp_indirect=8.
    scene.cycles.preview_samples=16
    scene.cycles.use_preview_denoising=True
    scene.render.resolution_x=3840
    scene.render.resolution_y=2160
    scene.render.resolution_percentage=100
    scene.render.fps=24
    scene.render.image_settings.file_format='PNG'
    scene.render.image_settings.color_mode='RGB'
    scene.render.image_settings.color_depth='16'
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.view_settings.exposure=.28
    ocean(scene,stage)
    scene.use_nodes=True
    tree=bpy.data.node_groups.new('Lens · '+stage.key,'CompositorNodeTree')
    scene.compositing_node_group=tree
    nodes=tree.nodes
    layers=nodes.new('CompositorNodeRLayers')
    glare=nodes.new('CompositorNodeGlare')
    glare.label='Lens diffusion'
    glare.inputs['Type'].default_value='Fog Glow'
    glare.inputs['Quality'].default_value='High'
    glare.location=(285,0)
    for name,value in [('Threshold',.63),('Size',.58),('Strength',.46)]:
        if name in glare.inputs:glare.inputs[name].default_value=value
    tree.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
    output=nodes.new('NodeGroupOutput')
    output.location=(560,0)
    tree.links.new(layers.outputs['Image'],glare.inputs['Image'])
    tree.links.new(glare.outputs['Image'],output.inputs[0])

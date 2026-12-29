"""The Blender preview gets real absorbing and scattering water around the garden."""
import bpy
from stage import named_group, place


def seawater(scene, density, scattering):
    material = bpy.data.materials.new('Water around '+scene.name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    link = material.node_tree.links.new
    nodes.clear()
    absorb = nodes.new('ShaderNodeVolumeAbsorption')
    absorb.inputs['Color'].default_value = (.047,.49,.67,1.)
    absorb.inputs['Density'].default_value = density
    absorb.location = (-540,120)
    marine = nodes.new('ShaderNodeVolumeScatter')
    marine.inputs['Color'].default_value = (.42,.75,1.,1.)
    marine.inputs['Density'].default_value = scattering
    marine.inputs['Anisotropy'].default_value = .33
    marine.location = (-540,-145)
    combined = nodes.new('ShaderNodeAddShader')
    combined.location = (-200,0)
    link(absorb.outputs[0],combined.inputs[0])
    link(marine.outputs[0],combined.inputs[1])
    output = nodes.new('ShaderNodeOutputMaterial')
    output.location = (90,0)
    link(combined.outputs[0],output.inputs['Volume'])
    return material


def enclose(scene):
    density, scatter = {'44':(.031,.024), '66':(.043,.013)}.get(scene.name,(.061,.025))
    group = named_group(scene, scene.name+' | The water itself')
    block = bpy.data.meshes.new('Water volume '+scene.name)
    block.from_pydata([(-50,-15,-15),(50,-15,-15),(50,64,-15),(-50,64,-15),
                       (-50,-15,27),(50,-15,27),(50,64,27),(-50,64,27)], [],
                      [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
    block.materials.append(seawater(scene,density,scatter))
    sea = bpy.data.objects.new('Water | '+scene.name,block)
    sea.location = place(0.,0.,0.)
    sea.display_type = 'WIRE'
    sea.hide_select = True
    group.objects.link(sea)
    scene.cycles.volume_bounces = 1
    scene.cycles.volume_step_rate = 1.65
    scene.cycles.preview_samples = 12
    scene.cycles.use_preview_denoising = True
    scene.render.image_settings.color_depth = '16'
    scene.view_settings.exposure = {'44':.83, '66':.41}.get(scene.name,.55)


def frame_in_editor(first):
    for screen in bpy.data.screens:
        for region in screen.areas:
            if region.type!='VIEW_3D':
                continue
            space = region.spaces.active
            space.overlay.show_overlays = False
            space.clip_end = 500
            space.region_3d.view_perspective = 'CAMERA'
            space.region_3d.view_camera_zoom = 5.
            space.shading.color_type = 'VERTEX'
            space.shading.show_cavity = True
            space.shading.cavity_type = 'WORLD'
    bpy.context.view_layer.objects.active = first.camera
    first.camera.select_set(True)

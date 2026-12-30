"""Build and validate Mara's independent cup for the Blender and player cameras."""
from pathlib import Path
import sys
import bpy
import bmesh
import numpy as np
from mathutils import Euler, Vector

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE),str(HERE.parent/'lounge')]
from pack import pack
from film_surface import polish
from studio import Set
from cast_mug import NAME, FILE
from mug_form import shell,grip,insignia


def finishes(stage):
    stage.material('Marine enamel',0x26637a,rough=.253,metal=.175,grain=1700)
    stage.material('Bone glaze',0xe4d7bc,rough=.24,metal=.02,grain=1900)
    stage.material('Brushed steel',0xb9c1c8,rough=.31,metal=.84,grain=2070)
    stage.material('Satin brass',0xd9a458,rough=.33,metal=.8,grain=1600)
    stage.material('Burnt orange',0xd36232,rough=.24,metal=.148,grain=1750)
    stage.material('Soft graphite',0x15202b,rough=.64,metal=.063,grain=1550)
    stage.material('Tea',0x4f210c,rough=.086,metal=.024)
    for material in stage.materials.values():
        nodes = material.node_tree.nodes
        if nodes.get('Bump'):
            nodes['Bump'].inputs['Distance'].default_value = .000065
    for title in ('Marine enamel','Bone glaze','Burnt orange'):
        shade = stage.materials[title].node_tree.nodes['Principled BSDF']
        shade.inputs['Coat Weight'].default_value = .37
        shade.inputs['Coat Roughness'].default_value = .22


def finish_mesh(obj):
    data = bmesh.new()
    data.from_mesh(obj.data)
    bmesh.ops.remove_doubles(data,verts=list(data.verts),dist=.000001)
    if all(edge.is_manifold for edge in data.edges):
        bmesh.ops.recalc_face_normals(data,faces=list(data.faces))
    data.to_mesh(obj.data)
    data.free()
    obj.data.update()


def view():
    if not bpy.context.screen:
        return
    for area in bpy.context.screen.areas:
        if area.type!='VIEW_3D':
            continue
        space = area.spaces.active
        space.region_3d.view_rotation = Euler((1.19,0.,-.19)).to_quaternion()
        space.region_3d.view_location = Vector((.014,0.,.052))
        space.region_3d.view_distance = .242
        space.clip_start = .0005
        space.overlay.show_overlays = False
        space.shading.color_type = 'MATERIAL'
        space.shading.show_cavity = True


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    stage = Set()
    # Rename the new set's empty first collection before adding the prop.
    source = stage.current.name
    stage.current.name = NAME
    stage.layout['groups'][NAME] = stage.layout['groups'].pop(source)
    finishes(stage)
    shell(stage)
    grip(stage)
    insignia(stage)
    handle = bpy.data.objects.new('Mara • Galley mug',None)
    handle.empty_display_size = .023
    stage.current.objects.link(handle)
    about = dict(finishes=stage.layout['finishes'],parts=stage.props,liquid=[])
    for name,obj in stage.objects.items():
        finish_mesh(obj)
        obj.parent = handle
        if obj.get('drink'):
            about['liquid'].append(name)
    bpy.context.view_layer.update()
    view()
    pack('film-mara-mug',stage.objects,about)
    polish('film-mara-mug', [])
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(FILE),compress=True)


if __name__=='__main__':
    build()

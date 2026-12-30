"""Native film-time marks, local coordinate systems and reusable library links."""
from pathlib import Path
from types import SimpleNamespace
import gzip
import json
import sys
import bpy
from mathutils import Matrix

HERE=Path(__file__).resolve().parent
SETS=HERE.parent
CLIP=HERE.parents[3]
SCRATCH=CLIP/'study/keylight/paradise'
sys.path[:0]=[str(SETS),str(SETS/'window/story')]
from coordinates import ASSETS, FILES, UP, DOWN, xyz, matrix, local
from assemble import group, fresh
from lighting import look
from performance import lens, move

HOME=FILES/'paradise'
FILE=HOME/'17 - Paradise at sunset.blend'
TEMP=SCRATCH/'sunset-performance.json.gz'
WORLD=ASSETS/'clip5/sets/starwater.json'


def capture():
    return json.loads(gzip.decompress(TEMP.read_bytes()))


def frame_scene(scene,title,start,end):
    scene.name=title
    scene.frame_start=start
    scene.frame_end=end
    scene.frame_set(start)
    layer=SimpleNamespace(key=title,info=dict(back=[.001,.003,.015],items=[]))
    look(scene,layer)
    for node in scene.compositing_node_group.nodes:
        if node.type=='R_LAYERS': node.scene=scene
    scene.cycles.texture_limit_render='2048'
    scene.cycles.max_bounces=4
    scene.cycles.volume_max_steps=72
    scene.cycles.volume_step_rate=3.
    scene.cycles.diffuse_bounces=1
    return scene


def scene_for(take):
    title='17 · '+take['name']
    s=frame_scene(bpy.data.scenes.new(title),title,take['start'],take['end'])
    eye=lens(s,group(s,'00 · Moving lens'),take['lens'],take['view'],'Lens · '+take['name'])
    eye.data.clip_end=max(eye.data.clip_end,9200 if take['name']!='Reef' else 160)
    s.frame_set(s.frame_start)
    return s


def linked(path,accept=lambda _:True):
    with bpy.data.libraries.load(str(FILES/path),link=True,relative=True) as (src,dest):
        dest.collections=[k for k in src.collections if accept(k)]
    return {collection.name:collection for collection in dest.collections}


def rig(shelf,name,data=None,parent=None):
    obj=bpy.data.objects.new(name,data)
    shelf.objects.link(obj)
    if parent is not None: obj.parent=parent
    return obj


def sphere(shelf,title,radius=1.,longitude=144,latitude=80):
    # Operators create in the active scene. Move the primitive to its shot.
    bpy.ops.mesh.primitive_uv_sphere_add(segments=longitude,ring_count=latitude,radius=radius)
    obj=bpy.context.object
    for c in list(obj.users_collection): c.objects.unlink(obj)
    shelf.objects.link(obj)
    obj.name=title
    obj.data.name=title
    for poly in obj.data.polygons: poly.use_smooth=True
    return obj


def light(shelf,title,from_point,tint,energy,size):
    body=bpy.data.lights.new(title,'SUN')
    body.energy=energy
    body.color=tint
    body.angle=size
    obj=rig(shelf,title,body)
    obj.location=xyz(from_point)
    obj.rotation_euler=obj.location.to_track_quat('Z','Y').to_euler()
    return obj


def key_socket(value,frames,get):
    for sample in frames:
        value.default_value=get(sample)
        value.keyframe_insert(data_path='default_value',frame=sample['f'])


def knob(tree,title,frames,get):
    n=tree.nodes.new('ShaderNodeValue')
    n.label=title
    n.name=title
    value=n.outputs[0]
    key_socket(value,frames,get)
    return value


def smooth(a,b,t):
    f=min(1.,max(0.,(t-a)/(b-a)))
    return f*f*(3.-2.*f)

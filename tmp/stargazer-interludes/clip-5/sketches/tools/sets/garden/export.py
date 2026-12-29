"""Export mesh data and camera/light blocking directly from the editable native scenes."""
from collections import defaultdict
import json
import math
import bpy
from mathutils import Matrix, Vector
from pack import pack
from film_surface import polish
from stage import MODEL

TURN = Matrix(((1,0,0,0),(0,0,1,0),(0,-1,0,0),(0,0,0,1)))
INVERSE = TURN.inverted()


def values(rows):
    return [round(float(x), 7) for x in rows]


def camera(obj):
    data = obj.data
    eye = TURN@obj.matrix_world
    return dict(eye=values(eye.translation), aim=values(eye@Vector((0,0,-1))),
                focus=data.dof.focus_distance, aperture=data['aperture'],
                fov=math.degrees(2*math.atan(.5*data.sensor_width*9/16/data.lens)))


def source(obj):
    data = obj.data
    light = TURN@obj.matrix_world
    info = dict(name=obj.name, kind=data.type, from_=values(light.translation), to=values(light@Vector((0,0,-1))),
                tint=values(data.color), power=data.energy/data['power_scale'], far=data['reach'],
                shadow=data['shadow_size'])
    if data.type=='SPOT':
        info.update(wide=data.spot_size*.5, edge=data.spot_blend)
    return info


def material(obj):
    surface = obj.data.materials[0]
    return dict(name=surface.name, **{key:surface[key] for key in ('roughness','metalness','transmission','glow')})


def describe(scene, model_bundles):
    instances = defaultdict(list)
    views = []
    lights = []
    for obj in scene.objects:
        if 'garden_model' in obj:
            # The dependency graph omits hidden spare props (e.g. bitten stems).
            # For an unparented spare its basis is the actual placement.
            placement = obj.matrix_basis if obj.hide_viewport and not obj.parent else obj.matrix_world
            matrix = TURN@placement@INVERSE
            instances[obj['garden_model']].append(values(n for c in matrix.col for n in c))
        elif obj.type=='LIGHT' and 'power_scale' in obj.data:
            lights.append(source(obj))
        elif obj.type=='CAMERA' and 'aperture' in obj.data:
            views.insert(0 if obj == scene.camera else len(views), camera(obj))
    bundles = sorted({model_bundles[key] for key in instances})
    return dict(models=instances, cameras=views, lights=lights, bundles=bundles)


def publish():
    library = bpy.data.collections['Garden | Models']
    groups = defaultdict(dict)
    materials = {}
    bundles = {}
    first = bpy.context.window.scene
    bpy.context.window.scene = bpy.data.scenes['36']
    library.hide_viewport = False
    bpy.context.view_layer.update()
    for obj in library.objects:
        bundles[obj.name] = obj['bundle']
        groups[obj['bundle']][obj.name] = obj
        materials[obj.name] = material(obj)
    for title, collection in groups.items():
        pack('film-garden-'+title, collection)
        polish('film-garden-'+title, [])  # No separate sculpt layers for the direct mesh export.
    library.hide_viewport = True
    for scene in bpy.data.scenes:
        bpy.context.window.scene = scene
        bpy.context.view_layer.update()
        layout = describe(scene, bundles)
        layout['materials'] = {key:materials[key] for key in layout['models']}
        target = MODEL / f'film-garden-{scene.name}.json'
        target.write_text(json.dumps(layout, ensure_ascii=False, separators=(',',':'))+'\n')
    bpy.context.window.scene = first

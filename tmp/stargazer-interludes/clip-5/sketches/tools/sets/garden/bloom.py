"""Four editable camera stops and the flowers' folded, rising and open shapes."""
from pathlib import Path
import sys
import bpy
from math import sin,cos

sys.path.insert(0,str(Path(__file__).resolve().parent))
from pack import pack
from film_surface import polish
from export import describe,material
from garden import palette
from sand import level,ground
from stage import STUDIO,Library,create_scene,light,lens,named_group,place
from unfold import articulated
from water import enclose,frame_in_editor

SCENES = {
    35:((.26,1.35,5.85),(.04,.98,3.40),31.7,2.41),
    36:((.28,1.03,4.98),(.12,.88,-.06),35.4,5.1),
    38:((.07,1.27,7.02),(.03,.78,.22),37.,6.84),
    39:((-.41,.99,4.63),(-.49,1.02,3.39),31.7,1.3)
}


def set_scene(number,library):
    eye,aim,fov,focus = SCENES[number]
    scene = create_scene(number,(.17,.354,.523))
    group = named_group(scene,f'{number} | In the water')
    optics = named_group(scene,f'{number} | Over the sand')
    library.instance(group,'Common bed',place(0.,0.,0.))
    lens(scene,optics,eye,aim,fov=fov,focus=focus,aperture=.29)
    light(optics,'Afternoon',(-4.9,13.,-4.7),kind='SUN',target=aim,
          tint=(1.,.78,.49),intensity=4.5)
    enclose(scene)
    return scene,group


def layout(library):
    first,pair = set_scene(35,library)
    _,close = set_scene(39,library)
    for name,x,z,yaw in [('White seven',-.472,3.43,-.229),('Copper eleven',.423,3.31,.168)]:
        for group in (pair,close):
            library.instance(group,name,place(x,level(x,z),z),rotation=(0,0,yaw),scale=1.09)
    _,seventh = set_scene(36,library)
    for name,n in [('White seven',7),('Early six',6)]:
        x,z = (n-4)*.695,.043*(n-4)**2-.26
        library.instance(seventh,name,place(x,level(x,z),z),scale=1.02)
    _,row = set_scene(38,library)
    for n in range(1,14):
        x,z = (n-7)*.64,.017*(n-7)**2-.18
        size = .788+.021*cos(2.1*n)
        name = 'First year' if n==1 else f'Sieve {n}'
        oriented = (.019*sin(n),.061*cos(n),.142*sin(n*1.6))
        library.instance(row,name,place(x,level(x,z),z),scale=size,rotation=oriented)
        if n in (4,6,8,9,10,12):
            eaten = library.instance(row,'Empty '+str(n),place(x,level(x,z),z),scale=size,rotation=oriented)
            eaten.hide_render = eaten.hide_viewport = True
    return first


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    blank = bpy.context.scene
    library = Library()
    materials = palette()
    anatomy = articulated(library,materials['flower'])
    library.add('Common bed',ground(),materials['sand'])
    first = layout(library)
    first.collection.children.link(library.group)
    library.group.hide_viewport = False
    bpy.context.window.scene = first
    bpy.data.scenes.remove(blank)
    bpy.context.view_layer.update()
    models = {obj.name:obj for obj in library.group.objects if obj['bundle']=='bloom'}
    info = dict(anatomy=anatomy,material=material(models['White seven']),layouts={})
    bundles = {obj.name:obj['bundle'] for obj in library.group.objects}
    for n in SCENES:
        scene = bpy.data.scenes[str(n)]
        bpy.context.window.scene = scene
        bpy.context.view_layer.update()
        info['layouts'][str(n)] = describe(scene,bundles)
    beds = info['layouts']['38']['models']
    for key,placement in beds.items():
        if key.startswith('Empty ') and placement != beds[key.replace('Empty ', 'Sieve ')]:
            raise ValueError(f'Lost stem placement for {key}')
    bpy.context.window.scene = first
    bpy.context.view_layer.update()
    pack('film-garden-bloom',models,info)
    polish('film-garden-bloom',[])
    library.group.hide_viewport = True
    frame_in_editor(first)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(STUDIO/'Bloom.blend'),compress=True)


if __name__=='__main__':
    build()

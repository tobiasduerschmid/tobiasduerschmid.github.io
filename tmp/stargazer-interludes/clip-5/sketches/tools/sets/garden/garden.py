"""The three camera stops over the same crescent of sand."""
import bpy
from lotus import Lotus
from sand import level, scatter
from shoals import passing
from water import enclose, frame_in_editor
from stage import Library, create_scene, lens, light, make_material, named_group, place


def palette():
    return {
        'sand':make_material('Pearl sand', roughness=.91, bump=.58),
        'leaves':make_material('Ribbon wrack', roughness=.49, transmission=.21),
        'flower':make_material('Moon silk', roughness=.41, transmission=.34, bump=.083),
        'shell':make_material('Spiral shell', roughness=.45, metal=.13, bump=.24),
        'fish':make_material('Scales', roughness=.30, metal=.23, bump=.12),
    }


def calendar(library, materials):
    scene = create_scene(36, (.112, .36, .61))
    stems = named_group(scene, '36 | The seventh year')
    interval = .695
    for year in range(1,8):
        plant = Lotus(419+year, age=year, bitten=year==6)
        if year==7:
            plant.pitch = .767
            plant.spin = -.40
        name = f'Year {year}'+(' • eaten' if year==6 else ' • safe' if year==7 else '')
        library.add(name, plant.grow(), materials['flower'], bundle='seventh')
        x = (year-4)*interval
        z = .043*(year-4)**2-.26
        library.instance(stems, name, place(x, level(x,z), z), scale=1.02)
    passing(library, scene, materials['fish'], interval)
    scatter(library, scene, materials, close=True)
    optics = named_group(scene, '36 | A gap in the canopy')
    lens(scene, optics, (.28,1.025,4.98), (.127,.947,-.06), fov=35.4, aperture=.516, focus=5.10)
    lens(scene, optics, (3.3,1.46,3.38), (.55,.69,-.08), fov=35, aperture=.21, focus=4.5,main=False)
    light(optics,'Gap in the canopy',(4.01,5.56,-2.75),kind='SPOT',target=(2.08,.34,.30),
          tint=(1.,.82,.51), intensity=265, wide=.167, edge=.85, shadow=1024)
    light(optics,'Daylight',(5.5,8.3,-5.6),kind='SUN',target=(.1,0.,0.),
          tint=(1.,.79,.53), intensity=4.2)
    light(optics,'Bounce off sand',(.8,3.1,3.3),kind='SPOT',target=(.01,.84,-.05),
          tint=(1.,.89,.69), intensity=37, wide=.74, edge=.95)
    return scene


def prepare(*, only_calendar):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    placeholder = bpy.context.scene
    library = Library()
    materials = palette()
    first = calendar(library, materials)
    if not only_calendar:
        from terrace import gathering
        gathering(library, materials)
    for shot in bpy.data.scenes:
        if shot != placeholder:
            enclose(shot)
    first.collection.children.link(library.group)
    bpy.context.window.scene = first
    bpy.data.scenes.remove(placeholder)
    frame_in_editor(first)
    return first

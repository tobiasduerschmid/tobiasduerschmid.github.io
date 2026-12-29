"""A linked, keyframed Blender assembly of all nine garden shots. Run record.mjs first."""
from pathlib import Path
from types import SimpleNamespace
import sys
import bpy

HERE = Path(__file__).resolve().parent
SETS = HERE.parent
sys.path[:0] = [str(HERE),str(SETS),str(SETS/'window'/'story')]
from additions import install
from assemble import fresh,save
from coordinates import CACHE,FILES
from performance import Performance,lens
from city import City
from living import actor,copy_prop,families,field,fish,light,plant
from stage import STUDIO,create_scene,named_group
from water import frame_in_editor

TITLES = {35:'Keepers',36:'The seventh year',38:'The sieve',39:'A theory',44:'The last evening',
          63:'The houses',64:'The dishes',66:'All open'}
OPTICS = {36:'36 | A gap in the canopy',44:'44 | Something bright above',66:'66 | The probe turns back'}


def collections(path,names=None):
    with bpy.data.libraries.load(str(path),link=True,relative=True) as (source,data):
        missing = set(names or ()).difference(source.collections)
        if missing:
            raise ValueError(f'{path.name} missing {sorted(missing)}')
        data.collections = list(names or source.collections)
    return {col.name:col for col in data.collections}


def stage_id(n):
    if n in (36,38):
        return 36
    if n>=63:
        return 66
    return 44


def workshop():
    garden = collections(STUDIO/'With-City.blend')
    library = collections(STUDIO/'Bloom.blend',['Garden | Models'])
    parts = library['Garden | Models'].objects
    objects = garden['Garden | Models'].objects
    lamps = {o.name:o for k in (*OPTICS.values(),'44 | Supper') for o in garden[k].objects if o.type=='LIGHT'}
    cathedral = collections(FILES/'window'/'story'/'43 - Twenty years.blend',
                             ['09 · Cathedral','10   /   Cathedral'])
    return SimpleNamespace(garden=garden,parts=parts,objects=objects,lamps=lamps,cathedral=cathedral)


def cicadas():
    with bpy.data.libraries.load(str(STUDIO/'Cicadas.blend'),link=True,relative=True) as (_,data):
        data.scenes = ['37']
    template = data.scenes[0]
    # A Scene.copy() of a linked scene can be dropped on save. Keep a local
    # scene with explicit links to the acting, rig, light and camera instead.
    scene = create_scene('37 · Cicadas',(0.,0.,0.))
    for group in template.collection.children:
        scene.collection.children.link(group)
    scene.camera = template.camera
    scene.world = template.world
    scene.unit_settings.scale_length = template.unit_settings.scale_length
    scene.unit_settings.length_unit = template.unit_settings.length_unit
    scene.cursor.location = (0.,0.,0.)
    scene.frame_start,scene.frame_end = template.frame_start,template.frame_end
    scene.frame_set(template.frame_current)
    scene['film start'] = 10490
    scene.timeline_markers.new('Kite remembers Earth',frame=1)
    bpy.data.scenes.remove(template)
    return scene


def select(scene,group,source,allowed):
    label = named_group(scene,group)
    for obj in source.objects:
        if allowed(obj):
            label.objects.link(obj)
    return label


def environment(scene,studio,n):
    source = studio.garden
    base = stage_id(n)
    def include(*labels):
        for label in labels:
            scene.collection.children.link(source[label])
    include(f'{base} | The water itself')
    if n==63:
        City().finish(install(scene,'garden-houses'))
        return
    include(f'{base} · City · 04 · Architecture')
    if n in (36,38):
        include('36 | Small things caught between roots')
        if n==36:
            select(scene,'36 | The first five years',source['36 | The seventh year'],
                   lambda prop: prop['garden_model'] in {f'Year {i}' for i in range(1,6)})
        return
    include('44 & 66 | Beds','44 & 66 | Nothing was moved')
    if n>=63:
        include('66 | Cold lamps','66 | Portrait','66 | First ripple','66 | Field','66 | Beyond')
        return
    include('44 | Eleven years')
    if n==44:
        select(scene,'44 | Dishes and seven pearls',source['44 | Supper'],lambda prop:prop.type=='MESH')
        return
    include('44 | Seven years')
    select(scene,f'{n} | Unlit pearls',source['66 | Cold lamps'],lambda prop:prop.get('garden_model')=='Dark')
    if n==39:
        for part in studio.cathedral.values():
            scene.collection.children.link(part)


def perform(scene,studio,n,performance):
    action = performance.track
    optics = named_group(scene,f'{n} | Glass and light')
    if n<63:
        sun = 'Last dusk' if n==44 else 'Daylight'
        optics.objects.link(studio.lamps[sun])
    props = named_group(scene,f'{n} | Motion')
    cast = studio.garden['44 · City · 01 · Builders'].objects
    if n==44:
        field(props,studio.garden['44 | Seven years'],studio.parts,action['parts'])
        families(props,cast['People over the crescent'],action['parts'])
    for part in action['parts']:
        key,kind = part['key'],part['type']
        if kind=='actor':
            actor(props,cast[key],part,performance)
        elif kind=='plant':
            plant(props,studio.parts.get(key) or studio.objects[key],part)
        elif kind=='fish':
            fish(props,studio.objects[key.rsplit(' ',1)[0]],part)
        elif kind=='lamp':
            light(optics,studio.lamps[key],part)
    scene.render.fps = action['fps']
    scene.frame_start,scene.frame_end = action['start'],action['end']
    for frame,name in action['cues']:
        scene.timeline_markers.new(name,frame=frame)
    view = action['view']
    lens(scene,optics,view[0],view,f'{n} | Moving camera')
    scene.frame_set(action['preview'])


def shoot(studio,n):
    day = (.112,.36,.61)
    evening = (.012,.025,.123)
    night = (.00091,.00235,.0048)
    sky = day if n<44 else evening if n==44 else night
    scene = create_scene(f'{n} · {TITLES[n]}',sky)
    bpy.context.window.scene = scene
    scene.view_settings.exposure = .55 if n<44 else .83 if n==44 else .41
    scene.cycles.volume_bounces = 1
    scene.cycles.volume_step_rate = 1.65
    scene.cycles.preview_samples = 12
    environment(scene,studio,n)
    performance = Performance(SimpleNamespace(folder=CACHE/f'garden-{n}'))
    perform(scene,studio,n,performance)
    print(scene.name,len(scene.objects),'objects',len(performance.track['view']),'camera marks',flush=True)
    return scene


def build():
    blank = fresh()
    studio = workshop()
    ids = [int(i) for i in sys.argv[1:]]
    shots = {n:shoot(studio,n) for n in (ids or TITLES)}
    if not ids:
        shots[37] = cicadas()
    first = shots.get(44) or next(iter(shots.values()))
    bpy.context.window.scene = first
    bpy.data.scenes.remove(blank)
    frame_in_editor(first)
    if not ids:
        if len(bpy.data.scenes)!=len(shots) or any(not scene.camera or scene.library for scene in shots.values()):
            raise ValueError('Every garden shot needs a local scene and linked camera')
        save(STUDIO/'Orchard.blend')


if __name__=='__main__':
    build()

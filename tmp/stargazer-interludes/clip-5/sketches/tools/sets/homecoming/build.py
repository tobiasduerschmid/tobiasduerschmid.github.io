"""Two views of the ship with the film's timing, camera and practical lamps."""
import json
import sys
from types import SimpleNamespace
import bpy
from mathutils import Matrix
from workshop import CACHE, OUTPUT, SETS, colour, save, fresh
from assemble import group
from lighting import lamp, look
from coordinates import columns
sys.path.append(str(SETS/'window/story'))
from performance import lens


def purpose(scene,take):
    shelf=group(scene,'00 · Camera rail')
    lens(scene,shelf,take['lens'],take['alternate'],'B · Inspection')
    lens(scene,shelf,take['lens'],take['view'],'A · Film')
    scene.frame_start=take['start']
    scene.frame_end=take['end']
    scene.timeline_markers.new(take['title'],frame=take['start'])
    scene.timeline_markers.new('Out',frame=take['end'])
    scene.frame_set(take['preview'])


def fixtures(scene,take):
    shelf=group(scene,'90 · Fixtures')
    for entry in take['lamps']:
        at=Matrix.Translation(entry['at'])
        data=dict(entry,angle=entry.get('beam'),penumbra=entry.get('soft'))
        item=dict(type=entry['kind'],light=data,matrix=columns(at))
        ob=lamp(item,shelf,None)
        if ob.data.type=='SUN':
            ob.data.angle=.035
        elif ob.data.type=='SPOT':
            ob.data.shadow_soft_size=.307


def build(number):
    take=json.loads((CACHE/('lens-'+number+'.json')).read_text())
    dock=number=='69'
    if dock:
        from docks import build_docks
        scene=build_docks()
    else:
        from flight import build_hull
        scene=fresh()
        build_hull(scene,take)
    scene.name=number+' · '+take['title']
    purpose(scene,take)
    fixtures(scene,take)
    items=[dict(type='HemisphereLight',light=dict(color=colour(0xc6deff),power=.56))] if dock else []
    look(scene,SimpleNamespace(key=number,info=dict(back=colour(0x040812),items=items)))
    scene.cycles.texture_limit_render='2048'
    scene.world.name='Pressure bay' if dock else 'Homeward'
    if not dock:
        from flight import open_sky
        open_sky(scene)
    bpy.context.view_layer.update()
    save(OUTPUT/(number+' - '+take['title']+'.blend'))


if __name__=='__main__':
    build(sys.argv[1])

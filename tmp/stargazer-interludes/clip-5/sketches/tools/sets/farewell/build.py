"""Build local camera and shape actions over linked sets. Run from clip-5."""

from pathlib import Path
import sys

import bpy

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent),str(HERE.parent/'architect')]

from assemble import fresh
from choreography import move_camera
from coordinates import FILES
from dressing import fixtures, obtain, green_return
from linked import save_links
from measurements import MOVIES, STILLS, Run
from performers import rig, schools
from transmission import backlight


def cameras(scene,run):
    scene.render.fps=run.script['fps']
    scene.frame_start=run.start
    scene.frame_end=run.end
    scene['Clip 5 · first frame in seconds']=run.time(run.start)
    scene['Script']='film-2'
    scene['Origin of frame numbers']='First film frame of 19 is frame 1.'
    hero=scene.camera
    hero.name='Film · '+run.key
    hero.data.clip_start=.035
    hero.data.clip_end=240
    split={'19':20,'23':24}.get(run.key)
    rail=[(run.start,hero)]
    for mark in run.script['marks']:
        at=mark['frame']
        if not run.start<=at<=run.end:continue
        marker=scene.timeline_markers.new(str(mark['number'])+' · '+mark['title'],frame=at)
        if mark['number']==split:
            reverse=hero.copy()
            reverse.data=hero.data.copy()
            hero.users_collection[0].objects.link(reverse)
            reverse.name='Film · '+str(split)
            marker.camera=reverse
            rail.append((at,reverse))
        for tag,t in mark['cues'].items():
            f=run.frame(t)
            if run.start<=f<run.end:scene.timeline_markers.new(tag.capitalize(),frame=f)
    start=next((m for m in scene.timeline_markers if m.frame==run.start),None)
    if not start:start=scene.timeline_markers.new('First frame',frame=run.start)
    start.camera=hero
    for (begin,eye),(end,_) in zip(rail,rail[1:]+[(run.end+1,None)]):
        keys=[row for row in run.script['lenses'] if begin<=row[0]<end]
        move_camera(eye,{'lenses':keys})


def build(key,inspect=False):
    run=Run(key)
    scene=fresh()
    bpy.context.preferences.edit.keyframe_new_interpolation_type='LINEAR'
    cast,source=obtain(run,scene)
    scene.name=MOVIES[key]
    cameras(scene,run)
    fixtures(run,cast)
    schools(run,cast,source)
    rig(run,cast)
    if not inspect:
        from water import dress
        dress(run,cast)
    cast.animate([o for o in run.script['curves'] if 'brineTime' not in o])
    if key=='19':green_return(cast)
    backlight(run,cast)
    scene.frame_set(run.frame(STILLS[key]))
    missing=[path for path in run.curves if path not in cast.ids]
    print(scene.name,len(scene.objects),'objects · remaining paths',missing)
    if inspect:
        print('Sky collections',[(c.name,len(c.all_objects)) for c in source.collection.children])
        print('Shape keys',[(o.name,len(o.data.shape_keys.key_blocks))
            for o in scene.objects if o.type=='MESH' and o.data.shape_keys])
        return
    save_links(FILES/'farewell'/(scene.name+'.blend'))


if __name__=='__main__':
    which=[n for n in sys.argv[1:] if n in MOVIES]
    for key in which or MOVIES:build(key,'--inspect' in sys.argv)

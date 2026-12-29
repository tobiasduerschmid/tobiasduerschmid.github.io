"""Build the camera-ready native set after the three transfer.mjs exports."""
import sys
from pathlib import Path
import bpy

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE),str(HERE.parent)]
from additions import install
from assemble import save
from city import City
from stage import STUDIO
from water import frame_in_editor


def people(work):
    """Keep the actors, hands and clothing under one outliner entry."""
    cast = work.container('01 · Builders')
    people = next(obj for obj in work.objects.values() if obj.name=='People over the crescent')
    for obj in (people,*people.children_recursive):
        if cast not in list(obj.users_collection):
            cast.objects.link(obj)
        for group in list(obj.users_collection):
            if group!=cast:
                group.objects.unlink(obj)


def gather():
    bpy.ops.wm.open_mainfile(filepath=str(STUDIO / 'Garden.blend'),load_ui=False)
    city = City()
    for key in ('36','44','66'):
        scene = bpy.data.scenes[key]
        bpy.context.window.scene = scene
        work = install(scene,key)
        city.finish(work)
        if key=='44':
            people(work)
        print(key, len(scene.objects),'objects in set',flush=True)
    first = bpy.data.scenes['36']
    bpy.context.window.scene = first
    frame_in_editor(first)
    save(STUDIO / 'With-City.blend')


if __name__=='__main__':
    gather()

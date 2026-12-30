"""Edit the three actual cameras on a single film-time strip sequence."""
from pathlib import Path
import sys
import bpy
from stagecraft import capture, fresh, scene_for, frame_scene, linked, HOME, FILE, SCRATCH


def flight_marks(motion):
    from seamotion import tide_time
    frames=motion['sea']['view']
    def crossing(event):
        return min(frames,key=lambda row:abs(tide_time(row)-event[2]))['f']
    crest=max(frames,key=lambda row:row['swimmers'][0]['m'][13])['f']
    takeoff,landing=map(crossing,motion['contacts'])
    return [(takeoff,'First splash'),(crest,'Flight'),(landing,'Return')]


def sunset_marks(motion):
    # Key editorial marks to the limb, not a frame number. Clock changes
    # in the player therefore carry over to the Blender timeline.
    frames=motion['sea']['view']
    def contact(side):
        def distance(row):
            return abs(row['sun'][1]+row.get('dip',.00049)+side*row.get('limb',(.0134,.0134))[1])
        return min(frames,key=distance)['f']
    return [(contact(-1),'First contact'),(contact(1),'Last light')]


def crossed(master,scenes,marks):
    strips=master.sequence_editor_create().strips
    shots=[]
    for number,scene in enumerate(scenes,1):
        strip=strips.new_scene(scene.name,scene,number,scene.frame_start)
        strip.scene_input='CAMERA'
        strip.scene_camera=scene.camera
        strip.blend_type='REPLACE'
        if strip.right_handle!=scene.frame_end+1:
            raise ValueError((scene.name,strip.right_handle,scene.frame_end))
        shots.append(strip)
    for i,label in enumerate(['Into the cloud','Through the meniscus']):
        a,b=shots[i:i+2]
        first,last=b.left_handle,a.right_handle
        effect=strips.new_effect(label,'WIPE' if i else 'CROSS',4,first,length=last-first,input1=a,input2=b)
        if i:
            # Rise through the meniscus. The sky appears over the reef first.
            effect.direction='OUT'
            effect.angle=.027
            effect.blur_width=.068
        effect.use_default_fade=True
    master.render.use_sequencer=True
    master.render.use_compositing=False
    master.view_settings.view_transform='AgX'
    master.view_settings.look='AgX - Medium High Contrast'
    master.view_settings.exposure=0.
    for f,mark in [(4128,'Three worlds'),(4278,'Dive'),(4356,'Gliders'),(4391,'Out of the water'),
                   *marks]:
        master.timeline_markers.new(mark,frame=f)
    # The linked reef makes the 3D viewport useful even before the editor
    # switches from the combined timeline into any one of the three shots.
    master.camera=scenes[1].camera
    for collection in scenes[1].collection.children:
        master.collection.children.link(collection)
    master.frame_set(4356)


def build(part=None):
    motion=capture()
    if part:
        master=None
        scene=fresh()
        scene.name='Studio'
    else:
        master=frame_scene(fresh(),'17 · Into Paradise',motion['start'],motion['end'])
    selected=[part] if part else ['orbit','reef','sea']
    scenes={name:scene_for(motion[name]) for name in selected}
    if 'orbit' in scenes or 'sea' in scenes:
        reservoir=linked('starwater/17-night.blend',lambda label:label[:2]!='00')
    if 'reef' in scenes or 'sea' in scenes:
        creature=linked('lagoon/Glider.blend',lambda label:label.startswith(('01 • Glider','02 • Flight')))
    if 'orbit' in scenes:
        from planets import orbit
        orbit(scenes['orbit'],motion['orbit'],reservoir['02 · The sky'])
    if 'reef' in scenes:
        from shallows import reef
        reef(scenes['reef'],motion['reef'],creature)
    if 'sea' in scenes:
        from shoreline import surface
        surface(scenes['sea'],motion,creature,reservoir)
    marks=flight_marks(motion)
    for key,scene in scenes.items():
        scene.frame_set({'orbit':4128,'reef':4356,'sea':marks[1][0]}[key])
        print(scene.name,len(scene.objects),'objects, frames',scene.frame_start,scene.frame_end,flush=True)
    if master: crossed(master,list(scenes.values()),sunset_marks(motion)+marks)
    else:
        scene=scenes[part]
        scene.use_fake_user=True
    destination=SCRATCH/(part+'.blend') if part else FILE
    destination.parent.mkdir(parents=True,exist_ok=True)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(destination),compress=True,relative_remap=True)
    if not part and any(item.filepath and not item.filepath.startswith('//')
                        for item in [*bpy.data.libraries,*bpy.data.volumes]):
        bpy.ops.file.make_paths_relative()
        bpy.ops.wm.save_as_mainfile(filepath=str(destination),compress=True,relative_remap=True)
    print(destination,destination.stat().st_size//1024,'KiB')


if __name__=='__main__':
    build(sys.argv[1] if len(sys.argv)>1 else None)

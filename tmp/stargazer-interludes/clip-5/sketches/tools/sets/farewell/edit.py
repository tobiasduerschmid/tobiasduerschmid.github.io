"""Assemble a native 24 fps cut from the four linked 3D stages."""

from pathlib import Path
import sys
import bpy

from measurements import EDIT, MOVIES, Run

HERE=Path(__file__).resolve().parent
FOLDER=HERE.parents[3]/'film/blender/farewell'


def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene.name=EDIT
    scene.render.fps=24
    scene.render.engine='CYCLES'
    scene.render.resolution_x=3840
    scene.render.resolution_y=2160
    scene.render.resolution_percentage=100
    scene.render.use_sequencer=True
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.view_settings.exposure=.28
    scene.render.image_settings.file_format='PNG'
    scene.render.image_settings.color_mode='RGB'
    scene.render.image_settings.color_depth='16'
    scene.frame_start=Run('19').start
    scene.frame_end=Run('25').end
    for row in Run('19').script['marks']:
        scene.timeline_markers.new(str(row['number'])+' · '+row['title'],frame=row['frame'])
    scene.timeline_markers.new('Through the brine',frame=Run('23').start)
    scene['Timing']='First film frame of 19 is frame 1. All camera marks in the source shots use this same clock.'
    scene['Editing']='Each scene strip links to its own editable stage next to this file.'
    return scene


def movie(scene):
    sequence=scene.sequence_editor_create()
    strips=sequence.strips
    reels={}
    for index,(key,title) in enumerate(MOVIES.items()):
        path=FOLDER/(title+'.blend')
        with bpy.data.libraries.load(str(path),link=True) as (sources,linked):
            linked.scenes=[title]
        stage=linked.scenes[0]
        if not stage:raise ValueError(title)
        strip=strips.new_scene(title,stage,1+index%2,stage.frame_start)
        strip.scene_input='CAMERA'
        strip.scene_camera=None
        strip.use_float=True
        reels[key]=strip
    # The two live lenses coexist for 25 frames as the viewer crosses the
    # dense layer. Cycles uses an optical mix across that same interval.
    start=reels['23'].left_handle
    end=reels['22'].right_handle
    strips.new_effect(name='Between the two seas',type='CROSS',channel=3,
                      frame_start=int(start),length=int(end-start),input1=reels['22'],input2=reels['23'])
    for key,strip in reels.items():
        run=Run(key)
        if (strip.left_handle,strip.right_handle)!=(run.start,run.end+1):
            raise ValueError('Source duration changed '+key)
    return reels


def check(scene):
    strips=list(scene.sequence_editor.strips)
    occupied=[0]*scene.frame_end
    for strip in strips:
        if strip.type!='SCENE':continue
        if not strip.scene or strip.scene.library.is_missing:raise ValueError('Missing 3D stage')
        if not strip.scene.library.filepath.startswith('//'):raise ValueError('Non-portable source')
        for frame in range(int(strip.left_handle),int(strip.right_handle)):
            occupied[frame-1]+=1
    if min(occupied)!=1 or max(occupied)!=2:raise ValueError('Gap or unintended overlap')
    if occupied.count(2)!=25:raise ValueError('Water crossing length')
    if len([s for s in strips if s.type=='CROSS'])!=1:raise ValueError('Missing crossing')
    broken=[b.filepath for b in bpy.data.libraries if b.is_missing or not b.filepath.startswith('//')]
    if broken:raise ValueError('Unresolved or absolute links '+str(broken))
    print('Verified',len(occupied),'frames,',occupied.count(2),'overlap frames,',
          len(scene.timeline_markers),'cut and cue markers')
    for strip in strips:print(strip.name,strip.left_handle,strip.right_handle)


def save():
    scene=setup()
    reels=movie(scene)
    stages={Path(strip.scene.library.filepath).name for strip in reels.values()}
    for source in bpy.data.libraries:
        name=Path(source.filepath).name
        # The starwater collection is shared by several linked shots. Blender
        # can promote it to a direct link when assembling the sequence.
        source.filepath=('//' if name in stages else '//../')+name
    for area in bpy.context.screen.areas:
        if area.type!='VIEW_3D':continue
        area.type='SEQUENCE_EDITOR'
        area.spaces.active.view_type='SEQUENCER'
    scene.frame_set(1)
    check(scene)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(FOLDER/(EDIT+'.blend')),compress=True,relative_remap=False)


if __name__=='__main__':
    if '--check' in sys.argv:
        bpy.ops.wm.open_mainfile(filepath=str(FOLDER/(EDIT+'.blend')),load_ui=False)
        check(bpy.context.scene)
    else:save()

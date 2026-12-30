"""Assemble an editable performance with all four actors on the film's 24 Hz clock.

Run record.mjs first. The staging directory is an argument, so intermediate
tracks need not be kept with a packed production scene.
"""
import argparse
from pathlib import Path
import sys

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
for folder in (HERE.parent, HERE.parent/'cast', HERE.parent/'faces', HERE.parent/'complexion', HERE):
    sys.path.insert(0, str(folder))

import crew
import groom
import cast_seated
import carry_action
import cast_mug
import hand_action
import native_action
import native_skin
from assemble import save
from coordinates import FILES, ASSETS
from packet import study
from portrait_uv import DATA
from curves import trace
from rehearse import room
from furnishings import chair, furnishing, glass, light
from lenses import cameras
from tracks import Movement


def seat(scene, furniture, moves, key):
    print('Fitting', key, flush=True)
    member = crew.load(scene, key)
    marks = cast_seated.seated(member)
    station = chair(furniture, key, marks['seat'][1], moves)
    if key == 'mara':
        cup = cast_mug.mug(scene, marks)
        cup.parent = station
        later = np.array([s['later'] for s in moves.shots], dtype=float)
        for part in cup.children:
            if part.get('drink'):
                for path in ('hide_render', 'hide_viewport'):
                    trace(part, path, moves.cuts, later, hold=True)
    eyes = native_skin.install(member, study(key, DATA))
    groom.attach(member)
    rig = member.rig
    rig.rotation_mode = 'XYZ'
    location, angles = moves.root(key)
    seated = moves.handoff if key == 'sophia' else slice(None)
    trace(rig, 'location', moves.frames[seated], location[seated])
    trace(rig, 'rotation_euler', moves.frames[seated], angles[seated])
    hand_action.apply_hands(member)
    native_action.act(member, eyes, moves.frames, moves.actor(key))
    rig.show_in_front = False
    rig['Actor'] = key
    print('Ready', member.group.name, len(member.head.data.shape_keys.key_blocks), 'shapes', flush=True)
    return member


def timeline(scene, moves):
    scene.name = 'Stargazer · Reading room'
    scene.render.fps = moves.rate
    scene.render.fps_base = 1.
    scene.frame_start = int(moves.frames[0])
    scene.frame_end = int(moves.frames[-1])
    scene.timeline_markers.clear()
    # Use the exact mixed stereo at frame zero. Keep picture rendering in
    # the active 3D camera when a soundtrack is attached in the sequencer.
    track = (ASSETS/moves.sound.removeprefix('/assets/')).resolve()
    if track.parent != (ASSETS/'clip5').resolve() or not track.is_file():
        raise ValueError('Missing mix for '+moves.script)
    scene['Cut'] = moves.script
    sequencer = scene.sequence_editor_create()
    music = sequencer.strips.new_sound('Film mix', str(track), 1, 0)
    if music.frame_duration < scene.frame_end:
        raise ValueError('Audio ends before the final movement')
    music.sound.use_memory_cache = False
    scene.sync_mode = 'AUDIO_SYNC'
    scene.render.use_sequencer = False
    scene['Film rate'] = moves.rate
    scene['Edit'] = 'Real film frames. The gaps between the cabin scenes belong to other sets.'
    scene['Projection'] = 'Use the film renderer for the moving page, light signs, star and optical effects.'
    scene['Dialogue'] = 'Each actor has a rig action, a face shape action and eight crease channels.'


def assemble(moves, output, cast=None):
    scene = room(bench=False)
    furniture = furnishing(scene)
    timeline(scene, moves)
    light(scene, moves)
    glass(scene, moves)
    chair(furniture, 'guest', .623, moves)
    roles = moves.roles if cast is None else cast
    actors = {key:seat(scene, furniture, moves, key) for key in roles}
    if 'sophia' in roles:
        prop = scene.objects['Portable lamp']
        traveller = carry_action.attach(scene, actors['sophia'], prop)
    else:
        traveller = carry_action.camera(scene)
    cameras(scene, moves, traveller)
    scene.frame_set(13950)
    bpy.context.view_layer.update()
    print('Scene', len(scene.objects), 'objects in', len(actors), 'performances', flush=True)
    for key, actor in actors.items():
        if not actor.rig.animation_data or not actor.head.data.shape_keys.animation_data:
            raise ValueError('Missing performance for '+key)
    if output:
        save(output)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('tracks', type=Path)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--cast', nargs='+', help='Test build of selected roles only')
    parser.add_argument('--check', action='store_true', help='Run in memory without writing a Blender file')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else None)
    if args.cast and not (args.output or args.check):
        parser.error('Choose a study output for a partial cast')
    dest = args.output or FILES/'lounge/Reading room.blend'
    assemble(Movement(args.tracks), None if args.check else dest, args.cast)

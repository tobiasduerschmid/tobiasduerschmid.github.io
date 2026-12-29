"""Run with sketches/tools/models/blend.sh light sketches/tools/sets/garden/build.py."""
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
from garden import prepare
from export import publish
from stage import STUDIO

if __name__ == '__main__':
    partial = '--calendar' in sys.argv
    path = STUDIO / ('Calendar.blend' if partial else 'Garden.blend')
    if '--export' in sys.argv:
        bpy.ops.wm.open_mainfile(filepath=str(path))
    else:
        prepare(only_calendar=partial)
    publish()
    if '--export' not in sys.argv:
        STUDIO.mkdir(parents=True, exist_ok=True)
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)

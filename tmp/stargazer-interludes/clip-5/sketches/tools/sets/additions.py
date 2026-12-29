"""Import the latest city and crowd in the Blender set of a different workshop.

Example usage from the Clip 5 root:
  sketches/tools/models/blend.sh light sketches/tools/sets/additions.py \
    film/blender/garden/Calendar.blend study/keylight/room.blend 36
"""
from pathlib import Path
import sys
import bpy

sys.path.insert(0,str(Path(__file__).resolve().parent))
from assemble import Workshop, save
from coordinates import ROOT, Stage

def install(scene, key):
    stage=Stage(key)
    work=Workshop(stage,scene)
    parts=work.add_set(label=key+' · City')
    print(scene.name,'Received',len(parts),'objects and batches')
    return work

if __name__=='__main__':
    source,target,*keys=sys.argv[1:]
    if (ROOT/source).resolve()==(ROOT/target).resolve():
        raise ValueError('Save a separate assembly so the native master can be updated')
    bpy.ops.wm.open_mainfile(filepath=str((ROOT/source).resolve()),load_ui=False)
    for key in keys:
        scene=next(s for s in bpy.data.scenes if s.name.startswith(key))
        install(scene,key)
    save(ROOT/target)

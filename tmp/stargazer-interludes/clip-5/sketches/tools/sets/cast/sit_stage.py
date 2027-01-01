"""Stage the table takes where the player can show them before they are installed.

  blend.sh light sit_stage.py <key> …          builds into sketches/assets/clip5/costumes/trial/seated
  python3 sit_stage.py --activate <key> …      keeps the installed files under a dated name, then installs

Look at a staged take with &takes=/assets/clip5/costumes/trial/seated/ on the film page,
or with sit_study.py and the folder film/blender/cast/seated/trial.
"""
from pathlib import Path
import shutil
import sys
import time
sys.path.insert(0,str(Path(__file__).resolve().parent))
from cast_source import ARCHIVE,IDENTITIES,ROOT

PLAYER = ROOT/'sketches/assets/clip5/costumes'
TRIAL = PLAYER/'trial'
NATIVE = ARCHIVE/'seated/trial'


def activate(keys):
    stamp = time.strftime('%Y-%m-%d-%H%M')
    jobs = []
    for key in keys:
        for name,home in [(key+'-hands.bin',PLAYER/'seated'),(key+'-hands.json',PLAYER/'seated'),
                          (key+'-hands.npz',ARCHIVE/'seated')]:
            source = (NATIVE if name.endswith('.npz') else TRIAL/'seated')/name
            if not source.is_file() or source.stat().st_size==0:
                raise ValueError('Missing staged file '+str(source))
            jobs.append((source,home/name))
    for source,destination in jobs:
        keep = destination.parent/'before'/(destination.stem+'.'+stamp+destination.suffix)
        keep.parent.mkdir(exist_ok=True)
        shutil.copy2(destination,keep)
        shutil.copy2(source,destination)
    print('Installed',*keys,'· previous files under before/ with',stamp)


if __name__=='__main__':
    args = sys.argv[1:]
    keys = [key for key in args if key in IDENTITIES] or list(IDENTITIES)
    if '--activate' in args:
        activate(keys)
    else:
        from hand_take import build
        from lounge_direction import lounge
        for key in keys:
            build(key,output=TRIAL,direction=lounge(key),native=NATIVE)

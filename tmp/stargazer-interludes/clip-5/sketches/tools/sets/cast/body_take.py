"""Stage a full torso and hand take against the installed wardrobe, then activate it."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))

from cast_source import ARCHIVE,IDENTITIES,ROOT
from hand_sample import DIRECTORY as PLAYER

STUDIO = ROOT/'study/keylight/suits-acting'


def files(key):
    base = key+'-hands'
    for extension in ('.bin','.json','.npz'):
        name = base+extension
        source = STUDIO/'seated'/name
        destination = (ARCHIVE/'seated' if extension=='.npz' else PLAYER)/name
        yield source,destination


def activate(keys):
    jobs = [pair for key in keys for pair in files(key)]
    for source,destination in jobs:
        if not source.is_file() or source.stat().st_size==0:
            raise ValueError('Missing performance packet '+str(source))
    for source,destination in jobs:
        source.replace(destination)
    print('Activated performance for',*keys)


if __name__=='__main__':
    args = sys.argv[1:]
    keys = [key for key in args if key in IDENTITIES]
    if not keys:
        raise SystemExit('Supply the cast member keys to stage or activate')
    if '--activate' in args:
        activate(keys)
    else:
        from hand_take import build
        from lounge_direction import lounge
        for key in keys:
            build(key,output=STUDIO,direction=lounge(key),native=STUDIO/'seated')

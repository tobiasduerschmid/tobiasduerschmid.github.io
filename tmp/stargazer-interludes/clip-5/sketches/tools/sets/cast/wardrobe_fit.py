"""Fit an editable neutral uniform without disturbing an active lounge take.

The standing reference cameras and the live scene use matching staged assets.
Check both privately before moving the whole set to the production paths.
"""
import json
from pathlib import Path
import numpy as np
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from assemble_cast import assemble
from cast_source import ROOT,ARCHIVE,IDENTITIES
from costumes import OUTPUT,export

STUDIO = ROOT/'study/keylight/suits-preview'


def fit(key):
    STUDIO.mkdir(parents=True,exist_ok=True)
    assemble(key,directory=STUDIO)
    export(key,directory=STUDIO,output=STUDIO/'player')


def seat(key):
    """Recalculate the support corrections and all sleeve weights before swapping a cut."""
    from assemble_seated import assemble as seated
    from hand_take import build as hands
    from lounge_direction import lounge
    from carry_take import build as carry
    seated(key,directory=STUDIO)
    export(key,True,directory=STUDIO,output=STUDIO/'player')
    hands(key,directory=STUDIO,output=STUDIO/'player',direction=lounge(key))
    if key=='sophia':
        carry(directory=STUDIO,output=STUDIO/'player')
    validate(key)


def validate(key):
    """The garment vertices may change. The underlying performance must stay fixed."""
    name = IDENTITIES[key]
    with np.load(ARCHIVE/'seated'/(name+'.npz')) as old, np.load(STUDIO/'seated'/(name+'.npz')) as new:
        a,b = (json.loads(str(src['meta'])) for src in (old,new))
        for joint,value in a['bones'].items():
            if not np.allclose(value,b['bones'][joint],atol=1.e-6):
                raise ValueError('Changed seated joint '+joint)
        if not np.allclose(a['marks']['origin'],b['marks']['origin'],atol=1.e-7):
            raise ValueError('Changed seating origin for '+key)
    names = [key+'-hands']+(['Carry'] if key=='sophia' else [])
    for title in names:
        path = Path('seated')/(title+'.npz')
        with np.load(ARCHIVE/path) as old, np.load(STUDIO/path) as new:
            for block in old.files:
                a,b = old[block],new[block]
                same = np.allclose(a,b,atol=1.e-6) if a.dtype.kind=='f' else np.array_equal(a,b)
                if not same:
                    raise ValueError(f'Changed {title} performance in {block}')
    print('Verified seated and hand controls for',key,flush=True)


def pairs(key):
    name = IDENTITIES[key]
    yield STUDIO/(name+'.blend'),ARCHIVE/(name+'.blend')
    for suffix in ('.bin','.json'):
        yield STUDIO/'player'/(key+suffix),OUTPUT/(key+suffix)
    for title in [name,key+'-hands']+(['Carry'] if key=='sophia' else []):
        path = Path('seated')/(title+'.npz')
        yield STUDIO/path,ARCHIVE/path
    for base in [key,key+'-hands']+(['carry'] if key=='sophia' else []):
        for ext in ('.bin','.json'):
            path = Path('seated')/(base+ext)
            yield STUDIO/'player'/path,OUTPUT/path


def activate(keys):
    """Move only matching, checked stages into the native and player collections."""
    for key in keys:
        validate(key)
    files = [pair for key in keys for pair in pairs(key)]
    for src,dst in files:
        if not src.is_file() or src.stat().st_size==0:
            raise ValueError('Incomplete fitting '+str(src))
    for src,dst in files:
        src.replace(dst)
    print('Activated',len(files),'native and player files for',*keys)


if __name__=='__main__':
    args = sys.argv[1:]
    if '--activate' in args:
        activate([key for key in args if key in IDENTITIES])
    else:
        action = seat if '--seat' in args else fit
        for key in args:
            if key!='--seat':
                action(key)

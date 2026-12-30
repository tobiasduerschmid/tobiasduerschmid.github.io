"""Build an actor's expressive speech bank from original performance curves.

A shot file may supply its own manifest. Paths to the solved takes are
relative to that file. Without a manifest use Clip 5's approved audio board.
"""
import argparse
import json
from pathlib import Path
import sys
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE),str(HERE.parent/'cast')]

from performance_bank import Recording,compile_bank
from portrait_uv import DATA,OUTPUT
from rig_driver import FaceRig
import sculpt


def load(path):
    return json.loads(path.read_text())


def write(path,data):
    temporary = path.with_suffix('.part')
    temporary.write_text(json.dumps(data,allow_nan=False,separators=(',',':')))
    temporary.replace(path)


def film():
    from direction import BOARD,PHONES
    for n,line in enumerate(BOARD,1):
        if str(n) in PHONES:
            yield line['speaker'].lower(),Recording(
                n,line['start'],line['length'],PHONES[str(n)][2],
                load(DATA/'expressions'/f'{n:02}.json'))


def finite(value):
    return type(value) in (int,float) and np.isfinite(value)


def recording(number,start,take,phones):
    """Catch mismatched clocks and scalar channels before evaluating the rig."""
    if not isinstance(take,dict):
        raise ValueError(f'Invalid take for line {number}')
    count = take.get('count')
    duration,fps = take.get('duration'),take.get('fps')
    timing = finite(start) and finite(duration) and duration>0 and finite(fps) and fps>0
    if not timing or type(count) is not int or count<1 or abs(duration-count/fps)>.10:
        raise ValueError(f'Invalid time base for line {number}')
    curves = take.get('channels')
    if not isinstance(curves,dict) or not curves:
        raise ValueError(f'Empty performance for line {number}')
    for name,channel in curves.items():
        v = np.asarray(channel)
        if v.shape!=(count,) or v.dtype.kind not in 'fiu' or not np.isfinite(v).all():
            raise ValueError(f'Invalid {name} in line {number}')
    if not isinstance(phones,str):
        raise ValueError(f'Invalid phonetic timing for line {number}')
    from articulation import sounds
    for phone in sounds(phones,duration):
        if phone.at>phone.end+.0005 or phone.at>duration+.0005:
            raise ValueError(f'Out of order or late {phone.name} in line {number}')
    return Recording(number,start,duration,phones,take)


def custom(path):
    entries = load(path)
    if not isinstance(entries,list) or not entries:
        raise ValueError('Supply at least one line in the dialogue manifest')
    numbers = set()
    for entry in entries:
        if not isinstance(entry,dict) or not {'actor','n','start','take'}<=entry.keys():
            raise ValueError('Each line needs actor, n, start and take')
        key = str(entry['actor']).lower()
        number = entry['n']
        if key not in sculpt.NAMES or type(number) is not int or number in numbers:
            raise ValueError(f'Unknown actor, invalid or repeated line {number} ({key})')
        numbers.add(number)
        take = load(path.parent/entry['take'])
        yield key, recording(number,entry['start'],take,entry.get('phones',''))


def solve(key,records,rig,folder,rank,gain):
    with np.load(sculpt.CAST/(sculpt.NAMES[key]+'.npz')) as source:
        archive = dict(source)
    print(key,len(records),'lines',flush=True)
    tracks,names,shapes,error = compile_bank(rig,archive,sculpt.fit(key)[1],records,gain,rank)
    if np.any(np.array(error)>[.03,.8,.32,.23]):
        raise ValueError('Increase rank or check recording. Excess error in mm: '+str(error))
    file = folder/(key+'-acting')
    temp = file.with_suffix('.part.npz')
    np.savez_compressed(temp,names=names,shapes=shapes)
    temp.replace(file.with_suffix('.npz'))
    write(file.with_suffix('.json'),tracks)
    write(folder/(key+'-fidelity.json'),dict(
        rank=sum(name.startswith('voice') for name in names),gain=gain,
        sourceCount=sum(r.take['count'] for r in records),
        rmsMM=error[0],worstMM=error[1],gapErrorMM=error[2],openSealMM=error[3],
        recordingHashes=[r.take.get('sourceSha256') for r in records]))


def assemble(keys,folder=DATA,dest=OUTPUT):
    dest.mkdir(exist_ok=True,parents=True)
    takes = []
    for key in keys:
        for line in load(folder/(key+'-acting.json')):
            takes.append(dict(speaker=key.capitalize(),**line))
    takes.sort(key=lambda line:line['onset'])
    write(dest/'dialogue.json',takes)
    print(len(takes),'lines',sum(len(l['channels']['voice00']) for l in takes),'padded frames')


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--manifest',type=Path)
    p.add_argument('--banks',type=Path,default=DATA)
    p.add_argument('--dest',type=Path,default=OUTPUT)
    p.add_argument('--rank',type=int,default=80)
    p.add_argument('--gain',type=float,default=.503)
    p.add_argument('--assemble-only',action='store_true')
    p.add_argument('--package',action='store_true',
                   help='Include matched head geometry, shapes and both source textures')
    p.add_argument('--actor',choices=sculpt.NAMES)
    a=p.parse_args()
    if a.package and a.actor:
        p.error('Package all actors together after the individual solves.')
    if a.rank<1 or not 0.<a.gain<=1.:
        p.error('Use a positive rank and a gain above 0 up to 1.')
    if a.manifest and (a.banks.resolve()==DATA.resolve() or a.dest.resolve()==OUTPUT.resolve()):
        p.error('Select output folders for the new clip with --banks and --dest.')
    a.banks.mkdir(exist_ok=True,parents=True)
    group={}
    for key,take in (custom(a.manifest) if a.manifest else film()):
        group.setdefault(key,[]).append(take)
    if a.actor and a.actor not in group:
        p.error('No recordings for '+a.actor+' in the selected manifest.')
    if not a.assemble_only:
        rig=FaceRig()
        for key,records in group.items():
            if a.actor is None or a.actor==key:
                solve(key,records,rig,a.banks,a.rank,a.gain)
    if a.actor is None:
        if a.package:
            from packet import export
            for key in group:
                export(key,bank=a.banks,output=a.dest)
        assemble(group,a.banks,a.dest)


if __name__=='__main__':
    main()

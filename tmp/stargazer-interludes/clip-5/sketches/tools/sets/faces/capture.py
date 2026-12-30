"""Validate new crew WAVs, then solve the batch in one disposable Unreal project."""
import argparse
from hashlib import sha256
from io import BytesIO
import json
from math import isfinite
import os
from pathlib import Path
import re
import shutil
import subprocess
from tempfile import TemporaryDirectory
import wave

from performance import ROOT, solve

HERE = Path(__file__).resolve().parent
ACTORS = ('sophia','mara','malik','captain')
MOODS = sorted({name for name,_ in solve.DIRECTION.values()})
ENGINE = Path(os.environ.get('UE_ENGINE','/Users/Shared/Epic Games/UE_5.9/Engine'))


def inspect_wav(path):
    if not path.is_file():
        raise FileNotFoundError(f'Expected a local WAV file at {path}')
    data = path.read_bytes()
    try:
        with wave.open(BytesIO(data),'rb') as audio:
            valid = (audio.getnchannels(),audio.getsampwidth(),audio.getframerate())==(1,2,48000)
            count = audio.getnframes()
            pcm = audio.readframes(count)
    except (EOFError,wave.Error) as exc:
        raise ValueError(f'Cannot read {path} as a PCM WAV') from exc
    if not valid:
        raise ValueError(f'{path} must be a mono 48 kHz PCM16 WAV')
    if len(pcm)!=2*count or not any(pcm):
        raise ValueError(f'Truncated, empty or silent WAV: {path}')
    return data,count/48000


def finite(value):
    return type(value) in (int,float) and isfinite(value)


def prepare(path,work=None):
    """Freeze the exact bytes to import. Never infer a take from its basename."""
    entries = json.loads(path.read_text())
    if not isinstance(entries,list) or not entries:
        raise ValueError('Supply a nonempty JSON list of recordings')
    batch = []
    used = set()
    for index,row in enumerate(entries,1):
        if not isinstance(row,dict) or not {'actor','wav','start'}<=row.keys():
            raise ValueError(f'Entry {index} needs actor, wav and start')
        n = row.get('n',index)
        if type(n) is not int or n<0 or n in used:
            raise ValueError(f'Entry {index} needs a unique nonnegative integer n')
        used.add(n)
        actor = str(row['actor']).lower()
        if actor not in ACTORS:
            raise ValueError(f'Line {n} needs one of {", ".join(ACTORS)}')
        if not finite(row['start']):
            raise ValueError(f'Line {n} needs a finite start time in seconds')
        mood = row.get('mood',['NEUTRAL',0.])
        if (not isinstance(mood,list) or len(mood)!=2 or str(mood[0]).upper() not in MOODS
                or not finite(mood[1]) or not 0<=mood[1]<=1):
            raise ValueError(f'Line {n} needs mood [name, intensity 0 to 1] with one of {", ".join(MOODS)}')
        if not isinstance(row['wav'],str) or not row['wav']:
            raise ValueError(f'Line {n} needs a local WAV path')
        data,duration = inspect_wav(path.parent/row['wav'])
        phones = row.get('phones','')
        if not isinstance(phones,str):
            raise ValueError(f'Line {n} needs a phonetic timing string')
        previous = 0
        for token in phones.split():
            match = re.fullmatch(r'(\d+)[A-Z]+\.?(?:\*[.\d]+)?',token)
            if not match or not previous<=int(match[1])<=duration*1000+.5:
                raise ValueError(f'Invalid, unordered or late phone {token} on line {n}')
            previous = int(match[1])
        clip = f'{n:02}'
        if work is not None:
            (work/(clip+'.wav')).write_bytes(data)
        batch.append(dict(n=n,actor=actor,clip=clip,duration=duration,start=row['start'],
                          mood=[mood[0].upper(),mood[1]],phones=phones,
                          sourceSha256=sha256(data).hexdigest()))
    return batch


def launch(work):
    editor = ENGINE/'Binaries/Mac/UnrealEditor-Cmd'
    if not editor.is_file():
        raise FileNotFoundError(f'Set UE_ENGINE to an Unreal Engine directory. Missing {editor}')
    processes = subprocess.check_output(['ps','-Aww','-o','comm='],text=True)
    editors = r'^(UnrealEditor|UE4Editor)(-|$)'
    if any(re.match(editors,Path(line.strip()).name) for line in processes.splitlines()):
        raise RuntimeError('An Unreal Editor is already running. No capture started.')
    (work/'Content').mkdir(parents=True,exist_ok=True)
    project = work/'StargazerCrew.uproject'
    plugins = ['PythonScriptPlugin','EditorScriptingUtilities','MetaHuman']
    project.write_text(json.dumps(dict(FileVersion=3,EngineAssociation='5.9',Category='Animation',
                                      Plugins=[dict(Name=name,Enabled=True) for name in plugins])))
    log = work/'performance.log'
    console = work/'console.log'
    with console.open('w') as out:
        result = subprocess.run([str(editor),str(project),'-run=pythonscript',
                                 '-script='+str(HERE/'performance.py'),'-unattended','-nullrhi',
                                 '-NoSound','-nosplash','-nop4','-RenderOffscreen','-NoAnalytics',
                                 '-NoLiveCoding','-NoShaderCompile','-corelimit=2',
                                 '-foregroundworkers=1','-oversubscriptionratio=1',
                                 '-abslog='+str(log)],
                                stdout=out,stderr=subprocess.STDOUT,
                                env={**os.environ,'STARGAZER_CREW_PROJECT':str(work),
                                     'OMP_NUM_THREADS':'1','VECLIB_MAXIMUM_THREADS':'1',
                                     'OPENBLAS_NUM_THREADS':'1'})
    if result.returncode:
        lines = (log if log.is_file() else console).read_text(errors='replace').splitlines()
        errors = [s for s in lines if 'Error:' in s or 'LogPython:' in s]
        raise RuntimeError(f'Unreal capture exited {result.returncode}\n'+'\n'.join((errors or lines)[-12:]))


def verify(result,line):
    clip = line['clip']
    identity = ('clip','duration','sourceSha256','mood')
    if not isinstance(result,dict) or any(result.get(k)!=line[k] for k in identity):
        raise ValueError(f'Wrong expression take for line {clip}')
    count = result.get('count')
    fps = result.get('fps')
    if type(count) is not int or count<1 or fps!=solve.curves.FPS or abs(count-fps*line['duration'])>2:
        raise ValueError(f'Wrong frame count or rate on line {clip}')
    curves = result.get('channels')
    if not isinstance(curves,dict) or 'jawOpen' not in curves:
        raise ValueError(f'Missing jawOpen control on line {clip}')
    for name,values in curves.items():
        if not isinstance(values,list) or len(values)!=count or not all(map(finite,values)):
            raise ValueError(f'Incomplete {name} on line {clip}')


def publish(batch,work,dest):
    """Expose a manifest only when every take matches its intended recording."""
    dest.parent.mkdir(parents=True,exist_ok=True)
    with TemporaryDirectory(dir=dest.parent) as pending:
        output = Path(pending)/'capture'
        (output/'expressions').mkdir(parents=True)
        manifest = []
        for line in batch:
            take = 'expressions/'+line['clip']+'.json'
            source = work/take
            if not source.is_file():
                raise RuntimeError(f"Missing expression take for line {line['n']}")
            verify(json.loads(source.read_text()),line)
            shutil.copyfile(source,output/take)
            manifest.append(dict(n=line['n'],actor=line['actor'],start=line['start'],
                                 take=take,phones=line['phones']))
        (output/'manifest.json').write_text(json.dumps(manifest,indent=2,allow_nan=False))
        if dest.exists():
            raise FileExistsError(f'Choose a fresh output directory. {dest} already exists.')
        output.rename(dest)


def main():
    p = argparse.ArgumentParser(prog='solve.sh',description=__doc__,
        epilog='WAVs are 48 kHz mono PCM16. Set mood to [name, intensity] or omit for neutral. '
               'Without arguments the existing Clip 5 project is used.')
    p.add_argument('--manifest',type=Path,help='JSON list with actor, start and wav plus optional n, mood and phones')
    p.add_argument('--dest',type=Path,help='Fresh directory for manifest.json and expressions/')
    p.add_argument('--check-input',action='store_true',help='Validate input without starting Unreal')
    args = p.parse_args()
    try:
        if args.manifest is None:
            if args.dest or args.check_input:
                p.error('Supply --manifest for new dialogue')
            project = ROOT/'study/keylight/performance'
            launch(project)
            print('\n'.join((project/'performance.log').read_text(errors='replace').splitlines()[-15:]))
            return
        if not args.check_input and (not args.dest or args.dest.exists()):
            p.error('Supply --dest with a fresh output directory')
        with TemporaryDirectory(prefix='stargazer-crew-',dir='/private/tmp') as temp:
            work = Path(temp)
            batch = prepare(args.manifest,None if args.check_input else work)
            print(f'Validated {len(batch)} crew recording(s)',flush=True)
            if args.check_input:
                return
            (work/'capture.json').write_text(json.dumps(batch,allow_nan=False))
            launch(work)
            publish(batch,work,args.dest)
            print(args.dest/'manifest.json')
    except (OSError,ValueError,RuntimeError,subprocess.CalledProcessError) as exc:
        p.error(str(exc))


if __name__=='__main__':
    main()

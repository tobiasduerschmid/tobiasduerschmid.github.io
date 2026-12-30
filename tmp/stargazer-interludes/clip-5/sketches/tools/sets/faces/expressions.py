"""Preserve the original MetaHuman Animator controls without averaging sides.

Run in the local Unreal project containing the performances. A take is matched
to the approved solve by time and by every stored reduced control, so an older
performance with the same clip number cannot silently replace a new recording.
"""
from pathlib import Path
import json
import sys
import unreal as ue

ROOT = Path(__file__).resolve().parents[4]
sys.dont_write_bytecode = True
sys.path.insert(0,str(ROOT.parents[2]/'scripts/voidbound-metahuman'))
import voidbound_curves as curves

DATA = ROOT/'film/assets/faces'


def channels(asset,reference):
    if not isinstance(asset,ue.MetaHumanPerformance):
        return None
    frames = [dict(frame.get_editor_property('animation_data').items())
              for frame in asset.get_animation_data()]
    if frames and not frames[-1]:
        frames.pop()
    if not frames or abs(len(frames)-reference['duration']*reference['fps'])>2:
        return None
    check = curves.pack_frames(reference['clip'],reference['duration'],frames)
    if 'channels' in reference and reference['channels']!=check['channels']:
        return None
    curves.validate(check,reference['clip'],reference['duration'])
    if any(frame.keys()!=frames[0].keys() for frame in frames):
        raise ValueError('Inconsistent animated controls on '+reference['clip'])
    take = {}
    for field in frames[0]:
        values = [round(float(frame[field]),6) for frame in frames]
        if max(map(abs,values))<1.e-5:
            continue
        control = str(field).removeprefix('CTRL_expressions_')
        if control in take:
            raise ValueError('Repeated control '+control)
        take[control] = values
    return dict(clip=reference['clip'],duration=reference['duration'],
                sourceSha256=reference['sourceSha256'],fps=reference['fps'],
                count=len(frames),channels=take)


def export_all():
    output = DATA/'expressions'
    output.mkdir(exist_ok=True)
    assets = ue.EditorAssetLibrary.list_assets('/Game/Voidbound',recursive=True)
    count = 0
    for path in sorted((DATA/'performances').glob('[0-9][0-9].json')):
        reference = json.loads(path.read_text())
        matches = [s for s in assets if s.rsplit('.',1)[-1]=='P_'+path.stem]
        for source in matches:
            take = channels(ue.load_asset(source),reference)
            if take:
                break
        else:
            raise ValueError('No matching performance for '+path.stem)
        file = output/path.name
        pending = file.with_suffix('.part')
        pending.write_text(json.dumps(take,allow_nan=False,separators=(',',':')))
        pending.replace(file)
        count += 1
        ue.log(f"CREW {path.stem} {len(take['channels'])} non-zero curves, {take['count']} frames")
    ue.log(f'CREW preserved {count} complete performances')


if __name__=='__main__':
    export_all()

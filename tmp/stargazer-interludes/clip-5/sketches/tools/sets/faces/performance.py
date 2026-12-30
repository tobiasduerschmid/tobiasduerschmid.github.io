"""Solve local original dialogue with the project's UE MetaHuman Animator adapter."""
from hashlib import sha256
import json
import os
from pathlib import Path
import sys
from types import SimpleNamespace
import wave

ROOT = Path(__file__).resolve().parents[4]
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT.parents[2] / 'scripts/voidbound-metahuman'))
import solve

WAV = ROOT/'draft/voices-4'
TRACKS = ROOT/'film/assets/faces/performances'
MOOD = {
    ('NEUTRAL', 0): [1, 53, 65, 69, 74],
    ('CONFIDENCE', .16): [3, 5, 22, 56, 57, 61, 62, 64, 66, 67, 71, 75, 77],
    ('CONFUSION', .19): [2, 49, 52, 76, 79],
    ('HAPPINESS', .22): [6, 9, 33, 55, 58, 59, 60],
    ('SURPRISE', .24): [4, 54, 68, 70],
    ('SADNESS', .21): [48, 50, 72],
    ('FEAR', .12): [63, 73],
}


def main():
    directions = {f'{n:02}':mood for mood, lines in MOOD.items() for n in lines}
    lines = json.loads((ROOT/'sketches/assets/clip5/draft-4e-board.json').read_text())['lines']
    durations, source = {}, {}
    TRACKS.mkdir(parents=True, exist_ok=True)
    for clip in sorted(directions):
        line = lines[int(clip)-1]
        if line['speaker'] == 'Kite':
            continue
        path = WAV/(clip+'.wav')
        with wave.open(str(path), 'rb') as audio:
            if (audio.getnchannels(),audio.getsampwidth(),audio.getframerate()) != (1,2,48000):
                raise ValueError(path)
            duration = audio.getnframes()/48000
            if abs(duration-line['length'])>.025:
                raise ValueError((clip,duration,line['length']))
        source[clip] = sha256(path.read_bytes()).hexdigest()
        existing = TRACKS/(clip+'.json')
        if existing.exists():
            track = json.loads(existing.read_text())
            if track.get('sourceSha256') == source[clip] and track.get('mood') == list(directions[clip]):
                solve.curves.validate(track,clip,duration)
                continue
        durations[clip] = duration
    args = SimpleNamespace(face_mesh=None, wav_dir=WAV)
    for clip, track in solve.export_tracks(args,durations,directions):
        solve.curves.validate(track,clip,durations[clip])
        track.update(sourceSha256=source[clip],mood=directions[clip])
        target = TRACKS/(clip+'.json')
        tmp = target.with_suffix('.partial')
        tmp.write_text(json.dumps(track,allow_nan=False,separators=(',',':')))
        tmp.replace(target)


def capture(project):
    """Export each full side-specific take from the asset just solved."""
    import unreal as ue
    sys.path.insert(0,str(Path(__file__).resolve().parent))
    from expressions import channels

    lines = json.loads((project/'capture.json').read_text())
    results = project/'expressions'
    results.mkdir()
    tools = ue.AssetToolsHelpers.get_asset_tools()
    folder = '/Game/Voidbound/Capture'
    if not ue.EditorAssetLibrary.make_directory(folder):
        raise RuntimeError('Cannot create '+folder)
    for line in lines:
        clip = line['clip']
        audio = solve.import_recording(ue,tools,folder,project/(clip+'.wav'))
        asset = solve.perform(ue,tools,folder,clip,None,audio,tuple(line['mood']))
        take = channels(asset,dict(line,fps=solve.curves.FPS))
        if take is None:
            raise RuntimeError(f'No complete MetaHuman take for line {clip}')
        take['mood'] = line['mood']
        (results/(clip+'.json')).write_text(json.dumps(take,allow_nan=False,separators=(',',':')))
        ue.log(f"CREW {clip} preserved {len(take['channels'])} controls, {take['count']} frames")


if __name__ == '__main__':
    if 'STARGAZER_CREW_PROJECT' not in os.environ:
        raise RuntimeError('Use solve.sh to select a crew project')
    project = Path(os.environ['STARGAZER_CREW_PROJECT'])
    if project==ROOT/'study/keylight/performance':
        main()
    else:
        capture(project)

"""Generate the prologue's facial curves from the published recordings.

From the repository, pick a fresh workspace outside the site. Use the local
Unreal Editor and MetaHuman project described in docs/voidbound-metahuman.md.

    script="$PWD/scripts/voidbound-metahuman/opening.py"
    work="$(mktemp -d)"
    python3 -B "$script" prepare "$work" --ffmpeg /path/to/ffmpeg
    "$editor" "$project" -ExecutePythonScript="$script solve $work" -unattended -nullrhi -NoSound
    python3 -B "$script" combine "$work"

Only the last command updates the game. Pass --clip to solve and combine to
replace one performance. Keep script and work paths free of spaces.
"""

import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import wave

sys.path.insert(0, str(Path(__file__).resolve().parent))
import solve


ROOT = Path(__file__).resolve().parents[2]
MEDIA = ROOT / "assets/voidbound"
RATE = 48000
sys.path.insert(0, str(ROOT / "scripts"))
from voidbound_line_hashes import read_sources, write_sources

# Keep the roll call and Kite's reply available independently of the camera
# selection. The player still shows listeners during the introductions.
DIRECTION = {
    "lost-0": ("HAPPINESS", 0.13),
    "lost-1": ("SURPRISE", 0.19),
    "lost-2": ("HAPPINESS", 0.22),
    "lost-3": ("HAPPINESS", 0.23),
    "lost-4": ("SURPRISE", 0.21),
    "lost-5": ("HAPPINESS", 0.33),
    "lost-6": ("SURPRISE", 0.17),
    "shipyard-0": ("CONFIDENCE", 0.26),
    "shipyard-1": ("HAPPINESS", 0.25),
    "shipyard-2": ("SURPRISE", 0.3),
    "shipyard-3": ("CONFIDENCE", 0.14),
    "shipyard-4": ("HAPPINESS", 0.23),
    "preface-0": ("HAPPINESS", .17),
    "preface-1": ("SURPRISE", .14),
    "preface-2": ("HAPPINESS", .16),
    "preface-3": ("HAPPINESS", 0.2),
    "preface-4": ("CONFIDENCE", 0.22),
    "preface-5": ("HAPPINESS", .21),
    "distress-0": ("CONFIDENCE", 0.14),
    "distress-1": ("SADNESS", .14),
    "crossing-0": ("HAPPINESS", .24),
    "crossing-1": ("CONFIDENCE", 0.3),
    "crossing-2": ("CONFIDENCE", .26),
    "arrival-dark-0": ("FEAR", 0.24),
    "arrival-dark-1": ("FEAR", .17),
    "arrival-dark-2": ("FEAR", .15),
    "arrival-dark-3": ("SURPRISE", .18),
    "arrival-dark-4": ("SURPRISE", .17),
    "arrival-dark-5": ("HAPPINESS", .32),
    "charter-0": ("FEAR", .2),
    "air-loss-0": ("CONFIDENCE", .16),
    "air-loss-1": ("CONFUSION", .22),
    "air-loss-2": ("CONFUSION", .31),
    "air-loss-3": ("FEAR", .16),
    "kite-0": ("FEAR", .14),
    "kite-1": ("CONFIDENCE", .20),
    "kite-2": ("NEUTRAL", 0.0),
    "your-watch-0": ("CONFIDENCE", .26),
    "your-watch-1": ("HAPPINESS", .17),
    # The bridge reports and the short films after repairs use different
    # recordings. Give each line in the films its own facial performance.
    "restored-0": ("HAPPINESS", .22),
    "restored-1": ("SURPRISE", .13),
    "decoded-0": ("HAPPINESS", .18),
    "decoded-1": ("CONFIDENCE", .21),
    "inbound-0": ("CONFIDENCE", .18),
    "inbound-1": ("HAPPINESS", .13),
    "safe-dock-0": ("HAPPINESS", .22),
    "voice-dock-0": ("HAPPINESS", .27),
    "chart-dock-0": ("SURPRISE", .18),
}


def source(shot):
    return MEDIA / "speech" / (shot + ".mp3")


def decode(shot, ffmpeg):
    return subprocess.check_output([
        ffmpeg, "-v", "error", "-i", str(source(shot)), "-ac", "1", "-ar", str(RATE), "-f", "s16le", "-",
    ])


def section(audio, cues, timing, index):
    # Pauses precede the incoming line. The same cut drives phoneme alignment.
    starts = timing["starts"]
    if len(cues) != len(starts):
        raise ValueError("Render the prologue again before solving the new dialogue")
    end = starts[index + 1] - cues[index + 1]["pause"] if index + 1 < len(cues) else timing["duration"]
    first, last = round(starts[index] * RATE), round(end * RATE)
    pcm = audio[2 * first:2 * last]
    # Timing in the recording manifest is rounded to milliseconds.
    if first >= last or abs(len(pcm) // 2 - (last - first)) > RATE // 2000:
        raise ValueError(f"Invalid audio interval {first}..{last}")
    return pcm


def prepare(folder, ffmpeg):
    cast = json.loads(subprocess.check_output(["node", ROOT / "scripts/voidbound-cast.mjs"]))
    scenes = {shot["id"]: shot["cues"] for shot in cast if "cues" in shot}
    takes = solve.read_json(MEDIA / "speech/takes.json")
    sources = read_sources()
    folder.mkdir(parents=True)
    audio, manifest, mixes = {}, {}, {}
    for clip in DIRECTION:
        shot, number = clip.rsplit("-", 1)
        cue = scenes[shot][int(number)]
        if shot not in audio:
            mixes[shot] = hashlib.sha256(source(shot).read_bytes()).hexdigest()
            if mixes[shot] != takes[shot]["recording"]:
                raise ValueError(f"The {shot} recording is out of sync with takes.json")
            audio[shot] = decode(shot, ffmpeg)
        pcm = section(audio[shot], scenes[shot], takes[shot]["timing"], int(number))
        with wave.open(str(folder / (clip + ".wav")), "wb") as wav:
            wav.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
            wav.writeframes(pcm)
        # Narration carries its performance notes inline in the spoken script.
        line_hashes = takes[shot].get("lineHashes")
        if line_hashes is not None and len(line_hashes) != len(scenes[shot]):
            raise ValueError(f"The {shot} line hashes are out of sync with its cast")
        pcm_hash = hashlib.sha256(pcm).hexdigest()
        published = sources.get(shot, {})
        prior = published["lines"].get(clip) if published.get("mix") == mixes[shot] else None
        # Old mixes have no lossless fingerprints. Hash their extracted PCM
        # until the next master supplies the per-line hashes itself.
        fingerprint = line_hashes[int(number)] if line_hashes else prior or pcm_hash
        manifest[clip] = dict(samples=len(pcm) // 2, sourceSha256=fingerprint,
                              mixSha256=mixes[shot], pcmSha256=pcm_hash,
                              person=cue["person"], direction=cue.get("direction") or cue["spoken"])
    (folder / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")


def recordings(folder):
    manifest = solve.read_json(folder / "manifest.json")
    if manifest.keys() != DIRECTION.keys():
        raise ValueError("Recreate the opening recordings for the current cast")
    durations, mixes = {}, {}
    for clip, entry in manifest.items():
        shot = clip.rsplit("-", 1)[0]
        if shot not in mixes:
            mixes[shot] = hashlib.sha256(source(shot).read_bytes()).hexdigest()
        if mixes[shot] != entry["mixSha256"]:
            raise ValueError(f"The {shot} recording changed. Prepare the audio again.")
        wav_file = folder / (clip + ".wav")
        durations[clip] = solve.check_audio(wav_file, entry, None)
        with wave.open(str(wav_file), "rb") as wav:
            if hashlib.sha256(wav.readframes(wav.getnframes())).hexdigest() != entry["pcmSha256"]:
                raise ValueError(f"The prepared {clip} waveform changed. Prepare the audio again.")
    return durations


def source_table(manifest):
    mixes = read_sources()
    for clip, entry in manifest.items():
        shot, _ = clip.rsplit("-", 1)
        if mixes.get(shot, {}).get("mix") != entry["mixSha256"]:
            mixes[shot] = {"mix": entry["mixSha256"], "lines": {}}
        mix = mixes[shot]
        mix["lines"][clip] = entry["sourceSha256"]
    return mixes


def visible_clips():
    # Let the same camera cuts that drive playback decide which solves
    # belong in the download. Keep listener shots in a separate archive.
    script = """
        import { prologue } from './js/voidbound/narrative.mjs';
        import { coverage } from './js/voidbound/opening-acting.mjs';
        const clips = prologue.flatMap(shot => coverage(shot).flatMap(
            cut => cut.lines.map(line => line.clip)));
        console.log(JSON.stringify(clips));
    """
    return set(json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e", script], cwd=ROOT)))


def combine(folder, durations, manifest):
    solve.check_output(folder, durations)
    tracks = {clip: solve.read_json(folder / (clip + ".json")) for clip in durations}
    for clip, track in tracks.items():
        # Duration alone cannot distinguish two actors reading the same line.
        track["sourceSha256"] = manifest[clip]["sourceSha256"]
        missing = solve.curves.CONTROLS.keys() - track["channels"].keys()
        if missing:
            raise ValueError(f"{clip} missing controls: {sorted(missing)}")
    live = MEDIA / "opening-performances.json"
    archive = MEDIA / "opening-cutaways.json"
    previous = {}
    for path in (archive, live):
        if path.exists():
            previous.update(solve.read_json(path))
    # Retain other takes only when their own recordings are still current.
    previous = {clip: track for clip, track in previous.items()
                if track.get("sourceSha256") == manifest.get(clip, {}).get("sourceSha256")}
    visible = visible_clips()
    bundles = {live: {}, archive: {}}
    for clip, track in {**previous, **tracks}.items():
        bundles[live if clip in visible else archive][clip] = track
    write_sources(source_table(manifest))
    for path, bundle in bundles.items():
        data = json.dumps(bundle, separators=(",", ":"), allow_nan=False)
        path.write_text(data + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("prepare", "solve", "combine"))
    parser.add_argument("workspace", type=Path)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--clip", action="append", choices=DIRECTION)
    args = parser.parse_args()
    folder = args.workspace.resolve() / "Audio"
    tracks = folder.parent / "Tracks"
    if args.action == "prepare":
        prepare(folder, args.ffmpeg)
    durations = recordings(folder)
    if args.clip:
        durations = {clip: durations[clip] for clip in args.clip}
    print(f"Verified {len(durations)} opening lines, {sum(durations.values()):.2f}s")
    if args.action == "solve":
        solve.publish(argparse.Namespace(wav_dir=folder, output=tracks, face_mesh=None), durations, DIRECTION)
    elif args.action == "combine":
        combine(tracks, durations, solve.read_json(folder / "manifest.json"))


if __name__ == "__main__":
    main()

"""Offline MetaHuman Animator export. See docs/voidbound-metahuman.md."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
from uuid import uuid4
import wave

sys.path.insert(0, str(Path(__file__).resolve().parent))
import voidbound_curves as curves


# One restrained mood for each whole performance, based on the cast directions.
# Leave the inflections within each sentence to the audio solver.
MOODS = {
    ("FEAR", 0.28): "bridge-0 bridge-3 deck archive orders",
    ("FEAR", 0.15): "arrival collar",
    ("SURPRISE", 0.26): "bridge-1 bridge-2 harbor intro-1-captain intro-2-pilot",
    ("HAPPINESS", 0.18): "voices cut",
    ("HAPPINESS", 0.36): "home",
    ("SADNESS", 0.24): "drill intro-3-captain voice",
    ("CONFUSION", 0.23): "intro-0-engineer lost-ack",
    ("ANGER", 0.12): "beacon deadline",
    ("CONFIDENCE", 0.31): "outage wiring air-need budget intent intro-2-engineer window",
    ("CONFIDENCE", 0.16): "intro-0-captain intro-1-engineer intro-3-engineer air-limit coast",
    ("NEUTRAL", 0.0): "clock queue timings retry memory sizes",
}
DIRECTION = {clip: mood for mood, clips in MOODS.items() for clip in clips.split()}


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def prepare(args):
    """Decode each take from the very bytes that identify its facial track."""
    if not args.speech_dir:
        raise ValueError("--prepare requires --speech-dir")
    args.wav_dir.mkdir(parents=True, exist_ok=False)
    manifest = {}
    for clip in DIRECTION:
        data = (args.speech_dir / f"{clip}.mp3").read_bytes()
        pcm = subprocess.check_output([
            args.ffmpeg, "-v", "error", "-i", "pipe:0", "-ac", "1",
            "-ar", "48000", "-f", "s16le", "pipe:1",
        ], input=data)
        with wave.open(str(args.wav_dir / f"{clip}.wav"), "wb") as wav:
            wav.setparams((1, 2, 48000, 0, "NONE", "not compressed"))
            wav.writeframes(pcm)
        manifest[clip] = dict(samples=len(pcm) // 2, sourceSha256=hashlib.sha256(data).hexdigest(),
                              pcmSha256=hashlib.sha256(pcm).hexdigest())
    (args.wav_dir / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")


def check_audio(path, entry, speech_dir):
    with wave.open(str(path), "rb") as wav:
        if (wav.getframerate(), wav.getsampwidth(), wav.getnchannels()) != (48000, 2, 1):
            raise ValueError(f"{path} must be 48 kHz, 16-bit mono PCM")
        samples = wav.getnframes()
        pcm = wav.readframes(samples)
        if samples != entry["samples"] or len(pcm) != samples * 2 or not any(pcm):
            raise ValueError(f"Truncated, empty or wrong-length take: {path}")
        if "pcmSha256" in entry and hashlib.sha256(pcm).hexdigest() != entry["pcmSha256"]:
            raise ValueError(f"Audio data changed after preparation: {path}")
    if not re.fullmatch(r"[a-f0-9]{64}", entry["sourceSha256"]):
        raise ValueError(f"Missing source fingerprint for {path}")
    if speech_dir:
        mp3 = speech_dir / (path.stem + ".mp3")
        if hashlib.sha256(mp3.read_bytes()).hexdigest() != entry["sourceSha256"]:
            raise ValueError(f"The voice recording has changed. Regenerate {path} from {mp3}.")
    return samples / 48000


def recordings(args):
    manifest = read_json(args.wav_dir / "manifest.json")
    if manifest.keys() != DIRECTION.keys():
        raise ValueError(f"Check these IDs against the cast: {sorted(manifest.keys() ^ DIRECTION.keys())}")
    return {
        clip: check_audio(args.wav_dir / f"{clip}.wav", entry, args.speech_dir)
        for clip, entry in manifest.items() if not args.clip or clip in args.clip
    }


def settings(obj, **properties):
    for key, value in properties.items():
        obj.set_editor_property(key, value)


def import_recording(ue, tools, folder, path):
    task = ue.AssetImportTask()
    settings(task, automated=True, save=True, replace_existing=False,
             destination_path=folder, filename=path.resolve().as_posix())
    tools.import_asset_tasks([task])
    audio = [asset for asset in task.get_objects() if isinstance(asset, ue.SoundWave)]
    if len(audio) != 1:
        raise RuntimeError(f"Expected a single SoundWave from {path}")
    return audio[0]


def perform(ue, tools, folder, name, mesh, audio, direction):
    performance = tools.create_asset("P_" + name, folder, ue.MetaHumanPerformance,
                                     ue.MetaHumanPerformanceFactoryNew())
    if not performance:
        raise RuntimeError(f"Could not create performance for {name}")
    mood, intensity = direction
    overrides = ue.AudioDrivenAnimationSolveOverrides(
        mood=getattr(ue.AudioDrivenAnimationMood, mood), mood_intensity=intensity)
    settings(performance, input_type=ue.DataInputType.AUDIO, audio=audio,
             realtime_audio=False, generate_blinks=True,
             audio_driven_animation_output_controls=ue.AudioDrivenAnimationOutputControls.FULL_FACE,
             audio_driven_animation_solve_overrides=overrides)
    if mesh is not None:
        settings(performance, visualization_object=mesh)
    if not performance.can_process():
        raise RuntimeError(f"{name} cannot process. Check the SoundWave and Animator installation.")
    performance.set_blocking_processing(True)
    status = performance.start_pipeline()
    if status != ue.StartPipelineErrorType.NONE or performance.is_processing():
        raise RuntimeError(f"{name} did not finish the blocking solve. Status {status}")
    if not performance.contains_animation_data_type(ue.FrameAnimationDataType.FACE):
        raise RuntimeError(f"No animation for {name}. Inspect the Unreal log.")
    if not ue.EditorAssetLibrary.save_loaded_asset(performance, False):
        raise RuntimeError(f"Could not save the performance for {name}")
    return performance


def export_sequence(ue, performance, folder, name, mesh):
    if not performance.can_export_animation():
        raise RuntimeError(f"{name} cannot export to the specified face mesh")
    exporter = ue.MetaHumanPerformanceExportUtils
    config = exporter.get_export_animation_sequence_settings(performance)
    settings(config, show_export_dialog=False, package_path=folder, asset_name="A_" + name,
             target_skeleton_or_skeletal_mesh=mesh, export_face=True, export_body=False,
             enable_head_movement=False, remove_redundant_curve_keys=False,
             curve_interpolation=ue.RichCurveInterpMode.RCIM_LINEAR, auto_save_anim_sequence=True)
    sequence = exporter.export_animation_sequence(performance, config)
    if not isinstance(sequence, ue.AnimSequence):
        raise RuntimeError(f"{name} failed to export a facial animation sequence")
    return sequence


def read_animation(ue, sequence, clip, duration):
    library = ue.AnimationLibrary
    length = library.get_sequence_length(sequence)
    # Animation tracks can end at the start of the final video frame.
    if not abs(length - duration) <= 2 / curves.FPS:
        raise ValueError(f"{clip} animation lasts {length}s but its audio lasts {duration}s")
    names = library.get_animation_curve_names(sequence, ue.RawCurveTrackTypes.RCT_FLOAT)
    controls = curves.select_controls(names)
    return curves.pack(clip, duration, controls, lambda key: library.get_float_keys(sequence, key))


def read_performance(ue, performance, clip, duration):
    # Copy each reflected Map while its containing Unreal struct is alive.
    # Use the animation frame index, independent of Sequencer's display rate.
    frames = [dict(frame.get_editor_property("animation_data").items())
              for frame in performance.get_animation_data()]
    ue.log(f"{clip} returned {len(frames)} performance frames for {duration}s of audio")
    return curves.pack_frames(clip, duration, frames)


def export_tracks(args, durations, directions):
    import unreal as ue

    mesh = ue.load_asset(args.face_mesh) if args.face_mesh else None
    if args.face_mesh and not isinstance(mesh, ue.SkeletalMesh):
        raise ValueError("Supply the content path of a MetaHuman face Skeletal Mesh with --face-mesh")
    tools = ue.AssetToolsHelpers.get_asset_tools()
    folder = "/Game/Voidbound/Take_" + uuid4().hex[:12]
    if not ue.EditorAssetLibrary.make_directory(folder):
        raise RuntimeError(f"Cannot create {folder}")
    ue.log(f"Inspect the imported SoundWaves and performances in {folder}")
    for clip, duration in durations.items():
        name = clip.replace("-", "_")
        ue.log(f"Solving {clip} with mood {directions[clip]}")
        audio = import_recording(ue, tools, folder, args.wav_dir / f"{clip}.wav")
        performance = perform(ue, tools, folder, name, mesh, audio, directions[clip])
        if mesh is None:
            track = read_performance(ue, performance, clip, duration)
        else:
            sequence = export_sequence(ue, performance, folder, name, mesh)
            track = read_animation(ue, sequence, clip, duration)
        ue.log(f"{clip} mapped {len(track['channels'])} facial channels")
        missing = curves.CONTROLS.keys() - track["channels"].keys()
        if missing:
            ue.log_warning(f"{clip} missing optional controls: {sorted(missing)}")
        yield clip, track


def check_output(folder, durations, manifest=None):
    index = read_json(folder / "index.json")
    # The web index can prioritize bridge lines while the solver groups by mood.
    if sorted(index.get("clips", [])) != sorted(durations):
        raise ValueError("The index must list each requested take exactly once")
    for clip, duration in durations.items():
        track = read_json(folder / f"{clip}.json")
        curves.validate(track, clip, duration)
        if manifest and track.get("sourceSha256") != manifest[clip]["sourceSha256"]:
            raise ValueError(f"{clip} was solved from a different recording")


def publish(args, durations, directions=DIRECTION):
    manifest = read_json(args.wav_dir / "manifest.json")
    output = args.output.resolve()
    if output.exists():
        raise FileExistsError(f"Choose a fresh output directory. {output} already exists.")
    output.parent.mkdir(parents=True, exist_ok=True)
    # Keep failed or partial exports out of the web player's search path.
    with TemporaryDirectory(dir=output.parent) as scratch:
        batch = Path(scratch) / "tracks"
        batch.mkdir()
        for clip, track in export_tracks(args, durations, directions):
            curves.validate(track, clip, durations[clip])
            track["sourceSha256"] = manifest[clip]["sourceSha256"]
            text = json.dumps(track, separators=(",", ":"), allow_nan=False)
            (batch / f"{clip}.json").write_text(text, encoding="utf-8")
        (batch / "index.json").write_text(json.dumps({"clips": list(durations)}), encoding="utf-8")
        check_output(batch, durations, manifest)
        batch.rename(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--prepare", action="store_true", help="Create a fresh WAV directory from the game MP3s")
    parser.add_argument("--ffmpeg", default="ffmpeg")
    mode.add_argument("--check-input", action="store_true")
    mode.add_argument("--check-output", action="store_true")
    parser.add_argument("--wav-dir", required=True, type=Path)
    parser.add_argument("--speech-dir", type=Path, help="Also verify the original game MP3 hashes")
    parser.add_argument("--clip", action="append", choices=sorted(DIRECTION), help="Limit to one take, repeatable")
    parser.add_argument("--face-mesh", help="Optionally export through an Animation Sequence on this face mesh")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if args.prepare:
        prepare(args)
    durations = recordings(args)
    print(f"Verified {len(durations)} recordings, {sum(durations.values()):.2f}s")
    if args.check_input or args.prepare:
        return
    if not args.output:
        parser.error("--output is required for export and --check-output")
    if args.check_output:
        check_output(args.output, durations, read_json(args.wav_dir / "manifest.json"))
    else:
        publish(args, durations)
    print(f"Verified {len(durations)} facial tracks in {args.output}")


if __name__ == "__main__":
    main()

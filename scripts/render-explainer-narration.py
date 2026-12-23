"""Generate narration speech, measured cue timings, captions and the TTS script.

The narration's `speech.voice` picks the engine (scripts/narration_speech/voices.py):
a registered Fish Audio Drama 3 voice, rendered by a running Drama 3 server and
checked with Whisper, or a Kokoro voice ID. Optional offline tooling:
  Drama 3: numpy, scipy, soundfile>=0.13, pyloudnorm, num2words, mlx-whisper (Apple silicon)
  Kokoro:  numpy, soundfile>=0.13, kokoro-onnx==0.6.1
Node and npm dependencies compile the source. The site serves only the generated
audio and text; it never contacts a speech engine.
"""

import argparse
import json
import subprocess
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


def spoken_form(text, pronunciations):
    for written in sorted(pronunciations, key=lambda word: (-len(word), word)):
        text = text.replace(written, pronunciations[written])
    return text


def performed_form(storyboard, cue_id, text):
    """What the voice is asked to say for a cue: its directed words where the script directs it, respelled for the voice."""
    return spoken_form(storyboard.get("directed", {}).get(cue_id, text), storyboard["pronunciations"])


def timestamp(seconds):
    milliseconds = round(seconds * 1000)
    hours, remainder = divmod(milliseconds, 3600000)
    minutes, remainder = divmod(remainder, 60000)
    whole_seconds, milliseconds = divmod(remainder, 1000)
    return f"{hours:02}:{minutes:02}:{whole_seconds:02}.{milliseconds:03}"


def run_node(*command):
    result = subprocess.run(["node", *command], capture_output=True, text=True)
    if result.returncode:
        raise SystemExit(result.stderr.strip() or f"node {' '.join(command)} failed")
    return json.loads(result.stdout)


def load_storyboard(topic):
    """Use the same validated compilation as Jekyll; no parallel schema parser.

    `directed` maps "scene/cue" to the words of a cue with the voice's directions (its `delivery`
    and `phrasing`); a cue without an entry is spoken as written.
    """
    lesson = run_node(str(ROOT / "scripts/narration.js"), "compile", topic)
    return {**lesson["story"], "directed": lesson["spoken"]}


def load_tour(tour):
    """A guided tour's speech from _data/studio_tours/<tour>.yml, checked by the tour's own rules; a step is a scene."""
    return run_node(str(ROOT / "scripts/tools/studio-tour-narration.mjs"), tour)


def cue_words(work, samples, written):
    """[text offset, start, end] of each written word Whisper hears in a cue's clip, cached by the clip's samples."""
    import hashlib

    from narration_speech.audio import RATE
    from narration_speech.sentences import match_words, words_in

    cached = work / f"{hashlib.sha256(samples.tobytes()).hexdigest()[:20]}.words.json"
    if cached.exists():
        heard = json.loads(cached.read_text())
    else:
        heard = [{"word": w["word"], "start": w["start"], "end": w["end"]} for w in words_in(samples, RATE)]
        cached.write_text(json.dumps(heard))
    return match_words(written, heard)


def tour_audio_problems(storyboard, timing_file):
    """For a tour: what breaks the silence around its cues in the rendered MP3, or why it cannot be checked."""
    try:
        from narration_speech.tour_audio import decode_file, gap_problems
    except ImportError as error:
        return [f"checking the recording needs numpy, scipy and soundfile ({error}); run --check under the "
                "uv command in docs/architecture-studio-tour-audio.md"]
    mp3 = ROOT / storyboard["audio"].lstrip("/")
    if not mp3.exists() or not timing_file.exists():
        return []
    scenes = json.loads(timing_file.read_text())["scenes"]
    return gap_problems(decode_file(mp3), scenes, storyboard["cue_lead"], storyboard["cue_guard"])


def render(args):
    storyboard = load_tour(args.tour) if args.tour else load_storyboard(args.topic)
    name = f"studio-tour-{args.tour}" if args.tour else args.topic
    text_only = "audio" not in storyboard
    # A tour names its timing file (served from /assets/); a lesson's timing is site data.
    timing_file = ROOT / storyboard["timing"].lstrip("/") if "timing" in storyboard else ROOT / f"_data/explainers/{args.topic}_timing.json"
    if args.check:
        cues = sum(len(scene["cues"]) for scene in storyboard["scenes"])
        pending = "; text only until a media block is added" if text_only else ""
        print(f"Valid script: {len(storyboard['scenes'])} scenes, {cues} cues; speech {storyboard['speech_sha256']}{pending}")
        if "cue_guard" in storyboard:
            problems = tour_audio_problems(storyboard, timing_file)
            if problems:
                raise SystemExit("The recording's silence around its cues is wrong; render again:\n  " + "\n  ".join(problems))
            if timing_file.exists():
                print(f"Recording: every cue has its {storyboard['cue_lead']} s lead and {storyboard['cue_guard']} s guard of silence")
        return
    if text_only:
        raise ValueError(f"{name} is text only; add a media block (audio, captions, script under /assets/) before rendering")
    cue_ids = {f"{scene['id']}/{cue['id']}" for scene in storyboard["scenes"] for cue in scene["cues"]}
    unknown = sorted(set(args.retake) - cue_ids)
    if unknown:
        raise ValueError(f"--retake names no cue of {name}: {', '.join(unknown)}")
    import numpy as np
    import soundfile as sf

    from narration_speech.cache import cue_speech
    from narration_speech.audio import RATE, write_mp3
    from narration_speech.voices import open_speaker

    voice, speed = storyboard["voice"], storyboard["speed"]
    speaker = open_speaker(voice, speed, model=args.model, voices=args.voices,
                           server=args.server, takes=args.takes)
    work = Path(args.work_dir).expanduser() if args.work_dir else Path.home() / ".cache/sebook-narration" / name
    work.mkdir(parents=True, exist_ok=True)
    timing_file.parent.mkdir(parents=True, exist_ok=True)
    for field in ('audio', 'captions', 'script'):
        (ROOT / storyboard[field].lstrip('/')).parent.mkdir(parents=True, exist_ok=True)
    frames, script, captions, scenes, reviews = [], [], ["WEBVTT", ""], [], []
    samples_so_far = 0
    for scene in storyboard["scenes"]:
        timing = {"id": scene["id"], "start": samples_so_far / RATE, "cues": []}
        for index, cue in enumerate(scene["cues"]):
            cue_id = f"{scene['id']}/{cue['id']}"
            speech = cue_speech(speaker, work, performed_form(storyboard, cue_id, cue["text"]), cue["text"], cue_id in args.retake)
            if speech.needs_review:
                reviews.append((cue_id, speech))
            # A tour plays each cue on its own, so its stretch starts with a lead of silence (a seek never clips the
            # first word) and ends with a guard (a late stop never reaches the next cue); its timeline pauses come
            # from the script. A lesson plays straight through, with the cue's pause as the silence after it.
            lead = np.zeros(round(RATE * storyboard.get("cue_lead", 0)), dtype="float32")
            pause = np.zeros(round(RATE * storyboard.get("cue_guard", cue.get("pause_after", 0.55))), dtype="float32")
            start = samples_so_far / RATE
            frames.extend([lead, speech.samples, pause])
            # Speech ends before the pause; animated stages time words within it.
            speech_end = (samples_so_far + len(lead) + len(speech.samples)) / RATE
            samples_so_far += len(lead) + len(speech.samples) + len(pause)
            end = samples_so_far / RATE
            entry = {"id": cue["id"], "start": start, "end": end, "speech_end": speech_end}
            if "speech_sha256" in cue:  # a tour's cue fingerprint, so a stale cue can be named
                entry["speech_sha256"] = cue["speech_sha256"]
            if storyboard.get("word_marks"):  # a tour anchors its actions and subtitles on the words as spoken
                entry["words"] = [[offset, round(begin + len(lead) / RATE, 2), round(finish + len(lead) / RATE, 2)]
                                  for offset, begin, finish in cue_words(work, speech.samples, cue["text"])]
            timing["cues"].append(entry)
            # The published script is the words as the voice says them; directions stay with the performance.
            script.append(spoken_form(cue["text"], storyboard["pronunciations"]))
            captions.extend([f"{scene['id']}-{index + 1}", f"{timestamp(start)} --> {timestamp(end)}", cue["text"], ""])
            print(f"{scene['id']} {index + 1}: {start:.2f} - {end:.2f}", flush=True)
        timing["end"] = samples_so_far / RATE
        scenes.append(timing)
    audio = np.concatenate(frames)
    peak = float(np.max(np.abs(audio)))
    if peak > 0.95:
        audio *= 0.95 / peak
    sf.write(work / (Path(storyboard["audio"]).stem + ".wav"), audio, RATE, subtype="PCM_16")
    write_mp3(ROOT / storyboard["audio"].lstrip("/"), audio)
    manifest = {"duration": samples_so_far / RATE, "voice": voice, "speed": speed,
                "speech_sha256": storyboard["speech_sha256"], "scenes": scenes}
    problems = []
    if "cue_guard" in storyboard:
        # A tour seeks to its cues, so their times must be those of the MP3 as decoded, codec delay included.
        from narration_speech.tour_audio import codec_delay, decode_file, gap_problems, shift_timing

        decoded = decode_file(ROOT / storyboard["audio"].lstrip("/"))
        manifest["codec_delay"] = codec_delay(decoded, audio)
        shift_timing(scenes, manifest["codec_delay"])
        problems = gap_problems(decoded, scenes, storyboard["cue_lead"], storyboard["cue_guard"])
    timing_file.write_text(json.dumps(manifest, indent=2) + "\n")
    (ROOT / storyboard["script"].lstrip("/")).write_text("\n\n".join(script) + "\n")
    (ROOT / storyboard["captions"].lstrip("/")).write_text("\n".join(captions))
    print(f"Rendered {manifest['duration']:.1f}s with {speaker.name}", flush=True)
    if reviews:
        print(f"\n{len(reviews)} cues sound different from the script to Whisper. Listen to each; spelling "
              "variants are fine. Re-render a real slip with --retake <scene>/<cue>, or reword it "
              "with a pronunciation entry.")
        for cue_id, speech in reviews:
            print(f"  {cue_id}: {'; '.join(speech.mismatch.differences(speech.heard))}")
    if problems:
        raise SystemExit("The recording's silence around its cues is wrong:\n  " + "\n  ".join(problems))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--topic", help="ID under _data/narrations; no hard-coded topic list")
    source.add_argument("--tour", help="ID under _data/studio_tours: a guided tour of Architecture Studio, "
                                       "rendered to the paths of its media block (see docs/architecture-studio-tour-audio.md)")
    parser.add_argument("--check", action="store_true", help="Validate the script without loading speech dependencies or writing audio")
    parser.add_argument("--model", help="Kokoro: path to kokoro.onnx")
    parser.add_argument("--voices", help="Kokoro: path to voices.bin")
    parser.add_argument("--server", default="http://127.0.0.1:8000", help="Drama 3: base URL of the sglang-omni server")
    parser.add_argument("--takes", type=int, default=3, help="Drama 3: most takes per cue; stops at one heard as written")
    parser.add_argument("--retake", nargs="*", default=[], metavar="SCENE/CUE",
                        help="Re-render these cues even when cached")
    parser.add_argument("--work-dir", help="Cue cache; default ~/.cache/sebook-narration/<topic> or studio-tour-<tour>")
    render(parser.parse_args())

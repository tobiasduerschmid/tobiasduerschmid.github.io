# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["PyYAML", "numpy", "scipy", "soundfile>=0.13", "pyloudnorm", "num2words", "mlx-whisper"]
# ///
"""Publish one interview's independent, transcript-checked Drama 3 recordings.

    uv run scripts/render_stakeholder_interview.py concert-cues
    uv run scripts/render_stakeholder_interview.py concert-cues --check
    uv run scripts/render_stakeholder_interview.py concert-cues --align-sentences
    uv run scripts/render_stakeholder_interview.py concert-cues --retake operator/intro
    uv run scripts/render_stakeholder_interview.py concert-cues --retake student/drama3-female6/desk-job

Forward the GPU service as described in docs/narration-format.md. Identical lines in the
same voice share a recording. A failed render leaves the previous manifest playable.
"""
import argparse
import hashlib
import io
import json
import re
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
CLIP_NAME = re.compile(r"[0-9a-f]{64}\.mp3")
RHYTHM_HZ = 25
RHYTHM_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_"


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def source_key(voice, text):
    """Identifies the caption a recording belongs to. The site plays a clip only while this matches."""
    return sha256((voice + "\n" + text).encode())


def take_key(voice, text, spoken=None):
    """Identifies a performance: the caption's voice and words, and how they are spoken when that differs."""
    return source_key(voice, text) if spoken in (None, text) else sha256("\n".join([voice, text, spoken]).encode())


def direction(words, where):
    """A delivery direction as Drama 3 reads it: the author's plain words in square brackets."""
    if not isinstance(words, str) or not words.strip() or re.search(r"[\[\]<>\n]", words):
        raise ValueError(f"{where} must be plain words for the voice, such as “curious, unhurried”")
    return f"[{words.strip()}] "


def directed(text, opening, phrasing, pronunciations, where):
    """The words as the voice is asked to perform them. Captions and transcripts keep `text`."""
    phrasing = phrasing or {}
    if not isinstance(phrasing, dict) or not all(isinstance(said, str) and said.strip() for said in phrasing.values()):
        raise ValueError(f"{where}: phrasing maps a phrase of the reply to the same words with directions")
    for phrase in phrasing:
        if text.count(phrase) != 1:
            raise ValueError(f"{where}: phrasing needs “{phrase}” exactly once in the reply")
    if phrasing:
        phrases = re.compile("|".join(re.escape(phrase) for phrase in sorted(phrasing, key=len, reverse=True)))
        text, placed = phrases.subn(lambda found: phrasing[found.group()], text)
        if placed != len(phrasing):
            raise ValueError(f"{where}: phrasing has phrases that overlap in the reply")
    start = "" if opening is None else direction(opening, f"{where}: delivery")
    return start + spoken_form(text, pronunciations)


def load_lines(scenario):
    """Each recording's key, voice and written words."""
    return [line[:3] for line in load_script(scenario)]


def load_script(scenario):
    """Expand each exchange into a cast reply and the interviewer readings offered on the site.

    Each entry is a recording's key, voice, written words, and those words as directed for the voice.
    """
    import yaml

    if not SLUG.fullmatch(scenario):
        raise ValueError(f"Invalid scenario ID {scenario!r}")
    source = ROOT / "_data/stakeholder_interviews" / f"{scenario}.yml"
    config = yaml.safe_load(source.read_text())
    if config["id"] != scenario:
        raise ValueError(f"{source}: scenario id must match filename")
    catalog = yaml.safe_load((ROOT / "_data/interview_student_voices.yml").read_text())
    student_voices = [option["id"] for option in catalog]
    if not student_voices or len(set(student_voices)) != len(student_voices):
        raise ValueError("The student voice catalog needs at least one voice and unique IDs")
    pronunciations = config.get("pronunciations") or {}
    lines = []

    def add(parts, voice, words, opening=None, phrasing=None):
        if not all(isinstance(part, str) and SLUG.fullmatch(part) for part in (*parts, voice)):
            raise ValueError(f"{source}: invalid voice or clip ID in {parts!r}")
        key = "/".join(parts)
        if not isinstance(words, str) or not words.strip():
            raise ValueError(f"{source}: {key} needs words to speak")
        lines.append((key, voice, words, directed(words, opening, phrasing, pronunciations, key)))

    opening = config.get("opening")
    if opening is not None:
        for beat in opening["beats"]:
            add(("opening", beat["id"]), opening["voice"], beat["text"])

    prompts = yaml.safe_load((ROOT / "_data/interview_prompts.yml").read_text())
    for prompt, label in prompts.items():
        for narrator in student_voices:
            add(("student", narrator, prompt), narrator, label)

    for person in config["stakeholders"]:
        actor, voice = person["id"], person["voice"]
        add((actor, "intro"), voice, person["intro"], person.get("introDelivery"), person.get("introPhrasing"))
        for turn in person["turns"]:
            turn_id = turn["id"]
            add((actor, turn_id), voice, turn["reply"], turn.get("delivery"), turn.get("phrasing"))
            for narrator in student_voices:
                add(("student", narrator, turn_id), narrator, turn["label"], turn.get("asking"))
    if len({line[0] for line in lines}) != len(lines):
        raise ValueError(f"{source}: duplicate clip key; use unique turn and stakeholder IDs")
    return lines


def spoken_form(text, pronunciations):
    """Respell words a voice would misread. Captions keep the written text."""
    for written in sorted(pronunciations, key=lambda phrase: (-len(phrase), phrase)):
        text = text.replace(written, pronunciations[written])
    return text


def load_delivery(scenario):
    """Read the recording settings shared by the renderer and manifest checks."""
    import yaml

    config = yaml.safe_load((ROOT / "_data/stakeholder_interviews" / f"{scenario}.yml").read_text())
    pace = float(config.get("pace", 1))
    if not 0.8 <= pace <= 1.4:
        raise ValueError(f"{scenario}: pace must lie between 0.8 and 1.4")
    rest = float(config.get("rest", 0))
    if not 0 <= rest <= 1:
        raise ValueError(f"{scenario}: rest must lie between 0 and 1 second")
    gain_db = float(config.get("speech_gain_db", 0))
    if not 0 <= gain_db <= 6:
        raise ValueError(f"{scenario}: speech_gain_db must lie between 0 and 6")
    paces = {person["voice"]: pace for person in config["stakeholders"]}
    return config.get("pronunciations") or {}, paces, rest, gain_db


def read_index(path):
    return json.loads(path.read_text()) if path.exists() else {}


def valid_clip(directory, name):
    if not name or not CLIP_NAME.fullmatch(name):
        return False
    destination = directory / name
    return destination.is_file() and sha256(destination.read_bytes()) == destination.stem


def replace_bytes(destination, data):
    destination.parent.mkdir(parents=True, exist_ok=True)
    sink = tempfile.NamedTemporaryFile(dir=destination.parent, delete=False)
    temporary = Path(sink.name)
    try:
        with sink:
            sink.write(data)
        temporary.chmod(0o644)
        temporary.replace(destination)
    finally:
        temporary.unlink(missing_ok=True)


def recording_takes(lines, spoken):
    """Each line's take key. `spoken` holds the lines whose performance differs from their words."""
    spoken = spoken or {}
    return {key: take_key(voice, text, spoken.get(key)) for key, voice, text in lines}


def published_takes(index):
    """Take keys of a published manifest. Manifests from before directed delivery list sources only."""
    return {**index["sources"], **index.get("takes", {})}


def validate_publication(lines, voices, directory, manifest, spoken=None):
    previous = read_index(manifest)
    if previous.get("version") != 1:
        raise ValueError(f"Missing or unsupported audio manifest: {manifest}")
    clips = previous["clips"]
    expected = {key for key, _, _ in lines}
    takes, recorded = recording_takes(lines, spoken), published_takes(previous)
    for key, voice, text in lines:
        if (previous["sources"].get(key) != source_key(voice, text) or recorded.get(key) != takes[key]
                or previous["voices"].get(voice) != voices[voice]
                or not valid_clip(directory, clips.get(key))):
            raise ValueError(f"Missing, stale, or damaged interview recording: {key}")
    if set(clips) != expected:
        raise ValueError(f"Retired interview recordings still listed: {sorted(set(clips) - expected)}")


def publish(lines, voices, directory, manifest, encode, retakes=(), spoken=None):
    previous = read_index(manifest)
    if previous.get("version") != 1:
        previous = {"clips": {}, "sources": {}, "voices": {}}
    sources = {key: source_key(voice, text) for key, voice, text in lines}
    takes = recording_takes(lines, spoken)
    unknown = set(retakes) - sources.keys()
    if unknown:
        raise ValueError(f"Unknown retake IDs: {sorted(unknown)}")
    retaken = {takes[key] for key in retakes}
    # Look up by voice, words and delivery so renaming a choice also reuses its take.
    recorded = published_takes(previous)
    old_files = {recorded[key]: name for key, name in previous["clips"].items()}
    rendered, clips = {}, {}
    for key, voice, text in lines:
        source = takes[key]
        if source not in rendered:
            name = old_files.get(source)
            if (source in retaken or previous["voices"].get(voice) != voices[voice]
                    or not valid_clip(directory, name)):
                encoded = encode(voice, text, key)
                name = sha256(encoded) + ".mp3"
                if not valid_clip(directory, name):
                    replace_bytes(directory / name, encoded)
            rendered[source] = name
        clips[key] = rendered[source]
    index = {"version": 1, "clips": clips, "sources": sources, "voices": voices}
    directed = {key: take for key, take in takes.items() if take != sources[key]}
    if directed:
        index["takes"] = directed
    # Timings belong to a recording and stay with it for as long as it is published.
    for timing in ("sentences", "words", "rhythm"):
        if timing in previous:
            index[timing] = {name: previous[timing][name] for name in set(clips.values()) & previous[timing].keys()}
    if index != previous:
        replace_bytes(manifest, (json.dumps(index, indent=2, sort_keys=True) + "\n").encode())


def speech_rhythm(samples):
    """One six-bit mouth opening cue every 40 ms, starting at the first decoded sample."""
    import numpy as np
    from scipy.signal import butter, sosfiltfilt
    from narration_speech.audio import RATE

    if not len(samples):
        return ""
    # Favor vowel energy over rumble and sibilants. The filter and the
    # overlapping windows are centered so neither delays a syllable.
    band = butter(2, (170, 2800), btype="bandpass", fs=RATE, output="sos")
    voice = sosfiltfilt(band, samples, padlen=0)
    hop = RATE // RHYTHM_HZ
    padded = np.pad(voice, (hop, hop - 1))
    frames = np.lib.stride_tricks.sliding_window_view(padded, 2 * hop)[::hop]
    rms = np.sqrt(np.average(frames ** 2, axis=1, weights=np.hanning(2 * hop)))

    # Ignore isolated peaks when leveling the take. Leave quiet room tone
    # at zero and compress the remaining range to retain soft syllables.
    peak = max(.02, np.percentile(rms, 97))
    floor = max(.002, .025 * peak)
    strength = np.sqrt(np.clip((rms - floor) / (peak - floor), 0, 1))
    return "".join(RHYTHM_ALPHABET[i] for i in np.rint(63 * strength).astype(int))


def align_published(lines, directory, manifest, pronunciations):
    """Time sentences and match each speaking face to its recorded words and syllables."""
    from narration_speech.audio import decode
    from narration_speech.sentences import heard_words, match_sentences, match_words, sentences

    index = read_index(manifest)
    timings, marks = index.setdefault("sentences", {}), index.setdefault("words", {})
    rhythm = index.setdefault("rhythm", {})
    known = len(timings) + len(marks) + len(rhythm)
    for key, _, text in lines:
        name = index["clips"][key]
        parts = [(spoken_form(line, pronunciations), end) for line, end in sentences(text)]
        wants_sentences = name not in timings and len(parts) >= 2
        # Faces follow the cast word by word. A student's question and the briefing have no face.
        cast = not key.startswith(("student/", "opening/"))
        if cast and name not in rhythm:
            rhythm[name] = speech_rhythm(decode((directory / name).read_bytes()))
        wants_words = cast and name not in marks
        if not (wants_sentences or wants_words):
            continue
        heard = heard_words(directory / name)
        if wants_sentences:
            timings[name] = match_sentences(parts, heard)
            print(f"{key}: {len(timings[name])}/{len(parts)} sentences aligned", flush=True)
        if wants_words:
            marks[name] = match_words(text, heard)
    if len(timings) + len(marks) + len(rhythm) != known:
        replace_bytes(manifest, (json.dumps(index, indent=2, sort_keys=True) + "\n").encode())


def main():
    from narration_speech.audio import PEAK_CEILING, quicken, rest, write_mp3
    from narration_speech.cache import cue_speech
    from narration_speech.voices import open_speaker, registered_voice

    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("scenario", help="YAML filename in _data/stakeholder_interviews without its extension")
    parser.add_argument("--server", default="http://127.0.0.1:8000")
    parser.add_argument("--takes", type=int, default=3)
    parser.add_argument("--retake", action="append", default=[], metavar="CLIP_KEY")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Verify published files without starting a synthesis")
    mode.add_argument("--align-sentences", action="store_true", help="Time existing recordings without starting a synthesis")
    parser.add_argument("--work-dir", type=Path, default=Path.home() / ".cache/sebook-narration/interviews")
    args = parser.parse_args()
    script = load_script(args.scenario)
    lines = [line[:3] for line in script]
    spoken = {key: said for key, _, _, said in script}
    pronunciations, paces, silence, gain_db = load_delivery(args.scenario)
    speakers = {}
    for voice in sorted({voice for _, voice, _ in lines}):
        if not registered_voice(voice):
            parser.error(f"Unknown registered Drama 3 voice {voice!r}")
        speakers[voice] = open_speaker(voice, 1, server=args.server, takes=args.takes)
    # A delivery change needs a new encoding of the same take.
    identities = {voice: actor.identity + (f"@pace{paces[voice]:g}/2" if paces.get(voice, 1) != 1 else "")
                  + (f"@rest{silence:g}" if silence else "")
                  + (f"@gain{gain_db:g}" if gain_db else "") for voice, actor in speakers.items()}
    media = ROOT / "assets/stakeholder-interviews/speech"
    manifest = ROOT / "_data/stakeholder_interview_audio" / f"{args.scenario}.json"
    if not (args.check or args.align_sentences):
        args.work_dir.mkdir(parents=True, exist_ok=True)
        retaken = {take_key(voice, text, spoken[key]) for key, voice, text in lines if key in args.retake}

        def encode(voice, text, key):
            speech = cue_speech(speakers[voice], args.work_dir, spoken[key], text,
                                take_key(voice, text, spoken[key]) in retaken)
            if speech.needs_review:
                print(f"Review {key}: {', '.join(speech.mismatch.differences(speech.heard))}", flush=True)
            data = io.BytesIO()
            samples = quicken(rest(speech.samples, silence), paces.get(voice, 1))
            if gain_db:
                peak = float(abs(samples).max())
                if peak:
                    gain = min(10 ** (gain_db / 20), PEAK_CEILING / peak)
                    samples = samples * gain
            write_mp3(data, samples)
            print(f"Encoded {key}", flush=True)
            return data.getvalue()

        publish(lines, identities, media, manifest, encode, args.retake, spoken)
    validate_publication(lines, identities, media, manifest, spoken)
    if not args.check:
        align_published(lines, media, manifest, pronunciations)
    print(f"{args.scenario}: verified {len(lines)} spoken entries")


if __name__ == "__main__":
    main()

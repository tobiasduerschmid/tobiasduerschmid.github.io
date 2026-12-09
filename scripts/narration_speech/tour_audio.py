"""The silence a guided tour's recording keeps around every cue, and its timing against the MP3 as a browser hears it.

A tour plays its recording one cue at a time: it seeks to a cue's `start` and stops at a position a little after its
`speech_end`. Each cue's stretch therefore starts with a lead of silence and ends with a guard of silence, and its
times must be those of the decoded MP3. An MP3 without a gapless header decodes later than the samples it was made
from (the encoder and decoder delay, about 46 ms at 24 kHz), and browsers do not remove that delay either.
"""
import numpy as np

from .audio import RATE

# Quieter than this, a 10 ms frame counts as silence: well below speech, well above the MP3's noise in silence.
SILENCE_DB = -60.0
FRAME = RATE // 100


def decode_file(path):
    """The file's samples as mono float32 at RATE, as a browser decodes them."""
    from .audio import decode

    return decode(path.read_bytes())


def codec_delay(decoded, written, search=0.25):
    """Seconds `decoded` (the MP3) runs behind `written` (the samples it was encoded from)."""
    loud = np.flatnonzero(np.abs(written) > 0.05)
    if not len(loud):
        return 0.0
    first = max(0, loud[0] - RATE // 10)
    window = written[first:first + 2 * RATE]
    reach = int(search * RATE)
    scores = [float(np.dot(decoded[first + shift:first + shift + len(window)], window))
              if first + shift + len(window) <= len(decoded) else -np.inf for shift in range(reach)]
    return int(np.argmax(scores)) / RATE


def shift_timing(scenes, seconds):
    """Move every time in a timing file's scenes by `seconds`; word times stay relative to their cue's start."""
    for scene in scenes:
        for key in ("start", "end"):
            scene[key] += seconds
        for cue in scene["cues"]:
            for key in ("start", "speech_end", "end"):
                cue[key] += seconds


def _frame_db(samples, begin, end):
    """The loudest 10 ms frame in [begin, end) seconds, in dBFS."""
    piece = samples[max(0, round(begin * RATE)):max(0, round(end * RATE))]
    frames = len(piece) // FRAME
    if not frames:
        return -np.inf
    rms = np.sqrt(np.mean(piece[:frames * FRAME].reshape(frames, FRAME) ** 2, axis=1))
    return float(20 * np.log10(rms.max() + 1e-12))


def gap_problems(decoded, scenes, lead, guard):
    """What breaks the silence around the cues of `scenes` in `decoded`: one readable line per fault.

    Every cue's sound must end by its `speech_end`; from there to its `end`, at least `guard` seconds, it must be
    silent; and the first part of its `lead`, from `start`, must be silent too, so a seek never clips its first word.
    """
    problems = []
    for scene in scenes:
        for cue in scene["cues"]:
            name = f"{scene['id']}/{cue['id']}"
            if cue["end"] - cue["speech_end"] < guard - 0.01:
                problems.append(f"{name}: {cue['end'] - cue['speech_end']:.2f} s of guard after the speech, not {guard}")
            loudest = _frame_db(decoded, cue["speech_end"], cue["end"])
            if loudest > SILENCE_DB:
                problems.append(f"{name}: sound after speech_end ({loudest:.0f} dBFS)")
            loudest = _frame_db(decoded, cue["start"], cue["start"] + lead * 0.8)
            if loudest > SILENCE_DB:
                problems.append(f"{name}: sound in the lead before the first word ({loudest:.0f} dBFS)")
    return problems

"""Tests for the silence a guided tour's recording keeps around its cues (scripts/narration_speech/tour_audio.py).

Run: uv run --no-project -p 3.12 --with pytest --with numpy --with scipy --with soundfile \
       pytest scripts/tests/test_tour_audio.py
"""
import sys
from pathlib import Path

import pytest

np = pytest.importorskip("numpy")
pytest.importorskip("soundfile")
pytest.importorskip("scipy")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from narration_speech.audio import RATE, write_mp3  # noqa: E402
from narration_speech.tour_audio import codec_delay, decode_file, gap_problems, shift_timing  # noqa: E402

LEAD, GUARD = 0.15, 2.0


def tone(seconds, frequency=220.0):
    """A voiced sound that runs at full level to its last sample, as a clip trimmed tight would."""
    t = np.arange(round(seconds * RATE)) / RATE
    return (0.3 * np.sin(2 * np.pi * frequency * t)).astype("float32")


def recording(tmp_path, guard=GUARD):
    """Two cues laid out as the renderer does (lead, speech, guard), written as MP3, with their timing."""
    frames, scenes, at = [], [{"id": "step", "start": 0.0, "cues": []}], 0
    for index, length in enumerate((1.0, 1.4)):
        lead, speech, rest = np.zeros(round(LEAD * RATE), "float32"), tone(length, 220 + 110 * index), np.zeros(round(guard * RATE), "float32")
        frames += [lead, speech, rest]
        start = at / RATE
        at += len(lead) + len(speech)
        speech_end = at / RATE
        at += len(rest)
        scenes[0]["cues"].append({"id": f"cue-{index}", "start": start, "speech_end": speech_end, "end": at / RATE})
    scenes[0]["end"] = at / RATE
    written = np.concatenate(frames)
    path = tmp_path / "tour.mp3"
    write_mp3(path, written)
    return decode_file(path), written, scenes


def test_the_mp3_decodes_later_than_its_samples_and_the_timing_follows_it(tmp_path):
    decoded, written, scenes = recording(tmp_path)
    delay = codec_delay(decoded, written)
    assert 0.03 < delay < 0.08, "an MP3 without a gapless header starts its sound about 46 ms late"
    unshifted = gap_problems(decoded, scenes, LEAD, GUARD)
    assert any("sound after speech_end" in problem for problem in unshifted), unshifted
    shift_timing(scenes, delay)
    assert gap_problems(decoded, scenes, LEAD, GUARD) == []


def test_a_short_guard_is_reported_by_cue(tmp_path):
    decoded, written, scenes = recording(tmp_path, guard=0.55)
    shift_timing(scenes, codec_delay(decoded, written))
    problems = gap_problems(decoded, scenes, LEAD, GUARD)
    assert problems[0].startswith("step/cue-0: 0.55 s of guard after the speech")


def test_a_cue_whose_start_is_on_its_first_word_is_reported(tmp_path):
    decoded, written, scenes = recording(tmp_path)
    shift_timing(scenes, codec_delay(decoded, written))
    scenes[0]["cues"][1]["start"] += LEAD
    problems = gap_problems(decoded, scenes, LEAD, GUARD)
    assert len(problems) == 1 and problems[0].startswith("step/cue-1: sound in the lead before the first word"), problems

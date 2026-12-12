"""The publishing contract for a branching interview, independent of a GPU or codec."""
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from narration_speech.sentences import match_sentences, sentences
from render_stakeholder_interview import publish, validate_publication


def speech_lines():
    return [
        ("coordinator/intro", "cast-a", "Welcome."),
        ("coordinator/confirm", "cast-a", "Welcome."),
        ("operator/intro", "cast-b", "Welcome."),
    ]


def encode(voice, words, key):
    return (voice + " says " + words).encode()


VOICES = {"cast-a": "reference A", "cast-b": "reference B"}


def test_sentence_boundaries_follow_the_recording_and_keep_the_written_punctuation():
    pytest.importorskip("num2words")
    text = 'Wait 15 seconds. “Did you hear that?” Then try again.'
    transcript = ["Wait", "fifteen", "seconds", "Did", "you", "hear", "that", "Then", "try", "again"]
    times = [.1, .2, .55, 2.4, 2.55, 2.7, 2.9, 4.3, 4.5, 4.8]
    heard = [{"word": word, "start": time} for word, time in zip(transcript, times)]
    assert match_sentences(list(sentences(text)), heard) == [
        [len("Wait 15 seconds."), .1],
        [len('Wait 15 seconds. “Did you hear that?”'), 2.4],
        [len(text), 4.3],
    ]
    assert match_sentences(list(sentences(text)), heard[:3]) == []


def test_word_marks_follow_the_recording_and_skip_words_it_spells_differently():
    pytest.importorskip("num2words")
    from narration_speech.sentences import match_words

    text = "Ugh. Okay. I would've waited, honestly."
    said = [("Ugh", 0.2, 0.5), ("Okay", 0.9, 1.3), ("I", 2.0, 2.1), ("would", 2.1, 2.3), ("have", 2.3, 2.4),
            ("waited", 2.4, 2.9), ("honestly", 3.6, 4.2)]
    heard = [{"word": word, "start": start, "end": end} for word, start, end in said]
    assert match_words(text, heard) == [
        [0, 0.2, 0.5], [5, 0.9, 1.3], [11, 2.0, 2.1], [22, 2.4, 2.9], [30, 3.6, 4.2]]
    assert match_words(text, []) == []


def test_same_spoken_line_shares_one_clip_but_keeps_each_choice_and_voice(tmp_path):
    directory, manifest = tmp_path / "media", tmp_path / "scenario.json"
    calls = []

    def record(voice, words, key):
        calls.append((voice, words))
        return encode(voice, words, key)

    publish(speech_lines(), VOICES, directory, manifest, record)
    clips = json.loads(manifest.read_text())["clips"]
    assert calls == [("cast-a", "Welcome."), ("cast-b", "Welcome.")]
    assert clips["coordinator/intro"] == clips["coordinator/confirm"]
    assert clips["coordinator/intro"] != clips["operator/intro"]
    publish(speech_lines(), VOICES, directory, manifest, record)
    assert len(calls) == 2


def test_failed_new_line_keeps_previous_publication_playable(tmp_path):
    directory, manifest = tmp_path / "media", tmp_path / "scenario.json"
    original = speech_lines()
    publish(original, VOICES, directory, manifest, encode)
    original_index = manifest.read_bytes()
    updated = original + [("operator/example", "cast-b", "A different answer.")]

    def offline(*args):
        raise ConnectionError("GPU offline")

    with pytest.raises(ConnectionError):
        publish(updated, VOICES, directory, manifest, offline)
    assert manifest.read_bytes() == original_index
    validate_publication(original, VOICES, directory, manifest)
    with pytest.raises(ValueError, match="operator/example"):
        validate_publication(updated, VOICES, directory, manifest)


def test_changed_speech_and_damaged_files_are_detected_and_repaired(tmp_path):
    directory, manifest = tmp_path / "media", tmp_path / "scenario.json"
    lines = speech_lines()
    publish(lines, VOICES, directory, manifest, encode)
    published = json.loads(manifest.read_text())["clips"]
    (directory / published["operator/intro"]).write_bytes(b"damaged")
    with pytest.raises(ValueError, match="operator/intro"):
        validate_publication(lines, VOICES, directory, manifest)
    lines[0] = ("coordinator/intro", "cast-a", "Good evening.")
    publish(lines, VOICES, directory, manifest, encode)
    validate_publication(lines, VOICES, directory, manifest)
    repaired = json.loads(manifest.read_text())["clips"]
    assert (directory / repaired["operator/intro"]).read_bytes() == encode("cast-b", "Welcome.", "")
    assert (directory / repaired["coordinator/intro"]).read_bytes() == encode("cast-a", "Good evening.", "")


def test_retaking_an_alias_refreshes_every_use_and_preserves_other_voices(tmp_path):
    directory, manifest = tmp_path / "media", tmp_path / "scenario.json"
    lines = speech_lines()
    publish(lines, VOICES, directory, manifest, encode)
    old = json.loads(manifest.read_text())["clips"]
    publish(lines, VOICES, directory, manifest, lambda *args: b"new take", retakes=["coordinator/confirm"])
    new = json.loads(manifest.read_text())["clips"]
    assert new["coordinator/intro"] == new["coordinator/confirm"] != old["coordinator/intro"]
    assert new["operator/intro"] == old["operator/intro"]
    assert (directory / old["coordinator/intro"]).is_file()


def test_spoken_turns_separate_student_questions_from_stakeholder_replies(tmp_path, monkeypatch):
    import render_stakeholder_interview as renderer

    data = tmp_path / "_data"
    scenarios = data / "stakeholder_interviews"
    scenarios.mkdir(parents=True)
    (data / "interview_student_voices.yml").write_text(
        "- {id: narrator-one, label: One}\n- {id: narrator-two, label: Two}\n"
    )
    (data / "interview_prompts.yml").write_text("intro: Hi\nrepeat: Would you repeat that?\n")
    (scenarios / "transfer.yml").write_text("""
id: transfer
opening:
  voice: guide-voice
  beats:
    - {id: arrival, title: At the station, text: The gallery opens at four.}
stakeholders:
  - id: curator
    voice: curator-voice
    intro: I'm finding my notes.
    turns:
      - id: timeline
        label: When did it arrive?
        reply: The clock had already struck four.
""")
    monkeypatch.setattr(renderer, "ROOT", tmp_path)
    assert set(renderer.load_lines("transfer")) == {
        ("opening/arrival", "guide-voice", "The gallery opens at four."),
        ("student/narrator-one/intro", "narrator-one", "Hi"),
        ("student/narrator-two/intro", "narrator-two", "Hi"),
        ("student/narrator-one/repeat", "narrator-one", "Would you repeat that?"),
        ("student/narrator-two/repeat", "narrator-two", "Would you repeat that?"),
        ("curator/intro", "curator-voice", "I'm finding my notes."),
        ("curator/timeline", "curator-voice", "The clock had already struck four."),
        ("student/narrator-one/timeline", "narrator-one", "When did it arrive?"),
        ("student/narrator-two/timeline", "narrator-two", "When did it arrive?"),
    }


def test_concert_cast_has_distinct_synthetic_voices_outside_student_defaults():
    import yaml
    from render_stakeholder_interview import ROOT

    data = ROOT / "_data"
    scenario = yaml.safe_load((data / "stakeholder_interviews/concert-cues.yml").read_text())
    cast = [person["voice"] for person in scenario["stakeholders"]]
    audience = {entry["id"] for entry in yaml.safe_load((data / "interview_student_voices.yml").read_text())}
    assert set(cast).isdisjoint(audience)
    assert len(set(cast)) == len(cast)
    for voice in set(cast) | audience:
        registry = ROOT / "scripts/narration_speech/voices" / voice
        profile = json.loads((registry / "voice.json").read_text())
        assert profile["engine"] == "drama3"
        assert (registry / profile["reference_audio"]).stat().st_size > 0


DIRECTED = """
id: transfer
pronunciations: {to read: to reed}
stakeholders:
  - id: curator
    voice: curator-voice
    intro: I'm finding my notes.
    introDelivery: flustered, apologetic
    turns:
      - id: timeline
        label: When did it arrive?
        asking: curious, unhurried
        reply: The clock had already struck four. I had nothing to read.
        delivery: weary, matter-of-fact
        phrasing:
          already: <emphasis>already</emphasis>
          I had nothing: "[sighs] I had nothing"
      - id: plain
        label: And then?
        reply: Then we went home.
"""


def directed_scenario(tmp_path, monkeypatch, source=DIRECTED):
    import render_stakeholder_interview as renderer

    data = tmp_path / "_data"
    (data / "stakeholder_interviews").mkdir(parents=True)
    (data / "interview_student_voices.yml").write_text("- {id: narrator-one, label: One}\n")
    (data / "interview_prompts.yml").write_text("intro: Hi\n")
    (data / "stakeholder_interviews/transfer.yml").write_text(source)
    monkeypatch.setattr(renderer, "ROOT", tmp_path)
    return renderer


def test_a_turn_directs_how_its_question_and_reply_are_spoken_while_captions_keep_the_words(tmp_path, monkeypatch):
    renderer = directed_scenario(tmp_path, monkeypatch)
    script = {key: (written, spoken) for key, _, written, spoken in renderer.load_script("transfer")}
    assert script["curator/intro"] == ("I'm finding my notes.", "[flustered, apologetic] I'm finding my notes.")
    assert script["student/narrator-one/timeline"] == ("When did it arrive?", "[curious, unhurried] When did it arrive?")
    assert script["curator/timeline"] == (
        "The clock had already struck four. I had nothing to read.",
        "[weary, matter-of-fact] The clock had <emphasis>already</emphasis> struck four. [sighs] I had nothing to reed.")
    assert script["curator/plain"] == ("Then we went home.", "Then we went home.")
    assert script["student/narrator-one/intro"] == ("Hi", "Hi")


@pytest.mark.parametrize("old, new, complaint", [
    ("already: <emphasis>already</emphasis>", "five: <emphasis>five</emphasis>", "timeline.*five"),
    ("I had nothing:", "had:", "timeline.*had"),
    ("delivery: weary, matter-of-fact", "delivery: '[weary]'", "timeline.*delivery"),
])
def test_a_direction_that_cannot_be_placed_stops_the_render_and_names_the_turn(tmp_path, monkeypatch, old, new, complaint):
    assert old in DIRECTED
    renderer = directed_scenario(tmp_path, monkeypatch, DIRECTED.replace(old, new))
    with pytest.raises(ValueError, match=complaint):
        renderer.load_script("transfer")


def test_changing_only_how_a_line_is_spoken_records_it_again(tmp_path):
    directory, manifest = tmp_path / "media", tmp_path / "scenario.json"
    lines, takes = speech_lines(), []

    def record(voice, words, key):
        takes.append(key)
        return (voice + " take " + str(len(takes))).encode()

    publish(lines, VOICES, directory, manifest, record)
    spoken = {"operator/intro": "[warm] Welcome."}
    with pytest.raises(ValueError, match="operator/intro"):
        validate_publication(lines, VOICES, directory, manifest, spoken)
    publish(lines, VOICES, directory, manifest, record, spoken=spoken)
    assert takes == ["coordinator/intro", "operator/intro", "operator/intro"]
    validate_publication(lines, VOICES, directory, manifest, spoken)
    publish(lines, VOICES, directory, manifest, record, spoken=spoken)
    assert len(takes) == 3
    # The site matches a clip to its caption by voice and words alone, whatever the delivery.
    from render_stakeholder_interview import source_key
    assert json.loads(manifest.read_text())["sources"]["operator/intro"] == source_key("cast-b", "Welcome.")


def test_a_respelling_changes_what_is_spoken_and_longer_phrases_win():
    from render_stakeholder_interview import spoken_form

    respell = {"read": "reed", "has read": "has red"}
    assert spoken_form("Noor has read it. I would just read.", respell) == "Noor has red it. I would just reed."
    assert spoken_form("Nothing to respell.", respell) == "Nothing to respell."


def test_rhythm_follows_syllables_without_delaying_them_or_opening_for_hiss():
    import numpy as np
    from narration_speech.audio import RATE
    from render_stakeholder_interview import speech_rhythm

    time = np.arange(RATE) / RATE

    def pulse(center, frequency):
        envelope = np.maximum(0, 1 - abs(time - center) / .07)
        return envelope * np.sin(2 * np.pi * frequency * time)

    samples = .15 * pulse(.16, 480) + .04 * pulse(.48, 480) + .15 * pulse(.80, 7000)
    alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_"
    levels = [alphabet.index(char) for char in speech_rhythm(samples)]
    assert len(levels) == 25
    assert levels.index(max(levels)) == 4
    assert levels[4] >= 50
    assert 15 < levels[12] < levels[4]
    assert levels[20] < 8
    assert speech_rhythm(np.zeros(RATE + 1)) == "0" * 26
    assert speech_rhythm(np.empty(0)) == ""


def test_alignment_adds_rhythm_only_for_cast_and_retakes_drop_only_replaced_cues(tmp_path, monkeypatch):
    import numpy as np
    from narration_speech import audio
    from render_stakeholder_interview import align_published

    directory, manifest = tmp_path / "media", tmp_path / "scenario.json"
    lines = speech_lines() + [("student/ask", "cast-a", "Where?"), ("opening/start", "cast-b", "Today.")]
    publish(lines, VOICES, directory, manifest, encode)
    index = json.loads(manifest.read_text())
    coordinator = index["clips"]["coordinator/intro"]
    operator = index["clips"]["operator/intro"]
    index["words"] = {name: [[0, 0, .4]] for name in (coordinator, operator)}
    manifest.write_text(json.dumps(index))
    monkeypatch.setattr(audio, "decode", lambda data: np.zeros(audio.RATE * 2 // 5))

    align_published(lines, directory, manifest, {})
    assert json.loads(manifest.read_text())["rhythm"] == {coordinator: "0" * 10, operator: "0" * 10}
    publish(lines, VOICES, directory, manifest, lambda *args: b"new take", retakes=["coordinator/confirm"])
    assert json.loads(manifest.read_text())["rhythm"] == {operator: "0" * 10}


def test_a_faster_pace_shortens_the_recording_and_keeps_its_pitch():
    import numpy as np
    from narration_speech.audio import RATE, quicken

    tone = np.sin(2 * np.pi * 220 * np.arange(RATE * 2) / RATE).astype("float32")
    faster = quicken(tone, 1.25)
    spoken = round(len(tone) / 1.25)
    assert spoken < len(faster) <= spoken + RATE // 5
    ending = faster[spoken - RATE // 25:spoken - RATE // 100]
    assert np.sqrt(np.mean(ending ** 2)) > 0.6, "the final syllable keeps its full level"
    assert np.abs(faster[spoken + RATE // 20:]).max() < 0.01, "then silence"
    middle = faster[RATE // 4:RATE]
    spectrum = np.abs(np.fft.rfft(middle))
    assert abs(np.argmax(spectrum) * RATE / len(middle) - 220) < 3
    assert np.array_equal(quicken(tone, 1), tone)


def test_a_rest_lets_the_last_word_die_away_into_silence():
    import numpy as np
    from narration_speech.audio import RATE, rest

    tone = np.sin(2 * np.pi * 220 * np.arange(RATE) / RATE).astype("float32")
    rested = rest(tone, 0.25)
    assert len(rested) == len(tone) + RATE // 4
    assert np.array_equal(rested[:len(tone) - RATE // 20], tone[:len(tone) - RATE // 20]), "the words are untouched"
    assert abs(rested[len(tone) - 2]) < 0.01, "a take that stops mid-sound fades instead of clicking"
    assert not rested[len(tone):].any()
    assert np.array_equal(rest(tone, 0), tone)

"""Pauses the aligner hides in a word, and words it puts in the wrong place."""
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from voidbound_voice_onsets import RATE, moved, with_pauses


def spoken(*stretches, seconds=1.):
    """A voice that hums only in the given stretches of seconds."""
    at = np.arange(round(seconds * RATE)) / RATE
    hum = .3 * np.sin(2 * np.pi * 150 * at) + .1 * np.sin(2 * np.pi * 900 * at)
    return hum * sum((at >= start) & (at < end) for start, end in stretches)


def test_a_pause_before_a_word_is_not_part_of_its_vowel():
    track, starts = with_pauses('10M 30AE 60N', {'and': 30}, spoken((.1, .3), (.5, .9)))
    sounds = track.split()
    assert [sound.lstrip('0123456789') for sound in sounds] == ['M', 'SP', 'AE', 'N']
    assert int(sounds[2][:-2]) == pytest.approx(50, abs=2)
    assert starts['and'] == int(sounds[2][:-2])


def test_a_known_silence_only_gets_longer():
    track, starts = with_pauses('0SIL 30AE 60N', {'and': 30}, spoken((.5, .9)))
    assert [sound.lstrip('0123456789') for sound in track.split()] == ['SIL', 'AE', 'N']
    assert starts['and'] == pytest.approx(50, abs=2)


def test_a_pause_that_begins_in_the_vowel_before_it_is_found():
    # "for|ever": the first vowel ends early, and the second begins at once.
    voice = spoken((.1, .42), (.56, .9))
    sounds = with_pauses('10M 30ER 52EH 70V', {}, voice)[0].split()
    assert [sound.lstrip('0123456789') for sound in sounds] == ['M', 'ER', 'SP', 'EH', 'V']
    assert int(sounds[2][:-2]) == pytest.approx(42, abs=3)


def test_a_silence_too_short_to_end_a_phrase_still_does_not():
    track, _ = with_pauses('0M 30SIL 38AE 60N', {}, spoken((0, .3), (.5, .9)))
    assert [sound.lstrip('0123456789') for sound in track.split()] == ['M', 'SP', 'AE', 'N']


def test_a_word_that_sounds_from_its_start_stays_as_it_is():
    voice = spoken((.1, .9))
    assert with_pauses('10M 30AE 60N', {'and': 30}, voice) == ('10M 30AE 60N', {'and': 30})


def test_the_hole_of_a_stop_is_no_pause():
    voice = spoken((.1, .3), (.42, .9))
    assert with_pauses('10M 30T 45AE 60N', {}, voice)[0] == '10M 30T 45AE 60N'


def test_the_breath_after_a_stop_is_no_pause():
    # The W of "twelve" begins in the breath of the T, before the voice does.
    voice = spoken((.1, .3), (.52, .9))
    assert with_pauses('10M 30T 40W 60EH', {}, voice)[0] == '10M 30T 40W 60EH'


def test_a_corrected_word_takes_the_place_that_was_heard():
    track, starts = moved('10W 40AH 43P 51SIL 86AY', {'up': 40, 'i': 86}, {'up': '54AH 77P 80SIL'})
    assert track == '10W 54AH 77P 80SIL 86AY'
    assert starts == {'up': 54, 'i': 86}


@pytest.mark.parametrize('track', ['10W 40AE 43P 51SIL', '10W 140AH 143P 151SIL'])
def test_a_correction_for_another_recording_is_refused(track):
    start = int(track.split()[1][:-2])
    with pytest.raises(ValueError, match='up'):
        moved(track, {'up': start}, {'up': '54AH 77P 80SIL'})

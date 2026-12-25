"""How an acted line of the film is cut, and which take of it is chosen."""
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from narration_speech.audio import RATE
from voidbound_feelings import MEASURES, carries, sentence_times
from voidbound_mix import close_breaths, close_ends, close_gaps


def tone(seconds, loud=.2):
    return (loud * np.sin(2 * np.pi * 220 * np.arange(round(seconds * RATE)) / RATE)).astype('float32')


def still(seconds):
    return np.zeros(round(seconds * RATE), 'float32')


def length(samples):
    return len(samples) / RATE


def test_the_ends_of_a_take_keep_a_short_silence():
    assert length(close_ends(np.concatenate([still(.6), tone(1), still(.9)]))) == pytest.approx(1.2, abs=.03)


def test_a_take_without_a_sound_stays_as_it_is():
    np.testing.assert_array_equal(close_ends(still(.5)), still(.5))


def test_a_long_breath_between_two_words_gets_shorter_but_its_end_stays():
    breath = tone(.4, .01)
    take = np.concatenate([tone(1), still(.4), breath, still(.4), breath, still(.2), tone(1)])
    cut = close_breaths(take, [['one', 0, 1], ['two', 2.8, 3.8]], most=.5)
    assert length(cut) == pytest.approx(2.5, abs=.08)
    np.testing.assert_allclose(cut[-round(1.3 * RATE):], take[-round(1.3 * RATE):])


def test_words_that_follow_each_other_are_not_touched():
    take = np.concatenate([tone(1), still(.3), tone(1)])
    np.testing.assert_array_equal(close_breaths(take, [['one', 0, 1], ['two', 1.3, 2.3]]), take)


def test_a_pause_stays_up_to_the_longest_that_a_line_allows():
    take = np.concatenate([tone(1), still(.8), tone(1)])
    assert length(close_gaps(take, .27, .25)) == pytest.approx(2.25, abs=.03)
    assert length(close_gaps(take, .92, .9)) == pytest.approx(2.8, abs=.03)


def test_a_sentence_ends_with_its_last_word_even_if_a_number_is_heard_as_one():
    heard = [['It', 0, .2], ['stops', .2, .6], ['at', .6, .7], ['157.', .7, 1.8], ['Then', 2.4, 2.6], ['again.', 2.6, 3.]]
    first, second = sentence_times('It stops at one fifty-seven. Then again.', heard, 3.2)
    assert second == (2.4, 3.2)
    assert first == (0, 1.8)


USUAL = tuple((0., 1.) for _ in MEASURES)


def spoken(**far):
    return {**dict.fromkeys(MEASURES, 0.), **far}


def test_longing_wants_the_slow_and_quiet_take_and_joy_the_quick_and_bright_one():
    slow, quick = spoken(rate=-1.5, loud=-1, clear=-1), spoken(rate=1, pitch=1.5, span=1.5, loud=.5)
    assert carries([slow], ['longing'], USUAL) > 0 > carries([quick], ['longing'], USUAL)
    assert carries([quick], ['spark'], USUAL) > 0 > carries([slow], ['spark'], USUAL)


def test_a_plain_sentence_is_best_in_the_usual_voice():
    assert carries([spoken()], ['plain'], USUAL) > carries([spoken(rate=2, pitch=2)], ['plain'], USUAL)


def test_a_take_with_a_lost_sentence_never_wins():
    assert carries([spoken(rate=-2), None], ['longing', 'plain'], USUAL) < carries([spoken(rate=2)] * 2, ['longing', 'plain'], USUAL)

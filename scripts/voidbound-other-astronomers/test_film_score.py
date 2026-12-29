"""Continuity of the Clip 4 score with synthetic timing markers, no recordings required."""
import unittest

import numpy as np

from film_score import RATE, arrange, crossfade, mix_for_dialogue, sample


def silence(seconds):
    return np.zeros((sample(seconds), 2), dtype=np.float32)


class TestFilmScore(unittest.TestCase):
    def test_dive_and_flight_each_keep_one_performance_in_stereo_at_recorded_speed(self):
        # Follow a unique signal across both sides of each cut. A splice can
        # have perfectly smooth levels while still jumping to the wrong bar.
        original = silence(382.44)
        random = np.random.default_rng(4)
        windows = [(72, 53.906, 34), (307.6, 300.7564375, 37)]
        for _, source, length in windows:
            part = original[sample(source):sample(source) + sample(length)]
            part[:] = random.uniform(-.1, .1, part.shape)
        music = arrange(original, silence(31), silence(387.74))
        self.assertEqual(music.shape, (sample(387.09), 2))
        for at, source, length in windows:
            with self.subTest(film_time=at):
                np.testing.assert_array_equal(
                    music[sample(at):sample(at) + sample(length)],
                    original[sample(source):sample(source) + sample(length)])

    def test_engine_and_first_weld_accents_follow_the_picture_once_each(self):
        accents = silence(387.74)
        accents[sample(325.542), 0] = .25
        accents[sample(335.871), 1] = .5
        music = arrange(silence(382.44), silence(31), accents)
        self.assertEqual(np.count_nonzero(music), 2)
        self.assertEqual(music[sample(318.967), 0], .25)
        self.assertEqual(music[sample(335.221), 1], .5)

    def test_overlapping_the_same_held_note_does_not_make_it_louder(self):
        wave = np.sin(2 * np.pi * 330 * np.arange(RATE) / RATE)
        stereo = np.column_stack((wave, wave * .7)).astype(np.float32)
        np.testing.assert_allclose(crossfade(stereo, stereo), stereo, atol=1e-6)
        quiet = np.zeros_like(stereo)
        np.testing.assert_array_equal(crossfade(quiet, quiet), quiet)

    def test_a_steady_source_does_not_pump_between_sentences_or_numbers(self):
        # Measure the change a listener hears on a held sound. Leave out the
        # opening balance between the plucked strings and the incoming flute.
        held = np.broadcast_to(np.float32([.2, .2]), (sample(155), 2))
        level = mix_for_dialogue(held)[sample(22):, 0]
        db = 20 * np.log10(level.reshape(-1, RATE))
        self.assertLess(np.ptp(db, axis=1).max(), .75)
        for start, end in ((82, 93), (135, 145)):
            with self.subTest(film_time=start):
                self.assertLess(np.ptp(db[start - 22:end - 22]), 1.5)


if __name__ == '__main__':
    unittest.main()

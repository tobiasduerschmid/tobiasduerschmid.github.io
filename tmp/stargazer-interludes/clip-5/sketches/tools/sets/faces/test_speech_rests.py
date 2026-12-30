import unittest

import speech_rests


class SpeechRests(unittest.TestCase):
    def test_a_rest_lies_between_sounds_and_remembers_a_breath(self):
        markers = '0SIL 45AE*0.83 273N 392D. 405D 548OUT 605SIL 669IN*0.63 990SIL 1082K. 1172K 1251UH 1797OUT 1861SIL'
        self.assertEqual(speech_rests.rests(markers), [[.548, 1.082, 1]])

    def test_silence_before_the_first_and_after_the_last_sound_is_no_rest(self):
        self.assertEqual(speech_rests.rests('0SIL 300AE 500N 900SIL'), [])

    def test_a_short_gap_between_words_is_no_rest(self):
        self.assertEqual(speech_rests.rests('0AE 300SP 400N 600SIL 900D 950SIL'), [[.6, .9, 0]])


if __name__ == '__main__':
    unittest.main()

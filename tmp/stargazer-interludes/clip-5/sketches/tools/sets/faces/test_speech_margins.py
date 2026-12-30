"""Speech reserve for an original line, moved to a different scene clock."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, main

from speech_margins import build_sheet


class TestSpeechMargins(TestCase):
    def setUp(self):
        scratch = TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.directory = Path(scratch.name)
        self.source = self.directory/'phonation.json'
        self.manifest = self.directory/'manifest.json'
        self.bank = self.directory/'dialogue.json'
        self.fields = dict(n=303, actor='Mara', take=self.source.name,
                           start=3.1, phones='0SIL 200UW 500AA 750SIL')
        self.source.write_text(json.dumps(dict(count=30, fps=30, duration=1,
            channels=dict(jawOpen=[0.]*15+[.6]*7+[0.]*8))))
        self.line = dict(n=303, speaker='Mara', onset=3.1, end=4.1,
                         start=3.1-.179, fps=30, channels={'voice00':[0.]*46})

    def produce(self, entries, lines):
        self.manifest.write_text(json.dumps(entries))
        self.bank.write_text(json.dumps(lines))
        return build_sheet(self.bank, self.manifest)

    def test_new_line_reserves_rounding_then_jaw_without_editing_either(self):
        reference = self.source.read_bytes()
        data = self.produce([self.fields], [self.line])[303]
        self.assertEqual(data['actor'], 'mara')
        self.assertEqual(data['duration'], 1)
        at = lambda t: round((t+.179)*data['rate'])
        self.assertGreater(data['round'][at(.32)], 85)
        self.assertLess(data['round'][at(.69)], 5)
        self.assertLess(data['open'][at(.3)], 5)
        self.assertGreater(data['open'][at(.6)], 85)
        for curve in (data['round'], data['open']):
            self.assertEqual((curve[0],curve[-1]), (0,0))
            self.assertTrue(all(0 <= value <= 100 for value in curve))
        self.assertEqual(self.source.read_bytes(), reference)
        self.assertEqual(json.loads(self.bank.read_text()), [self.line])

    def test_retiming_and_renumbering_preserves_the_complete_profile(self):
        other = dict(self.fields, n=74, start=615.)
        line = dict(self.line, n=74, onset=615., start=615.-.179, end=616.)
        cues = self.produce([other,self.fields], [self.line,line])
        self.assertEqual(cues[303], cues[74])

    def test_two_take_rates_locate_the_vowel_at_the_same_word(self):
        for fps in (24, 48):
            with self.subTest(fps=fps):
                self.source.write_text(json.dumps(dict(count=fps, fps=fps, duration=1,
                    channels=dict(jawOpen=[0.]*fps))))
                pre_roll = 6/fps-.021
                line = dict(self.line, start=self.line['onset']-pre_roll, fps=fps,
                            channels={'voice00':[0.]*(fps+16)})
                cue = self.produce([self.fields], [line])[303]
                middle = round((.32+pre_roll)*cue['rate'])
                self.assertGreater(cue['round'][middle], 85)
                self.assertEqual(cue['open'][middle], 0)

    def test_the_wrong_actor_duration_or_start_cannot_supply_the_envelope(self):
        for override in [dict(speaker='Malik'),dict(end=3.7),dict(fps=24),dict(start=0)]:
            with self.subTest(override=override), self.assertRaises(ValueError):
                self.produce([self.fields], [dict(self.line, **override)])

    def test_missing_lines_and_duplicate_bank_ids_cannot_supply_cues(self):
        other = dict(self.fields,n=43)
        with self.assertRaises(ValueError):
            self.produce([self.fields, other], [self.line])
        with self.assertRaises(ValueError):
            self.produce([self.fields], [self.line, self.line])


if __name__ == '__main__':
    main()

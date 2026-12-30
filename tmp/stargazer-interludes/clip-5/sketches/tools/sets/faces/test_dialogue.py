"""Input contract for a new crew recording. No renderer or rig evaluation."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, main

from dialogue import custom


class TestTakes(TestCase):
    def setUp(self):
        scratch = TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.folder = Path(scratch.name)
        self.take = dict(count=3, fps=30, duration=.1,
                         channels=dict(jawOpen=[0., .21, .09]))
        self.line = dict(n=4, actor='Mara', take='question.json',
                         start=340.25, phones="0M 56AY")

    def read(self, *lines):
        (self.folder/'question.json').write_text(json.dumps(self.take))
        manifest = self.folder/'shot.json'
        manifest.write_text(json.dumps(lines))
        return list(custom(manifest))

    def test_retiming_preserves_the_voice_controls_and_relative_phonetics(self):
        (key, recording), = self.read(self.line)
        self.assertEqual(key, 'mara')
        self.assertEqual(recording.number, self.line['n'])
        self.assertEqual(recording.start, self.line['start'])
        self.assertEqual(recording.phones, self.line['phones'])
        self.assertEqual(recording.take['channels'], self.take['channels'])

    def test_repeated_takes_need_distinct_line_numbers(self):
        later = dict(self.line, start=350.)
        with self.assertRaises(ValueError):
            self.read(self.line, later)
        group = self.read(self.line, dict(later, n=5))
        self.assertEqual([r.start for _, r in group], [340.25, 350.])

    def test_incoherent_source_clocks_cannot_be_published(self):
        saved = self.take
        for change in [dict(count=0), dict(fps=0), dict(fps=float('nan')),
                       dict(duration=float('inf')), dict(duration=1.7)]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.take = dict(saved, **change)
                self.read(self.line)

    def test_the_script_clock_and_relative_phone_order_must_be_well_defined(self):
        for change in [dict(start=float('nan')), dict(phones='0P. 12P 10EH'),
                       dict(phones='147SIL'), dict(phones='0P now')]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.read(dict(self.line, **change))

    def test_each_sample_is_a_finite_scalar_at_the_take_rate(self):
        for bad in [[0, .5], [0, 1, None], [0, 0, float('nan')], [[0], [1], [0]]]:
            with self.subTest(channel=bad), self.assertRaises(ValueError):
                self.take['channels']['jawOpen'] = bad
                self.read(self.line)


if __name__ == '__main__':
    main()

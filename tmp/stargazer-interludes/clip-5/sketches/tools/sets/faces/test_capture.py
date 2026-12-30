"""Round-trip a local voice through capture staging without starting Unreal."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, main
import wave

from capture import prepare, publish
from dialogue import DATA, custom
from performance import WAV


class TestCapture(TestCase):
    def setUp(self):
        scratch = TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.root = Path(scratch.name)
        self.project = self.root/'project'
        self.dest = self.root/'ready'
        self.results = self.project/'expressions'
        self.results.mkdir(parents=True)
        self.wav = self.root/'Sophia take.wav'
        self.wav.write_bytes((WAV/'06.wav').read_bytes())
        self.row = dict(n=106,actor='Sophia',wav=self.wav.name,start=8.25,
                        mood=['HAPPINESS',.22],phones='0SIL 48DH 132EH*1.24')

    def stage(self,*rows):
        path = self.root/'voices.json'
        path.write_text(json.dumps(rows))
        return prepare(path,self.project)

    def solved(self):
        # Use an actual, unaveraged take with the same source hash and mood.
        take = json.loads((DATA/'expressions/06.json').read_text())
        take.update(clip='106',mood=self.row['mood'])
        return take

    def test_new_start_and_bilateral_controls_reach_the_dialogue_compiler(self):
        batch = self.stage(self.row)
        take = self.solved()
        (self.results/'106.json').write_text(json.dumps(take))
        publish(batch,self.project,self.dest)
        (actor,record), = custom(self.dest/'manifest.json')
        self.assertEqual((actor,record.start,record.number),('sophia',8.25,106))
        self.assertEqual(record.phones,self.row['phones'])
        self.assertEqual(record.take['channels'],take['channels'])
        self.assertEqual(record.take['mood'],self.row['mood'])

    def test_two_uses_of_one_file_get_distinct_takes_and_neutral_defaults(self):
        plain = dict(actor='Malik',start=1,wav=self.wav.name)
        first,second = self.stage(plain,dict(plain,start=7.5))
        self.assertEqual(first['mood'],['NEUTRAL',0.])
        self.assertEqual(first['phones'],'')
        self.assertNotEqual(first['clip'],second['clip'])
        for take in [first,second]:
            self.assertEqual((self.project/(take['clip']+'.wav')).read_bytes(),self.wav.read_bytes())

    def test_invalid_direction_or_timing_fails_preflight(self):
        for edit in [dict(n=True),dict(start=float('nan')),dict(actor='unknown'),
                     dict(mood=['CONFIDENCE',1.1]),dict(mood=['bad',0]),
                     dict(phones='54W 10UW'),dict(phones='0DH 7000M'),dict(phones='word')]:
            with self.subTest(edit=edit),self.assertRaises(ValueError):
                self.stage(dict(self.row,**edit))

    def test_duplicate_numbers_cannot_overwrite_a_take(self):
        with self.assertRaises(ValueError):
            self.stage(self.row,dict(self.row,start=10.))

    def test_non_pcm16_mono_48khz_and_silent_inputs_fail_before_capture(self):
        for channels,width,rate,sample in [(2,2,48000,1),(1,1,48000,1),(1,2,44100,1),
                                           (1,2,48000,0)]:
            with wave.open(str(self.wav),'wb') as wav:
                wav.setparams((channels,width,rate,0,'NONE',''))
                wav.writeframes(bytes([sample])*48000)
            with self.subTest(channels=channels,width=width,rate=rate,sample=sample):
                with self.assertRaises(ValueError):
                    self.stage(self.row)

    def test_missing_last_take_never_exposes_a_partial_manifest(self):
        batch = self.stage(self.row,dict(self.row,n=107))
        (self.results/'106.json').write_text(json.dumps(self.solved()))
        with self.assertRaises(RuntimeError):
            publish(batch,self.project,self.dest)
        self.assertFalse(self.dest.exists())

    def test_wrong_voice_mood_or_incomplete_frames_cannot_be_published(self):
        batch = self.stage(self.row)
        for edit in [dict(sourceSha256='stale'),dict(mood=['ANGER',.5]),
                     dict(count=5),dict(channels={'jawOpen':[.5]})]:
            with self.subTest(edit=edit):
                take = dict(self.solved(),**edit)
                (self.results/'106.json').write_text(json.dumps(take))
                with self.assertRaises(ValueError):
                    publish(batch,self.project,self.dest)
                self.assertFalse(self.dest.exists())


if __name__=='__main__':
    main()

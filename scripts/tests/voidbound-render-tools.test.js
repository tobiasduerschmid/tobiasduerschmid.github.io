// The Stargazer recording tools keep what is on disk: the aligner keeps the mouth timing of a clip whose recording
// stays when its turn is no longer recorded, and the renderer creates a new clip only when it is named.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

const scripts = path.join(__dirname, '..');
// Runs `code` in Python with the dependency-free tool modules importable, and returns what it prints as JSON.
const python = code => JSON.parse(execFileSync('python3', ['-c', `import sys, json\nsys.path.insert(0, ${JSON.stringify(scripts)})\n${code}`], { encoding: 'utf8' }));

test('a rerun of the aligner keeps the timing of a clip whose recording is still on disk', () => {
  const kept = python(`
from voidbound_kept_cues import kept_tracks, previous_tracks
cues = 'export const performances = {\\n  "outage": ["0SIL 8B",{"the":12}],\\n  "gone": ["0SIL",{}],\\n  "drill": ["0SIL 3D",{"i":4}]\\n};\\n'
previous = previous_tracks(cues, 'performances')
aligned = {"drill": ["0SIL 5D", {"i": 6}]}
print(json.dumps(kept_tracks(previous, aligned, lambda key: key != 'gone')))`);
  // The new alignment wins; a clip still on disk keeps its old entry exactly; a clip without a recording is dropped.
  assert.deepEqual(kept, { drill: ['0SIL 5D', { i: 6 }], outage: ['0SIL 8B', { the: 12 }] });
});

test('the aligner reads every entry of the cue file it wrote', () => {
  const { readFileSync } = require('node:fs');
  const file = path.join(__dirname, '../../js/voidbound/speech-cues.mjs');
  const count = python(`
from voidbound_kept_cues import previous_tracks
print(json.dumps(len(previous_tracks(open(${JSON.stringify(file)}).read(), 'performances'))))`);
  return import(file).then(({ performances }) => assert.equal(count, Object.keys(performances).length));
});

test('a render names the new clips and creates only those asked for', () => {
  const plan = python(`
from voidbound_render_plan import creatable, new_clips
lines = [{"id": "bridge-0"}, {"id": "kite-new-a"}, {"id": "kite-new-b"}]
fresh = new_clips(lines, lambda key: key == 'bridge-0')
print(json.dumps({"fresh": fresh, "none": [c for c in fresh if creatable(c, [])],
                  "one": [c for c in fresh if creatable(c, ["kite-new-b"])], "all": [c for c in fresh if creatable(c, ["all"])]}))`);
  assert.deepEqual(plan, { fresh: ['kite-new-a', 'kite-new-b'], none: [], one: ['kite-new-b'], all: ['kite-new-a', 'kite-new-b'] });
});

// Kite's pace step (voidbound_mix.py assistant_pace), on a made-up take: a slow voice with long pauses and dead air at
// both ends comes out inside the limits the recordings check holds every clip of his to.
test('Kite’s pace step shortens pauses, trims the ends and brings a slow take into the assistant’s range', () => {
  const result = JSON.parse(execFileSync('uv', ['run', '-q', '--no-project', '-p', '3.12', '--with', 'numpy', '--with', 'scipy',
    '--with', 'soundfile', '--with', 'pyloudnorm', '--with', 'num2words', 'python', '-c', `import sys, json
sys.path.insert(0, ${JSON.stringify(scripts)})
import numpy as np
from narration_speech.audio import RATE
from voidbound_mix import ASSISTANT, assistant_faults, assistant_measure, assistant_pace
rng = np.random.default_rng(1)
def word(seconds):
    t = np.arange(int(seconds * RATE)) / RATE
    return (0.2 * np.sin(2 * np.pi * 180 * t) * (1 + 0.3 * rng.standard_normal(len(t)))).astype('float32')
silence = lambda seconds: np.zeros(int(seconds * RATE), dtype='float32')
# Twelve "words" at 150 a minute in two sentences, a 0.6 s pause between them, 0.4 s of silence before and after.
take = np.concatenate([silence(.4)] + [np.concatenate([word(.3), silence(.1)]) for _ in range(6)] + [silence(.6)]
                      + [np.concatenate([word(.3), silence(.1)]) for _ in range(6)] + [silence(.4)])
words = ' '.join(['word'] * 12)
before, after = assistant_measure(take, words), assistant_measure(assistant_pace(take, words), words)
print(json.dumps({"before": assistant_faults(take, words), "after": assistant_faults(assistant_pace(take, words), words),
  "lead": after["lead"], "tail": after["tail"], "pauses": after["pauses"], "rules": ASSISTANT}))`], { encoding: 'utf8', cwd: scripts }));
  assert.ok(result.before.length > 0, 'the made-up take is outside the limits before the step');
  assert.deepEqual(result.after, []);
  assert.ok(result.lead <= result.rules.end_limit && result.tail <= result.rules.end_limit);
  for (const pause of result.pauses) assert.ok(pause <= result.rules.pause_limit, 'pause ' + pause);
});

// A browser spec's own launch options replace those of the Playwright config, so these have to carry everything.
test('the graphics launch options turn the graphics card on, mute the browser and keep the named Chrome', () => {
  const { graphicsLaunchOptions } = require('../chromium-launch-options');
  const named = process.env.PLAYWRIGHT_CHROME_EXECUTABLE;
  process.env.PLAYWRIGHT_CHROME_EXECUTABLE = '/browsers/named-chrome';
  try {
    const { args, executablePath } = graphicsLaunchOptions();
    const graphics = process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-unsafe-swiftshader'];
    for (const flag of ['--mute-audio', ...graphics]) assert.ok(args.includes(flag), `${flag} is missing from ${args}`);
    assert.equal(executablePath, '/browsers/named-chrome');
  } finally {
    if (named === undefined) delete process.env.PLAYWRIGHT_CHROME_EXECUTABLE;
    else process.env.PLAYWRIGHT_CHROME_EXECUTABLE = named;
  }
});

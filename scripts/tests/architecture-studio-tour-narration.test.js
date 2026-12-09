// A guided tour's speech as the narration renderer reads it (scripts/tools/studio-tour-narration.mjs), and the check
// that keeps a rendered timing file in step with the script.
const { test } = require('node:test');
const assert = require('node:assert/strict');

const exporter = () => import('../tools/studio-tour-narration.mjs');

const script = () => ({
  version: 1, id: 'sample', title: 'Sample', summary: 'A sample tour.',
  speech: { voice: 'drama3-female6', speed: 1, pronunciations: { 'QS-1': 'Q S one' } },
  steps: [
    { id: 'types', title: 'Types', try: 'Try it.', cues: [
      { id: 'intro', say: 'Orders takes the order.' },
      { id: 'payment', say: 'Payment charges the card.', pause_after: 2 },
    ] },
    { id: 'again', title: 'Again', try: 'Try it.', cues: [{ id: 'intro', say: 'QS-1 is met.' }] },
  ],
});

/** The timing file the renderer would write for `written`: each cue's fingerprint and the speech fingerprint. */
async function renderedTiming(written) {
  const { tourStoryboard } = await exporter();
  const story = tourStoryboard(written);
  let at = 0;
  const scenes = story.scenes.map(scene => ({
    id: scene.id,
    cues: scene.cues.map(cue => {
      const entry = { id: cue.id, start: at, end: at + 3, speech_end: at + 2, speech_sha256: cue.speech_sha256 };
      at += 3;
      return entry;
    }),
  }));
  return { duration: at, voice: story.voice, speed: story.speed, speech_sha256: story.speech_sha256, scenes };
}

test('a tour becomes a storyboard: steps are scenes, cues keep id, say and pause_after, speech comes from the script', async () => {
  const { tourStoryboard } = await exporter();
  const story = tourStoryboard(script());
  assert.deepEqual(story.scenes.map(scene => [scene.id, scene.cues.map(cue => [cue.id, cue.text, cue.pause_after])]), [
    ['types', [['intro', 'Orders takes the order.', 0.55], ['payment', 'Payment charges the card.', 2]]],
    ['again', [['intro', 'QS-1 is met.', 0.55]]],
  ]);
  assert.equal(story.voice, 'drama3-female6');
  assert.equal(story.speed, 1);
  assert.deepEqual(story.pronunciations, { 'QS-1': 'Q S one' });
});

test('media paths default to the tour\'s id and the script\'s media block overrides them', async () => {
  const { tourStoryboard } = await exporter();
  const story = tourStoryboard(script());
  assert.equal(story.audio, '/assets/audio/studio-tour-sample.mp3');
  assert.equal(story.timing, '/assets/narration/studio-tour-sample-timing.json');
  const named = tourStoryboard({ ...script(), media: { audio: '/assets/audio/other.mp3' } });
  assert.equal(named.audio, '/assets/audio/other.mp3');
  assert.equal(named.captions, '/assets/narration/studio-tour-sample.vtt');
});

test('a cue id used twice in one step fails with the place it is at', async () => {
  const { tourStoryboard } = await exporter();
  const written = script();
  written.steps[0].cues[1].id = 'intro';
  assert.throws(() => tourStoryboard(written), /steps\[0\]\.cues\[1\]\.id: The id "intro" is used twice/);
});

test('a script and the timing rendered from it agree', async () => {
  const { tourAudioProblem } = await exporter();
  assert.equal(tourAudioProblem(script(), await renderedTiming(script())), undefined);
});

test('a changed say names its cue, by step and cue, and the render command', async () => {
  const { tourAudioProblem } = await exporter();
  const timing = await renderedTiming(script());
  const edited = script();
  edited.steps[1].cues[0].say = 'QS-1 is met now.';
  assert.equal(tourAudioProblem(edited, timing),
    'sample: cue again/intro changed its say or pause_after since the audio was rendered; '
    + 're-render with: python3 scripts/render-explainer-narration.py --tour sample');
});

test('a changed pause names its cue', async () => {
  const { tourAudioProblem } = await exporter();
  const timing = await renderedTiming(script());
  const edited = script();
  edited.steps[0].cues[1].pause_after = 1;
  assert.match(tourAudioProblem(edited, timing), /^sample: cue types\/payment changed/);
});

test('a cue added after rendering has no audio', async () => {
  const { tourAudioProblem } = await exporter();
  const timing = await renderedTiming(script());
  const edited = script();
  edited.steps[0].cues.push({ id: 'mailer', say: 'Mailer sends the mail.' });
  assert.match(tourAudioProblem(edited, timing), /^sample: cue types\/mailer has no rendered audio; re-render with: /);
});

test('a changed pronunciation, voice or cue order is stale speech too', async () => {
  const { tourAudioProblem } = await exporter();
  const timing = await renderedTiming(script());
  const respelled = script();
  respelled.speech.pronunciations['QS-1'] = 'Q S won';
  const revoiced = script();
  revoiced.speech.voice = 'drama3-male-a';
  const reordered = script();
  reordered.steps[0].cues.reverse();
  for (const edited of [respelled, revoiced, reordered]) {
    assert.match(tourAudioProblem(edited, timing), /voice, speed, pronunciations or order of cues changed/);
  }
});

// The tour's recorded narration on the panel's side (editor-tour-sound.mjs): whether the narration is heard, which
// decides whether the subtitle is announced over it.
const assert = require('node:assert/strict');
const test = require('node:test');

const sound = import('../../js/architecture-studio/editor-tour-sound.mjs');

/** An audio element that loads and plays without complaint. */
class QuietAudio {
  static decodes = true;
  constructor() { QuietAudio.last = this; this.error = null; this.muted = false; this.currentTime = 0; this.playbackRate = 1; }
  // Like the browser's element, it says it can play once it has a source, and only then (QuietAudio.decodes).
  addEventListener(type, listener) { if (type === 'canplaythrough') { this.canPlay = listener; this.announce(); } }
  removeEventListener() {}
  set src(value) { this.source = value; this.announce(); }
  get src() { return this.source; }
  announce() { if (this.source && this.canPlay && QuietAudio.decodes) queueMicrotask(this.canPlay); }
  load() {}
  play() { return Promise.resolve(); }
  pause() {}
}

const tour = {
  media: { audio: '/a.mp3', timing: '/a-timing.json' },
  steps: [{ id: 'one', cues: [{ id: 'first', say: 'One cue to say.', pause_after: 0.5 }] }],
};
const timing = { scenes: [{ id: 'one', cues: [{ id: 'first', start: 0, speech_end: 2, end: 2.5 }] }] };
const clock = { now: () => 0, after: () => () => {} };

/** Install stand-ins for the browser's Audio and fetch; the narration's files arrive when `arrive()` is called. */
function browser(t) {
  let arrive;
  const arrived = new Promise(resolve => { arrive = resolve; });
  const saved = { Audio: globalThis.Audio, fetch: globalThis.fetch };
  globalThis.Audio = QuietAudio;
  const recording = new Blob(['mp3'], { type: 'audio/mpeg' });
  globalThis.fetch = () => arrived.then(() => ({ ok: true, json: async () => timing, blob: async () => recording }));
  t.after(() => Object.assign(globalThis, saved));
  return { arrive };
}

const settle = () => new Promise(resolve => setImmediate(resolve));

test('the narration is not heard before its timing has arrived, and is once it has', async t => {
  const { createTourSound } = await sound;
  const { arrive } = browser(t);
  const narration = createTourSound({ tour, clock, base: 'https://example.test/', onFallback: () => {} });
  assert.equal(narration.heard(), false, 'no timing yet: the subtitle is announced');
  arrive();
  await settle();
  assert.equal(narration.heard(), true);
  narration.setOn(false);
  assert.equal(narration.heard(), false, 'Sound off: the subtitle is announced');
});

test('a refused play() leaves only its own cue unheard: a later cue that plays is heard', async t => {
  const { createTourSound } = await sound;
  const { arrive } = browser(t);
  let refuse = true;
  globalThis.Audio = class extends QuietAudio {
    play() { return refuse ? Promise.reject(new Error('play() was refused')) : Promise.resolve(); }
  };
  const narration = createTourSound({ tour, clock, base: 'https://example.test/', onFallback: () => {} });
  arrive();
  await settle();
  const [cue] = tour.steps[0].cues;
  narration.speaker.speak(cue, { speed: 1 });
  await settle();
  assert.equal(narration.heard(), false, 'the refused cue is not heard: its subtitle is announced');
  refuse = false;
  narration.speaker.speak(cue, { speed: 1 });
  await settle();
  assert.equal(narration.heard(), true, 'the next cue plays and is heard');
});

test('the recording is played from memory, not streamed from the server', async t => {
  const { createTourSound } = await sound;
  const { arrive } = browser(t);
  createTourSound({ tour, clock, base: 'https://example.test/', onFallback: () => {} });
  assert.equal(QuietAudio.last.src, undefined, 'nothing is streamed while the recording is on its way');
  arrive();
  await settle();
  assert.match(QuietAudio.last.src, /^blob:/, 'the whole recording is held, so a seek needs no request');
});

test('a recording the server does not give falls back to subtitles at the first cue', async t => {
  const { createTourSound } = await sound;
  browser(t);
  globalThis.fetch = async url => (String(url).endsWith('.mp3')
    ? { ok: false, status: 404 }
    : { ok: true, json: async () => timing });
  let fallbacks = 0;
  const narration = createTourSound({ tour, clock, base: 'https://example.test/', onFallback: () => { fallbacks += 1; } });
  await settle();
  assert.equal(fallbacks, 0, 'not before the tour speaks');
  narration.speaker.speak(tour.steps[0].cues[0], { speed: 1 });
  assert.equal(fallbacks, 1);
  assert.equal(narration.heard(), false);
});

test('the speaker is ready once the recording has arrived, or once it is known not to come', async t => {
  const { createTourSound } = await sound;
  const { arrive } = browser(t);
  const narration = createTourSound({ tour, clock, base: 'https://example.test/', onFallback: () => {} });
  let ready = false;
  narration.speaker.ready.then(() => { ready = true; });
  await settle();
  assert.equal(ready, false, 'still loading');
  arrive();
  await settle();
  assert.equal(ready, true);

  globalThis.fetch = async () => ({ ok: false, status: 404 });
  const missing = createTourSound({ tour, clock, base: 'https://example.test/', onFallback: () => {} });
  await missing.speaker.ready;
});

test('a recording that takes too long is not waited for: the tour starts with subtitles', async t => {
  const { createTourSound } = await sound;
  browser(t);
  let timeUp;
  const waiting = { now: () => 0, after: (ms, run) => { timeUp = run; return () => {}; } };
  const narration = createTourSound({ tour, clock: waiting, base: 'https://example.test/', onFallback: () => {} });
  timeUp();
  await narration.speaker.ready;
});

test('the speaker is not ready before the browser can play the recording, so the first cue never starts on an unprepared element', async t => {
  const { createTourSound } = await sound;
  const { arrive } = browser(t);
  QuietAudio.decodes = false;
  t.after(() => { QuietAudio.decodes = true; });
  const narration = createTourSound({ tour, clock, base: 'https://example.test/', onFallback: () => {} });
  let ready = false;
  narration.speaker.ready.then(() => { ready = true; });
  arrive();
  await settle();
  assert.equal(ready, false, 'the file has arrived, but the element cannot play it yet');
  QuietAudio.decodes = true;
  QuietAudio.last.announce();
  await settle();
  assert.equal(ready, true);
});

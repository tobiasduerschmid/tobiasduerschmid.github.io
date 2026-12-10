// The guided tour's audio speaker: it says a cue by playing that cue's stretch of the tour's one MP3, keeps the
// player's time with the clock, and falls back to silent timing when the audio cannot play.
const { test } = require('node:test');
const assert = require('node:assert/strict');

const spec = () => import('../../js/architecture-studio/tour-spec.mjs');
const speechModule = () => import('../../js/architecture-studio/tour-speech.mjs');

const settle = () => new Promise(resolve => setImmediate(resolve));

/** A clock that moves only when the test advances it. */
function fakeClock() {
  let time = 0;
  let timers = [];
  return {
    now: () => time,
    after(ms, fn) {
      const timer = { at: time + ms, fn };
      timers.push(timer);
      return () => { timers = timers.filter(other => other !== timer); };
    },
    async advance(ms) {
      const end = time + ms;
      await settle();
      for (;;) {
        const [due] = timers.filter(timer => timer.at <= end).sort((a, b) => a.at - b.at);
        if (!due) break;
        timers = timers.filter(timer => timer !== due);
        time = due.at;
        due.fn();
        await settle();
      }
      time = end;
      await settle();
    },
    /** A busy page: `ms` pass and no timer fires until the next advance. */
    stall(ms) {
      time += ms;
    },
  };
}

/**
 * The part of an HTMLAudioElement the speaker uses. Its position follows `clock` while it plays, starting `lagMs`
 * after each play() or seek, as a browser that has to seek and decode first. `refuse` makes play() reject as a
 * browser's autoplay rule does.
 */
function fakeAudio({ clock, refuse = false, lagMs = 0 }) {
  const listeners = new Map();
  let position = 0;
  let movingSince = 0;
  let rate = 1;
  const audio = {
    get currentTime() {
      if (audio.paused || audio.stalledAt !== null) return audio.paused ? position : audio.stalledAt;
      return position + Math.max(0, clock.now() - movingSince) / 1000 * rate;
    },
    get playbackRate() { return rate; },
    /** A new rate counts from now on: what has played so far stays played. */
    set playbackRate(value) {
      if (!audio.paused && audio.stalledAt === null && clock.now() > movingSince) {
        position = audio.currentTime;
        movingSince = clock.now();
      }
      rate = value;
    },
    stalledAt: null,
    /** The network stops delivering: the position stands still and the element says it is waiting. */
    stall() {
      audio.stalledAt = audio.currentTime;
      for (const listener of listeners.get('waiting') ?? []) listener();
    },
    /** Data arrives again: it plays on from where it stood. */
    unstall() {
      position = audio.stalledAt;
      movingSince = clock.now();
      audio.stalledAt = null;
      for (const listener of listeners.get('playing') ?? []) listener();
    },
    set currentTime(value) {
      position = value;
      movingSince = clock.now() + lagMs;
    },
    paused: true,
    ended: false,
    error: null,
    playCalls: 0,
    refuse,
    play() {
      audio.playCalls += 1;
      if (audio.refuse) return Promise.reject(Object.assign(new Error('play() was refused'), { name: 'NotAllowedError' }));
      if (audio.paused) movingSince = clock.now() + lagMs;
      audio.paused = false;
      return Promise.resolve();
    },
    pause() {
      position = audio.currentTime;
      audio.paused = true;
    },
    addEventListener(type, listener) {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    removeEventListener(type, listener) {
      listeners.set(type, (listeners.get(type) ?? []).filter(other => other !== listener));
    },
    /** The browser reports the position, as it does a few times a second while playing. */
    timeUpdate() {
      for (const listener of listeners.get('timeupdate') ?? []) listener();
    },
    /** The file failed to load or decode. */
    fail() {
      position = audio.currentTime;
      audio.error = { code: 4 };
      audio.paused = true;
      for (const listener of listeners.get('error') ?? []) listener();
    },
  };
  return audio;
}

const sayOne = 'Orders takes the order and works for fifty milliseconds.';
const sayTwo = 'Payment charges the card.';
const sayThree = 'A second step that reuses a cue id.';

/** A checked tour of two steps whose cue ids repeat across the steps, and the timing the renderer wrote for it. */
async function tourWithTiming() {
  const { checkTour } = await spec();
  const tour = checkTour({
    version: 1, id: 'sample', title: 'Sample', summary: 'A sample tour.',
    speech: { voice: 'drama3-female6', speed: 1, pronunciations: {} },
    steps: [
      { id: 'types', title: 'Types', try: 'Try it.', cues: [{ id: 'intro', say: sayOne }, { id: 'payment', say: sayTwo }] },
      { id: 'again', title: 'Again', try: 'Try it.', cues: [{ id: 'intro', say: sayThree }] },
    ],
  });
  const timing = {
    duration: 12,
    scenes: [
      { id: 'types', start: 0, end: 7, cues: [
        { id: 'intro', start: 0, end: 4, speech_end: 3.4 },
        { id: 'payment', start: 4, end: 7, speech_end: 6.5, words: [[0, 0.1, 0.5], [8, 0.6, 1.2]] },
      ] },
      { id: 'again', start: 7, end: 12, cues: [{ id: 'intro', start: 7, end: 12, speech_end: 11 }] },
    ],
  };
  return { tour, timing, cue: (step, index) => tour.steps[step].cues[index] };
}

async function setup({ refuse = false, lagMs = 0 } = {}) {
  const { audioSpeaker } = await speechModule();
  const { tour, timing, cue } = await tourWithTiming();
  const clock = fakeClock();
  const audio = fakeAudio({ clock, refuse, lagMs });
  const fallbacks = [];
  const speaker = audioSpeaker({ tour, timing, audio, clock, onFallback: reason => fallbacks.push(reason) });
  return { speaker, audio, clock, fallbacks, cue };
}

/** Whether `promise` has settled by now. */
async function hasSettled(promise) {
  let settled = false;
  promise.then(() => { settled = true; });
  await settle();
  return settled;
}

/** One cue as the renderer writes it: a short lead of silence, the speech, then a 2 s guard of silence. */
async function guardedSetup() {
  const { audioSpeaker } = await speechModule();
  const { checkTour } = await spec();
  const tour = checkTour({
    version: 1, id: 'sample', title: 'Sample', summary: 'A sample tour.',
    steps: [{ id: 'one', title: 'One', try: 'Try it.', cues: [{ id: 'a', say: sayOne }, { id: 'b', say: sayTwo }] }],
  });
  const timing = { scenes: [{ id: 'one', cues: [
    { id: 'a', start: 0, speech_end: 3, end: 5 },
    { id: 'b', start: 5, speech_end: 7, end: 9 },
  ] }] };
  const clock = fakeClock();
  const audio = fakeAudio({ clock });
  const speaker = audioSpeaker({ tour, timing, audio, clock });
  return { speaker, audio, clock, cue: index => tour.steps[0].cues[index] };
}

/** A stand-in for the cue's time the player hands the speaker: it records what the speaker does with it. */
function followed() {
  const follow = { held: false, positions: [] };
  Object.assign(follow, {
    hold: () => { follow.held = true; },
    release: () => { follow.held = false; },
    at: seconds => { follow.positions.push(seconds); },
    last: () => follow.positions.at(-1),
  });
  return follow;
}

/** One poll of the speaker (ms): its timing is exact to within one. */
const POLL = 40;

test('a cue plays its own stretch of the audio, from its start to its speech end, and stops in its guard', async () => {
  const { SILENT_TAIL_S } = await speechModule();
  const { speaker, audio, clock, fallbacks, cue } = await setup();
  const speech = speaker.speak(cue(0, 1));
  await settle();
  assert.equal(audio.currentTime, 4, 'the audio is sought to the cue\'s start');
  assert.equal(audio.paused, false, 'the audio plays');
  assert.ok(Math.abs(speech.duration - 2.5) < 1e-9, 'the duration runs to speech_end, without the pause after it');
  await clock.advance(2500 - 1);
  assert.equal(await hasSettled(speech.done), false, 'the cue is still speaking just before its speech end');
  await clock.advance(POLL);
  assert.equal(await hasSettled(speech.done), true, 'done comes when the recording reaches the speech end');
  assert.equal(audio.paused, false, 'the recording plays on into the silence after the cue');
  await clock.advance(SILENT_TAIL_S * 1000 + POLL);
  assert.equal(audio.paused, true, 'and stops there by itself, with no timeupdate from the browser');
  assert.ok(audio.currentTime <= 7, 'inside the cue\'s own stretch');
  assert.deepEqual(fallbacks, []);
});

test('the cue\'s time is the recording\'s: held until it plays, then set to its position', async () => {
  const { speaker, audio, clock, cue } = await setup({ lagMs: 300 });
  const follow = followed();
  const speech = speaker.speak(cue(0, 1), { follow });
  assert.equal(follow.held, true, 'held until the recording plays');
  await clock.advance(280);
  assert.equal(follow.held, true, 'a recording that starts late holds the cue\'s time');
  assert.deepEqual(follow.positions, []);
  await clock.advance(1000);
  assert.equal(follow.held, false);
  assert.ok(Math.abs(follow.last() - (audio.currentTime - 4)) < 0.05, 'the cue\'s time is the recording\'s position');
  await clock.advance(2500 - 1000 + 300 - 280 - 1 - POLL);
  assert.equal(await hasSettled(speech.done), false, 'a late start delays the end by as much: no word is cut');
  await clock.advance(2 * POLL);
  assert.equal(await hasSettled(speech.done), true);
});

test('a recording that waits for data holds the cue\'s time, then plays on; no word is cut and nothing falls back', async () => {
  const { speaker, audio, clock, fallbacks, cue } = await setup();
  const follow = followed();
  const speech = speaker.speak(cue(0, 1), { follow });
  await clock.advance(1000);
  audio.stall();
  assert.equal(follow.held, true, 'waiting holds the cue\'s time at once');
  await clock.advance(1900);
  assert.equal(follow.held, true);
  assert.equal(await hasSettled(speech.done), false);
  audio.unstall();
  await clock.advance(1500 - 1 - POLL);
  assert.equal(await hasSettled(speech.done), false, 'the rest of the speech still takes its time');
  await clock.advance(2 * POLL);
  assert.equal(await hasSettled(speech.done), true);
  assert.deepEqual(fallbacks, []);
});

test('a recording that does not move at all for two seconds is given up: the rest of the cue keeps silent time', async () => {
  const { speaker, audio, clock, fallbacks, cue } = await setup();
  const follow = followed();
  const speech = speaker.speak(cue(0, 1), { follow });
  await clock.advance(1000);
  audio.stall();
  await clock.advance(2000 + POLL);
  assert.deepEqual(fallbacks, ['stalled']);
  assert.equal(follow.held, false, 'the cue\'s time goes on, on the clock');
  assert.equal(speech.heard(), false);
  assert.equal(audio.paused, true, 'the stuck recording is stopped');
  await clock.advance(1500 - POLL - 1);
  assert.equal(await hasSettled(speech.done), false, 'the 1.5 s of speech left are kept');
  await clock.advance(2 * POLL);
  assert.equal(await hasSettled(speech.done), true);
});

// The stop after a cue's speech runs on the page's clock (a timer for the moment the recording reaches it, and the
// polls), so a page too busy to run timers stops it late. What a late stop may cost before the next cue's words: the
// renderer's 2 s guard less the tail, in recording seconds, so (2 − SILENT_TAIL_S) / speed of real time. This test
// holds the page that long at each speed and finds the recording stopped inside the guard.
test('a stop that comes as late as the guard allows at each speed, up to 2.5x, still ends inside the renderer\'s 2 s guard', async () => {
  const { SILENT_TAIL_S } = await speechModule();
  for (const speed of [0.75, 1, 1.25, 1.5, 2, 2.5]) {
    const { speaker, audio, clock, cue } = await guardedSetup();
    speaker.speak(cue(0), { speed });
    await clock.advance((3 + SILENT_TAIL_S) * 1000 / speed - 20);
    const tolerated = (2 - SILENT_TAIL_S) * 1000 / speed;
    clock.stall(tolerated - 20);
    await clock.advance(0);
    assert.equal(audio.paused, true, `at ${speed}x`);
    assert.ok(audio.currentTime <= 5, `at ${speed}x the recording stopped at ${audio.currentTime}, inside the guard before 5 s`);
  }
});

test('the stop after a cue does not wait for a poll: it comes when the recording reaches it, at any speed', async () => {
  const { SILENT_TAIL_S } = await speechModule();
  for (const speed of [1, 2.5]) {
    const { speaker, audio, clock, cue } = await guardedSetup();
    speaker.speak(cue(0), { speed });
    // Exactly when the recording reaches speech end + tail, on the clock: no later poll is needed.
    await clock.advance((3 + SILENT_TAIL_S) * 1000 / speed + 1);
    assert.equal(audio.paused, true, `at ${speed}x`);
    assert.ok(audio.currentTime <= 3 + SILENT_TAIL_S + 0.01, `at ${speed}x stopped at ${audio.currentTime}`);
  }
});

test('a change of speed takes effect in the cue that plays: the rate at once, and the stop and the end at the new rate', async () => {
  const { SILENT_TAIL_S } = await speechModule();
  const { speaker, audio, clock, cue } = await guardedSetup();
  const speech = speaker.speak(cue(0), { speed: 1 });
  await clock.advance(1000);
  speech.setSpeed(2);
  assert.equal(audio.playbackRate, 2, 'the narration speeds up at once');
  // 2 s of speech are left: 1 s at 2x.
  await clock.advance(1000 - 1 - POLL);
  assert.equal(await hasSettled(speech.done), false);
  await clock.advance(2 * POLL);
  assert.equal(await hasSettled(speech.done), true, 'the cue ends at the new rate');
  await clock.advance(SILENT_TAIL_S * 1000 / 2 + 1);
  assert.equal(audio.paused, true, 'and the stop after it comes at the new rate');
  assert.ok(audio.currentTime <= 3 + SILENT_TAIL_S + 0.01);
});

test('a silent cue changes speed in the middle: what is left takes the new rate', async () => {
  const { silentSpeaker, narrationSecondsOf } = { ...(await speechModule()), narrationSecondsOf: (await spec()).narrationSeconds };
  const clock = fakeClock();
  const speech = silentSpeaker(clock).speak({ say: sayOne }, { speed: 1 });
  const whole = narrationSecondsOf(sayOne) * 1000;
  await clock.advance(whole / 2);
  speech.setSpeed(2);
  await clock.advance(whole / 4 - 1);
  assert.equal(await hasSettled(speech.done), false);
  await clock.advance(2);
  assert.equal(await hasSettled(speech.done), true, 'the second half took half as long');
});

test('nothing turns the browser\'s pitch keeping off', async () => {
  const { speaker, audio, cue } = await setup();
  speaker.speak(cue(0, 1), { speed: 2.5 });
  assert.notEqual(audio.preservesPitch, false);
});

test('pause near the end holds the cue, and resume says the rest of it', async () => {
  const { speaker, audio, clock, cue } = await setup();
  const follow = followed();
  const speech = speaker.speak(cue(0, 1), { follow });
  await clock.advance(2300);
  speech.pause();
  assert.equal(audio.paused, true);
  await clock.advance(10000);
  assert.equal(await hasSettled(speech.done), false, 'a cue paused on its last words does not end');
  const position = audio.currentTime;
  speech.resume();
  assert.equal(audio.paused, false, 'resume plays on');
  assert.equal(audio.currentTime, position, 'from where it was paused');
  await clock.advance(2500 - 2300 - 1 - POLL);
  assert.equal(await hasSettled(speech.done), false);
  await clock.advance(2 * POLL);
  assert.equal(await hasSettled(speech.done), true, 'and ends when the rest has been said');
});

test('at 1.5x the playback rate is 1.5 and the cue ends when the recording does, muted or not', async () => {
  for (const muted of [false, true]) {
    const { speaker, audio, clock, cue } = await setup();
    audio.muted = muted;
    const speech = speaker.speak(cue(0, 1), { speed: 1.5 });
    assert.equal(audio.playbackRate, 1.5);
    assert.ok(Math.abs(speech.duration - 2.5) < 1e-9, 'the duration stays at speed 1');
    await clock.advance(2500 / 1.5 - 1 - POLL);
    assert.equal(await hasSettled(speech.done), false, `muted ${muted}`);
    await clock.advance(2 * POLL);
    assert.equal(await hasSettled(speech.done), true, `muted ${muted}: Sound off keeps the same timing`);
  }
});

test('the next cue takes the audio over, and the cue it took it from is done', async () => {
  const { speaker, audio, clock, cue } = await setup({ lagMs: 300 });
  const first = speaker.speak(cue(0, 0));
  await clock.advance(3400);
  const next = speaker.speak(cue(0, 1));
  await clock.advance(POLL);
  assert.equal(await hasSettled(first.done), true, 'the earlier cue is done');
  assert.equal(audio.paused, false, 'and leaves the audio to the next cue');
  next.stop();
});

test('a recorded cue gives the times of its words, from its own start', async () => {
  const { speaker, cue } = await setup();
  assert.deepEqual(speaker.speak(cue(0, 1)).words, [[0, 0.1], [8, 0.6]]);
  assert.deepEqual(speaker.speak(cue(0, 0)).words, [], 'a cue rendered without word times has none');
});

test('cues with the same id in different steps each play their own step\'s stretch', async () => {
  const { speaker, audio, cue } = await setup();
  const first = speaker.speak(cue(0, 0));
  assert.equal(audio.currentTime, 0);
  assert.ok(Math.abs(first.duration - 3.4) < 1e-9);
  first.stop();
  const second = speaker.speak(cue(1, 0));
  assert.equal(audio.currentTime, 7);
  assert.equal(second.duration, 4);
});

test('a cue that starts paused does not sound until it is resumed', async () => {
  const { speaker, audio, clock, fallbacks, cue } = await setup();
  const speech = speaker.speak(cue(0, 0));
  speech.pause();
  await clock.advance(5000);
  assert.equal(audio.paused, true);
  assert.equal(await hasSettled(speech.done), false);
  assert.deepEqual(fallbacks, [], 'pausing a starting cue is neither a refusal nor a stall');
});

test('stop silences the cue for good: done never resolves and resume does nothing', async () => {
  const { speaker, audio, clock, cue } = await setup();
  const speech = speaker.speak(cue(0, 0));
  await clock.advance(500);
  speech.stop();
  assert.equal(audio.paused, true);
  const playsBefore = audio.playCalls;
  await clock.advance(10000);
  assert.equal(audio.playCalls, playsBefore, 'a stopped cue does not play again');
  assert.equal(await hasSettled(speech.done), false);
});

test('done resolves once, and a cue whose recording has stopped does not play again when resumed', async () => {
  const { speaker, audio, clock, cue } = await setup();
  const speech = speaker.speak(cue(0, 1));
  let resolutions = 0;
  speech.done.then(() => { resolutions += 1; });
  await clock.advance(5000);
  const playsBefore = audio.playCalls;
  speech.pause();
  speech.resume();
  await clock.advance(10000);
  assert.equal(resolutions, 1);
  assert.equal(audio.playCalls, playsBefore);
  assert.equal(audio.paused, true);
});

test('stopping an earlier cue does not silence the cue that replaced it', async () => {
  const { speaker, audio, cue } = await setup();
  const earlier = speaker.speak(cue(0, 0));
  speaker.speak(cue(0, 1));
  earlier.stop();
  earlier.pause();
  assert.equal(audio.paused, false);
  assert.equal(audio.currentTime, 4);
});

test('a cue missing from the timing is timed silently, and the fallback is reported once', async () => {
  const { narrationSeconds } = await spec();
  const { speaker, audio, clock, fallbacks } = await setup();
  const unrendered = { id: 'new-cue', say: 'A cue added after the audio was rendered.', pause_after: 0.55 };
  const speech = speaker.speak(unrendered);
  assert.equal(speech.duration, narrationSeconds(unrendered.say));
  assert.equal(audio.playCalls, 0, 'the audio of some other cue is not played');
  await clock.advance(speech.duration * 1000);
  assert.equal(await hasSettled(speech.done), true);
  speaker.speak({ id: 'another', say: 'And one more new cue.' });
  assert.deepEqual(fallbacks, ['missing']);
});

test('a file that fails while a cue plays: that cue keeps its time silently, later cues are timed silently', async () => {
  const { narrationSeconds } = await spec();
  const { speaker, audio, clock, fallbacks, cue } = await setup();
  const playing = speaker.speak(cue(0, 0));
  await clock.advance(1000);
  audio.fail();
  await clock.advance(POLL);
  await clock.advance(2400 - POLL - 1 - POLL);
  assert.equal(await hasSettled(playing.done), false, 'the rest of the cue still takes its time');
  await clock.advance(3 * POLL);
  assert.equal(await hasSettled(playing.done), true);

  const playsBefore = audio.playCalls;
  const speech = speaker.speak(cue(0, 1));
  assert.equal(speech.duration, narrationSeconds(cue(0, 1).say));
  assert.equal(audio.playCalls, playsBefore, 'a failed file is not played again');
  speaker.speak(cue(1, 0));
  assert.deepEqual(fallbacks, ['error']);
});

test('a file that failed before the tour starts is not played at all', async () => {
  const { audioSpeaker } = await speechModule();
  const { narrationSeconds } = await spec();
  const { tour, timing, cue } = await tourWithTiming();
  const clock = fakeClock();
  const audio = fakeAudio({ clock });
  audio.error = { code: 4 };
  const fallbacks = [];
  const speaker = audioSpeaker({ tour, timing, audio, clock, onFallback: reason => fallbacks.push(reason) });
  const speech = speaker.speak(cue(0, 0));
  assert.equal(speech.duration, narrationSeconds(cue(0, 0).say));
  assert.equal(audio.playCalls, 0);
  assert.deepEqual(fallbacks, ['error']);
});

test('a refused play() leaves that cue silent but on time, reports once, and the next cue tries again', async () => {
  const { speaker, audio, clock, fallbacks, cue } = await setup({ refuse: true });
  const follow = followed();
  const refused = speaker.speak(cue(0, 1), { follow });
  await settle();
  assert.deepEqual(fallbacks, ['refused']);
  assert.equal(follow.held, false, 'the cue\'s time runs on the clock');
  await clock.advance(2500);
  assert.equal(await hasSettled(refused.done), true, 'the refused cue still ends on time');

  audio.refuse = false;
  speaker.speak(cue(1, 0));
  await settle();
  assert.equal(audio.paused, false, 'a later cue plays once the browser allows it');
  assert.equal(audio.currentTime, 7);
  assert.deepEqual(fallbacks, ['refused'], 'the status says it once');
});

// Seeking: the player starts a cue partway through, and measures every cue for the tour's timeline.

test('a cue spoken from a point in it plays the recording from there and keeps the time that is left', async () => {
  const { speaker, audio, clock, cue } = await setup();
  // Payment: 4 s to 6.5 s in the file, so 1 s into the cue is 5 s in the file; 1.5 s are left.
  const speech = speaker.speak(cue(0, 1), { from: 1 });
  await settle();
  assert.ok(Math.abs(speech.duration - 2.5) < 1e-9, 'the duration is the whole cue\'s');
  assert.equal(audio.paused, false);
  assert.equal(audio.currentTime, 5);
  await clock.advance(1499 - POLL);
  assert.equal(await hasSettled(speech.done), false);
  await clock.advance(2 * POLL);
  assert.equal(await hasSettled(speech.done), true, 'the cue ends when what is left of it has been said');
});

test('a cue spoken from past its speech is done at once and plays nothing', async () => {
  const { speaker, audio, clock, cue } = await setup();
  const speech = speaker.speak(cue(0, 1), { from: 3 });
  await clock.advance(0);
  assert.equal(await hasSettled(speech.done), true);
  assert.equal(audio.playCalls, 0);
  speech.resume();
  await settle();
  assert.equal(audio.playCalls, 0, 'resume does not play a cue that has nothing left');
});

test('the speakers measure a cue without saying it: the recording\'s stretch, or the silent estimate', async () => {
  const { audioSpeaker, silentSpeaker } = await speechModule();
  const { narrationSeconds } = await spec();
  const { tour, timing, cue } = await tourWithTiming();
  const clock = fakeClock();
  const audio = fakeAudio({ clock });
  const speaker = audioSpeaker({ tour, timing, audio, clock });
  const measured = speaker.measure(cue(0, 1));
  assert.ok(Math.abs(measured.duration - 2.5) < 1e-9);
  assert.deepEqual(measured.words, [[0, 0.1], [8, 0.6]]);
  assert.equal(audio.playCalls, 0);
  const elsewhere = { id: 'other', say: sayOne };
  assert.deepEqual(speaker.measure(elsewhere), { duration: narrationSeconds(sayOne), words: [] }, 'a cue without a stretch is measured silently');
  assert.deepEqual(silentSpeaker(clock).measure(cue(0, 0)), { duration: narrationSeconds(sayOne), words: [] });
});

test('the silent speaker spoken from a point in the cue keeps the time that is left', async () => {
  const { silentSpeaker } = await speechModule();
  const { narrationSeconds } = await spec();
  const clock = fakeClock();
  const speech = silentSpeaker(clock).speak({ say: sayOne }, { from: 1, speed: 2 });
  const left = (narrationSeconds(sayOne) - 1) * 1000 / 2;
  await clock.advance(left - 1);
  assert.equal(await hasSettled(speech.done), false);
  await clock.advance(1);
  assert.equal(await hasSettled(speech.done), true);
});

test('a recording slow to start (the audio device opening) is waited for and heard, not given up after two seconds', async () => {
  const { speaker, clock, fallbacks, cue } = await setup({ lagMs: 4000 });
  const follow = followed();
  const speech = speaker.speak(cue(0, 1), { follow });
  await clock.advance(3900);
  assert.equal(follow.held, true, 'the cue\'s time stands still until the sound starts');
  assert.deepEqual(fallbacks, []);
  await clock.advance(200);
  assert.equal(follow.held, false, 'the sound has started: the cue\'s time follows it');
  assert.equal(speech.heard(), true);
});

test('a recording that never starts is given up after its start allowance', async () => {
  const { speaker, clock, fallbacks, cue } = await setup({ lagMs: 60_000 });
  const speech = speaker.speak(cue(0, 1), {});
  await clock.advance(10_000 + POLL);
  assert.deepEqual(fallbacks, ['stalled']);
  assert.equal(speech.heard(), false);
});

const { test } = require('node:test');
const assert = require('node:assert/strict');

const eyes = import('../../js/stakeholder-interview/portrait-eyes.mjs');
const attention = import('../../js/stakeholder-interview/portrait-attention.mjs');

const onListener = () => ({ look: 0, down: 0 });
const fps = 60;

/** The moments at which the lids have just shut, sampled as a 60 fps display would. */
function shutMoments(at, seconds) {
  const moments = [];
  for (let i = 1; i < seconds * fps; i++) {
    if (at(i / fps).blink === 1 && at((i - 1) / fps).blink < 1) moments.push(i / fps);
  }
  return moments;
}

/** Runs of frames in which the eyes move, as [start, end, distance]. */
function leaps(at, seconds) {
  const moves = [];
  let from = at(0), moving = null;
  for (let i = 1; i <= seconds * fps; i++) {
    const now = at(i / fps);
    const step = Math.hypot(now.look - from.look, now.down - from.down);
    if (step > 1e-9) {
      moving ??= { start: (i - 1) / fps, distance: 0 };
      moving.distance += step;
    } else if (moving) {
      moves.push([moving.start, (i - 1) / fps, moving.distance]);
      moving = null;
    }
    from = now;
  }
  return moves;
}

test('a long silence allows distinct blinks and seeking back restores the same eyes', async () => {
  const { eyeTrack } = await eyes;
  const pauses = [[.34, 4], [4.6, 6], [6.3, 9], [9.4, 10]];
  const at = eyeTrack(onListener, { seed: 6, pauses });
  const shut = shutMoments(at, 11);
  assert.ok(shut.length >= 2, 'eyes do not freeze through a long pause');
  assert.ok(shut.some(time => time > 7), 'blinks continue through the second pause');
  const open = (shut[0] + shut[1]) / 2;
  assert.ok(Array.from({ length: 30 }, (_, i) => at(shut[0] + (shut[1] - shut[0]) * i / 30).blink).includes(0), 'the eyes open between two blinks');
  const during = at(shut[0]), between = at(open);
  at(10.5);
  assert.deepEqual(at(shut[0]), during);
  assert.deepEqual(at(open), between);
  // A second take from the same seed is the same performance.
  assert.deepEqual(eyeTrack(onListener, { seed: 6, pauses })(shut[0]), during);
});

test('the eyes rest on a point and leap to the next instead of gliding', async () => {
  const { eyeTrack } = await eyes;
  // The performance turns the look aside over a third of a second, holds it, and brings it back as slowly.
  const ramp = t => Math.max(0, Math.min(1, (t - 2) / .34, (4.2 - t) / .34));
  const at = eyeTrack(time => ({ look: .5 * ramp(time), down: .2 * ramp(time), lock: 1 }), { seed: 3 });
  const moves = leaps(at, 6);
  assert.ok(moves.length >= 2 && moves.length <= 5, 'one leap out and one back, with at most a small correction: ' + moves.length);
  for (const [start, end] of moves) assert.ok(end - start <= .1, 'a leap is over within a tenth of a second: ' + (end - start));
  assert.ok(Math.abs(at(3).look - .5) < .03 && Math.abs(at(3).down - .2) < .03, 'the eyes arrive where they were wanted');
  assert.ok(Math.abs(at(5.5).look) < .03, 'and return');
  assert.deepEqual([at(3.2).look, at(3.2).down], [at(3.6).look, at(3.6).down], 'a fixation holds still');
});

test('eyes that hold the listener wander a little over the face, and keep still on a point being made', async () => {
  const { eyeTrack } = await eyes;
  for (const listening of [false, true]) {
    const moves = leaps(eyeTrack(onListener, { seed: 2, listening }), 60);
    assert.ok(moves.length >= 20 && moves.length <= 110, 'between one leap in three seconds and two a second: ' + moves.length);
    assert.ok(moves.every(([, , distance]) => distance < .62), 'small movements only');
  }
  const held = eyeTrack(() => ({ look: 0, down: 0, lock: 1 }), { seed: 2 });
  assert.deepEqual(leaps(held, 60), []);
});

test('eyes held on a point away from the listener look around it only when asked to', async () => {
  const { eyeTrack } = await eyes;
  const aside = () => ({ look: -.4, down: .6, lock: 1 });
  for (const seed of [0, 1, 2, 3]) {
    assert.deepEqual(leaps(eyeTrack(aside, { seed }), 60), []);
    assert.ok(leaps(eyeTrack(aside, { seed, explore: 1 }), 60).length > 20);
  }
});

test('the next detail lies mostly on the other side of the point they hold', async () => {
  const { eyeTrack } = await eyes;
  const point = -.4;
  for (const seed of [0, 1, 2, 3]) {
    const at = eyeTrack(() => ({ look: point, down: .6, lock: 1 }), { seed, explore: 1 });
    const sides = leaps(at, 300).map(([, end]) => Math.sign(at(end).look - point));
    const across = sides.slice(1).filter((side, i) => side !== sides[i]).length / (sides.length - 1);
    assert.ok(across > .65 && across < .95, 'share of leaps across the point: ' + across.toFixed(2));
  }
});

test('eyes with a longest rest never stare at one point of a face, and nothing else changes', async () => {
  const { eyeTrack } = await eyes;
  for (let seed = 0; seed < 8; seed++) {
    const times = leaps(eyeTrack(() => ({ look: 0, down: 0, lock: 0 }), { seed, longest: 2 }), 60).map(([start]) => start);
    const rests = times.slice(1).map((at, i) => at - times[i]);
    assert.ok(Math.max(times[0], ...rests) <= 2.1, 'seed ' + seed + ' rests for ' + Math.max(times[0], ...rests));
    // A limit that is never reached costs no draw.
    const free = eyeTrack(onListener, { seed }), patient = eyeTrack(onListener, { seed, longest: 60 });
    for (let i = 0; i < 60 * fps; i++) assert.deepEqual(patient(i / fps), free(i / fps));
  }
});

test('a steadier person’s eyes wander less', async () => {
  const { eyeTrack } = await eyes;
  const count = gaze => [1, 2, 3, 4].reduce((sum, seed) => sum + leaps(eyeTrack(onListener, { seed, gaze }), 120).length, 0);
  assert.ok(count(.2) < count(.8));
});

test('blinks come at uneven intervals, and a listener never stares', async () => {
  const { eyeTrack } = await eyes;
  for (const seed of [0, 1.4, 2.9, 4.2]) {
    const shut = shutMoments(eyeTrack(onListener, { seed, listening: true }), 300);
    const gaps = shut.slice(1).map((time, i) => time - shut[i]);
    const mean = gaps.reduce((a, b) => a + b) / gaps.length;
    const spread = Math.sqrt(gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / gaps.length) / mean;
    assert.ok(Math.max(...gaps) < 5.6, 'no stare longer than a few seconds: ' + Math.max(...gaps));
    assert.ok(shut[0] < 5.6, 'the first blink comes soon');
    assert.ok(spread > .25, 'the rhythm is not a metronome: ' + spread);
    assert.ok(shut.length / 5 > 10 && shut.length / 5 < 26, 'a human rate, per minute: ' + shut.length / 5);
  }
});

test('a blink waits until a stressed word has passed and prefers a silence', async () => {
  const { eyeTrack } = await eyes;
  // One stressed word a second.
  const accents = Array.from({ length: 240 }, (_, i) => i + .5);
  const afterStress = time => time - (Math.floor(time - .5) + .5);
  // In unbroken speech, and with a look that swings aside every few seconds and takes blinks with it.
  for (const wanted of [onListener, time => ({ look: time % 5 > 2.5 ? .5 : 0, down: 0, lock: 1 })]) {
    const shut = shutMoments(eyeTrack(wanted, { seed: 5, accents }), 240);
    assert.ok(shut.length > 40);
    for (const time of shut) {
      const lag = afterStress(time);
      assert.ok(lag > .12 && lag < .9, 'no lids shut on a stressed word: ' + lag.toFixed(2) + ' s after one');
    }
  }
  // With a short silence after every stress, most blinks wait for one.
  const pauses = accents.map(at => [at + .25, at + .45]);
  const paused = shutMoments(eyeTrack(onListener, { seed: 5, accents, pauses }), 240);
  const inSilence = paused.filter(time => afterStress(time) > .25 && afterStress(time) < .6).length;
  assert.ok(inSilence > .6 * paused.length, 'most blinks fall in the silences: ' + inSilence + ' of ' + paused.length);
  const unpaused = shutMoments(eyeTrack(onListener, { seed: 5, accents }), 240);
  assert.ok(inSilence / paused.length > 1.5 * unpaused.filter(time => afterStress(time) > .25 && afterStress(time) < .6).length / unpaused.length);
});

test('no blink begins in a busy stretch, and none is lost for it', async () => {
  const { eyeTrack } = await eyes;
  // Two thirds of a second in every three, in unbroken speech and with a look that takes blinks with it.
  const busy = Array.from({ length: 80 }, (_, i) => [3 * i + 1, 3 * i + 1.66]);
  for (const wanted of [onListener, time => ({ look: time % 5 > 2.5 ? .5 : 0, down: 0, lock: 1 })]) {
    const at = eyeTrack(wanted, { seed: 5, listening: true, busy });
    const closing = [];
    for (let i = 1; i < 240 * fps; i++) if (at(i / fps).blink > 0 && at((i - 1) / fps).blink === 0) closing.push(i / fps);
    assert.ok(closing.length > 40, closing.length + ' blinks in four minutes');
    for (const time of closing) {
      const phase = time % 3;
      assert.ok(phase < 1 + 2 / fps || phase > 1.66, 'a blink begins ' + (phase - 1).toFixed(2) + ' s into a busy stretch');
    }
  }
});

test('a blink that waits for a busy stretch does not land on a stressed word or in the next stretch', async () => {
  const { eyeTrack } = await eyes;
  // Each stretch ends on a stressed word, and another one follows at once.
  const starts = Array.from({ length: 60 }, (_, i) => 4 * i + 1);
  const busy = starts.flatMap(at => [[at, at + .7], [at + .8, at + 1.4]]);
  const accents = starts.map(at => at + .72);
  for (const seed of [2, 5, 8]) {
    const at = eyeTrack(onListener, { seed, listening: true, busy, accents });
    let blinks = 0;
    for (let i = 1; i < 240 * fps; i++) {
      if (!(at(i / fps).blink > 0 && at((i - 1) / fps).blink === 0)) continue;
      blinks++;
      const phase = (i / fps) % 4 - 1;
      assert.ok(phase < 2 / fps || phase > 1.4, 'seed ' + seed + ': a blink begins ' + phase.toFixed(2) + ' s into the first stretch');
    }
    assert.ok(blinks > 40, blinks + ' blinks in four minutes');
  }
});

test('heavy lids close more slowly and stay shut a moment longer', async () => {
  const { eyeTrack } = await eyes;
  const closedFor = heavy => {
    const at = eyeTrack(onListener, { seed: 8, heavy });
    let frames = 0;
    for (let i = 0; i < 120 * fps; i++) if (at(i / fps).blink > .5) frames++;
    return frames / shutMoments(at, 120).length;
  };
  assert.ok(closedFor(() => 1) > 1.3 * closedFor(() => 0));
});

test('a sweeping look often takes a blink with it', async () => {
  const { eyeTrack } = await eyes;
  // The look swings well aside every four seconds.
  const at = eyeTrack(time => ({ look: time % 4 > 2 ? .5 : 0, down: 0, lock: 1 }), { seed: 9 });
  const shut = shutMoments(at, 120);
  const turns = Array.from({ length: 59 }, (_, i) => 2 * (i + 1));
  const covered = turns.filter(turn => shut.some(time => Math.abs(time - turn) < .2)).length;
  assert.ok(covered > 15 && covered < turns.length, 'often, and not every time: ' + covered + ' of ' + turns.length);
});

test('a speaker looks away to think in the silences, more readily if their eyes wander, and never across a stressed word', async () => {
  const { attentionTrack, attentionAt } = await attention;
  // Two-second phrases of four words, half a second apart, with the third word of each stressed.
  const words = [], stresses = [];
  for (let phrase = 0; phrase < 40; phrase++) {
    const start = phrase * 2.5;
    for (let word = 0; word < 4; word++) words.push([start + word * .5, start + word * .5 + .45]);
    stresses.push({ at: start + 1.2, accent: true });
  }
  const steady = attentionTrack(words, 100, 4, stresses, { gaze: .2 });
  const restless = attentionTrack(words, 100, 4, stresses, { gaze: .8 });
  assert.ok(steady.length > 3 && restless.length > steady.length, steady.length + ' and ' + restless.length);
  for (const glance of restless) {
    assert.ok(glance.span >= .5 && glance.span <= 1.3);
    const away = time => Math.abs(attentionAt(restless, time).look);
    assert.ok(away(glance.at + glance.span / 2) > .3, 'the eyes leave the listener');
    for (const { at } of stresses) assert.ok(away(at) < .12, 'and are back for the stressed word at ' + at);
  }
  assert.ok(restless.some(glance => glance.lift < 0) && restless.some(glance => glance.lift > 0), 'down to remember, sometimes up to search');
  assert.deepEqual(attentionAt(restless, 30), attentionAt(restless, 30));
  assert.deepEqual(attentionAt([], 3), { look: 0, down: 0, turn: 0, tilt: 0 });
});

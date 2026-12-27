const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');

const load = async (...names) => Object.assign({}, ...await Promise.all(names.map(name => import(`../../js/voidbound/${name}.mjs`))));
const every = (from, to, step = 1/60) => Array.from({ length: Math.round((to-from)/step) }, (_, i) => from+i*step);

test('the clock counts to twelve, then names the emergency until the picture fades', async () => {
  const { clockReading, collapseStart, fieldOff, openingAudio } = await load('flight-clock', 'opening-cues');
  assert.match(clockReading(collapseStart).words, /^JUMP +\+00:12$/, 'twelve can be read on “Twelve.”');
  for (const time of every(fieldOff, openingAudio.crossing.duration)) {
    assert.deepEqual(clockReading(time), { words: 'EMERGENCY EXIT', turned: 1 }, `at ${time}`);
  }
});

test('the clock changes its words once and softly', async () => {
  const { clockReading, jumpStart, openingAudio } = await load('flight-clock', 'opening-cues');
  let before = 0;
  for (const time of every(jumpStart, openingAudio.crossing.duration)) {
    const { turned } = clockReading(time);
    assert.ok(turned >= before && turned-before < .1, `at ${time}`);
    before = turned;
  }
});

test('the blow turns and pushes the ship the way the rock was flying', async () => {
  const { breach, drift, tumble } = await load('hull-strike');
  // Along the keel to the bow, down, out to starboard. The rock comes from
  // ahead, below and starboard.
  assert.ok(drift.every(v => v < 0), 'aft, up and to port');
  // The struck place itself moves away from the rock, on top of the drift.
  const [x, y, z] = breach, [a, b, c] = tumble;
  assert.ok(a*y-b*x < 0 && c*x-a*z < 0, 'the struck side swings away');
  // Slowly: a great ship takes many seconds for a turn.
  assert.ok(Math.hypot(...tumble) > .03 && Math.hypot(...tumble) < .35);
});

test('what flies keeps its speed on the screen through the hit', async () => {
  const { hullStrike, jumpTime, openingAudio, sceneTime, timing } = await load('flight-clock', 'flight-time', 'opening-cues', 'edit');
  const film = voice => jumpTime(sceneTime('crossing', timing('crossing').lead/1000+voice));
  const rate = voice => (film(voice+.05)-film(voice))/.05;
  const before = rate(hullStrike-.1);
  for (const time of every(hullStrike, openingAudio.crossing.duration, .1)) {
    assert.ok(Math.abs(rate(time)/before-1) < .02, `at ${time}`);
  }
});

test('the core stands by until Mara calls it online, and is awake before Kite speaks', async () => {
  const { coreAt, openingAudio, openingPerformances } = await load('core-light', 'opening-cues', 'speech-cues');
  const { starts } = openingAudio.kite, online = starts[1]+openingPerformances['kite-1'][1].online/100;
  for (const time of every(-.3, online)) {
    const { inner, eye, rings, hall } = coreAt(time);
    assert.deepEqual([inner, eye, rings, hall], [0, 0, 0, 0], `at ${time}`);
  }
  const first = part => every(online, starts[2]).find(time => coreAt(time)[part] > .5);
  const order = ['inner', 'eye', 'rings', 'hall'].map(first);
  assert.deepEqual(order, [...order].sort((a, b) => a-b), 'the light spreads from the inside');
  const { inner, eye, rings, hall } = coreAt(starts[2]-.5);
  assert.deepEqual([inner, eye, rings, hall], [1, 1, 1, 1]);
});

test('the core answers its name, and speaks only while Kite does', async () => {
  const { coreAt, openingAudio, openingPerformances } = await load('core-light', 'opening-cues', 'speech-cues');
  const { starts, duration } = openingAudio.kite, name = starts[1]+openingPerformances['kite-1'][1].kite/100;
  assert.equal(coreAt(name).attention, 0);
  assert.ok(coreAt(name+.8).attention > .9);
  assert.ok(every(-.3, starts[2]).every(time => coreAt(time).speech === 0));
  assert.ok(every(starts[2], duration).filter(time => coreAt(time).speech > .5).length > 60);
  assert.ok(coreAt(duration+.6).speech < .05, 'then it rests');
});

test('without voices the core comes on by itself', async () => {
  const { coreAt } = await load('core-light');
  assert.equal(coreAt(undefined, 0).eye, 0);
  assert.deepEqual(coreAt(undefined, 4), { inner: 1, eye: 1, rings: 1, hall: 1, speech: 0, attention: 0 });
});

test('the log light follows each of the Captain’s entries and rests between them', async () => {
  const { loudnessAt, line, ends } = await load('log-loudness', 'cold-plates-people');
  let previousEnd = 0;
  for (const n of [0, 1, 40]) {
    const { begins } = line(n);
    assert.equal(loudnessAt((previousEnd+begins)/2), 0, `before entry ${n}`);
    const levels = every(begins, ends(n)).map(loudnessAt);
    assert.ok(levels.every(level => level >= 0 && level <= 1), `range during entry ${n}`);
    assert.ok(Math.max(...levels)-Math.min(...levels) > .5, `speech during entry ${n}`);
    previousEnd = ends(n);
  }
  assert.equal(loudnessAt(previousEnd+.5), 0);
});

for (const [film, light] of [['opening', 'kite-loudness'], ['new-instrument', 'log-loudness']]) {
  test(`${light} was measured on the voice track played in ${film}`, async () => {
    const { measuredFrom, storyFilms } = await load(light, 'story-films');
    const recording = readFileSync(new URL(storyFilms[film].sound));
    assert.equal(measuredFrom, createHash('sha256').update(recording).digest('hex'),
      'run uv run scripts/measure_kite_voice.py');
  });
}

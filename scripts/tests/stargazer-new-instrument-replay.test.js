// Exercise 2 on one board: the replay is repeatable and quick enough to run on every change the student makes
// (tmp/stargazer-exercise-2/design.md, section 9).
const assert = require('node:assert/strict');
const { test } = require('node:test');

const load = () => Promise.all([
  import('../../js/voidbound/exercises/new-instrument-board-recordings.mjs'),
  import('../../js/voidbound/exercises/new-instrument-board-design.mjs'),
  import('../../js/voidbound/exercises/new-instrument-board-replay.mjs'),
]).then(([recordings, design, replay]) => ({ ...recordings, ...design, ...replay }));

const split = { optical: 'general', heat: 'general', laser: 'general', join: 'match', window: 1000, laserWindow: 0, laserProcessor: 2 };

test('the same design always gives the same report, and the recordings are the same every time', async () => {
  const { boardDesign, lastNight, tonight, replay } = await load();
  const twice = recording => [replay(boardDesign(split), recording()), replay(boardDesign(split), recording())].map(r => JSON.stringify(r.report));
  for (const recording of [lastNight, tonight]) {
    const [first, second] = twice(recording);
    assert.equal(first, second);
  }
});

test('every pipe reports what flows in it and how many items passed', async () => {
  const { boardDesign, tonight, replay, KINDS } = await load();
  const result = replay(boardDesign(split), tonight());
  const kinds = new Set(Object.values(result.pipes).map(pipe => pipe.kind));
  for (const kind of ['A', 'B', 'C', 'frame', 'sample', 'dim', 'burst']) assert.ok(kinds.has(kind), kind);
  for (const pipe of Object.values(result.pipes)) {
    assert.ok(KINDS[pipe.kind]);
    assert.ok(pipe.items > 0, `${pipe.from} -> ${pipe.to}`);
  }
});

test('simultaneous camera readings reach the pipes in source order before a filter finishing at the same time', async () => {
  const { boardDesign, tonight, replay } = await load();
  const recording = tonight();
  const reading = (sensor, at) => ({ ...recording.sources[sensor][0], at });
  // The first frame finishes Unpack at 1 ms, when all three readings arrive.
  const sources = {
    optical: [reading('optical', 0), reading('optical', 1)],
    heat: [reading('heat', 1)],
    laser: [reading('laser', 1)],
  };
  const { tap, pipes } = replay(boardDesign(split), { ...recording, sources }, { tap: { fromMs: 1, toMs: 4 } });
  // The newly unpacked frame must wait behind the readings that just arrived.
  assert.deepEqual(tap.items.map(({ sentMs, pipe }) => [sentMs, pipes[pipe].kind]), [
    [1, 'A'], [1, 'B'], [1, 'C'], [1, 'frame'],
    [2, 'frame'], [2, 'sample'], [3, 'frame'],
  ]);
});

test('one replay of both recordings takes under 150 ms', async () => {
  const { boardDesign, lastNight, tonight, replay } = await load();
  const design = boardDesign(split);
  lastNight(); tonight();
  replay(design, lastNight()); replay(design, tonight()); // warm the code once, as the board does on opening
  const times = [1, 2, 3].map(() => { const t0 = performance.now(); replay(design, lastNight()); replay(design, tonight()); return performance.now() - t0; });
  assert.ok(Math.min(...times) < 150, `${times.map(Math.round).join(', ')} ms`);
});

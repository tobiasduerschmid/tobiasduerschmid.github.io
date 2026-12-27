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

test('one replay of both recordings takes under 150 ms', async () => {
  const { boardDesign, lastNight, tonight, replay } = await load();
  const design = boardDesign(split);
  lastNight(); tonight();
  replay(design, lastNight()); replay(design, tonight()); // warm the code once, as the board does on opening
  const times = [1, 2, 3].map(() => { const t0 = performance.now(); replay(design, lastNight()); replay(design, tonight()); return performance.now() - t0; });
  assert.ok(Math.min(...times) < 150, `${times.map(Math.round).join(', ')} ms`);
});

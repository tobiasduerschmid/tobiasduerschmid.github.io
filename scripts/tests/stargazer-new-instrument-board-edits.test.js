// Exercise 2 on one board: the edits made through Kite's column (js/voidbound/exercises/new-instrument-board-edits.mjs).
// A pipe whose ports disagree is refused at the edit with its reason; everything else is allowed and judged at replay.
const assert = require('node:assert/strict');
const { test } = require('node:test');

const load = () => Promise.all([
  import('../../js/voidbound/exercises/new-instrument-board-edits.mjs'),
  import('../../js/voidbound/exercises/new-instrument-board-design.mjs'),
  import('../../js/voidbound/exercises/new-instrument-board-judge.mjs'),
]).then(([edits, design, judge]) => ({ ...edits, ...design, ...judge }));

test('in the chain as found, only Drop damaged A and Calibrate A can swap; every other move is refused with the kinds that disagree', async () => {
  const { applyEdit, asFound, boardDesign, sameDesign } = await load();
  const fixed = applyEdit(asFound(), { op: 'move', node: 'optical2-dropA', before: 'optical1-calibrateA' });
  assert.ok(sameDesign(fixed.design, boardDesign({ optical: 'legacy' })), 'the box ids differ, the chain is the same');
  const sample = applyEdit(asFound(), { op: 'move', node: 'optical3-measureA', before: 'optical1-calibrateA' });
  assert.equal(sample.refused.kind, 'sample');
  assert.equal(sample.refused.reason, 'Calibrate A takes raw frames of format A, but this pipe carries one number per item');
  assert.equal(applyEdit(asFound(), { op: 'move', node: 'optical2-dropA', after: 'optical3-measureA' }).refused.kind, 'sample');
});

test('a refused pipe says what kind of mismatch it is: a general filter on raw frames, a copy on another camera, a second pipe into a full port', async () => {
  const { applyEdit, boardDesign } = await load();
  const fixed = boardDesign({ optical: 'legacy' });
  const raw = applyEdit(fixed, { op: 'add', filter: 'drop', after: 'heat' }).refused;
  assert.deepEqual([raw.kind, raw.format], ['raw', 'B']);
  assert.equal(applyEdit(fixed, { op: 'add', filter: 'dropB', after: 'camera' }).refused.kind, 'copy');
  const withHeat = applyEdit(applyEdit(fixed, { op: 'add', filter: 'measureB', after: 'heat' }).design, { op: 'add', filter: 'calibrateB', after: 'heat' }).design;
  const port = applyEdit(withHeat, { op: 'connect', from: 'measureB-1', to: 'detect' }).refused;
  assert.deepEqual([port.kind, port.filter, port.uses], ['port', 'Detect dims', 'Measure A']);
  const withMatch = applyEdit(withHeat, { op: 'add', filter: 'match', after: 'detect' }).design;
  assert.equal(applyEdit(withMatch, { op: 'connect', from: 'count', to: 'match-1' }).refused.kind, 'loop');
});

test('an open port is allowed at the edit and named at the replay', async () => {
  const { applyEdit, boardDesign, judge } = await load();
  const withMatch = applyEdit(boardDesign({ optical: 'legacy' }), { op: 'add', filter: 'match', after: 'detect' });
  assert.ok(withMatch.design);
  assert.equal(withMatch.design.nodes.find(node => node.filter === 'match').params.window, 0, 'a new Match comes with no wait: the wait is the student’s to set');
  const judged = judge(withMatch.design, { sources: ['camera', 'heat'] });
  assert.equal(judged.kind, 'open-port');
  assert.equal(judged.values.filter, 'The heat camera');
});

test('Change to general turns every branch of copies into its Unpack and the general filters in one edit, and the result holds', async () => {
  const { applyEdit, boardDesign, judge } = await load();
  const copies = boardDesign({ heat: 'copy', window: 600 });
  const general = applyEdit(copies, { op: 'general' }).design;
  const filters = general.nodes.map(node => node.filter);
  assert.ok(['unpackA', 'unpackB', 'drop', 'calibrate', 'measure'].every(filter => filters.includes(filter)));
  assert.ok(!filters.some(filter => /^(drop|calibrate|measure)[AB]$/.test(filter)));
  assert.equal(judge(general, { sources: ['camera', 'heat'] }).kind, 'holds');
  assert.equal(applyEdit(general, { op: 'general' }).refused.kind, 'other');
  // The laser's copies lose Measure C: Unpack C already gives one number per reading.
  const laser = applyEdit(boardDesign({ heat: 'copy', laser: 'copy', window: 600, laserWindow: 0 }), { op: 'general' }).design;
  assert.ok(!laser.nodes.some(node => node.filter === 'measureC' || node.filter === 'measure' && node.id.startsWith('laser')));
});

test('the store put after Detect dims takes Count bursts’ place, so the chain never has Report without bursts', async () => {
  const { applyEdit, boardDesign } = await load();
  const fixed = boardDesign({ optical: 'legacy' });
  assert.match(applyEdit(fixed, { op: 'remove', node: 'count' }).refused.reason, /Report takes bursts, but this pipe carries dims/);
  const store = applyEdit(fixed, { op: 'add', filter: 'store', after: 'detect' }).design;
  assert.ok(!store.nodes.some(node => node.filter === 'count'));
  assert.deepEqual(store.nodes.find(node => node.filter === 'report').in, ['store-1']);
});

test('Runs on and the window change only what they name; Report stays on the bridge', async () => {
  const { applyEdit, boardDesign } = await load();
  const design = boardDesign({ optical: 'general', heat: 'general', laser: 'general', window: 600, laserWindow: 0 });
  const moved = applyEdit(design, { op: 'runs-on', node: 'laser1-unpackC', processor: 2 }).design;
  assert.equal(moved.nodes.find(node => node.id === 'laser1-unpackC').processor, 2);
  assert.equal(applyEdit(design, { op: 'runs-on', node: 'report', processor: 2 }).refused.kind, 'other');
  assert.equal(applyEdit(design, { op: 'window', node: 'matchHeat', ms: 400 }).design.nodes.find(node => node.id === 'matchHeat').params.window, 400);
  assert.ok(applyEdit(design, { op: 'window', node: 'matchHeat', ms: 450 }).refused, 'only the dial’s settings');
});

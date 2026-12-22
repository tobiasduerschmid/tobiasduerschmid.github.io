// The design a student changes in Dead Air's software bay (js/voidbound/design-session.mjs): each design the rack or
// the console applies is recognised, measured and saved; a design that moves a fixed part is not saved; a run is a
// stimulus shown for the student's own design once a plan is told.
const assert = require('node:assert/strict');
const { test } = require('node:test');

const load = file => import('../../js/voidbound/' + file);

async function session() {
  const { loadEntry } = await load('exercise-registry.mjs');
  const { emptyProducts } = await load('voyage-save.mjs');
  const entry = await loadEntry('dead-air');
  const state = { products: emptyProducts(), view: { pins: new Set(), heard: new Set() } };
  let refreshed = 0;
  const applied = [];
  const { createDesignSession } = await load('design-session.mjs');
  const design = createDesignSession({
    exercise: entry.content, entry, getState: () => state,
    change: mutate => mutate(state.products), refresh: () => { refreshed += 1; },
  });
  design.attach({ apply: model => { applied.push(model); return true; } });
  return { entry, state, design, applied, refreshed: () => refreshed };
}

test('an applied design is recognised, measured and saved with its controls', async () => {
  const { entry, state, design, applied } = await session();
  const moved = entry.design.applySimple(entry.design.startingDesign(), 'spare', 'RailB');
  design.use(moved);
  assert.equal(applied.length, 1, 'the open console gets the design');
  assert.equal(state.products.design.optionId, 'passive-redundancy');
  assert.equal(state.products.design.meetsCard, true);
  assert.deepEqual(state.products.design.controls, { readiness: 'passive', timeout: 4 });
  design.use(entry.design.applyControl(moved, 'timeout', 2));
  assert.equal(state.products.design.controls.timeout, 2, 'the dial’s timeout is saved with the design');
});

test('a run is noted only for a recognised design once a plan is told', async () => {
  const { entry, state, design } = await session();
  const moved = entry.design.applySimple(entry.design.startingDesign(), 'spare', 'RailB');
  design.use(moved);
  assert.deepEqual(state.products.design.runs, [], 'before the plan nothing counts as the student’s run');
  state.products.design.plans = [{ rail: 'RailB', reason: 'no-shared-rail' }];
  design.setStimulus('rail-b');
  assert.deepEqual(state.products.design.runs, [{ optionId: 'passive-redundancy', stimulusId: 'rail-b' }]);
  design.noteRuns(['rail-a', 'rail-b']);
  assert.deepEqual(state.products.design.runs.map(run => run.stimulusId), ['rail-b', 'rail-a'], 'each run once');
});

test('a design that moves a fixed part is named and not saved, and the last recognised one comes back', async () => {
  const { entry, state, design, refreshed } = await session();
  design.use(entry.design.startingDesign());
  const saved = structuredClone(state.products.design.model);
  const broken = structuredClone(saved);
  broken.instances.find(item => item.id === 'sensor').host = 'RailA';
  design.assess(broken);
  assert.match(design.fixedPart(), /reserve power/);
  assert.deepEqual(state.products.design.model, saved, 'the saved design stays the recognised one');
  assert.ok(refreshed() > 0, 'the room shows the named part');
  assert.equal(design.restore(), true);
  assert.equal(design.fixedPart(), null);
});

// The simulator's flow (analyzeArchitecture's `flow` option, js/architecture-studio/flow-recorder.ts): the first run's
// hand-offs on every connection and every item's wait and service at every component, inside a window, so a stage can
// draw the run moving. What it records must agree with the run's own measurements.
const assert = require('node:assert/strict');
const test = require('node:test');
const { asFound, fullDesign } = require('./helpers/architecture-studio-pipeline-models.js');

const analysis = import('../../js/architecture-studio/analysis.mjs');

test('every hand-off on a pipe inside the window is recorded, at the time it was sent', async () => {
  const { analyzeArchitecture } = await analysis;
  const { flow } = analyzeArchitecture(asFound(), {}, { flow: { windowMs: 1000 } });
  assert.equal(flow.windowMs, 1000);
  const sent = flow.items.filter(item => item.connection === 'camera--calibrateA').map(item => item.sentMs);
  assert.equal(sent.length, 20, 'the camera sends a frame every 50 ms');
  assert.deepEqual(sent.slice(0, 3), [0, 50, 100]);
  assert.ok(flow.items.every(item => item.sentMs < 1000));
});

test('an item takes its component’s service time to pass it, after its wait', async () => {
  const { analyzeArchitecture } = await analysis;
  const { flow } = analyzeArchitecture(asFound(), {}, { flow: { windowMs: 1000 } });
  const measure = flow.services.filter(item => item.instance === 'measureA');
  assert.ok(measure.length >= 19);
  for (const item of measure) {
    assert.ok(Math.abs(item.endMs - item.startMs - 2) < 1e-9, 'MeasureA works 2 ms on an item');
    assert.ok(item.startMs >= item.admittedMs);
  }
});

test('on an overloaded processor the waits grow, as the run measures them', async () => {
  const { analyzeArchitecture } = await analysis;
  const result = analyzeArchitecture(fullDesign({ laserHost: 'Processor1' }), {}, { flow: { windowMs: 2000, maxItems: 100000 } });
  const waits = result.flow.services.filter(item => item.instance === 'laserCalibrate').map(item => item.startMs - item.admittedMs);
  assert.ok(waits.at(-1) > waits[0] + 100, `the wait at laserCalibrate grows: ${waits[0]} → ${waits.at(-1)}`);
  const longest = Math.max(...waits);
  const measured = result.simulated.instances.find(item => item.id === 'laserCalibrate').waiting.maxMs;
  assert.ok(longest <= measured + 1e-9, 'no recorded wait is longer than the run measured');
});

test('the same design gives the same flow, and a cap says the flow was cut', async () => {
  const { analyzeArchitecture } = await analysis;
  const first = analyzeArchitecture(fullDesign(), {}, { flow: { windowMs: 500 } }).flow;
  const second = analyzeArchitecture(fullDesign(), {}, { flow: { windowMs: 500 } }).flow;
  assert.deepEqual(first, second);
  const capped = analyzeArchitecture(fullDesign(), {}, { flow: { windowMs: 500, maxItems: 10 } }).flow;
  assert.equal(capped.items.length + capped.services.length <= 10, true);
  assert.equal(capped.truncated, true);
  assert.equal(first.truncated, false);
});

test('without the option a run records no flow', async () => {
  const { analyzeArchitecture } = await analysis;
  assert.equal(analyzeArchitecture(asFound()).flow, undefined);
});

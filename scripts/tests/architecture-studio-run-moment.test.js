// A run shown at a moment (run-moment.mjs): what each host and component was doing at a time of the first run.
const assert = require('node:assert/strict');
const test = require('node:test');
const { gatedDesign } = require('./helpers/architecture-studio-watch-models.js');

const engine = import('../../js/architecture-studio/analysis.mjs');
const moments = import('../../js/architecture-studio/run-moment.mjs');

/** A heartbeat-watched worker on Machine with a warm spare on Spare; Machine loses power from 5 s to 15 s. */
function design() {
  const model = gatedDesign({ method: 'heartbeat', intervalMs: 1000, timeoutMs: 2000, mttfMs: null, startupMs: 300, horizonMs: 20000,
    monitorHost: { mttfMs: null, mttrMs: null } });
  model.hosts.push({ id: 'Spare', slots: 2, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 });
  const link = (id, from, to) => ({ id, from, to, latencyMs: 0, bandwidthMbps: 1000, bidirectional: true });
  model.networkLinks.push(link('a', 'Spare', 'Machine'), link('b', 'Spare', 'Monitor'));
  model.tacticApplications = [{ id: 'warmSpare', request: {
    id: 'replicate-and-distribute', instanceId: 'worker', ingressConnectionId: 'handoff', replicas: [{ id: 'spare', host: 'Spare', standby: true }],
  } }];
  model.hosts[0].outages = [{ atMs: 5000, forMs: 10000 }];
  return model;
}

test('before the outage the worker is on duty and its spare stands by; during it the spare is on duty', async () => {
  const { analyzeArchitecture } = await engine;
  const { runMoment } = await moments;
  const model = design();
  const result = analyzeArchitecture(model);
  const before = runMoment(model, result, 4000);
  assert.deepEqual([...before.hosts], []);
  assert.deepEqual(Object.fromEntries(before.components), { worker: 'duty', spare: 'standby' });
  const during = runMoment(model, result, 10000);
  assert.deepEqual([...during.hosts], [['Machine', 'host-down']]);
  assert.deepEqual(Object.fromEntries(during.components), { worker: 'host-down', gate: 'host-down', spare: 'duty' });
  // While the spare starts it is neither standing by nor on duty yet.
  assert.equal(runMoment(model, result, 6100).components.get('spare'), 'starting');
});

test('a result without an availability timeline shows nothing', async () => {
  const { runMoment } = await moments;
  const empty = runMoment(design(), { simulated: {} }, 1000);
  assert.equal(empty.hosts.size + empty.components.size, 0);
});

test('a timeline the page made itself is read the same way as the Studio\'s own run', async () => {
  const { runMoment } = await moments;
  const timeline = { horizonMs: 1000, outages: [{ host: 'Spare', fromMs: 200, toMs: 600 }], rows: [
    { id: 'worker', role: 'component', intervals: [{ state: 'serving', fromMs: 0, toMs: 400 }, { state: 'failed', fromMs: 400, toMs: 1000 }] },
  ] };
  const moment = runMoment(design(), { availabilityTimeline: timeline }, 500);
  assert.deepEqual([...moment.hosts], [['Spare', 'host-down']]);
  assert.equal(moment.components.get('worker'), 'failed');
  assert.equal(moment.components.get('spare'), 'host-down', 'a part with no row of its own has no power when its device has none');
});

// A network link's outage at a set time: frames that reach the link while it is down wait in its FIFO and cross once
// it is back, the same in every run; what the wait means is the connection's own business (a deadline missed, a call
// timed out). A frame already crossing finishes its hop.
const assert = require('node:assert/strict');
const test = require('node:test');

const engine = import('../../js/architecture-studio/analysis.mjs');

async function analyzed(document) {
  const { analyzeArchitecture, validateArchitecture } = await engine;
  assert.deepEqual(validateArchitecture(document, { forRun: true }), [], 'the model is valid for a run');
  return analyzeArchitecture(document);
}

const host = id => ({ id, slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 });
const passOn = id => ({ id, inputs: [{ id: 'take', event: 'Reading' }], outputs: [{ id: 'send', event: 'Reading' }],
  handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 0, emit: ['send'] }] }] });

/** A sensor on host `a` sends a reading every 10 ms from 0 until 100 ms over link `wire` (1 ms) to a display on `b`. */
function wired(wire = {}) {
  return {
    version: 1, title: 'Wired',
    types: [passOn('Sensor'), passOn('Display')],
    instances: [{ id: 'sensor', type: 'Sensor', host: 'a', queue: 8 }, { id: 'display', type: 'Display', host: 'b', queue: 8 }],
    hosts: [host('a'), host('b')],
    connections: [{ id: 'readings', from: 'sensor.send', to: 'display.take', mode: 'queue', delayMs: 0 }],
    networkLinks: [{ id: 'wire', from: 'a', to: 'b', latencyMs: 1, bandwidthMbps: 1e6, bidirectional: true, ...wire }],
    workloads: [{ id: 'readings', target: 'sensor.take', completion: 'display.send', schedule: 'periodic', startMs: 0, intervalMs: 10,
      untilMs: 100, deadlineMs: 5 }],
    experiment: { horizonMs: 200, replications: 1, seed: 5 },
  };
}

const outputTimes = result => result.trace.filter(entry => entry.event === 'Output' && entry.subject === 'display.send')
  .map(entry => Math.round(entry.timeMs * 1000) / 1000);

test('frames wait while the link is down and cross when it is back', async () => {
  const plain = await analyzed(wired());
  assert.deepEqual(outputTimes(plain).slice(0, 6).map(Math.round), [1, 11, 21, 31, 41, 51]);
  const cut = await analyzed(wired({ outages: [{ atMs: 20, forMs: 30 }] }));
  assert.equal(cut.stochastic, false);
  // The readings sent at 20, 30 and 40 ms wait for the link and cross at 50 ms with the one sent then; none is lost,
  // and only those three miss the 5 ms deadline.
  assert.deepEqual(outputTimes(cut).map(Math.round), [1, 11, 51, 51, 51, 51, 61, 71, 81, 91]);
  const { arrivals, observed, onTime } = cut.simulated.workloads[0];
  assert.deepEqual({ arrivals, observed, onTime }, { arrivals: 10, observed: 10, onTime: 7 });
  assert.deepEqual(cut.linkOutages, [{ link: 'wire', fromMs: 20, toMs: 50 }]);
});

test('outages of one link may not overlap', async () => {
  const { validateArchitecture } = await engine;
  const messages = validateArchitecture(wired({ outages: [{ atMs: 10, forMs: 30 }, { atMs: 20, forMs: 5 }] }))
    .map(issue => `${issue.path}: ${issue.message}`);
  assert.deepEqual(messages, ['networkLinks[0].outages[1]: Outages of one link must not overlap.']);
});

test('the text form writes a link outage in its link and reads it back', async () => {
  const { parseDesignDsl, printDesignDsl } = await engine;
  const text = printDesignDsl(wired({ outages: [{ atMs: 20, forMs: 30 }] }));
  assert.match(text, /Link wire \{[^}]*Outage At 20 ms For 30 ms;/);
  assert.deepEqual(parseDesignDsl(text).networkLinks[0].outages, [{ atMs: 20, forMs: 30 }]);
});

test('a site link has outages too', async () => {
  const design = wired();
  delete design.networkLinks;
  design.hosts = [{ ...host('a'), site: 'ground' }, { ...host('b'), site: 'orbit' }];
  design.sites = [{ id: 'ground', latencyMs: 0, bandwidthMbps: 1e6 }, { id: 'orbit', latencyMs: 0, bandwidthMbps: 1e6 }];
  design.siteLinks = [{ id: 'uplink', from: 'ground', to: 'orbit', latencyMs: 1, bandwidthMbps: 1e6, outages: [{ atMs: 20, forMs: 30 }] }];
  const result = await analyzed(design);
  assert.deepEqual(outputTimes(result).map(Math.round), [1, 11, 51, 51, 51, 51, 61, 71, 81, 91]);
  assert.deepEqual(result.linkOutages, [{ link: 'uplink', fromMs: 20, toMs: 50 }]);
});

const assert = require('node:assert/strict');
const test = require('node:test');

async function describeEdits(baseline, edit) {
  const { proposalChanges } = await import('../../js/architecture-studio/proposal-changes.mjs');
  const { describeChange } = await import('../../js/architecture-studio/proposal-display.mjs');
  const candidate = structuredClone(baseline);
  edit(candidate);
  return proposalChanges(baseline, candidate).changes.map(change => describeChange(change, baseline, candidate));
}

test('a nested service time identifies the handler, input and outcome, with units on both sides', async () => {
  const [change] = await describeEdits({
    types: [{ id: 'Decoder', handlers: [{ input: 'decode', outcomes: [{ durationMs: 820 }] }] }],
  }, model => { model.types[0].handlers[0].outcomes[0].durationMs = 410; });

  assert.match(change.name, /Decoder/);
  assert.match(change.property, /Handler 1.*decode.*Outcome 1.*Service time/);
  assert.equal(change.current, '820 ms');
  assert.equal(change.proposed, '410 ms');
});

test('a workload fraction and a scenario threshold use their own scales and metric directions', async () => {
  const changes = await describeEdits({
    workloads: [{ id: 'contact', onTimeTarget: 0.99 }],
    review: { scenarios: [{ id: 'QS1', metric: 'on-time', threshold: 95 }] },
  }, model => {
    model.workloads[0].onTimeTarget = 0.995;
    Object.assign(model.review.scenarios[0], { metric: 'mean-latency', threshold: 250 });
  });

  const target = changes.find(change => change.property === 'On-time target');
  assert.equal(target.current, '99%');
  assert.equal(target.proposed, '99.5%');
  const threshold = changes.find(change => change.property === 'Threshold');
  assert.match(threshold.name, /QS1/);
  assert.equal(threshold.current, 'Requests on time ≥ 95%');
  assert.equal(threshold.proposed, 'Mean response time ≤ 250 ms');
});

test('deployment values distinguish power, bandwidth and payload size even for an event named queue', async () => {
  const changes = await describeEdits({
    hosts: [{ id: 'Compute', activeW: 2.5 }],
    networkLinks: [{ id: 'Uplink', bandwidthMbps: 1 }],
    eventSizes: { queue: 1 },
  }, model => {
    model.hosts[0].activeW = 3;
    model.networkLinks[0].bandwidthMbps = 2;
    model.eventSizes.queue = 125;
  });

  assert.equal(changes.find(change => change.name.includes('Compute')).current, '2.5 W');
  assert.equal(changes.find(change => change.name.includes('Uplink')).proposed, '2 Mbps');
  const event = changes.find(change => change.name.includes('queue'));
  assert.equal(event.current, '1 byte');
  assert.equal(event.proposed, '125 bytes');
});

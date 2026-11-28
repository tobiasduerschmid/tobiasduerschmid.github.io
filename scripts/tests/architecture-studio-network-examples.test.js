const assert = require('node:assert/strict');
const test = require('node:test');

const examples = import('../../js/architecture-studio/examples.mjs');
const analysis = import('../../js/architecture-studio/analysis.mjs');

async function example(id) {
  return (await examples).studioExamples.find(item => item.id === id).model;
}

test('Relay pays for both ground-network hops before archiving its first frame', async () => {
  const { analyzeArchitecture } = await analysis;
  const { simulated, trace } = analyzeArchitecture(await example('relay'));
  // Eight contacts of 80 frames, 50 kB each. Serialization is 4 ms on either 100 Mbps link.
  const traffic = simulated.network?.links.filter(link => link.deliveredFrames > 0) ?? [];
  assert.deepEqual(traffic.map(link => [link.from, link.to, link.deliveredFrames, link.deliveredBytes, link.latencyMs.mean]), [
    ['Antenna', 'Compute', 640, 32000000, 6], ['Compute', 'Operations', 640, 32000000, 5],
  ]);
  const archive = trace.find(entry => entry.event === 'Output' && entry.subject === 'archive.written' && entry.request === 'contact:1');
  assert.equal(archive.timeMs, 6 + 820 + 5 + 10);
});

test('the checkout sweep can deliver requests through every pre-provisioned worker device', async () => {
  const { analyzeSweep } = await analysis;
  const extraHosts = Array.from({ length: 7 }, (_, n) => `CheckoutHost${n + 2}`);
  const result = analyzeSweep(await example('checkout'), {
    workloadId: 'customers', replicaCounts: [8], offeredRates: [5], policies: ['round-robin'], schedule: 'periodic',
    scale: { instanceId: 'checkout', ingressConnectionId: 'checkout-ingress', hosts: extraHosts },
  });
  const [row] = result.rows;
  assert.equal(row.error, undefined);
  assert.equal(row.throughputPerSecond, 5);
  for (const id of ['CheckoutHost1', ...extraHosts]) {
    assert.ok(row.resources.find(resource => resource.id === id).utilization > 0, id);
  }
  // Six two-hop messages (1.2 ms) and four two-hop terminal signals (0.16 ms) follow 80 ms of service.
  assert.ok(Math.abs(row.p95Ms - 81.36) < 1e-8, `Observed ${row.p95Ms} ms`);
});

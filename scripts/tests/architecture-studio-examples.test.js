const assert = require('node:assert/strict');
const test = require('node:test');

const catalog = import('../../js/architecture-studio/examples.mjs');
const api = import('../../js/architecture-studio/analysis.mjs');

test('each selectable style has a runnable example with a checked claim for its actual roles', async () => {
  const { studioExamples } = await catalog;
  const { evaluateStyleClaim, styleProfiles, validateArchitecture } = await api;
  const witnessed = new Set();
  for (const { id, model } of studioExamples) {
    assert.deepEqual(validateArchitecture(model, { forRun: true }), [], id);
    for (const claim of model.styleClaims ?? []) {
      assert.deepEqual(evaluateStyleClaim(model, claim), [], `${id} / ${claim.id}`);
      witnessed.add(claim.profile);
    }
  }
  assert.deepEqual(Object.keys(styleProfiles).filter(id => !witnessed.has(id)), [], 'Profiles missing a working example');
});

async function design(id) {
  const entry = (await catalog).studioExamples.find(example => example.id === id);
  assert.ok(entry, `The project picker offers ${id}`);
  return structuredClone(entry.model);
}

async function run(id) {
  return (await api).analyzeArchitecture(await design(id));
}

function outputs(result, port) {
  return result.trace.filter(entry => entry.event === 'Output' && entry.subject === port)
    .map(({ request, timeMs }) => [request, timeMs]);
}

test('the exhibit workflow waits for both approvals of each original and lets a later exhibit overtake it', async () => {
  const result = await run('museum-workflow');
  assert.deepEqual(outputs(result, 'photo.ready'), [['poster:1', 2], ['painting:1', 8]]);
  assert.deepEqual(outputs(result, 'rights.ready'), [['painting:1', 3], ['poster:1', 5]]);
  assert.deepEqual(outputs(result, 'catalog.listed'), [['poster:1', 5], ['painting:1', 8]]);
});

test('duplicate approval from one workflow branch cannot stand in for a missing branch or release twice', async () => {
  const model = await design('museum-workflow');
  const photo = model.types.find(type => type.id === 'Photography');
  photo.handlers.find(rule => rule.input === 'finish').outcomes[0].emit.push('ready');
  const rights = model.types.find(type => type.id === 'Rights');
  rights.handlers.find(rule => rule.input === 'check' && rule.requestClass === 'poster').outcomes[0].emit = [];
  const result = (await api).analyzeArchitecture(model);
  assert.deepEqual(outputs(result, 'catalog.listed'), [['painting:1', 8]]);
  assert.equal(result.simulated.workloads.find(row => row.id === 'poster').unobserved, 1);
});

test('a disconnected workflow branch cannot establish readiness for all obligatory contributors', async () => {
  const model = await design('museum-workflow');
  model.connectorInstances.find(connector => connector.id === 'fork').attachments =
    model.connectorInstances.find(connector => connector.id === 'fork').attachments.filter(attachment => attachment.endpoint !== 'photo.check');
  const result = (await api).analyzeArchitecture(model);
  assert.deepEqual(outputs(result, 'catalog.listed'), []);
  assert.equal(result.exact.services.find(row => row.id === 'painting').availability, 0);
});

test('remote approvals travel to the joining receiver and cannot release on a missing or reversed route', async () => {
  const model = await design('museum-workflow');
  model.hosts.push({ ...model.hosts[0], id: 'ExhibitHall' });
  model.instances.find(item => item.id === 'catalog').host = 'ExhibitHall';
  model.networkLinks = [];
  const { analyzeArchitecture, validateArchitecture } = await api;
  assert.ok(validateArchitecture(model, { forRun: true }).some(issue => /Studio to ExhibitHall/.test(issue.message)));
  model.networkLinks = [{ id: 'review-mail', from: 'Studio', to: 'ExhibitHall', latencyMs: 2, bandwidthMbps: 1 }];
  model.eventSizes = { Approval: 125 };
  const result = analyzeArchitecture(model);
  // Each 125 B proof spends 1 ms on the shared wire and 2 ms propagating.
  assert.deepEqual(outputs(result, 'catalog.listed'), [['poster:1', 8], ['painting:1', 11]]);
  assert.equal(result.simulated.network.links[0].deliveredBytes, 500);
  const join = result.trace.find(entry => entry.event === 'Join released' && entry.request === 'poster:1');
  assert.match(join.detail, /photo\.ready \(invocation-\d+\)/);
  assert.match(join.detail, /rights\.ready \(invocation-\d+\)/);
  Object.assign(model.networkLinks[0], { from: 'ExhibitHall', to: 'Studio' });
  assert.throws(() => analyzeArchitecture(model), /Studio to ExhibitHall/);
});

test('repair between remote branch receipts clears the volatile partial approval', async () => {
  const model = await design('museum-workflow');
  model.workloads = model.workloads.slice(0, 1);
  const venue = { ...model.hosts[0], id: 'Receiver' };
  model.hosts.push(venue);
  model.instances.find(item => item.id === 'catalog').host = 'Receiver';
  model.networkLinks = [{ id: 'review', from: 'Studio', to: 'Receiver', latencyMs: 0.025, bandwidthMbps: 100 }];
  model.eventSizes = { Approval: 125 };
  const { analyzeArchitecture } = await api;
  // A seed whose receiver failure stream puts a whole outage between the two branch receipts (asserted below).
  const options = { seed: 1, horizonMs: 12 };
  assert.equal(analyzeArchitecture(model, options).simulated.workloads[0].observed, 1);

  Object.assign(venue, { mttfMs: 6, mttrMs: 0.5 });
  const repaired = analyzeArchitecture(model, options);
  const receipts = repaired.trace.filter(entry => entry.event === 'Join waiting');
  assert.deepEqual(receipts.map(entry => entry.detail), ['rights.ready', 'photo.ready']);
  const down = repaired.trace.find(entry => entry.subject === 'Receiver' && entry.event === 'Host failed' && entry.timeMs > receipts[0].timeMs);
  const up = repaired.trace.find(entry => entry.subject === 'Receiver' && entry.event === 'Host repaired' && entry.timeMs > down?.timeMs);
  assert.ok(up && up.timeMs < receipts[1].timeMs, 'a complete receiver outage occurs between the two receipts');
  assert.deepEqual(outputs(repaired, 'catalog.listed'), []);
  assert.equal(repaired.simulated.workloads[0].unobserved, 1);
});

test('greenhouse sampling drives the actuator only when the finite plant is dry', async () => {
  const result = await run('greenhouse-control');
  assert.deepEqual(outputs(result, 'plant.watered'), [['samples:1', 2], ['samples:3', 22]]);
  assert.deepEqual(outputs(result, 'sensor.normal'), [['samples:2', 10], ['samples:4', 30]]);
  assert.deepEqual(outputs(result, 'log.stored').map(([, time]) => time), [9, 19, 29, 39]);
  const model = await design('greenhouse-control');
  model.networkLinks[0].latencyMs += 50;
  const delayed = (await api).analyzeArchitecture(model, { horizonMs: 120 });
  assert.deepEqual(outputs(delayed, 'plant.watered'), outputs(result, 'plant.watered'));
  assert.equal(outputs(delayed, 'log.stored')[0][1], 59);
});

test('the blackboard enables the second knowledge source only after the first contributes the requisite fact', async () => {
  const result = await run('paper-attribution');
  assert.deepEqual(['watermark.found', 'cataloguer.match', 'board.attributed'].map(port => outputs(result, port)), [
    [['sheet:1', 2]], [['sheet:1', 5]], [['sheet:1', 5]],
  ]);
  const model = await design('paper-attribution');
  model.types.find(type => type.id === 'WatermarkExpert').handlers[0].outcomes[0].emit = [];
  const incomplete = (await api).analyzeArchitecture(model);
  assert.deepEqual(outputs(incomplete, 'cataloguer.match'), []);
  assert.equal(incomplete.simulated.workloads[0].unobserved, 1);
});

test('a shared door register preserves a writer’s change for separate reader operations', async () => {
  const result = await run('door-register');
  assert.deepEqual(outputs(result, 'sign.wait'), [['before:1', 0], ['after-close:1', 6]]);
  assert.deepEqual(outputs(result, 'sign.enter'), [['after-open:1', 3]]);
});

test('independent MVC views refresh from model queries after a controller edit', async () => {
  const result = await run('exhibit-mvc');
  assert.deepEqual(outputs(result, 'model.changed'), [['edit:1', 1]]);
  assert.equal(outputs(result, 'model.snapshot').length, 2);
  assert.deepEqual(outputs(result, 'wall.rendered'), [['edit:1', 2]]);
  assert.deepEqual(outputs(result, 'program.rendered'), [['edit:1', 3]]);
  assert.equal(result.simulated.workloads[0].assertions[0].passed, 1);
});

test('two deployed peers exchange matched replies in opposite directions', async () => {
  const result = await run('field-peers');
  assert.deepEqual(outputs(result, 'north.synchronized'), [['north-query:1', 7]]);
  assert.deepEqual(outputs(result, 'south.synchronized'), [['south-query:1', 8]]);
  assert.deepEqual(result.simulated.network.links.map(row => row.deliveredFrames), [2, 2]);
});

test('lookup precedes service invocation and a withdrawn directory binding cannot start a new invocation', async () => {
  const result = await run('directory-service');
  assert.deepEqual(outputs(result, 'directory.address'), [['reservation:1', 2]]);
  assert.deepEqual(outputs(result, 'client.invoke'), [['reservation:1', 2]]);
  assert.deepEqual(outputs(result, 'client.received'), [['reservation:1', 6]]);
  assert.equal(result.simulated.workloads.find(row => row.id === 'after-withdrawal').unobserved, 1);
});

test('a burst reaches distinct ready print workers and is printed exactly once per order', async () => {
  const result = await run('print-broker');
  // The third item polls at 2, 4, and 6 ms. East has been free since 5 ms.
  assert.deepEqual(outputs(result, 'wall.posted'), [['prints:1', 5], ['prints:2', 6], ['prints:3', 11]]);
  assert.deepEqual(outputs(result, 'east.printed').map(([request]) => request), ['prints:1', 'prints:3']);
  assert.deepEqual(outputs(result, 'west.printed').map(([request]) => request), ['prints:2']);
});

test('the rendezvous waits through receiver unavailability and receipt before releasing its sender, independently of slow work', async () => {
  const model = await design('receipt-rendezvous');
  const { analyzeArchitecture } = await api;
  const synchronous = analyzeArchitecture(model);
  const times = (result, port) => outputs(result, port).map(([, time]) => time);
  assert.deepEqual(['sender.offer', 'receiver.available', 'receiver.ready', 'sender.payload',
    'receiver.received', 'sender.continued', 'worker.finished'].map(port => times(synchronous, port)),
  [[1], [6], [6], [6], [7], [8], [17]]);
  // Keep the same receiver and workload. An asynchronous data-call handoff can resume its sender on send.
  model.connectorTypes.find(type => type.id === 'ReceiveData').settings.blocking = false;
  const asynchronous = analyzeArchitecture(model);
  assert.deepEqual(times(asynchronous, 'sender.continued'), [6]);
  assert.deepEqual(times(asynchronous, 'receiver.received'), [7]);
  assert.deepEqual(times(asynchronous, 'worker.finished'), [17]);
});

test('lockers of the same abstract type keep independent state behind their operation ports', async () => {
  const result = await run('coat-check');
  assert.deepEqual(outputs(result, 'amber.stored'), [['deposit:1', 1]]);
  assert.deepEqual(outputs(result, 'amber.released'), [['fetch:1', 5]]);
  assert.deepEqual(outputs(result, 'blue.empty'), [['other-locker:1', 2]]);
  assert.deepEqual(outputs(result, 'amber.empty'), [['fetch-again:1', 7]]);
});

test('a three-tier request traverses only adjacent deployed services and returns through both callers', async () => {
  const result = await run('three-tier-catalogue');
  assert.deepEqual(outputs(result, 'data.found'), [['lookup:1', 7]]);
  assert.deepEqual(outputs(result, 'application.represented'), [['lookup:1', 9]]);
  assert.deepEqual(outputs(result, 'page.rendered'), [['lookup:1', 11]]);
  assert.deepEqual(result.simulated.network.links.map(row => row.deliveredFrames), [1, 1, 1, 1]);
});

test('keyed shuffle merges contributions from both partitions before each reducer publishes its count', async () => {
  const model = await design('keyed-reduction');
  const { analyzeArchitecture } = await api;
  const once = analyzeArchitecture(model);
  assert.deepEqual(outputs(once, 'ferns.three'), [['survey:1', 3]]);
  assert.deepEqual(outputs(once, 'mosses.two'), [['survey:1', 3]]);
  const map = model.types.find(type => type.id === 'NorthMap').handlers[0].outcomes[0];
  map.emit[0] = 'moss';
  const changed = analyzeArchitecture(model);
  assert.deepEqual(outputs(changed, 'ferns.two'), [['survey:1', 3]]);
  assert.deepEqual(outputs(changed, 'mosses.three'), [['survey:1', 3]]);
});

test('a busy survey refuses an overlapping original and admits the next only after both counts have been published', async () => {
  const model = await design('keyed-reduction');
  const [first] = model.workloads;
  model.workloads.push({ ...first, id: 'overlap', startMs: 1 }, { ...first, id: 'next', startMs: 4 });
  const result = (await api).analyzeArchitecture(model);
  const complete = [['survey:1', 3], ['next:1', 7]];
  assert.deepEqual(outputs(result, 'job.busy'), [['overlap:1', 1]]);
  assert.deepEqual(outputs(result, 'ferns.three'), complete);
  assert.deepEqual(outputs(result, 'mosses.two'), complete);
  assert.deepEqual(outputs(result, 'job.completed'), complete);
  assert.equal(result.simulated.workloads.find(row => row.id === 'overlap').unobserved, 1);
});

test('offline evaluation controls edge deployment while uncertain inputs still visit the remote classifier', async () => {
  const model = await design('field-classifier');
  const { analyzeArchitecture } = await api;
  const approved = analyzeArchitecture(model);
  assert.deepEqual(outputs(approved, 'edge.installed'), [['training:1', 17]]);
  assert.deepEqual(outputs(approved, 'edge.localAnswer'), [['clear-photo:1', 27]]);
  assert.deepEqual(outputs(approved, 'edge.fallbackAnswer'), [['before-update:1', 18], ['uncertain-photo:1', 47]]);
  model.workloads[0].requestClass = 'heldout-fail';
  const declined = analyzeArchitecture(model);
  assert.deepEqual(outputs(declined, 'edge.installed'), []);
  assert.deepEqual(outputs(declined, 'edge.localAnswer'), []);
  assert.ok(outputs(declined, 'edge.fallbackAnswer').some(([request]) => request === 'clear-photo:1'));
});

test('the access policy admits a permitted operation and gives the declined cohort an observable refusal', async () => {
  const result = await run('access-gateway');
  assert.deepEqual(outputs(result, 'store.read'), [['curator:1', 3]]);
  assert.deepEqual(outputs(result, 'gateway.denied'), [['visitor:1', 6]]);
  const visitor = result.simulated.workloads.find(workload => workload.id === 'visitor');
  assert.deepEqual(visitor.observations.map(item => [item.id, item.applicable, item.onTime]),
    [['permitted', 0, 0], ['refused', 1, 1]]);
  assert.equal(visitor.assertions[0].passed, 1);
});

test('a resource GET observes the current representation and repeated PUT through the legacy adapter changes it only once', async () => {
  const result = await run('collection-resource');
  assert.deepEqual(outputs(result, 'resource.absent'), [['before:1', 0]]);
  assert.deepEqual(outputs(result, 'resource.changed'), [['publish:1', 2]]);
  assert.deepEqual(outputs(result, 'resource.stored'), [['publish:1', 2], ['repeat:1', 3]]);
  assert.deepEqual(outputs(result, 'resource.present'), [['read-one:1', 4], ['read-again:1', 5]]);
});

test('basic and connected instruments preserve their reused acquisition behavior and differ in remote delivery', async () => {
  const [basic, connected] = await Promise.all([run('instrument-basic'), run('instrument-connected')]);
  assert.deepEqual(outputs(basic, 'meter--calibration.value'), [['reading:1', 3]]);
  assert.deepEqual(outputs(connected, 'meter--calibration.value'), outputs(basic, 'meter--calibration.value'));
  assert.deepEqual(outputs(basic, 'archive.saved'), []);
  assert.deepEqual(outputs(connected, 'archive.saved'), [['reading:1', 7]]);
});

test('in the watched worker, a ping/echo watchdog on its own host detects the worker’s crashes and restarts it', async () => {
  const entry = (await catalog).studioExamples.find(example => example.id === 'watched-worker');
  assert.equal(entry?.label, 'Watched worker · ping/echo and restart');
  const model = await design('watched-worker');
  const worker = model.instances.find(instance => instance.id === 'worker');
  const monitor = model.instances.find(instance => instance.id === 'monitor');
  assert.deepEqual([worker.mttfMs, worker.startupMs, model.experiment.horizonMs], [20000, 1000, 120000]);
  assert.notEqual(monitor.host, worker.host, 'the watchdog runs on a second host');
  assert.deepEqual(model.types.find(type => type.id === monitor.type).watch,
    { method: 'ping-echo', intervalMs: 1000, timeoutMs: 200, onFailure: 'restart', output: 'ping', input: 'echo' });
  const result = await run('watched-worker');
  const [watch] = result.simulated.watchdogs.find(row => row.id === 'monitor').watches;
  assert.equal(watch.component, 'worker');
  assert.ok(watch.detected > 0, 'the run shows at least one detected failure');
  assert.equal(watch.detected + watch.undetectedAtEnd, result.simulated.instances.find(row => row.id === 'worker').availability.failures);
});

test('photo uploads keep their event type: large ones are slow at every stage, time out more, and miss the deadline the workload meets', async () => {
  const result = await run('uploads');
  const [uploads] = result.simulated.workloads;
  const [small, large] = uploads.byEvent;
  assert.deepEqual([small.event, large.event], ['SmallUpload', 'LargeUpload'], 'one row per arriving type, in mix order');
  const share = large.arrivals / uploads.arrivals;
  assert.ok(share > 0.15 && share < 0.25, `about 20 % arrive large: ${share}`);
  assert.ok(large.latency.meanMs > 2 * small.latency.meanMs, 'a large upload is slower at the resizer, at the store and on the network');
  const lostShare = row => row.lost / row.arrivals;
  assert.ok(lostShare(large) > 3 * lostShare(small), 'the store times out more often on a large upload');
  assert.ok(uploads.deadlineProbability.low > 0.85, `the workload meets its 85 % target: ${uploads.deadlineProbability.low}`);
  assert.ok(large.deadlineProbability.high < 0.85, `large uploads alone miss it: ${large.deadlineProbability.high}`);
  // Only a Stored completes a request; a request that got a TimedOut back ends without completing.
  assert.equal(uploads.excludedCompletions.length, 1);
  assert.equal(uploads.excludedCompletions[0].event, 'TimedOut');
  const [failed] = uploads.observations;
  assert.deepEqual([failed.event, failed.observed], ['Failed', uploads.excludedCompletions[0].requests],
    'the milestone counts each failure the gateway passes on');
});

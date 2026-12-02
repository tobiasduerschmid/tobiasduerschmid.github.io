// Site-based network: every host belongs to a site, a site has an outgoing lane per host, and connections between sites
// carry their own lane per direction. A document with a networkLinks key keeps explicit host-to-host links.
const assert = require('node:assert/strict');
const test = require('node:test');

const analysis = import('../../js/architecture-studio/analysis.mjs');
const models = import('../../js/architecture-studio/model.mjs');
const profiles = import('../../js/architecture-studio/network-profiles.mjs');

const host = (id, site) => ({ id, slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0, ...(site && { site }) });
const relay = (id, input, output) => ({
  id, inputs: [{ id: input, event: 'Frame' }], outputs: [{ id: output, event: 'Frame' }],
  handlers: [{ input, outcomes: [{ probability: 1, durationMs: 0, emit: [output] }] }],
});

/** A sender on Edge forwards each arrival at once to a receiver on Core. Frames are 1,000 bytes. */
async function twoHosts({ edgeSite, coreSite, workload = {} } = {}) {
  const { blankModel } = await models;
  return {
    ...blankModel(),
    types: [relay('Sender', 'offer', 'send'), relay('Receiver', 'receive', 'stored')],
    hosts: [host('Edge', edgeSite), host('Core', coreSite)],
    instances: [{ id: 'sender', type: 'Sender', host: 'Edge', queue: 10000 }, { id: 'receiver', type: 'Receiver', host: 'Core', queue: 10000 }],
    connections: [{ id: 'forward', from: 'sender.send', to: 'receiver.receive', mode: 'queue', delayMs: 0 }],
    eventSizes: { Frame: 1000 },
    workloads: [{ id: 'frames', target: 'sender.offer', completion: 'receiver.stored', deadlineMs: 1000,
      schedule: 'once', startMs: 0, intervalMs: null, untilMs: null, ...workload }],
    experiment: { horizonMs: 200, replications: 1, seed: 5 },
  };
}

const lane = (result, id) => result.simulated.network.links.find(link => link.id === id);

test('a new design with two hosts runs with no network input', async () => {
  const { analyzeArchitecture, validateArchitecture } = await analysis;
  const { blankModel } = await models;
  assert.equal('networkLinks' in blankModel(), false);
  const model = await twoHosts();
  delete model.eventSizes;
  assert.deepEqual(validateArchitecture(model, { forRun: true }), []);
  const result = analyzeArchitecture(model);
  assert.equal(result.simulated.workloads[0].observed, 1);
  // The implicit Local site has the LAN profile: 1,024 B * 8 / 1,000 Mbps = 0.008192 ms, then 0.2 ms.
  assert.equal(result.simulated.workloads[0].latency.meanMs, 0.208192);
  assert.deepEqual(result.simulated.network.links.map(link => [link.id, link.from, link.to]), [['egress:Edge', 'Edge', 'Local']]);
});

test('one site: a 1,000-byte event at 1 Mbps and 5 ms arrives after 13 ms', async () => {
  const { analyzeArchitecture } = await analysis;
  const model = await twoHosts({ edgeSite: 'Campus', coreSite: 'Campus' });
  model.sites = [{ id: 'Campus', latencyMs: 5, bandwidthMbps: 1 }];
  const result = analyzeArchitecture(model);
  // 1,000 B * 8 / 1,000 kbit per ms = 8 ms on Edge's outgoing lane, then 5 ms delay.
  assert.equal(result.simulated.workloads[0].latency.meanMs, 13);
  const egress = lane(result, 'egress:Edge');
  assert.equal(egress.propagationMs, 5);
  assert.equal(egress.bandwidthMbps, 1);
});

test('a second message waits for the sender\'s outgoing lane', async () => {
  const { analyzeArchitecture } = await analysis;
  const model = await twoHosts({ edgeSite: 'Campus', coreSite: 'Campus', workload: { schedule: 'periodic', intervalMs: 1, untilMs: 2 } });
  model.sites = [{ id: 'Campus', latencyMs: 5, bandwidthMbps: 1 }];
  const result = analyzeArchitecture(model);
  const hops = result.trace.filter(entry => entry.event === 'Network hop');
  // Emitted at 0 and 1 ms. The first holds the lane from 0 to 8 ms and arrives at 13; the second starts at 8, arrives at 21.
  assert.equal(result.simulated.workloads[0].latency.minMs, 13);
  assert.equal(result.simulated.workloads[0].latency.maxMs, 20);
  assert.equal(hops.length, 2);
});

test('two sites add the connection\'s serialization and delay', async () => {
  const { analyzeArchitecture } = await analysis;
  const model = await twoHosts({ edgeSite: 'Field', coreSite: 'Cloud' });
  model.sites = [{ id: 'Field', latencyMs: 0.2, bandwidthMbps: 1000 }, { id: 'Cloud', latencyMs: 0.2, bandwidthMbps: 1000 }];
  model.siteLinks = [{ id: 'uplink', from: 'Field', to: 'Cloud', latencyMs: 40, bandwidthMbps: 1 }];
  const result = analyzeArchitecture(model);
  // LAN hop 0.008 + 0.2 ms, then the connection 8 + 40 ms.
  assert.equal(result.simulated.workloads[0].latency.meanMs, 48.208);
  assert.deepEqual(result.simulated.network.links.map(link => link.id), ['egress:Edge', 'uplink:Field>Cloud']);
  assert.equal(lane(result, 'uplink:Field>Cloud').deliveredFrames, 1);
});

test('a connection is usable in the reverse direction on its own lane', async () => {
  const { analyzeArchitecture } = await analysis;
  const model = await twoHosts({ edgeSite: 'Field', coreSite: 'Cloud' });
  model.sites = [{ id: 'Field', latencyMs: 0, bandwidthMbps: 1000 }, { id: 'Cloud', latencyMs: 0, bandwidthMbps: 1000 }];
  model.siteLinks = [{ id: 'uplink', from: 'Cloud', to: 'Field', latencyMs: 40, bandwidthMbps: 1 }];
  const result = analyzeArchitecture(model);
  assert.deepEqual(result.simulated.network.links.map(link => [link.id, link.from, link.to]),
    [['egress:Edge', 'Edge', 'Field'], ['uplink:Field>Cloud', 'Field', 'Cloud']]);
});

test('the shortest chain of connections is the one with the fewest milliseconds for that payload', async () => {
  const { analyzeArchitecture } = await analysis;
  const model = await twoHosts({ edgeSite: 'A', coreSite: 'C' });
  model.sites = [{ id: 'A', latencyMs: 0, bandwidthMbps: 1000 }, { id: 'B', latencyMs: 0, bandwidthMbps: 1000 },
    { id: 'C', latencyMs: 0, bandwidthMbps: 1000 }];
  model.siteLinks = [
    { id: 'direct', from: 'A', to: 'C', latencyMs: 1, bandwidthMbps: 0.1 }, // 80 + 1 ms for 1,000 bytes
    { id: 'first', from: 'A', to: 'B', latencyMs: 10, bandwidthMbps: 1000 }, // 10.008 ms
    { id: 'second', from: 'B', to: 'C', latencyMs: 10, bandwidthMbps: 1000 }, // 10.008 ms
  ];
  const result = analyzeArchitecture(model);
  assert.equal(result.simulated.workloads[0].latency.meanMs, 20.024);
});

test('unconnected sites are a run-readiness problem that names both sites', async () => {
  const { analyzeArchitecture, validateArchitecture } = await analysis;
  const model = await twoHosts({ edgeSite: 'Field', coreSite: 'Cloud' });
  model.sites = [{ id: 'Field', latencyMs: 0.2, bandwidthMbps: 1000 }, { id: 'Cloud', latencyMs: 0.2, bandwidthMbps: 1000 }];
  assert.deepEqual(validateArchitecture(model), []);
  const issues = validateArchitecture(model, { forRun: true });
  assert.equal(issues.length, 1);
  assert.equal(issues[0].message, 'No connection joins site Field to site Cloud.');
  assert.deepEqual(issues[0].networkSites, { from: 'Field', to: 'Cloud' });
  assert.throws(() => analyzeArchitecture(model), /No connection joins site Field to site Cloud/);
});

test('sites and connections are validated', async () => {
  const { validateArchitecture } = await analysis;
  const model = await twoHosts({ edgeSite: 'Field', coreSite: 'Nowhere' });
  model.sites = [{ id: 'Field', latencyMs: -1, bandwidthMbps: 0 }];
  model.siteLinks = [{ id: 'loop', from: 'Field', to: 'Field', latencyMs: 1, bandwidthMbps: 1 }];
  const paths = validateArchitecture(model).map(issue => issue.path);
  for (const path of ['sites[0].latencyMs', 'sites[0].bandwidthMbps', 'hosts[1].site', 'siteLinks[0].to']) {
    assert.ok(paths.includes(path), `${path} in ${paths}`);
  }
});

test('link utilization follows arrival rate times size over bandwidth', async () => {
  const { analyzeArchitecture } = await analysis;
  const model = await twoHosts({ edgeSite: 'Campus', coreSite: 'Campus',
    workload: { schedule: 'periodic', intervalMs: 20, untilMs: null } });
  model.sites = [{ id: 'Campus', latencyMs: 5, bandwidthMbps: 1 }];
  model.experiment = { horizonMs: 1000, replications: 1, seed: 5 };
  const result = analyzeArchitecture(model);
  // 50 frames per second * 8 ms each = 0.4 of every second.
  assert.equal(lane(result, 'egress:Edge').utilization.mean, 0.4);
});

test('Poisson arrivals on one lane wait as M/D/1 predicts', async () => {
  const { analyzeArchitecture } = await analysis;
  const model = await twoHosts({ edgeSite: 'Campus', coreSite: 'Campus',
    workload: { schedule: 'poisson', intervalMs: 16, untilMs: null } });
  model.sites = [{ id: 'Campus', latencyMs: 5, bandwidthMbps: 1 }];
  model.experiment = { horizonMs: 11000, replications: 100, seed: 2026, observationStartMs: 1000, observationEndMs: 10000 };
  const { latencyMs } = lane(analyzeArchitecture(model), 'egress:Edge');
  // S = 8 ms, rho = 8/16 = 0.5, mean wait rho*S/(2*(1-rho)) = 4 ms; hop time = wait + S + delay = 17 ms.
  const service = 8 + 5;
  const rho = 8 / 16;
  const analytical = service + rho * 8 / (2 * (1 - rho));
  assert.ok(latencyMs.low <= analytical && analytical <= latencyMs.high,
    `M/D/1 hop time ${analytical} ms within [${latencyMs.low}, ${latencyMs.high}]`);
});

test('a document with networkLinks keeps explicit routing and its missing-route issue', async () => {
  const { analyzeArchitecture, validateArchitecture } = await analysis;
  const model = await twoHosts({ edgeSite: 'Campus', coreSite: 'Campus' });
  model.sites = [{ id: 'Campus', latencyMs: 5, bandwidthMbps: 1 }];
  model.networkLinks = [];
  const [issue] = validateArchitecture(model, { forRun: true });
  assert.deepEqual(issue.networkRoute, { fromHost: 'Edge', toHost: 'Core' });
  model.networkLinks = [{ id: 'wire', from: 'Edge', to: 'Core', latencyMs: 2, bandwidthMbps: 1 }];
  const result = analyzeArchitecture(model);
  assert.equal(result.simulated.workloads[0].latency.meanMs, 10);
  assert.deepEqual(result.simulated.network.links.map(link => link.id), ['wire']);
});

test('profiles and size classes are recognized by their numbers', async () => {
  const { profileFor, sizeClassFor } = await profiles;
  assert.equal(profileFor(80, 10), 'mobile');
  assert.equal(profileFor(81, 10), 'custom');
  assert.equal(sizeClassFor(102400), 'document');
  assert.equal(sizeClassFor(1000), 'custom');
});

test('sites, site links and host sites round-trip through the deployment notation', async () => {
  const { applyArchitectureDsl, printArchitectureDsl } = await import('../../js/architecture-studio/studio-dsl.mjs');
  const deployment = { kind: 'deployment' };
  const baseline = await twoHosts();
  const source = printArchitectureDsl(baseline, deployment)
    .replace(/(Host Core \{[^}]*)\}/, '$1 Site Cloud; }')
    .replace('Deployment {', `Deployment {
    Site Cloud { Latency 2 ms; Bandwidth 100 Mbps; }
    SiteLink uplink { From Local; To Cloud; Latency 40 ms; Bandwidth 50 Mbps; }`);
  const changed = applyArchitectureDsl(baseline, deployment, source);
  assert.deepEqual(changed.sites, [{ id: 'Cloud', latencyMs: 2, bandwidthMbps: 100 }]);
  assert.deepEqual(changed.siteLinks, [{ id: 'uplink', from: 'Local', to: 'Cloud', latencyMs: 40, bandwidthMbps: 50 }]);
  assert.equal(changed.hosts.find(item => item.id === 'Core').site, 'Cloud');
  assert.equal('networkLinks' in changed, false);
  const printed = printArchitectureDsl(changed, deployment);
  assert.match(printed, /Site Cloud \{\s*Latency 2 ms;\s*Bandwidth 100 Mbps;\s*\}/);
  const full = { kind: 'topology', notation: 'document' };
  assert.equal(applyArchitectureDsl(changed, full, printArchitectureDsl(changed, full)), changed);
});

test('a hand-off between hosts names its crossing and the unloaded time of one message', async () => {
  const { messageCrossing } = await import('../../js/architecture-studio/diagram-network.mjs');
  const model = await twoHosts({ edgeSite: 'Campus', coreSite: 'Campus' });
  model.sites = [{ id: 'Campus', latencyMs: 5, bandwidthMbps: 1 }];
  // 1,000 B at 1 Mbps is 8 ms on Edge's outgoing lane, then 5 ms.
  assert.equal(messageCrossing(model, 'sender.send', 'receiver.receive').sentence, 'crosses Edge to Core, 13 ms per Frame');
  model.instances[1].host = 'Edge';
  assert.equal(messageCrossing(model, 'sender.send', 'receiver.receive'), undefined);
});

test('the Allocation overlay tags a connector whose ends run on different hosts', async () => {
  const { overlayRows } = await import('../../js/architecture-studio/diagram-overlays.mjs');
  const { diagramSnapshot } = await import('../../js/architecture-studio/diagram-projection.mjs');
  const { studioExamples } = await import('../../js/architecture-studio/examples.mjs');
  const model = structuredClone(studioExamples.find(entry => entry.id === 'show-cue-events').model);
  const view = { kind: 'topology' };
  const rows = overlayRows(diagramSnapshot(model, view), view, { model, active: new Set(['allocation']) });
  assert.deepEqual(rows.get('connector-instance:show-cue-bus').map(row => row.text),
    ['{crosses DeskDevice to StageDevice}', '{crosses DeskDevice to ArchiveDevice}']);
});

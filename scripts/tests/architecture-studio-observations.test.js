const assert = require('node:assert/strict');
const test = require('node:test');

const engine = import('../../js/architecture-studio/analysis.mjs');
const port = id => ({ id, event: 'Signal' });
const host = { id: 'machine', slots: 4, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 };
const actor = (id, type) => ({ id, type, host: 'machine', queue: 8 });
const handler = (input, emit, state, nextState) => ({ input, state, outcomes: [{ probability: 1, durationMs: 0, emit, nextState }] });

function model() {
  const outputs = ['slow', 'quick', 'tie', 'early', 'accepted'];
  const series = [
    ['First', 'slow', 'Second'], ['Second', 'quick', 'Third'], ['Third', null, 'Fourth'],
    ['Fourth', 'tie', 'Fifth'], ['Fifth', 'early', 'Last'], ['Last', null, 'Last'],
  ];
  const publishers = [
    { id: 'Source', inputs: [port('start')], outputs: outputs.map(port), states: series.map(([state]) => state), initialState: 'First',
      handlers: series.map(([state, emission, next]) => handler('start', [...(emission ? [emission] : []), 'accepted'], state, next)) },
    { id: 'Other', inputs: [port('start')], outputs: [port('send')], handlers: [handler('start', ['send'])] },
  ];
  const subscriber = { id: 'Subscriber', inputs: [port('receive')], outputs: [port('observed')], handlers: [handler('receive', ['observed', 'observed'])] };
  const bindings = [['slow', 6], ['quick', 1], ['tie', 5], ['early', 2], ['other', 2]];
  return {
    version: 1, title: 'Independent observed milestones', hosts: [host], types: [...publishers, subscriber],
    instances: [actor('source', 'Source'), actor('otherSource', 'Other'), actor('observer', 'Subscriber')], connections: [],
    connectorTypes: [{ id: 'Delivery', kind: 'broadcast', roles: [{ ...port('sent'), direction: 'input' }, { ...port('received'), direction: 'output' }] }],
    connectorInstances: bindings.map(([id, delayMs]) => ({ id, type: 'Delivery', settings: { delayMs }, attachments: [
      { role: 'sent', endpoint: id === 'other' ? 'otherSource.send' : `source.${id}` }, { role: 'received', endpoint: 'observer.receive' },
    ] })),
    workloads: [
      { id: 'main', target: 'source.start', completion: 'source.accepted', deadlineMs: 5, schedule: 'periodic',
        startMs: 0, intervalMs: 2, untilMs: 11, requestClass: 'priority',
        assertions: [{ output: 'observer.observed', count: 2, withinMs: 6 }], observations: [
          { id: 'confirmed', output: 'observer.observed', requestClasses: ['priority', 'staff'] },
          { id: 'standard', output: 'observer.observed', deadlineMs: 4, requestClasses: ['standard'] },
          { id: 'fast-check', output: 'observer.observed', deadlineMs: 2 },
        ] },
      { id: 'other', target: 'otherSource.start', completion: 'observer.observed', deadlineMs: 5, schedule: 'once',
        startMs: 0, intervalMs: null, untilMs: null, requestClass: 'standard' },
    ],
    experiment: { horizonMs: 11, replications: 1, seed: 13 },
  };
}

test('milestone counts use each original request and partition mature, observed early and censored outcomes', async () => {
  const { analyzeArchitecture } = await engine;
  const result = analyzeArchitecture(model());
  const [main] = result.simulated.workloads;
  assert.equal(main.observed, 6, 'primary completion remains independent of the optional milestones');
  const [observed, excluded, stricter] = main.observations;
  for (const [measure, expected] of Object.entries({
    offered: 6, applicable: 6, observed: 4, duplicates: 4, eligible: 4, onTime: 2, late: 1, missing: 1, censored: 1, earlyObservations: 1,
  })) assert.equal(observed[measure], expected, measure);

  assert.equal(observed.deadlineMs, 5);
  assert.equal(observed.deadlineProbability.mean, .5);
  assert.equal(observed.latency.n, 4);
  assert.equal(observed.latency.meanMs, 3.5); // First-emission latencies 1, 2, 5 and 6 ms.
  assert.equal(observed.latency.p95Ms, 6);
  assert.equal(observed.latencyDistribution.reduce((total, bin) => total + bin.count, 0), 4);
  for (const ms of [1, 2, 5, 6]) {
    assert.ok(observed.latencyDistribution.some(bin => bin.count && bin.minMs <= ms && ms <= bin.maxMs));
  }
  assert.equal(excluded.offered, 6);
  assert.equal(excluded.applicable, 0);
  assert.equal(excluded.deadlineProbability.mean, null);
  assert.equal(stricter.duplicates, 4);
  assert.equal(stricter.eligible, 5);
  assert.equal(stricter.onTime, 2);
  assert.equal(stricter.late, 2);
  const [assertion] = main.assertions;
  assert.deepEqual([assertion.observed, assertion.passed, assertion.failed, assertion.censored], [8, 2, 1, 3]);
  assert.deepEqual(result.trace.filter(entry => entry.observations?.some(item => !item.duplicate)).map(({ request, timeMs }) => [request, timeMs]),
    [['main:2', 3], ['main:1', 6], ['main:5', 10], ['main:4', 11]]);
});

test('milestones follow public output provenance through an assembly and respect the offered-time window', async () => {
  const { analyzeArchitecture, inspectArchitecture, traceDefinitionIds } = await engine;
  const architecture = model();
  architecture.connectorInstances = [];
  architecture.instances = [];
  architecture.assemblyLibrary = [{ id: 'Wrap', kind: 'component', hostRoles: ['compute'],
    inputs: [{ ...port('entry'), to: 'service.start' }], outputs: [{ ...port('done'), from: 'service.send' }],
    instances: [{ ...actor('service', 'Other'), host: 'compute' }], connections: [],
  }];
  architecture.assemblies = [{ id: 'wrapped', definition: 'Wrap', hosts: { compute: 'machine' } }];
  architecture.workloads = [{ id: 'scoped', target: 'wrapped.entry', completion: 'wrapped.done', deadlineMs: 4,
    schedule: 'periodic', startMs: 0, intervalMs: 2, untilMs: 8, observations: [{ id: 'finished', output: 'wrapped.done' }],
  }];
  Object.assign(architecture.experiment, { observationStartMs: 2, observationEndMs: 6 });
  const result = analyzeArchitecture(architecture);
  const [observation] = result.simulated.workloads[0].observations;
  assert.equal(observation.output, 'wrapped.done');
  assert.equal(observation.resolvedOutput, 'wrapped--service.send');
  assert.equal(observation.offered, 2);
  assert.equal(observation.onTime, 2);
  assert.equal(observation.latency.meanMs, 0);
  const trace = result.trace.find(entry => entry.observations?.length);
  const { nodes } = inspectArchitecture(architecture);
  const definition = traceDefinitionIds(trace, nodes).map(id => nodes.find(node => node.id === id)).find(node => node.kind === 'observation');
  assert.equal(definition?.data.output, 'wrapped.done');
  assert.ok(definition.children.includes('instance:wrapped--service'));
});

test('milestone declarations require output ports, unique IDs, positive deadlines and class identifiers', async () => {
  const { validateArchitecture } = await engine;
  const architecture = model();
  architecture.workloads[0].observations = [
    { id: 'same', output: 'observer.receive', deadlineMs: 0, requestClasses: ['A', 'A'] },
    { id: 'same', output: 'observer.observed' },
  ];
  const issues = validateArchitecture(architecture);
  for (const field of ['observations[0].output', 'observations[0].deadlineMs', 'observations[0].requestClasses', 'observations[1].id']) {
    assert.ok(issues.some(issue => issue.path === `workloads[0].${field}`), field);
  }
});

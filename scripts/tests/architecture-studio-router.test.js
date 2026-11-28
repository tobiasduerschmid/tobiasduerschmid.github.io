const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { build } = require('esbuild');

async function importTypeScript(file) {
  const result = await build({
    entryPoints: [path.join(__dirname, '../../js/architecture-studio', file)],
    bundle: true, format: 'esm', logLevel: 'silent', write: false,
  });
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);
}

const router = importTypeScript('router.ts').catch(error => ({ loadError: error.message }));

async function routing() {
  const module = await router;
  assert.equal(module.loadError, undefined, 'The routing module can be loaded');
  return module;
}

function target(id, fields = {}) {
  return { id, eligible: true, queueLength: 0, weight: 1, ...fields };
}

function choose(runtime, targets, attemptId, draw = 0) {
  return runtime.choose(targets, attemptId, () => draw)?.id;
}

test('a custom data rule filters and minimizes a field other than the built-in scores', async () => {
  const { createRoutingRuntime } = await routing();
  const runtime = createRoutingRuntime({
    version: 1,
    steps: [
      { op: 'filter', field: 'eligible' },
      { op: 'filter', field: 'known-queue' },
      { op: 'minimize', by: { field: 'weight' } },
      { op: 'first' },
    ],
  });
  const targets = [
    target('high', { queueLength: 0, weight: 8 }),
    target('missing', { queueLength: null, weight: 1 }),
    target('offline', { eligible: false, weight: 1 }),
    target('selected', { queueLength: 4, weight: 2 }),
  ];

  assert.equal(choose(runtime, targets, 'one'), 'selected');
  targets[3].queueLength = null;
  assert.equal(choose(runtime, targets, 'two'), 'high');
});

test('round robin advances after a rejected offer, skips unavailable roles, and starts anew after reset', async () => {
  const { createRoutingRuntime, resolveRoutingPolicy } = await routing();
  const runtime = createRoutingRuntime(resolveRoutingPolicy('round-robin'));
  const pool = [target('A'), target('B', { eligible: false }), target('C')];

  assert.equal(choose(runtime, pool, 'first'), 'A');
  runtime.settle('first');
  assert.equal(choose(runtime, pool, 'second'), 'C');
  assert.equal(choose(runtime, pool.map(worker => ({ ...worker, eligible: false })), 'empty'), undefined);
  assert.equal(choose(runtime, pool, 'third'), 'A');
  runtime.reset();
  assert.equal(choose(runtime, pool, 'after-restart'), 'A');
});

test('random policies apportion the draw over only the eligible roles', async () => {
  const { createRoutingRuntime, resolveRoutingPolicy } = await routing();
  const uniform = createRoutingRuntime(resolveRoutingPolicy('uniform-random'));
  const weighted = createRoutingRuntime(resolveRoutingPolicy('weighted-random'));
  const pool = [target('A'), target('ignored', { eligible: false, weight: 99 }), target('B', { weight: 3 })];

  assert.equal(choose(uniform, pool, 'one', 0.499), 'A');
  assert.equal(choose(uniform, pool, 'two', 0.5), 'B');
  assert.equal(choose(weighted, pool, 'three', 0.249), 'A');
  assert.equal(choose(weighted, pool, 'four', 0.25), 'B');
  assert.equal(choose(weighted, [target('ignored', { eligible: false })], 'five', 0.25), undefined);
});

test('terminal correlation clears an outstanding offer once and preserves another in-flight offer', async () => {
  const { createRoutingRuntime, resolveRoutingPolicy } = await routing();
  const runtime = createRoutingRuntime(resolveRoutingPolicy('least-outstanding'));
  const pool = [target('A'), target('B')];

  assert.equal(choose(runtime, pool, 'slow'), 'A');
  assert.equal(choose(runtime, pool, 'fast'), 'B');
  runtime.settle('fast');
  assert.equal(choose(runtime, pool, 'after-fast'), 'B');
  runtime.settle('fast');
  runtime.settle('unrelated');
  assert.equal(choose(runtime, pool, 'tied'), 'A');
  runtime.reset();
  assert.equal(choose(runtime, pool, 'fresh'), 'A');
});

test('least reported queue prefers a current report and uses role order without any reports', async () => {
  const { createRoutingRuntime, resolveRoutingPolicy } = await routing();
  const runtime = createRoutingRuntime(resolveRoutingPolicy('least-reported-queue'));
  const pool = [target('stale', { queueLength: null }), target('waiting', { queueLength: 4 }), target('short', { queueLength: 2 })];

  assert.equal(choose(runtime, pool, 'one'), 'short');
  assert.equal(choose(runtime, pool.map(worker => ({ ...worker, queueLength: null })), 'two'), 'stale');
});

test('legacy dispatch uses admission and active-plus-waiting load', async () => {
  const { createRoutingRuntime, legacyDispatchDefinition } = await routing();
  const runtime = createRoutingRuntime(legacyDispatchDefinition);
  const pool = [
    target('full', { admissible: false, load: 0 }),
    target('busy', { admissible: true, load: 2 }),
    target('idle', { admissible: true, load: 0 }),
  ];

  assert.equal(choose(runtime, pool, 'one'), 'idle');
  assert.equal(choose(runtime, pool.slice(0, 1), 'two'), undefined);
});

function assembly(routes) {
  return {
    version: 1, title: 'Two routing occurrences',
    types: [
      { id: 'Producer', inputs: [], outputs: [{ id: 'offer', event: 'Item' }], handlers: [], routes },
      { id: 'Worker', inputs: [{ id: 'work', event: 'Item' }], outputs: [], handlers: [] },
    ],
    hosts: [{ id: 'shared', slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 }],
    instances: [
      { id: 'sourceA', type: 'Producer', host: 'shared', queue: 1 },
      { id: 'sourceB', type: 'Producer', host: 'shared', queue: 1 },
      { id: 'workerA', type: 'Worker', host: 'shared', queue: 1 },
      { id: 'workerB', type: 'Worker', host: 'shared', queue: 1 },
    ],
    connections: [
      { id: 'aa', from: 'sourceA.offer', to: 'workerA.work', mode: 'dispatch', delayMs: 0 },
      { id: 'ab', from: 'sourceA.offer', to: 'workerB.work', mode: 'dispatch', delayMs: 0 },
      { id: 'ba', from: 'sourceB.offer', to: 'workerA.work', mode: 'dispatch', delayMs: 0 },
      { id: 'bb', from: 'sourceB.offer', to: 'workerB.work', mode: 'dispatch', delayMs: 0 },
    ],
    workloads: [], experiment: { horizonMs: 100, replications: 1, seed: 50 },
  };
}

test('expanded occurrences share host identity and keep independent controller state', async () => {
  const { createRoutingRuntime, elaborateArchitecture } = await routing();
  const named = assembly([{ output: 'offer', policy: 'round-robin' }]);
  const flat = assembly([{ output: 'offer', policy: {
    version: 1,
    steps: [{ op: 'rotate', cursor: 'last' }, { op: 'filter', field: 'eligible' }, { op: 'first' }],
    onChoose: [{ op: 'advance', cursor: 'last' }],
  } }]);

  for (const input of [named, flat]) {
    const expanded = elaborateArchitecture(input);
    assert.equal(typeof expanded.model.types[0].routes[0].policy, 'object');
    assert.deepEqual(expanded.model.hosts.map(host => host.id), ['shared']);
    assert.deepEqual(expanded.controllers.map(controller => controller.host), ['shared', 'shared']);
    assert.equal(new Set(expanded.controllers.map(controller => controller.id)).size, 2);
    assert.equal(expanded.sourceMap[expanded.controllers[0].id].instance, 'sourceA');
    const [first, second] = expanded.controllers.map(controller => createRoutingRuntime(controller.definition));
    const pool = [target('workerA'), target('workerB')];
    const selected = [choose(first, pool, 'one'), choose(first, pool, 'two'), choose(second, pool, 'three')];
    assert.deepEqual(selected, ['workerA', 'workerB', 'workerA']);
  }
  assert.equal(named.types[0].routes[0].policy, 'round-robin');
});

test('implicit dispatch receives the physical-capacity policy and live observations', async () => {
  const { createRoutingRuntime, elaborateArchitecture } = await routing();
  const expanded = elaborateArchitecture(assembly([]));
  const [controller] = expanded.controllers;
  assert.equal(controller.telemetry.kind, 'live');
  const targets = [target('full', { admissible: false, load: 0 }), target('open', { admissible: true, load: 2 })];
  assert.equal(choose(createRoutingRuntime(controller.definition), targets, 'one'), 'open');
});

test('routing validation reports bad policy data, sampled telemetry, and unknowable boundary roles', async () => {
  const { validateRouting } = await routing();
  assert.deepEqual(validateRouting(assembly([{ output: 'offer', policy: 'least-outstanding' }])), []);
  const issues = validateRouting(assembly([
    { output: 'missing', policy: 'toString' },
    {
      output: 'offer', policy: { version: 1, steps: [{ op: 'first' }, { op: 'unrecognized' }] },
      telemetry: { kind: 'sampled', periodMs: 0, delayMs: -1, maxAgeMs: 1 },
      weights: { 'workerA.work': 0 },
    },
  ]));
  const paths = issues.map(issue => issue.path);

  assert.ok(paths.includes('types[0].routes[0].output'));
  assert.ok(paths.includes('types[0].routes[0].policy'));
  assert.ok(paths.some(path => path.startsWith('types[0].routes[1].policy.steps')));
  assert.ok(paths.includes('types[0].routes[1].telemetry.periodMs'));
  assert.ok(paths.includes('types[0].routes[1].telemetry.delayMs'));
  assert.ok(paths.includes('types[0].routes[1].weights.workerA.work'));
});

test('telemetry kind must be one of the named string values', async () => {
  const { validateRouting } = await routing();
  const model = assembly([{ output: 'offer', policy: 'round-robin', telemetry: { kind: ['blind'] } }]);

  assert.ok(validateRouting(model).some(issue => issue.path === 'types[0].routes[0].telemetry'));
});

function routingExperiment(policy) {
  const model = assembly([{ output: 'offer', policy }]);
  model.types[0].inputs = [{ id: 'start', event: 'Item' }];
  model.types[0].handlers = [{ input: 'start', outcomes: [{ durationMs: 0, probability: 1, emit: ['offer'] }] }];
  model.types[1].outputs = [{ id: 'done', event: 'Item' }];
  model.types[1].handlers = [{ input: 'work', outcomes: [{ durationMs: 1, probability: 1, emit: ['done'] }] }];
  model.workloads = [
    { id: 'feedA', target: 'sourceA.start', schedule: 'periodic', startMs: 0, intervalMs: 20, untilMs: 160, completion: 'workerB.done', deadlineMs: 5 },
    { id: 'feedB', target: 'sourceB.start', schedule: 'periodic', startMs: 10, intervalMs: 20, untilMs: 160, completion: 'workerB.done', deadlineMs: 5 },
  ];
  model.experiment.horizonMs = 170;
  return model;
}

test('two shared-host controllers replay the same timed stochastic choices from a library or inline program', async () => {
  const { analyzeArchitecture } = await importTypeScript('analysis.ts');
  const named = analyzeArchitecture(routingExperiment('uniform-random'));
  const flat = analyzeArchitecture(routingExperiment({
    version: 1,
    steps: [{ op: 'filter', field: 'eligible' }, { op: 'random' }],
  }));
  const offers = named.trace.filter(event => event.event === 'Dispatched');

  // Every offer sees two idle destinations. The old capacity rule always chose A.
  assert.equal(offers.length, 16);
  assert.deepEqual(new Set(offers.map(event => event.subject)), new Set(['workerA.work', 'workerB.work']));
  assert.deepEqual(named.trace, flat.trace);
  assert.deepEqual(named.simulated, flat.simulated);
  assert.equal(named.simulated.hosts.length, 1);
});

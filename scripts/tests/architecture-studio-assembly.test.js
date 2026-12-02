const assert = require('node:assert/strict');
const { mkdtemp, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { pathToFileURL } = require('node:url');
const { build } = require('esbuild');
const { zeroTransitNetwork } = require('./fixtures/architecture-studio-physical-links');

async function importTypeScript(file) {
  const result = await build({
    entryPoints: [path.join(__dirname, '../../js/architecture-studio', file)],
    bundle: true, format: 'esm', logLevel: 'silent', write: false,
  });
  const dir = await mkdtemp(path.join(tmpdir(), 'architecture-studio-assembly-test-'));
  try {
    const compiled = path.join(dir, file.replace(/\.ts$/, '.mjs'));
    await writeFile(compiled, result.outputFiles[0].text);
    return await import(pathToFileURL(compiled).href);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const assemblyAPI = importTypeScript('assembly.ts').catch(error => ({ loadError: error.message }));

async function assemblies() {
  const module = await assemblyAPI;
  assert.equal(module.loadError, undefined, 'The assembly elaborator can be loaded');
  return module;
}

function primitive(id, durations) {
  return {
    id,
    inputs: [{ id: 'take', event: 'Item' }], outputs: [{ id: 'done', event: 'Item' }],
    handlers: [{ input: 'take', outcomes: durations.map(durationMs => ({ probability: 1 / durations.length, durationMs, emit: ['done'] })) }],
  };
}

function instance(id, type, host, streamId) {
  return { id, type, host, queue: 16, ...(streamId && { streamId }) };
}

function link(id, from, to) {
  return { id, from, to, mode: 'queue', delayMs: 0 };
}

function baseline() {
  return {
    version: 1, title: 'Nested worker groups', types: [primitive('Work', [2, 4]), primitive('Marker', [1])],
    instances: [], connections: [],
    hosts: [{ id: 'physical', slots: 1, mttfMs: null, mttrMs: null, idleW: 10, activeW: 20, downW: 0 }],
    workloads: [{
      id: 'flow', target: 'left.entry', completion: 'right.exit', schedule: 'periodic',
      startMs: 0, intervalMs: 2, untilMs: 16, deadlineMs: 80,
    }],
    experiment: { horizonMs: 100, replications: 1, seed: 3 },
  };
}

function nestedModel() {
  return {
    ...baseline(), connections: [link('through', 'left.exit', 'right.entry')],
    assemblyLibrary: [
      {
        id: 'Leaf', kind: 'component', hostRoles: ['primary'],
        inputs: [{ id: 'start', event: 'Item', to: 'work.take' }],
        outputs: [{ id: 'finish', event: 'Item', from: 'work.done' }],
        instances: [instance('work', 'Work', 'primary')], connections: [],
      },
      {
        id: 'Link', kind: 'connector', hostRoles: ['producer', 'finalizer'],
        inputs: [{ id: 'entry', event: 'Item', to: 'inner.start' }],
        outputs: [{ id: 'exit', event: 'Item', from: 'marker.done' }],
        instances: [instance('marker', 'Marker', 'finalizer')],
        connections: [link('finish-inner', 'inner.finish', 'marker.take')],
        assemblies: [{ id: 'inner', definition: 'Leaf', hosts: { primary: 'producer' } }],
      },
    ],
    assemblies: [
      { id: 'left', definition: 'Link', hosts: { producer: 'physical', finalizer: 'physical' } },
      { id: 'right', definition: 'Link', hosts: { producer: 'physical', finalizer: 'physical' } },
    ],
  };
}

test('nested boundary bindings resolve to typed leaves while host aliases stay shared', async () => {
  const { elaborateAssemblies } = await assemblies();
  const authored = nestedModel();
  const expanded = elaborateAssemblies(authored);

  assert.deepEqual(expanded.model.hosts.map(host => host.id), ['physical']);
  assert.deepEqual(expanded.model.instances.map(item => item.host), ['physical', 'physical', 'physical', 'physical']);
  assert.deepEqual(expanded.occurrences.map(item => item.scope.join('/')).sort(), ['left', 'left/inner', 'right', 'right/inner']);
  const left = expanded.occurrences.find(item => item.scope.join('/') === 'left');
  const right = expanded.occurrences.find(item => item.scope.join('/') === 'right');
  assert.equal(left.kind, 'connector');
  assert.equal(left.inputs[0].event, 'Item');
  assert.deepEqual(left.hosts, { producer: 'physical', finalizer: 'physical' });
  assert.equal(expanded.model.workloads[0].target, left.inputs[0].address);
  assert.equal(expanded.model.workloads[0].completion, right.outputs[0].address);
  assert.equal(expanded.model.connections.find(item => item.id === 'through').from, left.outputs[0].address);
  assert.equal(expanded.model.connections.find(item => item.id === 'through').to, right.inputs[0].address);
  const primitiveId = left.inputs[0].address.split('.')[0];
  assert.deepEqual(expanded.sourceMap.instances[primitiveId].scope, ['left', 'inner']);
  assert.deepEqual(expanded.model.instances.find(item => item.id === primitiveId).streamId, 'left/inner/work');
  assert.equal(expanded.model.assemblies, undefined);
  assert.equal(authored.workloads[0].target, 'left.entry');
});

test('private names never overwrite a user instance or its probability stream', async () => {
  const { elaborateAssemblies } = await assemblies();
  const authored = nestedModel();
  authored.instances.push(instance('left--inner--work', 'Work', 'physical'));

  const expanded = elaborateAssemblies(authored);
  const local = expanded.model.instances.find(item => item.streamId === 'left/inner/work');

  assert.notEqual(local.id, 'left--inner--work');
  assert.equal(new Set(expanded.model.instances.map(item => item.id)).size, 5);
  assert.equal(expanded.model.workloads[0].target, `${local.id}.take`);
});

test('rejects recursive libraries even if no root occurrence uses the cycle', async () => {
  const { AssemblyModelError, elaborateAssemblies } = await assemblies();
  const authored = nestedModel();
  authored.assemblies.length = 0;
  authored.assemblyLibrary[0].assemblies = [{ id: 'cycle', definition: 'Link', hosts: { producer: 'primary', finalizer: 'primary' } }];

  assert.throws(() => elaborateAssemblies(authored), error => error instanceof AssemblyModelError &&
    error.issues.some(issue => issue.path.includes('.assemblies') && /recurs/i.test(issue.message)));
});

test('rejects malformed fragments, undeclared placement and mismatched boundary events with authored paths', async () => {
  const { AssemblyModelError, elaborateAssemblies } = await assemblies();
  const authored = nestedModel();
  authored.assemblyLibrary[0].instances[0].host = 'lost';
  authored.assemblyLibrary[0].outputs[0].event = 'Different';
  authored.assemblyLibrary[1].connections.push(null);
  authored.assemblies[0].hosts.producer = 'unavailable';

  assert.throws(() => elaborateAssemblies(authored), error => {
    if (!(error instanceof AssemblyModelError)) return false;
    const paths = error.issues.map(issue => issue.path);
    return paths.includes('assemblyLibrary[0].instances[0].host') && paths.includes('assemblyLibrary[0].outputs[0].event') &&
      paths.includes('assemblyLibrary[1].connections[1]') && paths.includes('assemblies[0].hosts.producer');
  });
});

test('nested and independently flattened shared-host assemblies replay equivalent timed behavior', async () => {
  const { elaborateAssemblies } = await assemblies();
  const { analyzeArchitecture } = await importTypeScript('analysis.ts');
  const assembled = elaborateAssemblies(nestedModel());
  const flat = baseline();
  flat.instances = [
    instance('label1', 'Marker', 'physical', 'left/marker'), instance('label2', 'Work', 'physical', 'left/inner/work'),
    instance('label3', 'Marker', 'physical', 'right/marker'), instance('label4', 'Work', 'physical', 'right/inner/work'),
  ];
  flat.connections = [link('leftLink', 'label2.done', 'label1.take'), link('rightLink', 'label4.done', 'label3.take'), link('between', 'label1.done', 'label4.take')];
  flat.workloads[0].target = 'label2.take';
  flat.workloads[0].completion = 'label3.done';

  const nestedRun = analyzeArchitecture(nestedModel());
  const flatRun = analyzeArchitecture(flat);
  const outputs = (run, completion) => run.trace.filter(event => event.event === 'Output' && event.subject === completion)
    .map(event => [event.timeMs, event.request]);

  assert.equal(nestedRun.simulated.workloads[0].observed, 8);
  assert.deepEqual(outputs(nestedRun, assembled.model.workloads[0].completion), outputs(flatRun, flat.workloads[0].completion));
  assert.deepEqual(nestedRun.simulated.workloads[0].latency, flatRun.simulated.workloads[0].latency);
  assert.deepEqual(nestedRun.simulated.energyJ, flatRun.simulated.energyJ);
  assert.equal(nestedRun.simulated.hosts.length, 1);
});

test('dispatch weights follow each authored endpoint binding when an assembly is reused', async () => {
  const { analyzeArchitecture, inspectArchitecture } = await importTypeScript('analysis.ts');
  const chooseLowest = { version: 1, steps: [{ op: 'minimize', by: { field: 'weight' } }, { op: 'first' }] };
  for (const [policy, weights] of [
    [chooseLowest, { 'first.take': 10, 'second.take': 1 }],
    ['weighted-random', { 'first.take': 1, 'second.take': 1e9 }],
  ]) {
    const source = { ...primitive('Source', [0]), routes: [{ output: 'done', policy, weights }] };
    const members = [instance('source', 'Source', 'physical'), instance('first', 'Work', 'physical'), instance('second', 'Work', 'physical')];
    const routes = ['first', 'second'].map(id => ({ ...link(id, 'source.done', `${id}.take`), mode: 'dispatch' }));
    const request = { ...baseline().workloads[0], schedule: 'once', intervalMs: null, untilMs: null };
    const base = { ...baseline(), types: [source, primitive('Work', [2])] };
    const flat = { ...base, instances: members, connections: routes, workloads: [{ ...request, target: 'source.take', completion: 'second.done' }] };
    const nested = {
      ...base, workloads: ['left', 'right'].map(id => ({ ...request, id, target: `${id}.start`, completion: `${id}.finish` })),
      assemblyLibrary: [{
        id: 'Dispatch', kind: 'component', hostRoles: ['physical'],
        inputs: [{ id: 'start', event: 'Item', to: 'source.take' }], outputs: [{ id: 'finish', event: 'Item', from: 'second.done' }],
        instances: members, connections: routes,
      }],
      assemblies: ['left', 'right'].map(id => ({ id, definition: 'Dispatch', hosts: { physical: 'physical' } })),
    };
    const offers = run => run.trace.filter(event => event.event === 'Dispatched').map(event => event.subject);
    assert.deepEqual(offers(analyzeArchitecture(flat)), ['second.take']);
    const expanded = inspectArchitecture(nested);
    const selected = offers(analyzeArchitecture(nested));
    assert.deepEqual(selected.sort(), expanded.occurrences.map(occurrence => occurrence.outputs[0].address.replace('.done', '.take')).sort());
    assert.deepEqual(offers(analyzeArchitecture(expanded.model)).sort(), selected);
    for (const controller of expanded.controllers) {
      const ends = expanded.model.connections.filter(connection => connection.from === controller.output);
      assert.deepEqual(ends.map(connection => controller.weights[connection.to]), [weights['first.take'], weights['second.take']]);
    }
  }
});

test('style claims use the public graph at the root and at a selected nested occurrence', async () => {
  const { analyzeArchitecture, evaluateStyleClaim, validateArchitecture } = await importTypeScript('analysis.ts');
  const outer = { id: 'outer', profile: 'brokered-worker', roles: { producer: ['producer'], broker: ['broker'], worker: ['worker'] } };
  const inner = { id: 'inner', profile: 'pipes-and-filters', inAssembly: 'worker', roles: { filter: ['leaf'], sink: ['marker'] } };
  const authored = {
    ...baseline(), types: [primitive('Work', [1]), primitive('Marker', [1])],
    instances: ['producer', 'broker'].map(id => instance(id, 'Work', 'physical')),
    connections: [link('submission', 'producer.done', 'broker.take'), link('delivery', 'broker.done', 'worker.take')],
    workloads: [{ ...baseline().workloads[0], target: 'producer.take', completion: 'worker.done' }],
    styleClaims: [outer, inner],
    assemblyLibrary: [{
      id: 'Worker', kind: 'component', hostRoles: ['host'],
      inputs: [{ id: 'take', event: 'Item', to: 'leaf.take' }], outputs: [{ id: 'done', event: 'Item', from: 'marker.done' }],
      instances: [instance('leaf', 'Work', 'host'), instance('marker', 'Marker', 'host')],
      connections: [link('local-pipe', 'leaf.done', 'marker.take')],
    }],
    assemblies: [{ id: 'worker', definition: 'Worker', hosts: { host: 'physical' } }],
  };
  assert.deepEqual(validateArchitecture(authored), []);
  assert.deepEqual(evaluateStyleClaim(authored, outer), []);
  assert.deepEqual(evaluateStyleClaim(authored, inner), []);
  assert.deepEqual(analyzeArchitecture(authored).styles, []);

  authored.connections.push(link('shortcut', 'producer.done', 'worker.take'));
  const diagnostics = analyzeArchitecture(authored).styles;
  assert.deepEqual(diagnostics.map(({ claimId, ruleId, connectorId }) => ({ claimId, ruleId, connectorId })), [
    { claimId: 'outer', ruleId: 'brokered-route', connectorId: 'shortcut' },
  ]);
});

test('the public definition graph reaches a nested typed port and its physical execution primitive', async () => {
  const { inspectArchitecture } = await importTypeScript('analysis.ts');
  const { roots, nodes } = inspectArchitecture(nestedModel());
  const byId = new Map(nodes.map(node => [node.id, node]));
  const child = (parent, kind, predicate) => parent.children.map(id => byId.get(id))
    .find(node => node.kind === kind && predicate(node));

  assert.ok(roots.includes('assembly:left'));
  const root = byId.get('assembly:left');
  const nested = child(root, 'assembly', node => node.data.occurrence.definition === 'Leaf');
  assert.equal(nested.id, 'assembly:left/inner');
  const boundary = child(nested, 'port', node => node.data.id === 'start');
  assert.equal(boundary.data.event, 'Item');
  const actor = child(boundary, 'instance', () => true);
  assert.equal(boundary.data.address, `${actor.data.id}.take`);
  const host = child(actor, 'host', () => true);
  assert.equal(host.data.id, 'physical');
  const axiom = child(host, 'axiom', node => node.id === 'axiom:admission');
  assert.ok(axiom.data.definition.trim());
});

test('the inspection graph shows concrete style constraints and tactic rewrites before their primitives', async () => {
  const { inspectArchitecture, styleProfiles, tacticDefinitions } = await importTypeScript('analysis.ts');
  const { nodes } = inspectArchitecture(nestedModel());
  const byId = new Map(nodes.map(node => [node.id, node]));
  const children = parent => byId.get(parent).children.map(id => byId.get(id));
  const style = children('style:brokered-worker').filter(node => node.kind === 'constraint');
  assert.deepEqual(style.map(node => node.data), styleProfiles['brokered-worker'].rules);
  const delivery = style.find(node => node.data.id === 'broker-delivery');
  assert.ok(children(delivery.id).some(node => node.kind === 'axiom' && node.data.definition));

  const tactic = children('tactic:replicate-and-distribute').filter(node => node.kind === 'rewrite');
  assert.deepEqual(tactic.map(node => node.data), tacticDefinitions['replicate-and-distribute'].operations);
  const protocolChoice = tactic.find(node => children(node.id).some(child => child.id === 'protocol:dispatch'));
  const dispatch = children(protocolChoice.id).find(node => node.id === 'protocol:dispatch');
  assert.ok(children(dispatch.id).some(node => node.id === 'axiom:offer'));
});

function sharedWorker() {
  const seed = baseline();
  return {
    ...seed, types: [primitive('Work', [10])],
    assemblyLibrary: [{
      id: 'Worker', kind: 'component', hostRoles: ['cpu'],
      inputs: [{ id: 'enter', event: 'Item', to: 'work.take' }],
      outputs: [{ id: 'leave', event: 'Item', from: 'work.done' }],
      instances: [{ ...instance('work', 'Work', 'cpu'), queue: 0 }], connections: [],
    }],
    assemblies: ['left', 'right'].map(id => ({ id, definition: 'Worker', hosts: { cpu: 'physical' } })),
    workloads: ['left', 'right'].map((id, index) => ({
      ...seed.workloads[0], id, target: `${id}.enter`, completion: `${id}.leave`,
      startMs: index * 30, intervalMs: 5, untilMs: index * 30 + 10,
    })),
  };
}

test('a saved capacity tactic changes one occurrence while both shared definitions remain inspectable', async () => {
  const { planTactic, parseArchitecture, analyzeArchitecture, inspectArchitecture } = await importTypeScript('analysis.ts');
  const authored = sharedWorker();
  const before = analyzeArchitecture(authored);
  const plan = planTactic(authored, { id: 'increase-waiting-capacity', instanceId: 'left/work', capacity: 1 });
  const saved = parseArchitecture(JSON.stringify(plan.after));

  assert.deepEqual(saved.assemblyLibrary, authored.assemblyLibrary);
  assert.deepEqual(saved.assemblies, authored.assemblies);
  assert.deepEqual(saved.workloads, authored.workloads);
  assert.deepEqual(before.simulated.workloads.map(workload => workload.observed), [1, 1]);
  assert.deepEqual(analyzeArchitecture(saved).simulated.workloads.map(workload => workload.observed), [2, 1]);

  const graph = inspectArchitecture(saved);
  const byId = new Map(graph.nodes.map(node => [node.id, node]));
  const application = graph.nodes.find(node => node.kind === 'tactic-application');
  assert.ok(application);
  assert.ok(application.children.includes('tactic:increase-waiting-capacity'));
  const occurrences = graph.occurrences.map(occurrence => byId.get(`assembly:${occurrence.id}`));
  const sharedDefinition = occurrences[0].children.find(id => byId.get(id).kind === 'assembly-definition');
  assert.ok(sharedDefinition);
  assert.ok(occurrences[1].children.includes(sharedDefinition));

  const affected = graph.nodes.find(node => node.kind === 'instance' && node.children.includes(application.id));
  assert.equal(affected.data.queue, 1);
  assert.ok(affected.children.includes('assembly:left'));
});

test('an occurrence reference is stable across allocation collisions and rejects a removed target', async () => {
  const { planTactic, parseArchitecture, validateArchitecture, analyzeArchitecture } = await importTypeScript('analysis.ts');
  const { after } = planTactic(sharedWorker(), { id: 'increase-waiting-capacity', instanceId: 'left/work', capacity: 1 });
  const newer = structuredClone(after);
  newer.instances.push({ ...instance('left--work', 'Work', 'physical'), queue: 0 });
  assert.deepEqual(analyzeArchitecture(newer).simulated.workloads.map(workload => workload.observed), [2, 1]);

  newer.assemblies.shift();
  newer.workloads.shift();
  const issues = validateArchitecture(newer);
  assert.ok(issues.some(issue => issue.path.includes('tacticApplications[0]') && issue.message.includes('left/work')));
  assert.throws(() => parseArchitecture(JSON.stringify(newer)), /left\/work/);
  assert.deepEqual(analyzeArchitecture(after).simulated.workloads.map(workload => workload.observed), [2, 1]);
});

test('unknown tactic values in a portable document produce validation issues', async () => {
  const { validateArchitecture } = await importTypeScript('analysis.ts');
  const design = sharedWorker();
  design.tacticApplications = [{ id: 'trial', request: { id: { toString: null } } }];
  const issues = validateArchitecture(design);
  assert.ok(issues.some(issue => issue.path === 'tacticApplications[0].request.id' && /tactic/.test(issue.message)));
});

test('a tactic on a flat model preserves an unused inspectable assembly library', async () => {
  const { planTactic, parseArchitecture, analyzeArchitecture, inspectArchitecture } = await importTypeScript('analysis.ts');
  const base = sharedWorker();
  const authored = {
    ...base, assemblies: undefined, instances: [{ ...instance('work', 'Work', 'physical'), queue: 0 }],
    workloads: [{ ...base.workloads[0], target: 'work.take', completion: 'work.done' }],
  };
  const plan = planTactic(authored, { id: 'increase-waiting-capacity', instanceId: 'work', capacity: 1 });
  const saved = parseArchitecture(JSON.stringify(plan.after));

  assert.deepEqual(saved.assemblyLibrary, authored.assemblyLibrary);
  assert.equal(analyzeArchitecture(saved).simulated.workloads[0].observed, 2);
  const graph = inspectArchitecture(saved);
  const library = graph.nodes.find(node => node.kind === 'assembly-definition' && node.data.id === 'Worker');
  assert.ok(graph.roots.includes(library.id));
  assert.ok(library.children.includes('component:Work') || library.children.some(id => graph.nodes.find(node => node.id === id)?.children.includes('component:Work')));
});

test('replication inside one occurrence adds traceable dispatch while style checks see every rewritten binding', async () => {
  const { planTactic, parseArchitecture, analyzeArchitecture, evaluateStyleClaim, inspectArchitecture, traceDefinitionIds } = await importTypeScript('analysis.ts');
  const base = sharedWorker();
  const unused = base.assemblies[1];
  const claim = { id: 'line', profile: 'pipes-and-filters', inAssembly: 'left', roles: { source: ['source'], filter: ['work'], sink: ['end'] } };
  const template = base.assemblyLibrary[0];
  template.hostRoles.push('boundary');
  template.inputs[0].to = 'source.take';
  template.outputs[0].from = 'end.done';
  template.instances.push(instance('source', 'Boundary', 'boundary'), instance('end', 'Boundary', 'boundary'));
  template.connections.push(link('delivery', 'source.done', 'work.take'), link('return', 'work.done', 'end.take'));
  for (const occurrence of base.assemblies) occurrence.hosts.boundary = 'network';
  const authored = {
    ...base, types: [...base.types, primitive('Boundary', [0])],
    hosts: [...base.hosts, ...['network', 'backup'].map(id => ({ ...base.hosts[0], id }))],
    ...zeroTransitNetwork('Item', ['network', 'physical'], ['network', 'backup']),
    workloads: [base.workloads[0]], styleClaims: [claim],
  };
  const plan = planTactic(authored, {
    id: 'replicate-and-distribute', instanceId: 'left/work', ingressConnectionId: 'left/delivery',
    replicas: [{ id: 'second', host: 'backup' }],
  });
  const saved = parseArchitecture(JSON.stringify(plan.after));
  const result = analyzeArchitecture(saved);

  assert.deepEqual(saved.assemblyLibrary, authored.assemblyLibrary);
  assert.deepEqual(saved.assemblies[1], unused);
  assert.deepEqual(saved.styleClaims, [claim]);
  assert.equal(analyzeArchitecture(authored).simulated.workloads[0].observed, 1);
  assert.deepEqual(result.trace.filter(event => event.event === 'Output' && event.subject.endsWith('end.done')).map(event => event.timeMs), [10, 15]);
  assert.equal(result.styles.filter(issue => issue.ruleId === 'typed-pipe').length, 2);
  assert.deepEqual(evaluateStyleClaim(saved, claim), result.styles);
  const graph = inspectArchitecture(saved);
  const sent = result.trace.filter(event => event.event === 'Dispatched').at(-1);
  const definitions = traceDefinitionIds(sent, graph.nodes).map(id => graph.nodes.find(node => node.id === id));
  assert.ok(definitions.some(node => node.kind === 'tactic-application'));
  const replica = definitions.find(node => node.kind === 'instance');
  assert.equal(replica.data.host, 'backup');
  assert.ok(replica.children.includes('assembly:left'));
});

test('decoupling a nested alert updates its real binding and the authored style result', async () => {
  const { planTactic, parseArchitecture, analyzeArchitecture, evaluateStyleClaim } = await importTypeScript('analysis.ts');
  const base = sharedWorker();
  const dispatch = primitive('Forward', [0]);
  dispatch.outputs = [{ id: 'notify', event: 'Item' }, { id: 'archive', event: 'Item' }];
  dispatch.handlers[0].outcomes[0].emit = ['notify', 'archive'];
  const template = base.assemblyLibrary[0];
  template.hostRoles = ['edge', 'alerts', 'storage'];
  template.instances = [instance('forward', 'Forward', 'edge'), instance('alert', 'Alert', 'alerts'), instance('archive', 'Archive', 'storage')];
  template.connections = [{ ...link('notice', 'forward.notify', 'alert.take'), mode: 'call' }, link('write', 'forward.archive', 'archive.take')];
  template.inputs[0].to = 'forward.take';
  template.outputs = [{ ...template.outputs[0], from: 'archive.done' }, { id: 'notified', event: 'Item', from: 'alert.done' }];
  const claim = { id: 'asynchronous', profile: 'pipes-and-filters', inAssembly: 'left', roles: { source: ['forward'], filter: ['alert', 'archive'] } };
  const authored = {
    ...base, types: [dispatch, primitive('Alert', [20]), primitive('Archive', [1])],
    hosts: template.hostRoles.map(id => ({ ...base.hosts[0], id })),
    ...zeroTransitNetwork('Item', ['edge', 'alerts'], ['edge', 'storage']),
    assemblies: [{ id: 'left', definition: template.id, hosts: { edge: 'edge', alerts: 'alerts', storage: 'storage' } }],
    workloads: [{ ...base.workloads[0], schedule: 'once', intervalMs: null, untilMs: null, deadlineMs: 5 }],
    styleClaims: [claim],
  };
  const { after } = planTactic(authored, {
    id: 'decouple-blocking', connectionId: 'left/notice', delayMs: 2, capacity: 1,
    workloadId: 'left', branchCompletion: 'left.notified', branchDeadlineMs: 25,
  });
  const saved = parseArchitecture(JSON.stringify(after));

  assert.equal(evaluateStyleClaim(authored, claim)[0].connectorId, 'notice');
  assert.equal(analyzeArchitecture(authored).simulated.workloads[0].latency.meanMs, 21);
  const result = analyzeArchitecture(saved);
  // The queued alert's 2 ms delay is transfer latency, so the forwarder emits to the 1 ms archive at once: 0 + 1 = 1 ms.
  assert.equal(result.simulated.workloads[0].latency.meanMs, 1);
  assert.equal(result.simulated.workloads[0].onTime, 1);
  assert.deepEqual(result.styles, []);
  assert.deepEqual(evaluateStyleClaim(saved, claim), []);
  assert.equal(saved.assemblyLibrary[0].connections[0].mode, 'call');
});

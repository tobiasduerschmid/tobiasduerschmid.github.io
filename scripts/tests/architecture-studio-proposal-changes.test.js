const assert = require('node:assert/strict');
const test = require('node:test');

const proposal = import('../../js/architecture-studio/proposal-changes.mjs');

function choose(plan, predicate) {
  return plan.merge(index => predicate(plan.changes[index]));
}

test('each nested change targets its actual named element, array position and literal property key', async () => {
  const { proposalChanges } = await proposal;
  const earlier = {
    types: [{ id: 'Decoder', handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 25 }] }] }],
    instances: [{ id: 'left', queue: 4 }, { id: 'right', queue: 4 }],
    diagramLayout: { topology: { 'instance:right.part': { x: 40, y: 20 } } },
  };
  const later = structuredClone(earlier);
  later.types[0].handlers[0].outcomes[0].durationMs = 16;
  later.instances[0].queue = 8;
  later.instances[1].queue = 12;
  later.diagramLayout.topology['instance:right.part'].x = 80;
  const saved = structuredClone([earlier, later]);
  const plan = proposalChanges(earlier, later);
  const edits = [
    { path: ['types', { id: 'Decoder' }, 'handlers', 0, 'outcomes', 0, 'durationMs'], apply: m => { m.types[0].handlers[0].outcomes[0].durationMs = 16; } },
    { path: ['instances', { id: 'left' }, 'queue'], apply: m => { m.instances[0].queue = 8; } },
    { path: ['instances', { id: 'right' }, 'queue'], apply: m => { m.instances[1].queue = 12; } },
    { path: ['diagramLayout', 'topology', 'instance:right.part', 'x'], apply: m => { m.diagramLayout.topology['instance:right.part'].x = 80; } },
  ];
  const paths = edits.map(edit => JSON.stringify(edit.path));
  assert.deepEqual(new Set(plan.changes.map(c => JSON.stringify(c.segments))), new Set(paths));
  for (let mask = 15; mask >= 0; mask--) {
    const expected = structuredClone(earlier);
    edits.forEach((edit, i) => { if (mask & (1 << i)) edit.apply(expected); });
    const result = choose(plan, change => Boolean(mask & (1 << paths.indexOf(JSON.stringify(change.segments)))));
    assert.deepEqual(result, expected);
  }
  assert.deepEqual([earlier, later], saved);
});

test('membership, surviving element order, and edits to an existing record can be decided independently', async () => {
  const { proposalChanges } = await proposal;
  const host = (id, slots = 1) => ({ id, slots });
  const before = { hosts: [host('North'), host('Retired'), host('South')] };
  const after = { hosts: [host('South'), host('Spare'), host('North', 2)] };
  const plan = proposalChanges(before, after);
  const order = plan.changes.find(change => change.id === null);
  assert.deepEqual(order.before, ['North', 'South']);
  assert.deepEqual(order.after, ['South', 'North']);
  assert.equal(plan.changes.length, 4);
  for (let mask = 0; mask < 16; mask++) {
    const reorder = Boolean(mask & 1), add = Boolean(mask & 2), remove = Boolean(mask & 4), edit = Boolean(mask & 8);
    const result = choose(plan, change => change === order ? reorder
      : change.id === 'Spare' ? add : change.id === 'Retired' ? remove : edit);
    const ids = result.hosts.map(item => item.id);
    assert.deepEqual(ids.filter(id => ['North', 'South'].includes(id)), reorder ? ['South', 'North'] : ['North', 'South']);
    assert.equal(ids.includes('Spare'), add);
    assert.equal(ids.includes('Retired'), !remove);
    assert.equal(result.hosts.find(item => item.id === 'North').slots, edit ? 2 : 1);
    assert.equal(new Set(ids).size, ids.length);
    if (add) assert.ok(ids.indexOf('Spare') < ids.indexOf('North'));
    if (!remove) assert.ok(ids.indexOf('Retired') < ids.indexOf('South'));
  }
  assert.deepEqual(plan.merge(() => true), after);
  assert.deepEqual(plan.merge(() => false), before);
});

test('missing and explicitly empty optional collections survive partial choices in either direction', async () => {
  const { proposalChanges } = await proposal;
  const absent = { title: 'A' };
  const populated = { title: 'B', networkLinks: [{ id: 'uplink', bandwidthMbps: 2 }, { id: 'fallback', bandwidthMbps: 1 }], assemblies: [] };
  for (const [baseline, candidate] of [[absent, populated], [populated, absent]]) {
    const plan = proposalChanges(baseline, candidate);
    assert.deepEqual(choose(plan, c => c.kind === 'title'), { ...baseline, title: candidate.title });
    assert.deepEqual(choose(plan, c => c.kind !== 'title'), { ...candidate, title: baseline.title });
    const link = choose(plan, c => c.id === 'uplink').networkLinks;
    assert.deepEqual(link.map(x => x.id), [baseline === absent ? 'uplink' : 'fallback']);
    assert.deepEqual(plan.merge(() => true), candidate);
    assert.deepEqual(plan.merge(() => false), baseline);
  }
});

test('individual event sizes can be accepted when the entire optional map was added or removed', async () => {
  const { proposalChanges } = await proposal;
  const absent = { title: 'A' };
  const defined = { title: 'B', eventSizes: { Frame: 64000, Alert: 512 } };
  const add = proposalChanges(absent, defined);
  assert.deepEqual(choose(add, c => c.path === 'Frame'), { title: 'A', eventSizes: { Frame: 64000 } });
  assert.deepEqual(choose(add, c => c.kind === 'title'), { title: 'B' });
  const remove = proposalChanges(defined, absent);
  assert.deepEqual(choose(remove, c => c.path === 'Frame'), { title: 'B', eventSizes: { Alert: 512 } });
  assert.deepEqual(choose(remove, c => c.kind === 'eventSizes'), { title: 'B' });
});

test('reordered anonymous handlers stay together even when their service times also change', async () => {
  const { proposalChanges } = await proposal;
  const make = (input, durationMs) => ({ input, outcomes: [{ emit: [], probability: 1, durationMs }] });
  const before = { title: 'One', types: [{ id: 'Router', handlers: [make('ingest', 3), make('retry', 12)] }] };
  const after = { title: 'Two', types: [{ id: 'Router', handlers: [make('retry', 20), make('ingest', 5)] }] };
  const plan = proposalChanges(before, after);
  const handlerChanges = plan.changes.filter(change => change.kind === 'types');
  assert.equal(handlerChanges.length, 1);
  assert.deepEqual(handlerChanges[0].segments, ['types', { id: 'Router' }, 'handlers']);
  assert.deepEqual(choose(plan, c => c.kind === 'types'), { ...before, types: after.types });
  assert.deepEqual(choose(plan, c => c.kind === 'title'), { ...after, types: before.types });
});

test('an incomplete host move remains visible to validation and a valid selection affects only the open project version', async () => {
  const { proposalChanges } = await proposal;
  const { studioExamples } = await import('../../js/architecture-studio/examples.mjs');
  const { validateArchitecture } = await import('../../js/architecture-studio/analysis.mjs');
  const { projectOf, branchVersion, openEntry, withOpenDesign, printProjectDsl, parseProject } =
    await import('../../js/architecture-studio/project-versions.mjs');
  const original = structuredClone(studioExamples.find(e => e.id === 'network').model);
  const { project } = branchVersion(projectOf(original), { name: 'Experiment', note: 'Verify latency.' });
  const encoded = printProjectDsl(project);
  const baseline = openEntry(project).design;
  const candidate = structuredClone(baseline);
  candidate.hosts.push({ ...candidate.hosts[1], id: 'Spare' });
  candidate.instances[1].host = 'Spare';
  candidate.title = 'New name';
  const plan = proposalChanges(baseline, candidate);
  assert.deepEqual(validateArchitecture(candidate), []);
  const invalid = choose(plan, c => c.kind === 'instances');
  assert.ok(validateArchitecture(invalid).some(issue => /host/i.test(issue.message)));
  const selected = choose(plan, c => c.kind !== 'title');
  assert.deepEqual(validateArchitecture(selected), []);
  const applied = parseProject(printProjectDsl(withOpenDesign(project, selected)));
  assert.equal(applied.open, 'Experiment');
  assert.deepEqual(openEntry(applied).design, { ...candidate, title: baseline.title });
  assert.equal(openEntry(applied).note, 'Verify latency.');
  assert.deepEqual(applied.versions[0].design, original);
  assert.equal(printProjectDsl(project), encoded);
});

test('renaming a component preserves explicit review of every dependent endpoint', async () => {
  const { proposalChanges } = await proposal;
  const { studioExamples } = await import('../../js/architecture-studio/examples.mjs');
  const { validateArchitecture } = await import('../../js/architecture-studio/analysis.mjs');
  const before = structuredClone(studioExamples.find(e => e.id === 'network').model);
  const after = structuredClone(before);
  after.instances.find(item => item.id === 'receiver').id = 'archive';
  after.connections.find(item => item.id === 'forward').to = 'archive.receive';
  after.workloads.find(item => item.id === 'frames').completion = 'archive.stored';
  const plan = proposalChanges(before, after);
  const staged = choose(plan, c => c.kind === 'instances' && c.change === 'added');
  assert.deepEqual(staged.instances.map(item => item.id).sort(), ['archive', 'receiver', 'sender']);
  assert.deepEqual(staged.connections, before.connections);
  assert.deepEqual(staged.workloads, before.workloads);
  assert.deepEqual(validateArchitecture(staged), []);
  const missingSource = choose(plan, c => c.kind === 'instances');
  assert.deepEqual(missingSource.instances, after.instances);
  assert.ok(validateArchitecture(missingSource).length > 0);
  const withEndpoints = choose(plan, c => c.change !== 'removed');
  assert.deepEqual(withEndpoints.connections, after.connections);
  assert.deepEqual(withEndpoints.workloads, after.workloads);
  assert.ok(withEndpoints.instances.some(item => item.id === 'receiver'));
  assert.deepEqual(validateArchitecture(withEndpoints), []);
  assert.deepEqual(plan.merge(() => true), after);
});

test('a proposal that adds a responsibility offers it as one change of its type, which can be taken alone', async () => {
  const { proposalChanges } = await proposal;
  const earlier = { types: [{ id: 'Decoder', purpose: 'Decodes frames', responsibilities: [{ kind: 'knows', text: 'the scheme' }] }] };
  const later = structuredClone(earlier);
  later.types[0].responsibilities.push({ kind: 'does', text: 'recovers the telemetry each frame carries' });
  later.types[0].purpose = 'Turns frames into telemetry';
  const plan = proposalChanges(earlier, later);
  assert.deepEqual(plan.changes.map(change => change.label),
    ['Component type Decoder · purpose', 'Component type Decoder · responsibilities']);
  const added = choose(plan, change => change.path === 'responsibilities');
  assert.deepEqual(added.types[0], { ...earlier.types[0], responsibilities: later.types[0].responsibilities });
});

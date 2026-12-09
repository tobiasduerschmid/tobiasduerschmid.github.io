// The student's own work on a guided tour, kept over the tour's designs (tour-delta.mjs): a structured diff of the
// project, laid over every scene where the tour has not changed the same spot itself.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');
const { tourStudio } = require('./helpers/architecture-studio-tour-studio');

const delta = () => import('../../js/architecture-studio/tour-delta.mjs');

/** A small project: one version whose design has a type, a component and a requirement. */
function project({ purpose = 'Takes orders', duration = 50, requirements = [{ id: 'FR-1', title: 'Orders are taken' }] } = {}) {
  return {
    project: 1, open: 'main',
    versions: [{ name: 'main', design: {
      version: 1, title: 'Shop',
      types: [{ id: 'Orders', purpose, handlers: [{ input: 'place', outcomes: [{ probability: 1, durationMs: duration }] }] }],
      instances: [{ id: 'orders', type: 'Orders', queue: 32 }],
      review: { requirements, scenarios: [] },
    } }],
  };
}
const design = data => data.versions[0].design;
/** The student's work from `shown` to `live`, folded into `kept` (nothing kept by default). */
async function work(shown, live, kept = []) {
  const { mergeDelta } = await delta();
  return mergeDelta(kept, { shown, pure: shown, live });
}

test('a requirement the student adds is laid over another scene, in their wording', async () => {
  const { applyDelta } = await delta();
  const shown = project();
  const live = structuredClone(shown);
  design(live).review.requirements.push({ id: 'FR-2', title: 'A failed payment is explained' });
  const kept = await work(shown, live);
  assert.equal(kept.length, 1);
  assert.equal(kept[0].added, true);
  const later = project({ duration: 80 });
  const { data, applied } = applyDelta(later, kept);
  assert.deepEqual(design(data).review.requirements.map(record => record.id), ['FR-1', 'FR-2']);
  assert.equal(design(data).review.requirements[1].title, 'A failed payment is explained');
  assert.equal(design(data).types[0].handlers[0].outcomes[0].durationMs, 80, 'the rest is the other scene\'s');
  assert.deepEqual(applied, kept);
});

test('a changed field is laid over a scene that still has the tour\'s value there, and skipped where the tour changed it', async () => {
  const { applyDelta } = await delta();
  const shown = project();
  const live = project({ duration: 99 });
  const kept = await work(shown, live);
  // Outcomes have no key field, so the list is changed as one value.
  assert.deepEqual(kept.map(({ base, value }) => [base[0].durationMs, value[0].durationMs]), [[50, 99]]);
  assert.equal(design(applyDelta(project({ purpose: 'Other' }), kept).data).types[0].handlers[0].outcomes[0].durationMs, 99);
  const tourChanged = applyDelta(project({ duration: 70 }), kept);
  assert.equal(design(tourChanged.data).types[0].handlers[0].outcomes[0].durationMs, 70, 'where the tour changed the spot, the tour wins');
  assert.deepEqual(tourChanged.applied, []);
  assert.deepEqual(tourChanged.delta, kept, 'and the change is kept, not discarded');
  const before = applyDelta(project(), tourChanged.delta);
  assert.equal(design(before.data).types[0].handlers[0].outcomes[0].durationMs, 99, 'back before the tour\'s change, the student\'s value shows again');
});

test('a deleted record is deleted wherever the tour still has it as it was', async () => {
  const { applyDelta } = await delta();
  const shown = project();
  const live = project({ requirements: [] });
  const kept = await work(shown, live);
  assert.deepEqual(kept, [{ path: ['versions', { key: 'name', id: 'main' }, 'design', 'review', 'requirements', { key: 'id', id: 'FR-1' }], base: { id: 'FR-1', title: 'Orders are taken' }, deleted: true, versions: ['main'] }]);
  assert.deepEqual(design(applyDelta(project(), kept).data).review.requirements, []);
  const reworded = project({ requirements: [{ id: 'FR-1', title: 'Orders are taken quickly' }] });
  assert.equal(design(applyDelta(reworded, kept).data).review.requirements.length, 1, 'the tour reworded it: it stays');
});

test('a record of the student\'s with the id of one the tour makes is the same record: their fields stand, the tour\'s later changes win', async () => {
  const { applyDelta } = await delta();
  const shown = project({ requirements: [] });
  const live = project({ requirements: [{ id: 'FR-1', title: 'Mine', note: 'kept' }] });
  const kept = await work(shown, live);
  const atFirst = { id: 'FR-1', title: 'Orders are taken' };
  const firstOf = () => atFirst;
  const { data } = applyDelta(project(), kept, { firstOf });
  assert.deepEqual(design(data).review.requirements, [{ id: 'FR-1', title: 'Mine', note: 'kept' }], 'one record, the student\'s fields');
  const reworded = project({ requirements: [{ id: 'FR-1', title: 'Orders are taken at once' }] });
  assert.deepEqual(design(applyDelta(reworded, kept, { firstOf }).data).review.requirements,
    [{ id: 'FR-1', title: 'Orders are taken at once', note: 'kept' }], 'the field the tour changed later is the tour\'s');
  const refused = applyDelta(project(), kept, { firstOf, accept: () => false });
  assert.deepEqual(design(refused.data).review.requirements, [atFirst], 'a merge the design cannot take leaves the tour\'s record');
});

test('a connection of the student\'s that joins the same two ports as the tour\'s is the same, under the tour\'s id', async () => {
  const { applyDelta } = await delta();
  const shown = project();
  design(shown).connections = [];
  const live = structuredClone(shown);
  design(live).connections.push({ id: 'my-line', from: 'orders.charge', to: 'payment.charge', mode: 'queue' });
  const kept = await work(shown, live);
  const scene = project();
  design(scene).connections = [{ id: 'charge-card', from: 'orders.charge', to: 'payment.charge', mode: 'call' }];
  const { data, delta: renamed } = applyDelta(scene, kept);
  assert.deepEqual(design(data).connections, [{ id: 'charge-card', from: 'orders.charge', to: 'payment.charge', mode: 'queue' }]);
  assert.equal(renamed[0].path.at(-1).id, 'charge-card', 'the student\'s connection takes the script\'s id');
});

test('an operation whose parent the scene does not have is skipped there', async () => {
  const { applyDelta } = await delta();
  const shown = project();
  const live = structuredClone(shown);
  design(live).review.requirements.push({ id: 'FR-2', title: 'Mine' });
  const kept = await work(shown, live);
  const early = project();
  delete design(early).review;
  const { data, applied } = applyDelta(early, kept);
  assert.equal(design(data).review, undefined);
  assert.deepEqual(applied, []);
});

test('later work folds into what is kept: an edit of an added record, a change undone, a deleted addition', async () => {
  const { applyDelta, mergeDelta } = await delta();
  const pure = project();
  const live = structuredClone(pure);
  design(live).review.requirements.push({ id: 'FR-2', title: 'Mine' });
  design(live).types[0].purpose = 'Takes every order';
  let kept = await work(pure, live);
  const shown = applyDelta(pure, kept).data;
  const edited = structuredClone(shown);
  design(edited).review.requirements[1].title = 'Mine, reworded';
  design(edited).types[0].purpose = 'Takes orders';
  kept = mergeDelta(kept, { shown, pure, live: edited });
  assert.equal(kept.length, 1, 'the purpose changed back to the tour\'s is no longer a change');
  assert.equal(kept[0].value.title, 'Mine, reworded');
  const again = applyDelta(pure, kept).data;
  const removed = structuredClone(again);
  design(removed).review.requirements.pop();
  assert.deepEqual(mergeDelta(kept, { shown: again, pure, live: removed }), []);
});

test('a version the tour makes later carries the student\'s earlier work; a version that existed keeps its own', async () => {
  const { applyDelta } = await delta();
  const shown = project();
  const live = structuredClone(shown);
  design(live).review.requirements.push({ id: 'FR-2', title: 'Mine' });
  const kept = await work(shown, live);
  const later = project();
  later.versions.push({ name: 'queued', design: structuredClone(design(later)) });
  later.open = 'queued';
  const { data } = applyDelta(later, kept);
  assert.deepEqual(data.versions.map(entry => entry.design.review.requirements.map(record => record.id)), [['FR-1', 'FR-2'], ['FR-1', 'FR-2']]);

  const branched = project();
  branched.versions.push({ name: 'queued', design: structuredClone(design(branched)) });
  const inMain = structuredClone(branched);
  design(inMain).review.requirements.push({ id: 'FR-2', title: 'Only in main' });
  const mainOnly = await work(branched, inMain);
  const { data: again } = applyDelta(branched, mainOnly);
  assert.deepEqual(again.versions.map(entry => entry.design.review.requirements.length), [2, 1], 'queued existed: it keeps its own');
});

test('only changes outside requirements, the title, purposes and responsibilities can change the results', async () => {
  const { changesResults } = await delta();
  const at = (...steps) => ({ path: ['versions', { key: 'name', id: 'main' }, 'design', ...steps], base: 1, value: 2 });
  assert.equal(changesResults([at('review', 'requirements'), at('title'), at('types', { key: 'id', id: 'Orders' }, 'purpose')]), false);
  assert.equal(changesResults([at('types', { key: 'id', id: 'Orders' }, 'handlers')]), true);
  assert.equal(changesResults([]), false);
});

// The first tour's own scenes.

async function firstTourScenes() {
  const { checkTour, tourScenes } = await import('../../js/architecture-studio/tour-spec.mjs');
  const written = yaml.load(fs.readFileSync(path.join(__dirname, '../../_data/studio_tours/first-design.yml'), 'utf8'));
  const studio = await tourStudio();
  return tourScenes(checkTour(written), studio).flatMap(step => [...step.scenes, step.end]);
}

test('every scene of the first tour with nothing kept is the scene itself', async () => {
  const { applyDelta } = await delta();
  for (const scene of await firstTourScenes()) assert.deepEqual(applyDelta(scene.project, []).data, scene.project);
});

test('requirements of the student\'s own leave the engine\'s results of every scene of the first tour unchanged', async () => {
  const { applyDelta, diffData, mergeDelta } = await delta();
  const { analyzeArchitecture } = await import('../../js/architecture-studio/analysis.mjs');
  const { openEntry } = await import('../../js/architecture-studio/project-versions.mjs');
  const scenes = await firstTourScenes();
  // The student's work in the first turn: a requirement and a scenario of their own.
  const turn = scenes.find(scene => openEntry(scene.project).design.review?.requirements?.length);
  const live = structuredClone(turn.project);
  const review = openEntry(live).design.review;
  // FR-3: the tour's own turn writes FR-2.
  review.requirements.push({ id: 'FR-3', title: 'A customer sees why a payment failed' });
  const kept = mergeDelta([], { shown: turn.project, pure: turn.project, live });
  assert.ok(kept.length > 0);
  const results = new Map();
  for (const scene of scenes.filter(candidate => candidate.ran)) {
    const design = openEntry(scene.project).design;
    if (!results.has(design)) results.set(design, JSON.stringify(analyzeArchitecture(design).simulated));
    const laid = applyDelta(scene.project, kept);
    const requirementIn = name => JSON.stringify(['versions', { key: 'name', id: name }, 'design', 'review', 'requirements', { key: 'id', id: 'FR-3' }]);
    assert.deepEqual(diffData(scene.project, laid.data).map(change => JSON.stringify(change.path)).sort(),
      scene.project.versions.map(version => requirementIn(version.name)).sort(), 'only the requirement is added, in every version');
    assert.equal(JSON.stringify(analyzeArchitecture(openEntry(laid.data).design).simulated), results.get(design));
  }
});

test('canvas positions the Studio placed by itself are not the student\'s work; positions the student moved are', async () => {
  const { mergeDelta, withStudentLayout } = await delta();
  const shown = project();
  // The Studio placed orders when it showed the scene; the tour left it there.
  const placed = structuredClone(shown);
  design(placed).diagramLayout = { topology: { orders: { x: 10, y: 20 } } };
  const seen = { main: design(placed).diagramLayout };
  assert.deepEqual(mergeDelta([], { shown, pure: shown, live: withStudentLayout(placed, shown, seen) }), [], 'nothing moved');
  const moved = structuredClone(placed);
  design(moved).diagramLayout.topology.orders = { x: 300, y: 20 };
  const kept = mergeDelta([], { shown, pure: shown, live: withStudentLayout(moved, shown, seen) });
  assert.equal(kept.length, 1);
  assert.deepEqual(kept[0].value, { topology: { orders: { x: 300, y: 20 } } });
});

/** Whether every design of a project still reads as a design: what the player hands applyDelta as `accept`. */
async function readableCheck() {
  const studio = await tourStudio();
  return data => {
    try {
      for (const version of data.versions) studio.parseDesign(studio.printDesign(version.design));
      return true;
    } catch {
      return false;
    }
  };
}

/** A project of a design written as text, for the tests that need a valid design. */
async function textProject(text) {
  const studio = await tourStudio();
  return { project: 1, open: 'main', versions: [{ name: 'main', design: studio.parseDesign(text) }] };
}
const typeOnly = 'System "S" { Library { ComponentType Orders { Port place Input Event; Port done Output Event; On place { Outcome { Probability 1; Duration 50 ms; Emit done; } } } } Deployment { } Workloads { Experiment { Horizon 1000 ms; Replications 1; Seed 1; } } }';
const noType = 'System "S" { Library { } Deployment { } Workloads { Experiment { Horizon 1000 ms; Replications 1; Seed 1; } } }';
const withComponent = typeOnly.replace('Library {', 'Component orders : Orders { WaitingCapacity 8; } Library {')
  .replace('Deployment { }', 'Deployment { Host Server { Lanes 1; MeanFailure never; MeanRepair never; IdlePower 0 W; ActivePower 0 W; DownPower 0 W; } Allocate orders To Server; }');

test('a scene that cannot take the student\'s work sets it aside there, record by record, and keeps it for the others', async () => {
  const { applyDelta, mergeDelta, refusedParts } = await delta();
  const shown = await textProject(typeOnly);
  // The student deletes the type the tour places a component of later.
  const live = structuredClone(shown);
  design(live).types = [];
  const kept = mergeDelta([], { shown, pure: shown, live });
  const later = await textProject(withComponent);
  const options = { accept: await readableCheck() };
  const laid = applyDelta(later, kept, options);
  assert.deepEqual(design(laid.data).types.map(type => type.id), ['Orders'], 'the tour\'s type stays where a component needs it');
  assert.deepEqual(laid.applied, []);
  assert.deepEqual(laid.delta, kept, 'the deletion is still kept for the scenes that can take it');
  assert.deepEqual(refusedParts(laid.refused), ['the type Orders']);
  assert.deepEqual(design(applyDelta(shown, kept, options).data).types, [], 'the scene before the component still takes it');
});

test('a renaming of the tour\'s record comes back to the tour\'s name wherever the tour changed or refers to it, and the panel can say so', async () => {
  const { applyDelta, mergeDelta, refusedParts } = await delta();
  const shown = await textProject(typeOnly);
  const live = structuredClone(shown);
  design(live).types[0].id = 'Order';
  const kept = mergeDelta([], { shown, pure: shown, live });
  const options = { accept: await readableCheck() };

  const same = applyDelta(shown, kept, options);
  assert.deepEqual(design(same.data).types.map(type => type.id), ['Order'], 'where nothing refers to it, the new name stands');
  assert.deepEqual(same.refused, []);

  const changed = structuredClone(shown);
  design(changed).types[0].purpose = 'Takes orders';
  const afterChange = applyDelta(changed, kept, options);
  assert.deepEqual(design(afterChange.data).types.map(type => type.id), ['Orders'], 'never both names: the tour changed its record, so its name comes back');
  assert.deepEqual(refusedParts(afterChange.refused), ['the name Order for the type Orders']);

  const referred = applyDelta(await textProject(withComponent), kept, options);
  assert.deepEqual(design(referred.data).types.map(type => type.id), ['Orders'], 'a component of the tour\'s refers to it');
  assert.deepEqual(refusedParts(referred.refused), ['the name Order for the type Orders']);

  const before = applyDelta(await textProject(noType), kept, options);
  assert.equal(before.refused.length, 0, 'a scene before the tour made the record shows neither name, and says nothing');
});

test('which version is open is never kept, and a version the student made shows only from where it was made', async () => {
  const { applyDelta, mergeDelta } = await delta();
  const shown = project();
  const live = structuredClone(shown);
  live.versions.push({ name: 'mine', from: 'main', design: structuredClone(design(shown)) });
  live.open = 'mine';
  const kept = mergeDelta([], { shown, pure: shown, live, at: 50 });
  assert.deepEqual(kept.map(operation => operation.path[0]), ['versions'], 'no operation on open');
  assert.equal(applyDelta(project(), kept, { at: 49 }).data.versions.length, 1, 'not laid over an earlier scene');
  const later = applyDelta(project(), kept, { at: 50 }).data;
  assert.deepEqual(later.versions.map(version => version.name), ['main', 'mine'], 'laid over the scene it was made at and later ones');
  assert.equal(later.open, 'main', 'each scene opens its own version');
});

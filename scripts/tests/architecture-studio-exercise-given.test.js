const assert = require('node:assert/strict');
const test = require('node:test');
const { gradingDesign, changed } = require('./helpers/architecture-studio-exercise.js');

const rules = import('../../js/architecture-studio/exercise-given.mjs');

const devices = { path: 'hosts', name: 'the devices' };
const lanes = { path: 'hosts.*.slots', name: 'the lanes of {id}' };
const typeSet = { path: 'types', name: 'the set of component types' };
const eachType = { path: 'types.*', name: 'the type {id} and its behavior' };
const behavior = { path: 'types.*.handlers', name: 'the behavior of {id}' };
const instanceTypes = { path: 'instances.*.type', name: 'the type of {id}' };
const waitingPlaces = { path: 'instances.*.queue', name: 'the waiting capacity of {id}' };
const portalHost = { path: 'instances.portal.host', name: 'where the portal runs' };

const moreWaitingPlaces = { id: 'tactic-1', request: { id: 'increase-waiting-capacity', instanceId: 'grader', capacity: 32 } };
const relayType = {
  id: 'Relay', inputs: [{ id: 'in', event: 'Submission' }], outputs: [{ id: 'out', event: 'Submission' }],
  handlers: [{ input: 'in', outcomes: [{ probability: 1, durationMs: 1, emit: ['out'] }] }],
};

test('a design equal to the given one keeps every given path', async () => {
  const { brokenGiven } = await rules;
  const { design } = await gradingDesign();
  const given = [devices, typeSet, eachType, instanceTypes, portalHost];

  assert.equal(brokenGiven(given, design, structuredClone(design)), null);
});

test('a changed field breaks the path that gives it, named for its record', async () => {
  const { brokenGiven } = await rules;
  const { design } = await gradingDesign();
  const moreLanes = changed(design, copy => { copy.hosts.find(host => host.id === 'WebVM').slots = 8; });

  assert.deepEqual(brokenGiven([lanes], design, moreLanes), { path: 'hosts.WebVM.slots', name: 'the lanes of WebVM' });
});

test('a given list refuses an added, a removed and a renamed record', async () => {
  const { brokenGiven } = await rules;
  const { design } = await gradingDesign();
  const added = changed(design, copy => { copy.hosts.push({ ...copy.hosts[0], id: 'Spare' }); });
  const removed = changed(design, copy => { copy.hosts.pop(); });
  const renamed = changed(design, copy => { copy.hosts[1].id = 'BigBox'; });

  for (const candidate of [added, removed, renamed]) {
    assert.deepEqual(brokenGiven([devices], design, candidate), { path: 'hosts', name: 'the devices' });
  }
});

test('a given list is the same list in another order', async () => {
  const { brokenGiven } = await rules;
  const { design } = await gradingDesign();
  const reordered = changed(design, copy => { copy.hosts.reverse(); });

  assert.equal(brokenGiven([devices], design, reordered), null);
});

test('a path with a star gives the records of the given design and leaves added ones free', async () => {
  const { brokenGiven } = await rules;
  const { design } = await gradingDesign();
  const withRelay = changed(design, copy => { copy.types.push(relayType); });
  const slowerGrader = changed(design, copy => {
    copy.types.find(type => type.id === 'Grader').handlers[0].outcomes[0].durationMs = 1;
  });

  assert.equal(brokenGiven([behavior], design, withRelay), null);
  assert.deepEqual(brokenGiven([behavior], design, slowerGrader),
    { path: 'types.Grader.handlers', name: 'the behavior of Grader' });
});

test('when an edit breaks several given paths, the most specific one names the refusal', async () => {
  const { brokenGiven } = await rules;
  const { design } = await gradingDesign();
  const editedGrader = changed(design, copy => { copy.types.find(type => type.id === 'Grader').purpose = 'Runs faster'; });
  const withRelay = changed(design, copy => { copy.types.push(relayType); });

  assert.equal(brokenGiven([typeSet, eachType], design, editedGrader).name, 'the type Grader and its behavior');
  assert.equal(brokenGiven([typeSet, eachType], design, withRelay).name, 'the set of component types');
});

test('a tactic that sets a given value breaks its path although the authored value stays', async () => {
  const { brokenGiven } = await rules;
  const { analysis, design } = await gradingDesign();
  const withTactic = { ...design, tacticApplications: [moreWaitingPlaces] };
  const elaborate = analysis.elaborateArchitecture;

  assert.equal(withTactic.instances.find(instance => instance.id === 'grader').queue, 8);
  assert.deepEqual(brokenGiven([waitingPlaces], design, withTactic, { elaborate }),
    { path: 'instances.grader.queue', name: 'the waiting capacity of grader' });
});

test('replicas a tactic generates leave the given components and their types kept', async () => {
  const { brokenGiven } = await rules;
  const { analysis, design } = await gradingDesign();
  const replicated = analysis.planTactic({ ...design, tacticApplications: [] }, {
    id: 'replicate-and-distribute', instanceId: 'grader', ingressConnectionId: 'run-tests',
    replicas: [{ id: 'grader2', host: 'GradeBox' }], requireDistinctHosts: false,
  }).after;

  assert.equal(analysis.elaborateArchitecture(replicated).model.instances.length, 4);
  assert.equal(brokenGiven([instanceTypes, portalHost], design, replicated, { elaborate: analysis.elaborateArchitecture }), null);
});

test('moving the drawing breaks nothing', async () => {
  const { brokenGiven } = await rules;
  const { design } = await gradingDesign();
  const moved = { ...design, diagramLayout: { topology: { 'instance:portal': { x: 40, y: 80 } } } };

  assert.equal(brokenGiven([devices, typeSet, eachType, instanceTypes], design, moved), null);
});

test('a given path that selects nothing in the given design is a fault of the exercise file', async () => {
  const { givenFaults } = await rules;
  const { design } = await gradingDesign();

  assert.deepEqual(givenFaults([devices, lanes, eachType, portalHost], design), []);
  assert.equal(givenFaults([{ path: 'hosts.Nowhere', name: 'a device' }], design).length, 1);
  assert.equal(givenFaults([{ path: 'instances.*.colour', name: 'the colour of {id}' }], design).length, 1);
  assert.equal(givenFaults([{ path: '', name: 'nothing' }], design).length, 1);
  assert.equal(givenFaults([{ path: 'hosts' }], design).length, 1);
});

test('the names that cover a record are its own where it has them, else its list\'s', async () => {
  const { givenNames } = await rules;
  const { design } = await gradingDesign();
  const given = [devices, typeSet, eachType, instanceTypes, portalHost];

  assert.deepEqual(givenNames(given, design, ['types', 'Grader']), ['the type Grader and its behavior']);
  assert.deepEqual(givenNames(given, design, ['hosts', 'WebVM']), ['the devices']);
  assert.deepEqual(givenNames(given, design, ['instances', 'portal']), ['the type of portal', 'where the portal runs']);
  assert.deepEqual(givenNames(given, design, ['connections', 'run-tests']), []);
  assert.deepEqual(givenNames([{ path: 'experiment', name: 'the experiment' }], design, ['experiment']), ['the experiment']);
  assert.deepEqual(givenNames(given, design, ['experiment']), []);
});

test('a field is given when a given path covers it', async () => {
  const { isGivenField } = await rules;
  const { design } = await gradingDesign();
  const given = [devices, instanceTypes, portalHost];

  assert.equal(isGivenField(given, design, ['instances', 'portal', 'host']), true);
  assert.equal(isGivenField(given, design, ['instances', 'grader', 'host']), false);
  assert.equal(isGivenField(given, design, ['instances', 'grader', 'type']), true);
  assert.equal(isGivenField(given, design, ['hosts', 'WebVM', 'slots']), true);
  assert.equal(isGivenField(given, design, ['instances', 'grader2', 'type']), false);
});

test('a record that a given path names must stay; one the student added may go', async () => {
  const { keepsRecord } = await rules;
  const { design } = await gradingDesign();
  const given = [devices, instanceTypes];

  assert.equal(keepsRecord(given, design, ['instances', 'grader']), true);
  assert.equal(keepsRecord(given, design, ['instances', 'grader2']), false);
  assert.equal(keepsRecord(given, design, ['hosts', 'WebVM']), true);
  assert.equal(keepsRecord(given, design, ['connections', 'run-tests']), false);
});

test('the refusal is one sentence that names the given part', async () => {
  const { givenSentence } = await rules;

  assert.equal(givenSentence('the devices'), 'Given by the exercise: the devices cannot be changed here.');
});

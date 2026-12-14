const assert = require('node:assert/strict');
const test = require('node:test');
const { gradingDesign, changed } = require('./helpers/architecture-studio-exercise.js');

const rules = import('../../js/architecture-studio/exercise-offer.mjs');
const projection = import('../../js/architecture-studio/diagram-projection.mjs');
const catalog = import('../../js/architecture-studio/connector-catalog.mjs');
const attachment = import('../../js/architecture-studio/diagram-attachment.mjs');

const linesOnly = { connectors: ['queue', 'dispatch'], component_kinds: 'none', tactics: ['replicate-and-distribute'] };
const ids = tools => tools.map(tool => tool.id);

/** A design with one connector of each catalog kind named, built on the fixture's two free ports. */
function withConnector(design, kind, settings) {
  return changed(design, copy => {
    copy.connectorTypes = [{
      id: 'Extra', kind, settings,
      roles: [{ id: 'in', direction: 'input', event: 'Submission' }, { id: 'out', direction: 'output', event: 'Submission' }],
    }];
    copy.connectorInstances = [{ id: 'extra', type: 'Extra', attachments: [] }];
  });
}

test('an exercise that says nothing offers everything but the assistant', async () => {
  const { studioOffer } = await rules;
  const offer = studioOffer(undefined);

  assert.equal(offer.assistant, false);
  assert.equal(offer.connector('pipe'), true);
  assert.equal(offer.componentKind('balancer'), true);
  assert.equal(offer.tactic('decouple-blocking'), true);
});

test('an exercise offers exactly the kinds it lists', async () => {
  const { studioOffer } = await rules;
  const offer = studioOffer({ ...linesOnly, assistant: true });

  assert.equal(offer.assistant, true);
  assert.deepEqual(['queue', 'dispatch', 'call', 'pipe'].map(offer.connector), [true, true, false, false]);
  assert.deepEqual(['sink', 'processor'].map(offer.componentKind), [false, false]);
  assert.deepEqual(['replicate-and-distribute', 'increase-waiting-capacity'].map(offer.tactic), [true, false]);
});

test('an unknown key or id is a fault of the exercise file, named by its place', async () => {
  const { studioOffer } = await rules;

  assert.throws(() => studioOffer({ connectors: ['queue', 'tube'] }), { where: 'studio.connectors' });
  assert.throws(() => studioOffer({ tactics: ['replicate'] }), { where: 'studio.tactics' });
  assert.throws(() => studioOffer({ component_kinds: ['thing'] }), { where: 'studio.component_kinds' });
  assert.throws(() => studioOffer({ views: ['results'] }), { where: 'studio' });
  assert.throws(() => studioOffer({ assistant: 'yes' }), { where: 'studio.assistant' });
});

test('the Architecture build bar lists only what the exercise offers', async () => {
  const { studioOffer, offeredTools } = await rules;
  const { diagramSnapshot } = await projection;
  const { design } = await gradingDesign();
  const palette = diagramSnapshot(design, { kind: 'topology' }).palette;

  const offered = offeredTools(studioOffer(linesOnly), palette, design);

  assert.ok(ids(palette).includes('connector-kind:pipe'), 'the Studio itself offers a pipe');
  assert.deepEqual(ids(offered).filter(id => id.startsWith('connector-kind:')), []);
  assert.deepEqual(ids(offered).filter(id => id === 'component' || id.startsWith('component-kind:')), []);
  assert.deepEqual(offered.find(tool => tool.id === 'new-connectors').choices.map(choice => choice.value),
    ['direct:queue', 'direct:dispatch']);
  assert.deepEqual(ids(offered).filter(id => id.startsWith('type:')), ['type:Portal', 'type:Grader', 'type:Gradebook']);
});

test('an exercise that offers everything leaves the build bar as it is', async () => {
  const { studioOffer, offeredTools } = await rules;
  const { diagramSnapshot } = await projection;
  const { design } = await gradingDesign();
  const palette = diagramSnapshot(design, { kind: 'topology' }).palette;

  assert.deepEqual(offeredTools(studioOffer({}), palette, design), palette);
});

test('a new connected element is chosen only from what the exercise offers', async () => {
  const { studioOffer, offeredCreations } = await rules;
  const { diagramCreationChoices } = await attachment;
  const { design } = await gradingDesign();
  const { choices } = diagramCreationChoices(design, { kind: 'topology' }, { node: 'instance:portal', port: 'grade' });
  const usable = listed => listed.filter(choice => !choice.issue).map(choice => `${choice.toolId} ${choice.portId}`);

  const offered = offeredCreations(studioOffer(linesOnly), choices, design);

  assert.deepEqual(usable(choices), ['type:Portal submit', 'type:Grader job', 'component receive'], 'the Studio itself offers a new component');
  assert.ok(choices.some(choice => choice.toolId === 'connector-kind:pipe'), 'the Studio itself lists a pipe');
  assert.deepEqual(usable(offered), ['type:Portal submit', 'type:Grader job']);
  assert.deepEqual(offered.map(choice => choice.toolId).filter(id => id.startsWith('connector-kind:')), []);
});

test('an exercise that offers everything leaves the choices for a new connected element as they are', async () => {
  const { studioOffer, offeredCreations } = await rules;
  const { diagramCreationChoices } = await attachment;
  const { design } = await gradingDesign();
  const { choices } = diagramCreationChoices(design, { kind: 'topology' }, { node: 'instance:portal', port: 'grade' });

  assert.deepEqual(offeredCreations(studioOffer({}), choices, design), choices);
});

test('the Connector type field lists what is offered and always the type a connector has', async () => {
  const { studioOffer, offeredChoices } = await rules;
  const { connectorChoices } = await catalog;
  const { design } = await gradingDesign();
  const piped = withConnector(design, 'pipe');
  const pipe = { kind: 'connector', record: piped.connectorInstances[0] };
  const line = { kind: 'connection', record: design.connections[0] };
  const offer = studioOffer(linesOnly);

  assert.deepEqual(offeredChoices(offer, connectorChoices(design, null, line), design).map(choice => choice.value),
    ['direct:queue', 'direct:dispatch']);
  assert.deepEqual(offeredChoices(offer, connectorChoices(piped, null, pipe), piped).map(choice => choice.value),
    ['direct:queue', 'direct:dispatch', 'Extra']);
});

test('a connector names its kind as the catalog does', async () => {
  const { connectorKindId } = await rules;
  const { design } = await gradingDesign();
  const kindOf = candidate => connectorKindId(candidate, candidate.connectorInstances[0]);

  assert.equal(connectorKindId(design, design.connections[0]), 'queue');
  assert.equal(kindOf(withConnector(design, 'pipe')), 'pipe');
  assert.equal(kindOf(withConnector(design, 'competing-queue')), 'competing-queue');
  assert.equal(kindOf(withConnector(design, 'call-return')), 'call-return');
  assert.equal(kindOf(withConnector(design, 'call-return', { blocking: false })), 'call-return-async');
});

test('a design may not gain a connector of a kind the exercise does not offer', async () => {
  const { studioOffer, notOffered } = await rules;
  const { design } = await gradingDesign();
  const offer = studioOffer(linesOnly);
  const piped = withConnector(design, 'pipe');
  const blocking = changed(design, copy => { copy.connections[0].mode = 'call'; });
  const anotherLine = changed(design, copy => { copy.connections.push({ ...copy.connections[0], id: 'again' }); });

  assert.deepEqual(notOffered(offer, design, piped), { name: 'Pipe' });
  assert.deepEqual(notOffered(offer, design, blocking), { name: 'Blocking call' });
  assert.equal(notOffered(offer, design, anotherLine), null);
  assert.equal(notOffered(offer, piped, piped), null, 'what the given design already has may stay');
});

test('a design may not gain a tactic the exercise does not offer', async () => {
  const { studioOffer, notOffered } = await rules;
  const { design } = await gradingDesign();
  const offer = studioOffer(linesOnly);
  const capacity = { id: 'tactic-1', request: { id: 'increase-waiting-capacity', instanceId: 'grader', capacity: 32 } };
  const replicas = { id: 'tactic-1', request: { id: 'replicate-and-distribute', instanceId: 'grader' } };

  assert.deepEqual(notOffered(offer, design, { ...design, tacticApplications: [capacity] }),
    { name: 'Increase waiting capacity' });
  assert.equal(notOffered(offer, design, { ...design, tacticApplications: [replicas] }), null);
});

test('a given tactic swapped for one that is off counts as gained, and an off tactic the given design holds stays', async () => {
  const { studioOffer, notOffered } = await rules;
  const { design } = await gradingDesign();
  const offer = studioOffer(linesOnly);
  const replicas = { id: 'tactic-1', request: { id: 'replicate-and-distribute', instanceId: 'grader' } };
  const capacity = { id: 'tactic-1', request: { id: 'increase-waiting-capacity', instanceId: 'grader', capacity: 32 } };
  const withReplicas = { ...design, tacticApplications: [replicas] };
  const withCapacity = { ...design, tacticApplications: [capacity] };

  assert.deepEqual(notOffered(offer, withReplicas, withCapacity), { name: 'Increase waiting capacity' });
  assert.equal(notOffered(offer, withCapacity, withCapacity), null);
  assert.deepEqual(notOffered(offer, withCapacity, { ...design, tacticApplications: [capacity, { ...capacity, id: 'tactic-2' }] }),
    { name: 'Increase waiting capacity' }, 'a second application of it is gained');
});

test('the refusal is one sentence that names what is not offered', async () => {
  const { offerSentence } = await rules;

  assert.equal(offerSentence('Pipe'), 'Not part of this exercise: Pipe.');
});

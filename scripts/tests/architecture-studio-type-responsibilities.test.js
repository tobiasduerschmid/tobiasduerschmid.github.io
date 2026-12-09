// Responsibilities of a component type, as Responsibility-Driven Design puts them on a CRC card (type-first flow, Task 6):
// a purpose and a list of obligations to know, do or decide, saved with the type and in its text form, which the
// simulation never reads; the collaborators derived from the connectors; and the edits that set them.
const assert = require('node:assert/strict');
const test = require('node:test');

const models = import('../../js/architecture-studio/model.mjs');
const dsl = import('../../js/architecture-studio/studio-dsl.mjs');
const analysis = import('../../js/architecture-studio/analysis.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');
const availability = import('../../js/architecture-studio/availability-examples.mjs');
const rules = import('../../js/architecture-studio/type-rules.mjs');
const edits = import('../../js/architecture-studio/type-responsibility-edits.mjs');
const runs = import('../../js/architecture-studio/comparison-runs.mjs');

const library = { kind: 'library' };
const typeOf = (model, id) => model.types.find(type => type.id === id);

async function example(id) {
  const { studioExamples } = await examples;
  return structuredClone(studioExamples.find(entry => entry.id === id).model);
}

/** The design with no purpose and no responsibilities on any type: what a design saved before this change holds. */
function withoutNotes(model) {
  const next = structuredClone(model);
  for (const type of next.types) {
    delete type.purpose;
    delete type.responsibilities;
  }
  return next;
}

const orders = {
  purpose: 'Takes an order and sees it through to confirmation',
  responsibilities: [
    { kind: 'knows', text: 'which orders are waiting for payment' },
    { kind: 'does', text: 'Has the card charged before it confirms' },
    { kind: 'decides', text: 'whether an order is confirmed' },
  ],
};

async function decoderWithNotes() {
  const model = withoutNotes(await example('relay'));
  Object.assign(typeOf(model, 'Decoder'), structuredClone(orders));
  return model;
}

test('the text form states a purpose and one Responsibility per entry inside its ComponentType', async () => {
  const { printArchitectureDsl } = await dsl;
  const text = printArchitectureDsl(await decoderWithNotes(), library);
  assert.match(text, /ComponentType Decoder \{\n {4}Purpose "Takes an order and sees it through to confirmation";\n {4}Responsibility knows "which orders are waiting for payment";\n {4}Responsibility does "Has the card charged before it confirms";\n {4}Responsibility decides "whether an order is confirmed";\n {4}Port decode Input Frame;/);
});

test('a purpose and responsibilities survive the text form and the saved document', async () => {
  const { applyArchitectureDsl, printArchitectureDsl, printDesignDsl } = await dsl;
  const { parseModel } = await models;
  const model = await decoderWithNotes();
  assert.deepEqual(typeOf(applyArchitectureDsl(model, library, printArchitectureDsl(model, library)), 'Decoder'), typeOf(model, 'Decoder'));
  assert.deepEqual(parseModel(printDesignDsl(model)), model);
  assert.deepEqual(parseModel(JSON.stringify(model)), model);
});

test('a design without responsibilities prints and reopens exactly as before', async () => {
  const { printDesignDsl } = await dsl;
  const { parseModel } = await models;
  const saved = withoutNotes(await example('relay'));
  const text = printDesignDsl(saved);
  assert.doesNotMatch(text, /Purpose|Responsibility/);
  assert.deepEqual(parseModel(text), saved);
  assert.equal(typeOf(parseModel(text), 'Decoder').purpose, undefined);
  assert.equal(typeOf(parseModel(text), 'Decoder').responsibilities, undefined);
});

test('the text form refuses a kind of responsibility other than knows, does or decides', async () => {
  const { applyArchitectureDsl, printArchitectureDsl } = await dsl;
  const model = await decoderWithNotes();
  const text = printArchitectureDsl(model, library).replace('Responsibility does', 'Responsibility owns');
  assert.throws(() => applyArchitectureDsl(model, library, text), /knows or does or decides/);
});

test('validation accepts a purpose of 200 characters and 12 responsibilities of 160 characters', async () => {
  const { validateModel } = await models;
  const model = withoutNotes(await example('relay'));
  Object.assign(typeOf(model, 'Decoder'), {
    purpose: 'p'.repeat(200),
    responsibilities: Array.from({ length: 12 }, (_, index) => ({ kind: ['knows', 'does', 'decides'][index % 3], text: 't'.repeat(160) })),
  });
  assert.deepEqual(validateModel(model), []);
});

test('validation names the purpose or responsibility that is too long, empty, of an unknown kind or one too many', async () => {
  const { validateModel } = await models;
  const issuesFor = async notes => {
    const model = withoutNotes(await example('relay'));
    Object.assign(model.types[1], notes);
    return validateModel(model).map(({ path, message }) => [path, message]);
  };
  const one = (kind, text) => ({ responsibilities: [{ kind, text }] });
  assert.deepEqual(await issuesFor({ purpose: 'p'.repeat(201) }),
    [['types[1].purpose', 'Write the purpose in at most 200 characters.']]);
  assert.deepEqual(await issuesFor({ purpose: '  ' }), [['types[1].purpose', 'Write the purpose, or leave it out.']]);
  assert.deepEqual(await issuesFor(one('does', 't'.repeat(161))),
    [['types[1].responsibilities[0].text', 'Write the responsibility in at most 160 characters.']]);
  assert.deepEqual(await issuesFor(one('does', ' ')),
    [['types[1].responsibilities[0].text', 'Write what the component must know, do or decide.']]);
  assert.deepEqual(await issuesFor(one('owns', 'the orders')),
    [['types[1].responsibilities[0].kind', 'Choose knows, does or decides.']]);
  assert.deepEqual(await issuesFor({ responsibilities: Array.from({ length: 13 }, () => ({ kind: 'does', text: 'work' })) }),
    [['types[1].responsibilities', 'List at most 12 responsibilities.']]);
});

test('responsibilities change no simulation result of an example', async () => {
  const { analyzeArchitecture } = await analysis;
  const annotated = await decoderWithNotes();
  for (const type of annotated.types) Object.assign(type, structuredClone(orders));
  assert.deepEqual(analyzeArchitecture(annotated), analyzeArchitecture(withoutNotes(annotated)));
});

test('a comparison run is the same run with or without responsibilities', async () => {
  const { runKey } = await runs;
  const annotated = await decoderWithNotes();
  assert.equal(runKey(annotated, annotated.experiment), runKey(withoutNotes(annotated), annotated.experiment));
});

test('a type works with the types its components are connected to, by a direct line, in either direction', async () => {
  const { typeCollaborators } = await rules;
  const relay = await example('relay');
  assert.deepEqual(typeCollaborators(relay, 'Decoder'), ['Forwarder', 'Receiver']);
  assert.deepEqual(typeCollaborators(relay, 'Forwarder'), ['AlertReceiver', 'Archive', 'Decoder']);
  assert.deepEqual(typeCollaborators(relay, 'Archive'), ['Forwarder']);
});

test('through a typed connector, a sender works with its receivers, and two receivers do not work with each other', async () => {
  const { typeCollaborators } = await rules;
  const cues = await example('show-cue-events');
  assert.deepEqual(typeCollaborators(cues, 'EventCueDesk'), ['ShowArchive', 'StageDisplay']);
  assert.deepEqual(typeCollaborators(cues, 'StageDisplay'), ['EventCueDesk']);
  assert.deepEqual(typeCollaborators(cues, 'ShowArchive'), ['EventCueDesk']);
});

test('parallel branches through one connector are no collaborators of each other', async () => {
  const { typeCollaborators } = await rules;
  const reduction = await example('keyed-reduction');
  for (const [branch, other] of [['NorthMap', 'SouthMap'], ['SouthMap', 'NorthMap']]) {
    const partners = typeCollaborators(reduction, branch);
    assert.ok(!partners.includes(other), `${branch} does not work with ${other}: ${partners}`);
    assert.ok(partners.includes('SpeciesCounter'), `${branch} works with SpeciesCounter: ${partners}`);
  }
  const museum = await example('museum-workflow');
  assert.ok(!typeCollaborators(museum, 'Photography').includes('Rights'));
  assert.ok(!typeCollaborators(museum, 'Rights').includes('Photography'));
  assert.deepEqual(typeCollaborators(museum, 'Catalogue'), ['Photography', 'Rights']);
});

test('a call–return connector joins the caller and the callee both ways', async () => {
  const { typeCollaborators } = await rules;
  const call = await example('show-cue-call');
  assert.deepEqual(typeCollaborators(call, 'CallCueDesk'), ['ShowArchive', 'StageDisplay']);
  assert.deepEqual(typeCollaborators(call, 'StageDisplay'), ['CallCueDesk']);
  assert.deepEqual(typeCollaborators(call, 'ShowArchive'), ['CallCueDesk']);
});

test('inside an assembly and through its boundary ports, a type works with the types the lines reach', async () => {
  const { typeCollaborators } = await rules;
  const nested = await example('nested');
  assert.deepEqual(typeCollaborators(nested, 'Stamp'), ['Verify']);
  assert.deepEqual(typeCollaborators(nested, 'Verify'), ['Stamp']);
});

test('watchdog types and monitoring connectors are no collaborators', async () => {
  const { typeCollaborators } = await rules;
  const watched = structuredClone((await availability).availabilityExamples[0].model);
  assert.deepEqual(typeCollaborators(watched, 'Worker'), []);
  // A plain line to a watchdog does not make it a collaborator either.
  watched.connections.push({ id: 'direct', from: 'monitor.ping', to: 'worker.ping', mode: 'queue', delayMs: 0 });
  assert.deepEqual(typeCollaborators(watched, 'Worker'), []);
  // A monitoring connector between two plain types is still monitoring.
  delete typeOf(watched, 'PingEchoWatchdog').watch;
  watched.connections = [];
  assert.deepEqual(typeCollaborators(watched, 'Worker'), []);
});

test('two callers of one call–return connector are no collaborators of each other', async () => {
  const { typeCollaborators } = await rules;
  const call = await example('show-cue-call');
  call.types.push({ ...structuredClone(typeOf(call, 'CallCueDesk')), id: 'SecondDesk' });
  call.instances.push({ ...call.instances.find(item => item.id === 'desk'), id: 'desk2', type: 'SecondDesk' });
  call.connectorInstances.find(item => item.id === 'display-call').attachments.push(
    { role: 'caller', endpoint: 'desk2.show' }, { role: 'return', endpoint: 'desk2.displayReply' });
  assert.deepEqual(typeCollaborators(call, 'CallCueDesk'), ['ShowArchive', 'StageDisplay']);
  assert.deepEqual(typeCollaborators(call, 'SecondDesk'), ['StageDisplay']);
  assert.deepEqual(typeCollaborators(call, 'StageDisplay'), ['CallCueDesk', 'SecondDesk']);
});

test('a type connected only to itself, or not at all, has no collaborators', async () => {
  const { typeCollaborators } = await rules;
  const relay = await example('relay');
  relay.connections = [{ id: 'loop', from: 'archive.written', to: 'archive.write', mode: 'queue', delayMs: 0 }];
  assert.deepEqual(typeCollaborators(relay, 'Archive'), []);
  assert.deepEqual(typeCollaborators(relay, 'Decoder'), []);
});

/** Run the edit and check it left its argument as it was. */
function pure(model, edit) {
  const before = structuredClone(model);
  const result = edit(model);
  assert.deepEqual(model, before);
  return result;
}

test('setTypePurpose sets the purpose as written, without surrounding spaces, and clears it when empty', async () => {
  const { setTypePurpose } = await edits;
  const model = withoutNotes(await example('relay'));
  const set = pure(model, current => setTypePurpose(current, 'Decoder', '  Turns a frame into a reading  '));
  assert.equal(typeOf(set, 'Decoder').purpose, 'Turns a frame into a reading');
  assert.equal(Object.hasOwn(typeOf(pure(set, current => setTypePurpose(current, 'Decoder', ' ')), 'Decoder'), 'purpose'), false);
  assert.throws(() => setTypePurpose(model, 'Decoder', 'p'.repeat(201)), /at most 200 characters/);
  assert.throws(() => setTypePurpose(model, 'Nothing', 'A purpose'), /Choose a component type/);
});

test('addTypeResponsibility appends one responsibility after the others', async () => {
  const { addTypeResponsibility } = await edits;
  const model = await decoderWithNotes();
  const added = pure(model, current => addTypeResponsibility(current, 'Decoder', { kind: 'does', text: ' sends each decoded frame on ' }));
  assert.deepEqual(typeOf(added, 'Decoder').responsibilities, [...orders.responsibilities, { kind: 'does', text: 'sends each decoded frame on' }]);
  const first = addTypeResponsibility(withoutNotes(model), 'Decoder', { kind: 'knows', text: 'the frame format' });
  assert.deepEqual(typeOf(first, 'Decoder').responsibilities, [{ kind: 'knows', text: 'the frame format' }]);
  assert.throws(() => addTypeResponsibility(model, 'Decoder', { kind: 'does', text: '' }), /must know, do or decide/);
});

test('addTypeResponsibility refuses a thirteenth responsibility', async () => {
  const { addTypeResponsibility } = await edits;
  const model = withoutNotes(await example('relay'));
  typeOf(model, 'Decoder').responsibilities = Array.from({ length: 12 }, () => ({ kind: 'does', text: 'work' }));
  assert.throws(() => addTypeResponsibility(model, 'Decoder', { kind: 'does', text: 'more work' }), /at most 12 responsibilities/);
});

test('setTypeResponsibility changes the kind or the text of one responsibility and keeps the other', async () => {
  const { setTypeResponsibility } = await edits;
  const model = await decoderWithNotes();
  const kind = pure(model, current => setTypeResponsibility(current, 'Decoder', 1, { kind: 'decides' }));
  assert.deepEqual(typeOf(kind, 'Decoder').responsibilities[1], { kind: 'decides', text: 'Has the card charged before it confirms' });
  const text = pure(kind, current => setTypeResponsibility(current, 'Decoder', 1, { text: 'which card to charge ' }));
  assert.deepEqual(typeOf(text, 'Decoder').responsibilities[1], { kind: 'decides', text: 'which card to charge' });
  assert.deepEqual(typeOf(text, 'Decoder').responsibilities.filter((_, index) => index !== 1),
    orders.responsibilities.filter((_, index) => index !== 1));
  assert.throws(() => setTypeResponsibility(model, 'Decoder', 3, { text: 'more' }), /Choose a responsibility of Decoder/);
  assert.throws(() => setTypeResponsibility(model, 'Decoder', 0, { kind: 'owns' }), /Choose knows, does or decides/);
});

test('removeTypeResponsibility removes one, and the last one leaves no empty list behind', async () => {
  const { removeTypeResponsibility } = await edits;
  const model = await decoderWithNotes();
  const removed = pure(model, current => removeTypeResponsibility(current, 'Decoder', 0));
  assert.deepEqual(typeOf(removed, 'Decoder').responsibilities, orders.responsibilities.slice(1));
  const single = structuredClone(model);
  typeOf(single, 'Decoder').responsibilities = [orders.responsibilities[0]];
  assert.equal(Object.hasOwn(typeOf(removeTypeResponsibility(single, 'Decoder', 0), 'Decoder'), 'responsibilities'), false);
  assert.throws(() => removeTypeResponsibility(model, 'Decoder', 5), /Choose a responsibility of Decoder/);
});

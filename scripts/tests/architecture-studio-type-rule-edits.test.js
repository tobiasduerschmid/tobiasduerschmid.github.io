// Editing a component type's rules as sentences (type-first flow, spec section 3): each edit is one action of the
// student, returns a new design, keeps what the sentence form does not edit, keeps shares adding to exactly one, and
// refuses what would break the design or the monitoring a watchdog manages.
const assert = require('node:assert/strict');
const test = require('node:test');

const edits = import('../../js/architecture-studio/type-rule-edits.mjs');
const dsl = import('../../js/architecture-studio/studio-dsl.mjs');
const analysis = import('../../js/architecture-studio/analysis.mjs');
const examples = import('../../js/architecture-studio/availability-examples.mjs');

const shop = `System "Shop" {
  Component orders : Orders { WaitingCapacity 8; }
  Component mailer : Mailer { WaitingCapacity 8; }
  Connector send-mail { Role source; Role destination; Mode queue; Delay 0 ms;
    Attachment orders.mail To send-mail.source; Attachment mailer.send To send-mail.destination; }
  Library {
    ComponentType Orders { Port place Input Order; Port mail Output Order; Port confirmed Output Order;
      On place { Outcome { Probability 1; Duration 50 ms; Emit mail; Emit confirmed; } } }
    ComponentType Mailer { Port send Input Order; Port sent Output Order; Port failed Output Order;
      On send { Outcome { Probability 1; Duration 600 ms; Emit sent; } } }
  }
  Deployment { Host Server { Lanes 1; MeanFailure never; MeanRepair never; IdlePower 0 W; ActivePower 0 W; DownPower 0 W; }
    Allocate orders To Server; Allocate mailer To Server; }
  Workloads { Experiment { Horizon 1000 ms; Replications 1; Seed 1; } }
}`;

const managed = 'Managed by its watchdog. Edit it in Availability.';
const usedPort = 'This port is still referenced by a connection, workload, boundary, or tactic (send-mail). Edit those references first.';

async function api() {
  return { ...await edits, ...await dsl, ...await analysis };
}

async function fixture() {
  return (await dsl).parseDesignDsl(shop);
}

const typeOf = (model, id) => model.types.find(type => type.id === id);
const outcomesOf = (model, typeId, handler = 0) => typeOf(model, typeId).handlers[handler].outcomes;
const shares = (model, typeId, handler = 0) => outcomesOf(model, typeId, handler).map(outcome => outcome.probability);
const total = values => values.reduce((sum, value) => sum + value, 0);

function assertClose(actual, expected) {
  assert.equal(actual.length, expected.length, `${actual} has ${expected.length} values`);
  for (const [index, value] of expected.entries()) assert.ok(Math.abs(actual[index] - value) < 1e-9, `${actual} is close to ${expected}`);
}

/** Run the edit and check it left its argument as it was. */
function pure(model, edit) {
  const before = structuredClone(model);
  const result = edit(model);
  assert.deepEqual(model, before);
  return result;
}

/** The Mailer's rule with outcomes of the given shares, each of 600 ms sending sent. */
function withShares(model, values) {
  const next = structuredClone(model);
  typeOf(next, 'Mailer').handlers[0].outcomes = values.map(probability => ({ probability, durationMs: 600, emit: ['sent'] }));
  return next;
}

/**
 * The Mailer guarded by state and request class, with a state change, a timer, a second rule in the other state, and a
 * routing attachment on the output it sends: everything the sentence form shows but does not edit.
 */
function guarded(model) {
  const next = structuredClone(model);
  const mailer = typeOf(next, 'Mailer');
  Object.assign(mailer, { states: ['Open', 'Closed'], initialState: 'Open', routes: [{ output: 'sent', policy: 'round-robin', telemetry: { kind: 'live' } }] });
  mailer.inputs.push({ id: 'retry', event: 'Order' });
  Object.assign(mailer.handlers[0], { state: 'Open', requestClass: 'bulk' });
  Object.assign(mailer.handlers[0].outcomes[0], { nextState: 'Closed', timers: [{ input: 'retry', delayMs: 500 }] });
  mailer.handlers.push({ input: 'retry', outcomes: [{ probability: 1, durationMs: 5, emit: [] }] },
    { input: 'send', state: 'Closed', outcomes: [{ probability: 1, durationMs: 5, emit: [] }] });
  return next;
}

async function watchedWorker() {
  return structuredClone((await examples).availabilityExamples.find(item => item.id === 'watched-worker').model);
}

/** A seeded generator, so a failing sequence can be replayed. */
function mulberry32(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

test('the fixture is a valid design', async () => {
  const { validateArchitecture } = await api();
  assert.deepEqual(validateArchitecture(await fixture()), []);
  assert.deepEqual(validateArchitecture(guarded(await fixture())), []);
});

test('setRuleTime changes one outcome\'s time', async () => {
  const { setRuleTime, validateArchitecture } = await api();
  const model = await fixture();
  const result = pure(model, current => setRuleTime(current, 'Mailer', 0, 0, 150));
  assert.equal(outcomesOf(result, 'Mailer')[0].durationMs, 150);
  assert.equal(outcomesOf(result, 'Orders')[0].durationMs, 50);
  assert.deepEqual(validateArchitecture(result), []);
  assert.equal(outcomesOf(setRuleTime(model, 'Mailer', 0, 0, 0), 'Mailer')[0].durationMs, 0);
  assert.throws(() => setRuleTime(model, 'Mailer', 0, 0, -1), /0 ms or more/);
  assert.throws(() => setRuleTime(model, 'Mailer', 0, 3, 5), /^Error: Choose an outcome of the rule for send\.$/);
});

test('setRuleTime changes the addressed outcome of the addressed rule', async () => {
  const { addRuleOutcome, setRuleTime } = await api();
  const model = addRuleOutcome(guarded(await fixture()), 'Mailer', 2);
  const result = pure(model, current => setRuleTime(current, 'Mailer', 2, 1, 77));
  const durations = handler => outcomesOf(result, 'Mailer', handler).map(outcome => outcome.durationMs);
  assert.deepEqual([durations(0), durations(1), durations(2)], [[600], [5], [5, 77]]);
});

test('setRuleInput moves a rule to another input of the type', async () => {
  const { setRuleInput, validateArchitecture } = await api();
  const model = await fixture();
  typeOf(model, 'Mailer').inputs.push({ id: 'resend', event: 'Order' });
  const result = pure(model, current => setRuleInput(current, 'Mailer', 0, 'resend'));
  assert.equal(typeOf(result, 'Mailer').handlers[0].input, 'resend');
  assert.deepEqual(outcomesOf(result, 'Mailer'), outcomesOf(model, 'Mailer'));
  assert.deepEqual(validateArchitecture(result), []);
  assert.throws(() => setRuleInput(model, 'Mailer', 0, 'sent'), /^Error: Choose an input of Mailer\.$/);
});

test('addRuleOutput adds an existing output after the others', async () => {
  const { addRuleOutput, validateArchitecture } = await api();
  const model = await fixture();
  const result = pure(model, current => addRuleOutput(current, 'Mailer', 0, 0, 'failed'));
  assert.deepEqual(outcomesOf(result, 'Mailer')[0].emit, ['sent', 'failed']);
  assert.deepEqual(validateArchitecture(result), []);
  assert.throws(() => addRuleOutput(model, 'Mailer', 0, 0, 'sent'), /already sends sent/);
  assert.throws(() => addRuleOutput(model, 'Mailer', 0, 0, 'send'), /^Error: Choose an output of Mailer\.$/);
});

test('addRuleOutput can create the port', async () => {
  const { addRuleOutput, validateArchitecture } = await api();
  const model = await fixture();
  const result = pure(model, current => addRuleOutput(current, 'Mailer', 0, 0, { id: 'logged', event: 'Log' }));
  assert.deepEqual(typeOf(result, 'Mailer').outputs.at(-1), { id: 'logged', event: 'Log' });
  assert.deepEqual(outcomesOf(result, 'Mailer')[0].emit, ['sent', 'logged']);
  assert.deepEqual(validateArchitecture(result), []);
  assert.throws(() => addRuleOutput(model, 'Mailer', 0, 0, { id: 'failed', event: 'Order' }), /^Error: Mailer already has a port failed\.$/);
  assert.throws(() => addRuleOutput(model, 'Mailer', 0, 0, { id: 'send', event: 'Order' }), /^Error: Mailer already has a port send\.$/);
  assert.throws(() => addRuleOutput(model, 'Mailer', 0, 1, { id: 'logged', event: 'Log' }), /^Error: Choose an outcome of the rule for send\.$/);
});

test('removeRuleOutput stops sending but keeps the port', async () => {
  const { removeRuleOutput, validateArchitecture } = await api();
  const model = await fixture();
  const result = pure(model, current => removeRuleOutput(current, 'Orders', 0, 0, 0));
  assert.deepEqual(outcomesOf(result, 'Orders')[0].emit, ['confirmed']);
  assert.ok(typeOf(result, 'Orders').outputs.some(port => port.id === 'mail'));
  assert.deepEqual(result.connections.map(link => [link.id, link.from, link.to]), [['send-mail', 'orders.mail', 'mailer.send']]);
  assert.deepEqual(validateArchitecture(result), []);
});

test('addRuleOutcome gives the new outcome an equal share', async () => {
  const { addRuleOutcome, validateArchitecture } = await api();
  const model = await fixture();
  const two = pure(model, current => addRuleOutcome(current, 'Mailer', 0));
  assert.deepEqual(shares(two, 'Mailer'), [0.5, 0.5]);
  assert.deepEqual(outcomesOf(two, 'Mailer')[1], { probability: 0.5, durationMs: 600, emit: [] });
  const three = addRuleOutcome(two, 'Mailer', 0);
  assertClose(shares(three, 'Mailer'), [1 / 3, 1 / 3, 1 / 3]);
  assert.equal(total(shares(three, 'Mailer')), 1);
  assert.deepEqual(outcomesOf(three, 'Mailer').map(outcome => [outcome.durationMs, outcome.emit]), [[600, ['sent']], [600, []], [600, []]]);
  assert.deepEqual(validateArchitecture(three), []);
});

test('removeRuleOutcome returns its share to the others in proportion', async () => {
  const { removeRuleOutcome, validateArchitecture } = await api();
  const model = withShares(await fixture(), [0.5, 0.3, 0.2]);
  const result = pure(model, current => removeRuleOutcome(current, 'Mailer', 0, 0));
  assertClose(shares(result, 'Mailer'), [0.6, 0.4]);
  assert.equal(total(shares(result, 'Mailer')), 1);
  assert.deepEqual(validateArchitecture(result), []);
  const single = await fixture();
  assert.throws(() => removeRuleOutcome(single, 'Mailer', 0, 0), /needs at least one outcome/);
  const middle = removeRuleOutcome(model, 'Mailer', 0, 1);
  assertClose(shares(middle, 'Mailer'), [5 / 7, 2 / 7]);
  assert.equal(total(shares(middle, 'Mailer')), 1);
});

test('setRuleShare keeps the others\' proportions', async () => {
  const { setRuleShare, validateArchitecture } = await api();
  const model = withShares(await fixture(), [0.5, 0.3, 0.2]);
  const result = pure(model, current => setRuleShare(current, 'Mailer', 0, 0, 0.8));
  assertClose(shares(result, 'Mailer'), [0.8, 0.12, 0.08]);
  assert.equal(total(shares(result, 'Mailer')), 1);
  assert.deepEqual(validateArchitecture(result), []);
  assert.throws(() => setRuleShare(model, 'Mailer', 0, 0, 1.01), /between 0 and 1/);
  assert.throws(() => setRuleShare(model, 'Mailer', 0, 0, -0.01), /between 0 and 1/);
  const last = setRuleShare(model, 'Mailer', 0, 2, 0.6);
  assertClose(shares(last, 'Mailer'), [0.25, 0.15, 0.6]);
  assert.equal(total(shares(last, 'Mailer')), 1);
});

test('a share too small to keep after rounding goes to the outcome before it', async () => {
  const { setRuleShare } = await api();
  // Rounded to twelve places, the first three shares already make 1, so nothing is left for the last.
  const [a, last] = [0.3000000000045, 7e-13];
  const model = withShares(await fixture(), [a, a, 1 - last - a - a, last]);
  const result = setRuleShare(model, 'Mailer', 0, 3, last);
  assert.deepEqual(shares(result, 'Mailer'), [0.300000000005, 0.300000000005, 0.39999999999, 0]);
  assert.equal(total(shares(result, 'Mailer')), 1);
});

test('shares always add to exactly one', async () => {
  const { addRuleOutcome, removeRuleOutcome, setRuleShare } = await api();
  const random = mulberry32(20261207);
  const start = await fixture();
  const sequences = new Set();
  const used = new Set();
  for (let sequence = 0; sequence < 50; sequence += 1) {
    let model = start;
    const steps = [];
    for (let step = 0; step < 12; step += 1) {
      const count = outcomesOf(model, 'Mailer').length;
      const pick = random();
      const at = Math.floor(random() * count);
      if (count < 6 && (count === 1 || pick < 0.35)) {
        model = addRuleOutcome(model, 'Mailer', 0);
        steps.push('add');
      } else if (count > 1 && pick < 0.6) {
        model = removeRuleOutcome(model, 'Mailer', 0, at);
        steps.push(`remove ${at}`);
      } else {
        // Whole percentages, as the form enters them, with the ends 0 and 1 among them.
        const share = Math.round(random() * 100) / 100;
        model = setRuleShare(model, 'Mailer', 0, at, share);
        steps.push(`set ${at} ${share}`);
      }
      used.add(steps.at(-1).split(' ')[0]);
      const values = shares(model, 'Mailer');
      assert.equal(total(values), 1, `after ${steps.join(', ')}: ${values}`);
      assert.ok(values.every(value => value >= 0 && value <= 1), `after ${steps.join(', ')}: ${values}`);
    }
    sequences.add(steps.join(', '));
  }
  assert.equal(sequences.size, 50);
  assert.deepEqual([...used].sort(), ['add', 'remove', 'set']);
});

test('addRule adds an input port with its rule', async () => {
  const { addRule, validateArchitecture } = await api();
  const model = await fixture();
  const result = pure(model, current => addRule(current, 'Mailer', { id: 'resend', event: 'Order' }));
  const mailer = typeOf(result, 'Mailer');
  assert.deepEqual(mailer.inputs.at(-1), { id: 'resend', event: 'Order' });
  assert.deepEqual(mailer.handlers.at(-1), { input: 'resend', outcomes: [{ probability: 1, durationMs: 10, emit: [] }] });
  assert.equal(mailer.handlers.length, 2);
  assert.deepEqual(validateArchitecture(result), []);
  assert.throws(() => addRule(model, 'Mailer', { id: 'sent', event: 'Order' }), /^Error: Mailer already has a port sent\.$/);
});

test('removeRule removes the handler and its unused port', async () => {
  const { removeRule, validateArchitecture } = await api();
  const model = await fixture();
  model.connections = [];
  const result = pure(model, current => removeRule(current, 'Mailer', 0));
  const mailer = typeOf(result, 'Mailer');
  assert.deepEqual(mailer.handlers, []);
  assert.deepEqual(mailer.inputs, []);
  assert.deepEqual(validateArchitecture(result), []);
});

test('removeRule is refused while a connector uses the port', async () => {
  const { removeRule } = await api();
  const model = await fixture();
  const before = structuredClone(model);
  assert.throws(() => removeRule(model, 'Mailer', 0), { message: usedPort });
  assert.deepEqual(model, before);
});

test('removeRule keeps a port that another rule uses', async () => {
  const { removeRule, validateArchitecture } = await api();
  const model = guarded(await fixture());
  const result = pure(model, current => removeRule(current, 'Mailer', 2));
  const mailer = typeOf(result, 'Mailer');
  assert.deepEqual(mailer.handlers.map(handler => [handler.input, handler.state]), [['send', 'Open'], ['retry', undefined]]);
  assert.deepEqual(mailer.inputs.map(port => port.id), ['send', 'retry']);
  assert.deepEqual(validateArchitecture(result), []);
});

test('renameTypePort renames the port everywhere', async () => {
  const { renameTypePort, validateArchitecture } = await api();
  const model = await fixture();
  const result = pure(model, current => renameTypePort(current, 'Orders', 'mail', { id: 'notify', event: 'Order' }));
  assert.deepEqual(typeOf(result, 'Orders').outputs.map(port => port.id), ['notify', 'confirmed']);
  assert.deepEqual(outcomesOf(result, 'Orders')[0].emit, ['notify', 'confirmed']);
  assert.equal(result.connections[0].from, 'orders.notify');
  assert.deepEqual(validateArchitecture(result), []);
  const retyped = renameTypePort(model, 'Mailer', 'failed', { id: 'failed', event: 'Failure' });
  assert.deepEqual(typeOf(retyped, 'Mailer').outputs.at(-1), { id: 'failed', event: 'Failure' });
  assert.throws(() => renameTypePort(model, 'Orders', 'mail', { id: 'place', event: 'Order' }), /^Error: Orders already has a port place\.$/);
});

test('removeTypePort is refused while the port is used', async () => {
  const { removeTypePort } = await api();
  const model = await fixture();
  assert.throws(() => removeTypePort(model, 'Mailer', 'send'), { message: usedPort });
  assert.throws(() => removeTypePort(model, 'Mailer', 'sent'), { message: 'This port is still in use. Update its references before removing it.' });
  const result = pure(model, current => removeTypePort(current, 'Mailer', 'failed'));
  assert.deepEqual(typeOf(result, 'Mailer').outputs.map(port => port.id), ['sent']);
});

test('the diagram names what still uses a port it will not remove', async () => {
  const { diagramRemove } = await import('../../js/architecture-studio/diagram-model.mjs');
  const { removeTypePort } = await api();
  const model = await fixture();
  assert.throws(() => diagramRemove(model, { kind: 'behavior', typeId: 'Mailer' }, { kind: 'node', id: 'input:send' }), { message: usedPort });
  model.workloads.push({ id: 'checkout', target: 'orders.place', completion: 'orders.confirmed', schedule: 'once', startMs: 0,
    intervalMs: null, untilMs: null, deadlineMs: null });
  assert.throws(() => removeTypePort(model, 'Orders', 'place'),
    { message: 'This port is still referenced by a connection, workload, boundary, or tactic (checkout). Edit those references first.' });
});

test('an edit keeps what the sentence form does not edit', async () => {
  const { addRuleOutcome, addRuleOutput, removeRuleOutput, setRuleInput, setRuleShare, setRuleTime } = await api();
  const model = guarded(await fixture());
  const kept = current => {
    const mailer = typeOf(current, 'Mailer');
    const [handler] = mailer.handlers;
    return { state: handler.state, requestClass: handler.requestClass, nextState: handler.outcomes[0].nextState,
      timers: handler.outcomes[0].timers, routes: mailer.routes, states: mailer.states };
  };
  const timed = setRuleTime(model, 'Mailer', 0, 0, 150);
  assert.deepEqual(kept(timed), kept(model));
  const sending = addRuleOutput(model, 'Mailer', 0, 0, 'failed');
  assert.deepEqual(kept(sending), kept(model));
  assert.deepEqual(outcomesOf(sending, 'Mailer')[0].emit, ['sent', 'failed']);
  const moved = setRuleInput(model, 'Mailer', 0, 'retry');
  assert.equal(typeOf(moved, 'Mailer').handlers[0].input, 'retry');
  assert.deepEqual(kept(moved), kept(model));
  const silent = removeRuleOutput(model, 'Mailer', 0, 0, 0);
  assert.deepEqual(outcomesOf(silent, 'Mailer')[0].emit, []);
  assert.deepEqual(kept(silent), kept(model));
  const shared = setRuleShare(addRuleOutcome(model, 'Mailer', 0), 'Mailer', 0, 1, 0.3);
  assert.deepEqual(shares(shared, 'Mailer'), [0.7, 0.3]);
  assert.deepEqual(kept(shared), kept(model));
});

test('a monitoring rule cannot be edited', async () => {
  const { removeRule, setRuleInput, setRuleTime, validateArchitecture } = await api();
  const model = await watchedWorker();
  const worker = typeOf(model, 'Worker');
  const ping = worker.handlers.findIndex(handler => handler.input === 'ping');
  const receive = worker.handlers.findIndex(handler => handler.input === 'receive');
  assert.throws(() => setRuleTime(model, 'Worker', ping, 0, 5), { message: managed });
  assert.throws(() => removeRule(model, 'Worker', ping), { message: managed });
  assert.throws(() => setRuleInput(model, 'Worker', receive, 'ping'), { message: managed });
  const result = pure(model, current => setRuleTime(current, 'Worker', receive, 0, 40));
  assert.equal(outcomesOf(result, 'Worker', receive)[0].durationMs, 40);
  assert.deepEqual(result.connectorInstances, model.connectorInstances);
  assert.deepEqual(typeOf(result, 'Worker').handlers[ping], worker.handlers[ping]);
  assert.deepEqual(validateArchitecture(result), []);
});

test('the sentence form never changes a monitoring port', async () => {
  const { addRuleOutput, removeTypePort, renameTypePort, validateArchitecture } = await api();
  const model = await watchedWorker();
  const receive = typeOf(model, 'Worker').handlers.findIndex(handler => handler.input === 'receive');
  for (const port of ['ping', 'echo']) {
    assert.throws(() => renameTypePort(model, 'Worker', port, { id: `${port}2`, event: 'Job' }), { message: managed });
    assert.throws(() => removeTypePort(model, 'Worker', port), { message: managed });
  }
  assert.throws(() => addRuleOutput(model, 'Worker', receive, 0, 'echo'), { message: managed });
  assert.throws(() => addRuleOutput(model, 'Worker', receive, 0, { id: 'echo', event: 'Echo' }), { message: managed });
  const result = pure(model, current => addRuleOutput(current, 'Worker', receive, 0, { id: 'logged', event: 'Log' }));
  assert.deepEqual(outcomesOf(result, 'Worker', receive)[0].emit, ['done', 'logged']);
  assert.deepEqual(validateArchitecture(result), []);
});

test('a rule added to a watchdog type is an ordinary rule', async () => {
  const { addRule, removeRule, validateArchitecture } = await api();
  const model = await watchedWorker();
  const added = addRule(model, 'PingEchoWatchdog', { id: 'note', event: 'Job' });
  const watchdog = typeOf(added, 'PingEchoWatchdog');
  const result = removeRule(added, 'PingEchoWatchdog', watchdog.handlers.length - 1);
  assert.deepEqual(typeOf(result, 'PingEchoWatchdog'), typeOf(model, 'PingEchoWatchdog'));
  assert.deepEqual(validateArchitecture(result), []);
});

test('moveRuleToNewInput gives a rule a new input port in one edit, and the old port stays', async () => {
  const { moveRuleToNewInput, validateArchitecture } = await api();
  const model = await fixture();
  const result = pure(model, current => moveRuleToNewInput(current, 'Mailer', 0, { id: 'resend', event: 'Order' }));
  const mailer = typeOf(result, 'Mailer');
  assert.deepEqual(mailer.inputs.map(port => port.id), ['send', 'resend']);
  assert.deepEqual(mailer.inputs.at(-1), { id: 'resend', event: 'Order' });
  assert.equal(mailer.handlers.length, 1);
  assert.equal(mailer.handlers[0].input, 'resend');
  assert.deepEqual(outcomesOf(result, 'Mailer'), outcomesOf(model, 'Mailer'));
  assert.deepEqual(validateArchitecture(result), []);
});

test('moveRuleToNewInput keeps a guarded rule\'s guard and what it does', async () => {
  const { moveRuleToNewInput } = await api();
  const model = guarded(await fixture());
  const result = moveRuleToNewInput(model, 'Mailer', 0, { id: 'bulk', event: 'Order' });
  const before = typeOf(model, 'Mailer').handlers[0];
  assert.deepEqual(typeOf(result, 'Mailer').handlers[0], { ...before, input: 'bulk' });
  assert.equal(typeOf(result, 'Mailer').handlers.length, typeOf(model, 'Mailer').handlers.length);
});

test('moveRuleToNewInput refuses a taken id, an invalid id and a monitoring rule', async () => {
  const { moveRuleToNewInput } = await api();
  const model = await fixture();
  assert.throws(() => moveRuleToNewInput(model, 'Mailer', 0, { id: 'sent', event: 'Order' }), /^Error: Mailer already has a port sent\.$/);
  assert.throws(() => moveRuleToNewInput(model, 'Mailer', 0, { id: '9x', event: 'Order' }), /identifier/);
  assert.throws(() => moveRuleToNewInput(model, 'Mailer', 4, { id: 'other', event: 'Order' }), /^Error: Choose a rule of Mailer\.$/);
  const watched = await watchedWorker();
  const ping = typeOf(watched, 'Worker').handlers.findIndex(handler => handler.input === 'ping');
  assert.throws(() => moveRuleToNewInput(watched, 'Worker', ping, { id: 'probe', event: 'Ping' }), { message: managed });
});

// Rules by event type and sends as a type (spec: Editing → Rules).
const { replyTypesDesign } = require('./helpers/architecture-studio-reply-types.js');

test('setRuleEvent makes a rule for a type, and undefined makes it a rule for any message again', async () => {
  const { setRuleEvent, validateArchitecture } = await api();
  const model = replyTypesDesign();
  const failed = pure(model, current => setRuleEvent(current, 'Gateway', 0, 'Failed'));
  assert.equal(typeOf(failed, 'Gateway').handlers[0].event, 'Failed');
  assert.deepEqual(validateArchitecture(failed), []);
  const any = setRuleEvent(failed, 'Gateway', 0, undefined);
  assert.deepEqual(typeOf(any, 'Gateway').handlers[0], typeOf(model, 'Gateway').handlers[0]);
  assert.equal(Object.hasOwn(typeOf(any, 'Gateway').handlers[0], 'event'), false);
});

test('setRuleEvent refuses a type no message at the input can be, and a second rule with the same guards', async () => {
  const { setRuleEvent } = await api();
  const model = replyTypesDesign();
  assert.throws(() => setRuleEvent(model, 'Gateway', 0, 'Upload'), /No Upload can arrive at result/);
  const twice = structuredClone(model);
  typeOf(twice, 'Gateway').handlers.push({ input: 'result', event: 'Failed', outcomes: [{ probability: 1, durationMs: 1, emit: [] }] });
  assert.throws(() => setRuleEvent(twice, 'Gateway', 0, 'Failed'), /Use one handler for each input and guard/);
});

test('addRuleForType adds, after the input\'s last rule, a rule for the next subtype without one, with a copy of its outcomes', async () => {
  const { addRuleForType, nextRuleEvent, validateArchitecture } = await api();
  const model = replyTypesDesign();
  const gateway = typeOf(model, 'Gateway');
  gateway.handlers.push({ input: 'result', requestClass: 'bulk', outcomes: [{ probability: 1, durationMs: 1, emit: [] }] });
  const first = pure(model, current => addRuleForType(current, 'Gateway', 0));
  const handlers = typeOf(first, 'Gateway').handlers;
  assert.deepEqual(handlers.map(handler => [handler.event, handler.requestClass]),
    [[undefined, undefined], [undefined, 'bulk'], ['Stored', undefined]], 'Stored is the first subtype of Reply');
  assert.deepEqual(handlers[2].outcomes, handlers[0].outcomes);
  assert.notEqual(handlers[2].outcomes, handlers[0].outcomes);
  assert.deepEqual(validateArchitecture(first), []);
  // Each further rule takes the next type in declaration order that has no rule of its own; then there is none left.
  const second = addRuleForType(first, 'Gateway', 0);
  const third = addRuleForType(second, 'Gateway', 0);
  assert.deepEqual(typeOf(third, 'Gateway').handlers.map(handler => handler.event).slice(2), ['Stored', 'Failed', 'TimedOut']);
  assert.equal(nextRuleEvent(third, 'Gateway', 0), null);
  assert.throws(() => addRuleForType(third, 'Gateway', 0), /already has a rule of its own/);
  // A rule for a type makes rules for that type's own subtypes.
  assert.equal(nextRuleEvent(third, 'Gateway', 3), null, 'TimedOut, the only subtype of Failed, has its rule');
  assert.equal(nextRuleEvent(first, 'Gateway', 2), null, 'Stored has no subtype');
});

test('addRuleForType keeps the saved diagram positions of the rules it moves down with those rules', async () => {
  const { addRuleForType } = await api();
  const model = replyTypesDesign();
  const at = (x, y) => ({ x, y });
  // Alarm's rules: 0 for failed, 1 for late. A rule for TimedOut at failed goes after failed's rule, so late's moves.
  model.diagramLayout = { 'behavior:Alarm': {
    'input:late': at(0, 300), 'handler:0': at(200, 0), 'outcome:0:0': at(400, 0), 'handler:1': at(200, 300), 'outcome:1:0': at(400, 300),
  }, 'behavior:Gateway': { 'handler:1': at(9, 9) } };
  const result = addRuleForType(model, 'Alarm', 0);
  assert.deepEqual(typeOf(result, 'Alarm').handlers.map(handler => [handler.input, handler.event]),
    [['failed', undefined], ['failed', 'TimedOut'], ['late', undefined]]);
  assert.deepEqual(result.diagramLayout, { 'behavior:Alarm': {
    'input:late': at(0, 300), 'handler:0': at(200, 0), 'outcome:0:0': at(400, 0), 'handler:2': at(200, 300), 'outcome:2:0': at(400, 300),
  }, 'behavior:Gateway': { 'handler:1': at(9, 9) } }, 'late\'s rule keeps its place; other types\' layouts stay as they were');
});

test('setSendType states the type an outcome sends, and undefined clears it', async () => {
  const { setSendType, validateArchitecture } = await api();
  const model = replyTypesDesign();
  const failed = pure(model, current => setSendType(current, 'Store', 0, 1, 'reply', 'Failed'));
  assert.deepEqual(outcomesOf(failed, 'Store').map(outcome => outcome.emitAs), [{ reply: 'Stored' }, { reply: 'Failed' }]);
  assert.deepEqual(validateArchitecture(failed), []);
  const cleared = setSendType(failed, 'Store', 0, 0, 'reply', undefined);
  assert.equal(Object.hasOwn(outcomesOf(cleared, 'Store')[0], 'emitAs'), false, 'an outcome with no stated type keeps no emitAs');
  assert.deepEqual(outcomesOf(cleared, 'Store')[0].emit, ['reply']);
});

test('setSendType refuses a type that is not the output\'s, and an output the outcome does not send', async () => {
  const { setSendType } = await api();
  const model = replyTypesDesign();
  assert.throws(() => setSendType(model, 'Store', 0, 0, 'reply', 'Upload'), /Send a Reply or one of its subtypes on reply/);
  assert.throws(() => setSendType(model, 'Gateway', 0, 0, 'retry', 'Failed'), /does not send retry/);
});

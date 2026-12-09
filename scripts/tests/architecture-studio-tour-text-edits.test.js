const { test } = require('node:test');
const assert = require('node:assert/strict');

const base = `System "Shop" {
  Component mailer : Mailer { WaitingCapacity 32; }
  Connector send-mail { Role source; Role destination; Mode call; Delay 0 ms;
    Attachment orders.mail To send-mail.source; Attachment mailer.send To send-mail.destination; }
  Component orders : Orders { WaitingCapacity 32; }
  Library {
    ComponentType Orders { Port place Input Order; Port mail Output Order; Port confirmed Output Order;
      On place { Outcome { Probability 1; Duration 50 ms; Emit mail; Emit confirmed; } } }
    ComponentType Mailer { Port send Input Order; Port sent Output Order;
      On send { Outcome { Probability 1; Duration 600 ms; Emit sent; } } }
  }
  Deployment { Host Server { Lanes 1; MeanFailure never; MeanRepair never; IdlePower 0 W; ActivePower 0 W; DownPower 0 W; }
    Allocate orders To Server; Allocate mailer To Server; }
  Workloads { Experiment { Horizon 1000 ms; Replications 1; Seed 1; } }
}`;

// The same design, but Mailer's rule has two outcomes.
const twoOutcomes = base.replace(
  'On send { Outcome { Probability 1; Duration 600 ms; Emit sent; } }',
  'On send { Outcome { Probability 0.7; Duration 600 ms; Emit sent; } Outcome { Probability 0.3; Duration 600 ms; Emit sent; } }',
);

async function modules() {
  const { applyTextEdit } = await import('../../js/architecture-studio/tour-text-edits.mjs');
  const { parseDesignDsl } = await import('../../js/architecture-studio/studio-dsl.mjs');
  return { applyTextEdit, edited: (edit, source = base) => parseDesignDsl(applyTextEdit(source, edit)) };
}

const typeNamed = (design, id) => design.types.find(type => type.id === id);
const outcomesOf = (design, typeId) => typeNamed(design, typeId).handlers[0].outcomes;

test('add appends declarations to a named block', async () => {
  const { edited } = await modules();
  const design = edited({
    add: 'Host Mail { Lanes 2; MeanFailure never; MeanRepair never; IdlePower 0 W; ActivePower 0 W; DownPower 0 W; }',
    to: 'Deployment',
  });
  assert.deepEqual(design.hosts.map(host => host.id), ['Server', 'Mail']);
});

test('add to System adds a top-level declaration', async () => {
  const { applyTextEdit, edited } = await modules();
  const withComponent = applyTextEdit(base, { add: 'Component backup : Mailer { WaitingCapacity 8; }', to: 'System' });
  const design = edited({ add: 'Allocate backup To Server;', to: 'Deployment' }, withComponent);
  assert.deepEqual(new Set(design.instances.map(instance => instance.id)), new Set(['mailer', 'orders', 'backup']));
});

test('add creates Review when the design has none', async () => {
  const { edited } = await modules();
  const design = edited({ add: 'Requirement FR-1 { Title "Place an order"; }', to: 'Review' });
  assert.equal(design.review.requirements[0].id, 'FR-1');
});

test('set replaces the statement with the same keyword', async () => {
  const { edited } = await modules();
  const design = edited({ set: 'Mode queue;', in: 'Connector send-mail' });
  assert.equal(design.connections.find(connection => connection.id === 'send-mail').mode, 'queue');
});

test('set reaches a nested block and adds a missing statement', async () => {
  const { edited } = await modules();
  const faster = edited({ set: 'Duration 150 ms;', in: 'ComponentType Mailer / On send / Outcome' });
  assert.equal(outcomesOf(faster, 'Mailer')[0].durationMs, 150);
  const fallible = edited({ set: 'MeanFailure 20000 ms; Startup 2000 ms;', in: 'Component mailer : Mailer' });
  const mailer = fallible.instances.find(instance => instance.id === 'mailer');
  assert.equal(mailer.mttfMs, 20000);
  assert.equal(mailer.startupMs, 2000);
});

test('set refuses a keyword that occurs more than once', async () => {
  const { applyTextEdit } = await modules();
  assert.throws(() => applyTextEdit(base, { set: 'Port x Input Order;', in: 'ComponentType Mailer' }), /occurs more than once/);
});

test('set refuses a text that names one keyword twice, rather than keep only the last', async () => {
  const { applyTextEdit } = await modules();
  assert.throws(() => applyTextEdit(base, { set: 'MeanFailure 20000 ms; MeanFailure 30000 ms;', in: 'Component mailer : Mailer' }),
    /names "MeanFailure" twice/);
});

test('remove takes out one statement or block', async () => {
  const { edited } = await modules();
  const quiet = edited({ remove: 'Emit mail', in: 'ComponentType Orders / On place / Outcome' });
  assert.deepEqual(outcomesOf(quiet, 'Orders')[0].emit, ['confirmed']);
  const unconnected = edited({ remove: 'Connector send-mail', in: 'System' });
  assert.equal(unconnected.connections.length, 0);
});

test('replace swaps text that occurs once, whatever its white space', async () => {
  const { applyTextEdit, edited } = await modules();
  const design = edited({ replace: 'Duration   600 ms;', with: 'Duration 300 ms;' });
  assert.equal(outcomesOf(design, 'Mailer')[0].durationMs, 300);
  assert.throws(() => applyTextEdit(base, { replace: 'Probability 1;', with: 'Probability 0.5;' }), /occurs 2 times/);
  assert.throws(() => applyTextEdit(base, { replace: 'Duration 7 ms;', with: 'Duration 8 ms;' }), /does not occur/);
});

test('an unknown block is named in the error', async () => {
  const { applyTextEdit } = await modules();
  assert.throws(() => applyTextEdit(base, { set: 'Lanes 2;', in: 'Deployment / Host Nowhere' }),
    /No block "Host Nowhere" in "Deployment"/);
});

test('#n picks one of several blocks with the same header', async () => {
  const { applyTextEdit, edited } = await modules();
  const design = edited({ set: 'Duration 900 ms;', in: 'ComponentType Mailer / On send / Outcome #2' }, twoOutcomes);
  assert.deepEqual(outcomesOf(design, 'Mailer').map(outcome => outcome.durationMs), [600, 900]);
  assert.throws(() => applyTextEdit(twoOutcomes, { set: 'Duration 900 ms;', in: 'ComponentType Mailer / On send / Outcome' }),
    /More than one block "Outcome"/);
  assert.throws(() => applyTextEdit(twoOutcomes, { set: 'Duration 900 ms;', in: 'ComponentType Mailer / On send / Outcome #3' }),
    /No block "Outcome #3"/);
});

test('an edit with two forms or none is refused', async () => {
  const { applyTextEdit } = await modules();
  assert.throws(() => applyTextEdit(base, { add: 'X;', set: 'Y;' }), /exactly one of add, set, remove, replace/);
  assert.throws(() => applyTextEdit(base, {}), /exactly one of add, set, remove, replace/);
});

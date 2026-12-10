const test = require('node:test');
const assert = require('node:assert/strict');

async function services(example = 'relay') {
  const { studioExamples } = await import('../../js/architecture-studio/examples.mjs');
  const { readArchitectureDslDraft } = await import('../../js/architecture-studio/studio-dsl-assist.mjs');
  const { applyArchitectureDsl, printArchitectureDsl } = await import('../../js/architecture-studio/studio-dsl.mjs');
  return { model: studioExamples.find(item => item.id === example).model, readArchitectureDslDraft, applyArchitectureDsl, printArchitectureDsl };
}

function atCaret(text) {
  const caret = text.indexOf('¦');
  return { source: text.replace('¦', ''), caret };
}

function completion(services, view, text) {
  const { source, caret } = atCaret(text);
  return services.readArchitectureDslDraft(source, view).suggest(services.model, caret);
}

test('the painter distinguishes actual declarations and units from equally spelled identifiers and comments', async () => {
  const { readArchitectureDslDraft } = await services();
  const source = 'Behavior Forwarder {\n Port State Input Frame; /* Emit */\n On State { Outcome { Emit out; Duration .5 ms; } }\n // \"quoted\"\n}';
  const { highlights } = readArchitectureDslDraft(source, { kind: 'behavior', typeId: 'Forwarder' });
  const byKind = kind => highlights.filter(span => span.kind === kind).map(span => source.slice(span.start, span.end));
  assert.deepEqual(byKind('keyword'), ['Behavior', 'Port', 'On', 'Outcome', 'Emit', 'Duration']);
  assert.deepEqual(byKind('comment'), ['/* Emit */', '// "quoted"']);
  assert.deepEqual(byKind('number'), ['.5']);
  assert.deepEqual(byKind('unit'), ['ms']);
});

test('the current draft owns symbols even with incomplete declarations and replacing a quoted dotted token preserves syntax', async () => {
  const support = await services();
  const view = { kind: 'topology' };
  const text = `System "Training" {
    Library { ComponentType Producer { Port report Output Frame; }
      ComponentType Consumer { Port consume Input Frame; Port alert Input Alert; } }
    Component origin : Producer;
    Component renamed : Consumer;
    Connector delivery {
      Role source; Role destination; Mode queue; Delay 0 ms;
      Attachment origin.report To delivery.source;
      Attachment "renamed.c¦OLD" To delivery.destination;
    }
    unfinished declaration
  }`;
  const suggestions = completion(support, view, text);
  assert.deepEqual(suggestions.options.map(choice => choice.label), ['renamed.consume']);
  const { source } = atCaret(text);
  assert.equal(source.slice(suggestions.from, suggestions.to), '"renamed.cOLD"');
  assert.equal(suggestions.options[0].insert, '"renamed.consume"');
});

test('embedded Deployment and Workloads read the System draft and local behavior offers guards, outputs and routing terms', async () => {
  const support = await services();
  const full = `System "Training" {
    Library { ComponentType Example { Port user Input Frame; Port reply Output Frame; } }
    Component madeHere : Example;
    Deployment { Host NewMachine {}; Allocate madeHere To Ne¦; }
    Workloads { Workload once { Target madeHere.user; Completion madeHere.reply; } }
  }`;
  assert.deepEqual(completion(support, { kind: 'topology' }, full).options.map(row => row.label), ['NewMachine']);
  const behavior = words => `Behavior Forwarder {
    Port start Input Frame; Port save Output Frame; State Idle; State Active;
    On start { InState Active; Outcome { ${words} } }
  }`;
  assert.deepEqual(completion(support, { kind: 'behavior', typeId: 'Forwarder' }, behavior('NextState Ac¦;')).options.map(row => row.label), ['Active']);
  assert.equal(completion(support, { kind: 'behavior', typeId: 'Forwarder' }, behavior('// Emit sa¦')), null);
  assert.deepEqual(completion(support, { kind: 'behavior', typeId: 'Forwarder' },
    'Behavior Forwarder { Port save Output Frame; Route save { Policy { Step Minimize out¦; } } }')
    .options.map(row => row.label), ['outstanding']);
});

test('a nested Representation offers only compatible ports in its own scope', async () => {
  const support = await services('nested');
  const view = { kind: 'topology', assembly: 'Link' };
  const source = support.printArchitectureDsl(support.model, view).replace('To inner.start', 'To ¦');
  const names = completion(support, view, source).options.map(row => row.label);
  assert.deepEqual(names.sort(), ['inner.start', 'marker.take']);
});

test('accepting an unterminated quoted completion keeps the statement punctuation and later text', async () => {
  const support = await services();
  const view = { kind: 'deployment' };
  const draft = 'Deployment {\n Host "New Operations" {}\n Allocate receiver To "New¦; // Keep this note\n}';
  const { source } = atCaret(draft);
  const suggestion = completion(support, view, draft);
  const completed = source.slice(0, suggestion.from) + suggestion.options[0].insert + source.slice(suggestion.to);
  assert.match(completed, /Allocate receiver To "New Operations"; \/\/ Keep this note/);
});

test('named connector and physical-link completions use typed roles and the current device list', async () => {
  const support = await services('notifications');
  const architecture = 'System "training" { Component sender : Publisher; Connector channel : NoticeChannel { Attachment sender.sent To channel.¦; } }';
  assert.deepEqual(completion(support, { kind: 'topology' }, architecture).options.map(row => row.label), ['channel.publish']);
  const deployment = 'Deployment { Host DeviceA {} Host DeviceB {} Link live { From DeviceA; To Device¦; } }';
  assert.deepEqual(completion(support, { kind: 'deployment' }, deployment).options.map(row => row.label), ['DeviceB']);
});

test('connector attachment completions follow the event type order in each role direction', async () => {
  const { readArchitectureDslDraft } = await import('../../js/architecture-studio/studio-dsl-assist.mjs');
  const { replyTypesDesign } = require('./helpers/architecture-studio-reply-types.js');
  const model = replyTypesDesign();
  model.connectorTypes = [{ id: 'FailedPipe', kind: 'pipe', roles: [
    { id: 'writer', direction: 'input', event: 'Failed' }, { id: 'reader', direction: 'output', event: 'Failed' }] }];
  model.connectorInstances = [{ id: 'alerts', type: 'FailedPipe', attachments: [] }];
  const members = 'Component store : Store; Component gateway : Gateway; Component alarm : Alarm;';
  const labels = text => {
    const { source, caret } = atCaret(`System "Reply types" { ${members} Connector alerts : FailedPipe { ${text} } }`);
    return (readArchitectureDslDraft(source, { kind: 'topology' }).suggest(model, caret)?.options ?? []).map(row => row.label).sort();
  };
  // A TimedOut output may write to a Failed role, a Reply output may not; a Failed role reads into a Reply input.
  assert.deepEqual(labels('Attachment alarm.timeout To alerts.¦;'), ['alerts.writer']);
  assert.deepEqual(labels('Attachment store.reply To alerts.¦;'), []);
  assert.deepEqual(labels('Attachment gateway.result To alerts.¦;'), ['alerts.reader']);
  assert.deepEqual(labels('Attachment alarm.late To alerts.¦;'), []);
  // From the role: the outputs that send a Failed or a subtype of it.
  assert.deepEqual(labels('Attachment alarm.¦ To alerts.writer;'), ['alarm.raised', 'alarm.timeout']);
  assert.deepEqual(labels('Attachment gateway.¦ To alerts.reader;'), ['gateway.result']);
});

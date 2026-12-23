const assert = require('node:assert/strict');
const test = require('node:test');

const dsl = import('../../js/architecture-studio/studio-dsl.mjs').catch(error => ({ loadError: error.message }));
const analysis = import('../../js/architecture-studio/analysis.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');
const models = import('../../js/architecture-studio/model.mjs');

const topology = { kind: 'topology' };
const deployment = { kind: 'deployment' };
const workload = { kind: 'workload' };
const library = { kind: 'library' };

test('a workload source can declare independent output deadlines and applicable request classes', async () => {
  const { applyArchitectureDsl, printArchitectureDsl } = await api();
  const model = await example('relay');
  const source = printArchitectureDsl(model, workload).replace('Deadline 1200 ms;', `Deadline 1200 ms;
    Observe archive At archive.written { Deadline 950 ms; }
    Observe alerts At alerts.delivered { RequestClasses [alert, urgent]; Deadline 1400 ms; }`);
  const changed = applyArchitectureDsl(model, workload, source);
  assert.deepEqual(changed.workloads[0].observations, [
    { id: 'archive', output: 'archive.written', deadlineMs: 950 },
    { id: 'alerts', output: 'alerts.delivered', requestClasses: ['alert', 'urgent'], deadlineMs: 1400 },
  ]);
  assert.equal(applyArchitectureDsl(changed, workload, printArchitectureDsl(changed, workload)), changed);
});

test('named subscription connectors are executable from authored types, role attachments and match clauses', async () => {
  const { applyArchitectureDsl, printArchitectureDsl, analyzeArchitecture } = await api();
  const baseline = await example('relay');
  const full = { kind: 'topology', notation: 'document' };
  const source = printArchitectureDsl(baseline, full)
    .replace('Library {', `Library {
      ConnectorType Filtered {
        Protocol publish-subscribe;
        Role submit Input Frame;
        Role accept Output Frame;
        Settings { Delay 3 ms; }
      }`)
    .replace(/Connector archive-frame \{[^}]+\}/, `Connector archive-bus : Filtered {
      Attachment forwarder.save To archive-bus.submit;
      Attachment archive.write To archive-bus.accept Match ordinary;
    }`)
    .replace('Schedule periodic;', 'Schedule periodic; RequestClass ordinary;');
  const changed = applyArchitectureDsl(baseline, full, source);
  assert.equal(changed.connectorInstances[0].attachments[1].match, 'ordinary');
  const result = analyzeArchitecture(changed);
  // 6 ms uplink + 820 ms decoding + 5 ms downlink + 3 ms subscription + 10 ms write.
  assert.equal(result.simulated.workloads[0].latency.minMs, 844);
  assert.equal(applyArchitectureDsl(changed, full, printArchitectureDsl(changed, full)), changed);
});

test('deployment source retains physical direction, capacity and zero-byte overrides', async () => {
  const { applyArchitectureDsl, printArchitectureDsl } = await api();
  const baseline = await example('relay');
  // Start this source editor exercise with no physical links or payload declarations.
  delete baseline.networkLinks;
  delete baseline.eventSizes;
  const source = printArchitectureDsl(baseline, deployment).replace('Deployment {', `Deployment {
    Link antenna-uplink { From Antenna; To Compute; Latency 1 ms; Bandwidth 25 Mbps; Bidirectional true; }
    EventSize Frame 512 B;
    EventSize Alert 0 B;`);
  const changed = applyArchitectureDsl(baseline, deployment, source);
  assert.deepEqual(changed.networkLinks, [
    { id: 'antenna-uplink', from: 'Antenna', to: 'Compute', latencyMs: 1, bandwidthMbps: 25, bidirectional: true },
  ]);
  assert.deepEqual(changed.eventSizes, { Frame: 512, Alert: 0 });
  const full = { kind: 'topology', notation: 'document' };
  assert.equal(applyArchitectureDsl(changed, full, printArchitectureDsl(changed, full)), changed);
});

async function api() {
  const loaded = await dsl;
  assert.equal(loaded.loadError, undefined, 'Load the architecture notation API');
  return { ...loaded, ...await analysis };
}

async function example(id) {
  return structuredClone((await examples).studioExamples.find(entry => entry.id === id).model);
}

function systemSource(target = 'worker.take') {
  return `System "Directed transfer" {
  Component gateway : Worker { Host machine; WaitingCapacity 0; }
  Component worker : Worker { Host machine; WaitingCapacity 1; }
  Connector forward {
    Role source;
    Role destination;
    Mode queue;
    Delay 4 ms;
    Attachment gateway.done To forward.source;
    Attachment ${target} To forward.destination;
  }
}`;
}

function twoWorkers() {
  return {
    version: 1, title: 'Initial',
    types: [{ id: 'Worker', inputs: [{ id: 'take', event: 'Job' }], outputs: [{ id: 'done', event: 'Job' }],
      handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 3, emit: ['done'] }] }] }],
    hosts: [{ id: 'machine', slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 }],
    instances: [
      { id: 'gateway', type: 'Worker', host: 'machine', queue: 0 },
      { id: 'worker', type: 'Worker', host: 'machine', queue: 1 },
    ],
    connections: [], workloads: [{ id: 'job', target: 'gateway.take', completion: 'worker.done', schedule: 'once',
      startMs: 0, untilMs: null, intervalMs: null, deadlineMs: 20 }],
    experiment: { horizonMs: 30, replications: 1, seed: 2 },
    diagramLayout: { topology: { 'instance:worker': { x: 150.25, y: -18 } } },
  };
}

function alwaysUpHost(id) {
  return `Host ${id} { Lanes 1; MeanFailure never; MeanRepair never; IdlePower 0 W; ActivePower 0 W; DownPower 0 W; }`;
}

test('two typed role attachments make an executable path and preserve the other views and layout', async () => {
  const { applyArchitectureDsl, analyzeArchitecture } = await api();
  const original = twoWorkers();
  const changed = applyArchitectureDsl(original, topology, systemSource());
  assert.deepEqual(changed.connections, [{ id: 'forward', from: 'gateway.done', to: 'worker.take', mode: 'queue', delayMs: 4 }]);
  assert.deepEqual(changed.diagramLayout, original.diagramLayout);
  assert.deepEqual(changed.workloads, original.workloads);
  assert.equal(analyzeArchitecture(changed).simulated.workloads[0].latency.meanMs, 10);
  assert.equal(original.connections.length, 0);
});

test('Acme-style attachments can be declared beside their connector', async () => {
  const { applyArchitectureDsl, analyzeArchitecture } = await api();
  const original = twoWorkers();
  const inside = systemSource();
  const scope = inside.split('\n').filter(line => !line.includes('Attachment')).join('\n').replace(/}$/, `
    Attachment gateway.done To forward.source;
    Attachment worker.take To forward.destination;
  }`);
  const changed = applyArchitectureDsl(original, topology, scope);
  assert.equal(analyzeArchitecture(changed).simulated.workloads[0].latency.meanMs, 10);
});

test('an unknown attachment target gives the authored line and leaves the original untouched', async () => {
  const { applyArchitectureDsl, ArchitectureDslError } = await api();
  const original = twoWorkers();
  assert.throws(() => applyArchitectureDsl(original, topology, systemSource('unknown.take')), error => {
    assert.ok(error instanceof ArchitectureDslError);
    assert.equal(error.line, 10);
    assert.ok(error.column >= 5);
    assert.match(error.message, /unknown\.take|existing instance input/);
    assert.match(error.path, /connections\[0\]/);
    return true;
  });
  assert.equal(original.title, 'Initial');
  assert.deepEqual(original.connections, []);
});

test('a malformed declaration names its token instead of applying a partial edit', async () => {
  const { applyArchitectureDsl, ArchitectureDslError } = await api();
  assert.throws(() => applyArchitectureDsl(twoWorkers(), topology, `System "Test" {\n  Connector forward {\n    Delay nope ms;\n  }\n}`), error => {
    assert.ok(error instanceof ArchitectureDslError);
    assert.equal(error.line, 3);
    assert.equal(error.column, 11);
    assert.match(error.message, /number/i);
    return true;
  });
});

test('a topology draft covers other views only when it declares an actual embedded section', async () => {
  const { architectureDslUsesFullDocument } = await api();
  for (const section of ['Library', 'Deployment', 'Workloads']) {
    assert.equal(architectureDslUsesFullDocument(topology, `System Relay { ${section} {} }`), true, section);
  }
  assert.equal(architectureDslUsesFullDocument(topology, 'System "Deployment {}" { /* Library {} */ }'), false);
  assert.equal(architectureDslUsesFullDocument(topology, 'System Relay { Library {'), false);
  assert.equal(architectureDslUsesFullDocument({ kind: 'topology', assembly: 'Link' }, 'Representation Link {}'), false);
});

test('all printed views retain executable records, nested source identities, and allocator data', async () => {
  const { applyArchitectureDsl, printArchitectureDsl, planTactic } = await api();
  for (const id of ['relay', 'pipeline', 'checkout', 'nested']) {
    let model = await example(id);
    if (id === 'nested') model = planTactic(model, { id: 'increase-waiting-capacity', instanceId: 'left/inner/work', capacity: 23 }).after;
    model.diagramLayout = { topology: { 'instance:gateway': { x: 40, y: 79 } } };
    const streams = [topology, deployment, workload, library, { ...topology, notation: 'document' },
      ...model.types.map(type => ({ kind: 'behavior', typeId: type.id })),
      ...(model.assemblyLibrary ?? []).flatMap(entry => [{ kind: 'topology', assembly: entry.id }, { kind: 'deployment', assembly: entry.id }])];
    for (const view of streams) {
      const source = printArchitectureDsl(model, view);
      const reproduced = applyArchitectureDsl(model, view, `// Review notes\n${source}`);
      assert.deepEqual(reproduced, model, `${id} ${view.kind} ${view.assembly ?? view.typeId ?? ''}`);
    }
  }
});

test('one textual document can construct and run a typed architecture on an empty design', async () => {
  const { analyzeArchitecture, applyArchitectureDsl, printArchitectureDsl } = await api();
  const blank = (await models).blankModel();
  const source = `System "A custom message pipeline" {
    Component sender : Sender;
    Component worker : Worker;
    Connector transfer {
      Role source;
      Role destination;
      Mode dispatch;
      Delay 3 ms;
      Weight 2;
      Attachment sender.offer To transfer.source;
      Attachment worker.take To transfer.destination;
    }
    Library {
      ComponentType Sender {
        Port start Input Request;
        Port offer Output Request;
        On start { Outcome { Probability 1; Duration 0 ms; Emit offer; } }
        Route offer { Policy { Step Filter eligible; Step First; } Telemetry blind; }
      }
      ComponentType Worker {
        Port take Input Request;
        Port done Output Receipt;
        State Ready;
        Initial Ready;
        On take { InState Ready; RequestClass Priority; Outcome { Probability 1; Duration 4 ms; Emit done; } }
      }
    }
    Deployment {
      Host machine { Lanes 2; MeanFailure never; MeanRepair never; IdlePower 10 W; ActivePower 20 W; DownPower 0 W; }
      Allocate sender To machine;
      Allocate worker To machine;
    }
    Workloads {
      Workload task {
        Target sender.start; Completion worker.done; Schedule once; RequestClass Priority; Start 2 ms;
        Deadline 8 ms;
        Assert worker.done { Count 1; Within 8 ms; }
      }
      Experiment { Horizon 20 ms; Replications 1; Seed 7; ObserveFrom 1 ms; ObserveUntil 18 ms; }
    }
  }`;
  const actual = applyArchitectureDsl(blank, topology, source);
  const outcome = analyzeArchitecture(actual);
  assert.equal(outcome.simulated.workloads[0].latency.meanMs, 7);
  assert.equal(outcome.simulated.workloads[0].assertions[0].passed, 1);
  assert.equal(outcome.trace.find(record => record.routing)?.routing.selected, 'worker.take');
  const text = printArchitectureDsl(actual, { ...topology, notation: 'document' });
  assert.deepEqual(applyArchitectureDsl(blank, topology, text), actual);
});

test('the scoped deployment changes the role used by a reusable member while retaining its occurrence allocations', async () => {
  const { applyArchitectureDsl, elaborateArchitecture } = await api();
  const model = await example('nested');
  model.hosts.push({ ...model.hosts[0], id: 'backup' });
  model.assemblyLibrary.find(definition => definition.id === 'Link').hostRoles.push('secondary');
  model.assemblies[0].hosts.secondary = 'backup';
  model.assemblies[1].hosts.secondary = 'physical';
  const next = applyArchitectureDsl(model, { ...deployment, assembly: 'Link' }, `Deployment Link {
    HostRole processor;
    HostRole secondary;
    Allocate marker To secondary;
    Bind inner.processor To processor;
  }`);
  const expanded = elaborateArchitecture(next);
  assert.equal(expanded.model.instances.find(actor => actor.id === 'left--marker').host, 'backup');
  assert.equal(expanded.model.instances.find(actor => actor.id === 'right--marker').host, 'physical');
  assert.deepEqual(next.assemblies, model.assemblies);
  assert.deepEqual(next.hosts, model.hosts);
});

test('an inline policy retains ordered steps, local actions, telemetry, and typed weights', async () => {
  const { applyArchitectureDsl, printArchitectureDsl, elaborateArchitecture } = await api();
  const original = await example('relay');
  const view = { kind: 'behavior', typeId: 'Receiver' };
  const next = applyArchitectureDsl(original, view, `Behavior Receiver {
    Port receive Input Frame;
    Port dispatch Output Frame;
    State Idle;
    State Paused;
    Initial Idle;
    On receive {
      InState Idle;
      RequestClass Priority;
      Outcome { Probability 0.25; Duration 4 ms; NextState Paused; Timer receive After 3 ms; }
      Outcome { Probability 0.75; Duration 7 ms; Emit dispatch; }
    }
    Route dispatch {
      Policy {
        Version 1;
        Label "Tiered router";
        Step Filter positive-weight;
        Step Rotate last;
        Step Minimize outstanding Ledger offers;
        Step Random weight;
        OnChoose Advance last;
        OnChoose Reserve offers;
        OnSettle Release offers;
      }
      Telemetry sampled { Period 10 ms; Delay 1 ms; MaximumAge 8 ms; TerminalDelay 2 ms; }
      Weight decoder1.decode 3;
      Weight decoder2.decode 2;
    }
  }`);
  const controller = elaborateArchitecture(next).controllers.find(route => route.output === 'receiver.dispatch');
  assert.deepEqual(controller.definition.steps, [
    { op: 'filter', field: 'positive-weight' }, { op: 'rotate', cursor: 'last' },
    { op: 'minimize', by: { field: 'outstanding', ledger: 'offers' } }, { op: 'random', weight: 'weight' },
  ]);
  const route = next.types[0].routes[0];
  assert.deepEqual(route.policy.onChoose, [{ op: 'advance', cursor: 'last' }, { op: 'reserve', ledger: 'offers' }]);
  assert.deepEqual(route.policy.onSettle, [{ op: 'release', ledger: 'offers' }]);
  assert.deepEqual(route.weights, { 'decoder1.decode': 3, 'decoder2.decode': 2 });
  assert.deepEqual(route.telemetry, { kind: 'sampled', periodMs: 10, delayMs: 1, maxAgeMs: 8, terminalDelayMs: 2 });
  assert.deepEqual(next.types[0].handlers[0].outcomes[0].timers, [{ input: 'receive', delayMs: 3 }]);
  assert.deepEqual(applyArchitectureDsl(original, view, printArchitectureDsl(next, view)), next);
});

test('the full text preserves an authored tactic that targets a replica generated by an earlier tactic', async () => {
  const { applyArchitectureDsl, printArchitectureDsl, planTactic, elaborateArchitecture } = await api();
  const original = await example('nested');
  const replicated = planTactic(original, {
    id: 'replicate-and-distribute', instanceId: 'right/inner/work', ingressConnectionId: 'between-links',
    replicas: [{ id: 'spare', host: 'physical' }], requireDistinctHosts: false,
  }).after;
  const adjusted = planTactic(replicated, {
    id: 'increase-waiting-capacity', instanceId: '@tactic-1/spare', capacity: 21,
  }).after;
  const text = printArchitectureDsl(adjusted, { ...topology, notation: 'document' });
  const replay = applyArchitectureDsl((await models).blankModel(), topology, text);
  assert.deepEqual(replay, adjusted);
  const { assemblySourceMap, model: executable } = elaborateArchitecture(replay);
  const replica = Object.keys(assemblySourceMap.instances).find(id => assemblySourceMap.instances[id].reference === '@tactic-1/spare');
  assert.equal(executable.instances.find(actor => actor.id === replica).queue, 21);
  assert.ok(replay.assemblyLibrary.some(definition => definition.id === 'Link'));
});

test('full notation has one editable authority for each root allocation', async () => {
  const { applyArchitectureDsl, printArchitectureDsl } = await api();
  const model = await example('nested');
  model.hosts.push({ ...model.hosts[0], id: 'backup' });
  const text = printArchitectureDsl(model, { ...topology, notation: 'document' });
  const deploymentText = text.slice(text.indexOf('  Deployment {'));
  assert.match(deploymentText, /Bind left\.processor To physical;/);
  assert.doesNotMatch(text, /\n\s*Bind processor To physical;/);
  const next = applyArchitectureDsl(model, topology, text.replace('Bind left.processor To physical;', 'Bind left.processor To backup;'));
  assert.equal(next.assemblies.find(item => item.id === 'left').hosts.processor, 'backup');
  assert.equal(next.assemblies.find(item => item.id === 'right').hosts.processor, 'physical');
});

test('inconsistent inline and embedded allocations are diagnosed instead of silently overriding each other', async () => {
  const { ArchitectureDslError, applyArchitectureDsl } = await api();
  const model = twoWorkers();
  const source = systemSource().replace(/}$/, `  Deployment {\n    ${alwaysUpHost('machine')}\n    ${alwaysUpHost('backup')}\n    Allocate gateway To backup;\n  }\n}`);
  assert.throws(() => applyArchitectureDsl(model, topology, source), error => {
    assert.ok(error instanceof ArchitectureDslError);
    assert.match(error.message, /gateway.*machine.*backup|gateway.*backup.*machine/);
    assert.equal(error.line, 15);
    return true;
  });
  assert.equal(model.instances[0].host, 'machine');
});

test('inconsistent assembly host bindings identify the role and both physical hosts', async () => {
  const { ArchitectureDslError, applyArchitectureDsl } = await api();
  const model = await example('nested');
  const source = `System Conflicting {
    Assembly left : Link { Bind processor To physical; }
    Assembly right : Link { Bind processor To physical; }
    Deployment {
      ${alwaysUpHost('physical')}
      ${alwaysUpHost('backup')}
      Bind left.processor To backup;
    }
  }`;
  assert.throws(() => applyArchitectureDsl(model, topology, source), error => {
    assert.ok(error instanceof ArchitectureDslError);
    assert.match(error.message, /left\.processor.*physical.*backup|left\.processor.*backup.*physical/);
    assert.equal(error.line, 7);
    return true;
  });
  assert.equal(model.assemblies[0].hosts.processor, 'physical');
});

test('library text round-trips a join timeout and a pipe that has no overflow setting', async () => {
  const { applyArchitectureDsl, printArchitectureDsl } = await api();
  const model = await example('batch');
  model.connectorTypes.push({ id: 'Gather', kind: 'correlated-join', settings: { delayMs: 1, timeoutMs: 500 },
    roles: [{ id: 'branch', direction: 'input', event: 'Record' }, { id: 'complete', direction: 'output', event: 'Record' }] });
  const source = printArchitectureDsl(model, library);
  assert.match(source, /Timeout 500 ms;/);
  assert.doesNotMatch(source, /Overflow/);
  const reread = applyArchitectureDsl(model, library, source);
  assert.deepEqual(reread.connectorTypes, model.connectorTypes);
});

test('a connector view prints its one connector type, and edits to its elements apply to that type only', async () => {
  const { applyArchitectureDsl, printArchitectureDsl } = await api();
  const model = await example('notifications');
  const view = { kind: 'connector', typeId: 'NoticeChannel' };
  const source = printArchitectureDsl(model, view);
  assert.match(source, /^ConnectorType NoticeChannel /);
  assert.equal(applyArchitectureDsl(model, view, source), model);
  const buffered = applyArchitectureDsl(model, view, source.replace(/\}\s*$/, `  Element distribute { To matching; }
  Element buffer receiver { Capacity 4; WhenFull block; }
  Element transfer { Delay 3 ms; }
  Element deliver { WhenBusy wait; }
}`));
  assert.deepEqual(buffered.connectorTypes[0].elements.map(element => element.element), ['distribute', 'buffer', 'transfer', 'deliver']);
  assert.throws(() => applyArchitectureDsl(model, view, source.replace('NoticeChannel', 'OtherChannel')), /This view edits ConnectorType NoticeChannel/);
});

test('every shipped design can be reopened from standalone DSL independently of the active design', async () => {
  const { printDesignDsl, parseDesignDsl } = await dsl;
  const { parseArchitecture } = await analysis;
  for (const { id, model } of (await examples).studioExamples) {
    // Undefined optional properties in built-in JavaScript literals have no portable representation.
    const portable = JSON.parse(JSON.stringify(model));
    const source = printDesignDsl(portable);
    assert.deepEqual(parseDesignDsl(source), portable, id);
    assert.deepEqual(parseArchitecture(source), portable, id);
  }
});

test('complete files retain layout, empty maps and lists, and authored target precision', async () => {
  const { printDesignDsl, parseDesignDsl } = await dsl;
  const model = await example('relay');
  model.diagramLayout = { topology: { 'instance:archive': { x: -14, y: 62.5 } }, library: {} };
  model.sites = [];
  model.siteLinks = [];
  model.eventSizes = {};
  const { applyArchitectureDsl } = await dsl;
  const { diagramLayout, ...withoutLayout } = model;
  assert.deepEqual(applyArchitectureDsl(model, { ...topology, notation: 'document' }, printDesignDsl(withoutLayout)), withoutLayout);
  for (const target of [1, 0.009999999999999995]) {
    model.workloads[0].onTimeTarget = target;
    const source = printDesignDsl(model);
    assert.deepEqual(parseDesignDsl(source), model);
    assert.throws(() => parseDesignDsl(source.replace('View "library" {}', 'View "topology" {}')), /layout view/);
    assert.throws(() => parseDesignDsl('System "Incomplete" {}'), /complete System needs a Library/);
  }
});

// Event types: declarations with parents, rule guards (`Is`), sends (`Emit o As T`), arrival mixes and output filters.
// A test reads *is*, a send reads *as*.

const eventLibrary = `Library {
  Event Stored Is Reply;
  Event Failed Is Reply;
  Event TimedOut Is Failed;
  Event SmallUpload Is Upload;
  Event LargeUpload Is Upload;
  ComponentType Gateway {
    Port upload Input Upload;
    Port answer Input Reply;
    Port send Output Upload;
    Port done Output Reply;
    On upload {
      Outcome {
        Probability 1;
        Duration 1 ms;
        Emit send;
      }
    }
    On answer {
      Outcome {
        Probability 1;
        Duration 1 ms;
        Emit done;
      }
    }
  }
  ComponentType Store {
    Port save Input Upload;
    Port reply Output Reply;
    On save {
      Is LargeUpload;
      Outcome {
        Probability 0.9;
        Duration 400 ms;
        Emit reply As Stored;
      }
      Outcome {
        Probability 0.1;
        Duration 2000 ms;
        Emit reply As TimedOut;
      }
    }
    On save {
      Outcome {
        Probability 0.99;
        Duration 40 ms;
        Emit reply As Stored;
      }
      Outcome {
        Probability 0.01;
        Duration 900 ms;
        Emit reply As TimedOut;
      }
    }
  }
}
`;

const eventWorkloads = `Workloads {
  Workload upload {
    Target gateway.upload;
    Completion gateway.done Is Stored;
    Schedule poisson;
    Mix SmallUpload 80 %;
    Mix LargeUpload 20 %;
    Start 0 ms;
    Interval 200 ms;
    Until none;
    Deadline 1200 ms;
    Observe failed At gateway.done Is Failed {}
  }
  Experiment {
    Horizon 5000 ms;
    Replications 1;
    Seed 7;
  }
}
`;

const indent = text => text.trimEnd().split('\n').map(line => `  ${line}`).join('\n');

/** The spec's upload example as a complete design: a gateway hands uploads to a store, which replies Stored or TimedOut. */
function uploadDesign() {
  return `System "Uploads" {
  Component gateway : Gateway;
  Component store : Store;
  Connector hand {
    Role source;
    Role destination;
    Mode queue;
    Delay 0 ms;
    Attachment gateway.send To hand.source;
    Attachment store.save To hand.destination;
  }
  Connector back {
    Role source;
    Role destination;
    Mode queue;
    Delay 0 ms;
    Attachment store.reply To back.source;
    Attachment gateway.answer To back.destination;
  }
${indent(eventLibrary)}
  Deployment {
    ${alwaysUpHost('machine')}
    EventSize Upload 2000 B;
    EventSize LargeUpload 5000000 B;
    Allocate gateway To machine;
    Allocate store To machine;
  }
${indent(eventWorkloads)}
}`;
}

test('text: event types, guards, sends, mixes and filters round-trip', async () => {
  const { parseDesignDsl, printDesignDsl, printArchitectureDsl } = await api();
  const model = parseDesignDsl(uploadDesign());
  assert.deepEqual(model.eventTypes, [
    { id: 'Stored', parents: ['Reply'] }, { id: 'Failed', parents: ['Reply'] }, { id: 'TimedOut', parents: ['Failed'] },
    { id: 'SmallUpload', parents: ['Upload'] }, { id: 'LargeUpload', parents: ['Upload'] },
  ]);
  const store = model.types.find(type => type.id === 'Store');
  assert.equal(store.handlers[0].event, 'LargeUpload');
  assert.equal(Object.hasOwn(store.handlers[1], 'event'), false, 'a rule without Is has no event guard');
  assert.deepEqual(store.handlers[0].outcomes.map(outcome => [outcome.emit, outcome.emitAs]),
    [[['reply'], { reply: 'Stored' }], [['reply'], { reply: 'TimedOut' }]]);
  const gateway = model.types.find(type => type.id === 'Gateway');
  assert.equal(Object.hasOwn(gateway.handlers[0].outcomes[0], 'emitAs'), false, 'a plain Emit sends no stated type');
  const [upload] = model.workloads;
  assert.deepEqual(upload.mix, [{ event: 'SmallUpload', share: 0.8 }, { event: 'LargeUpload', share: 0.2 }]);
  assert.equal(upload.completion, 'gateway.done');
  assert.equal(upload.completionEvent, 'Stored');
  assert.deepEqual(upload.observations, [{ id: 'failed', output: 'gateway.done', event: 'Failed' }]);
  assert.deepEqual(model.eventSizes, { Upload: 2000, LargeUpload: 5000000 });

  assert.equal(printArchitectureDsl(model, library), eventLibrary, 'Event lines come first, then the guard, then the sends');
  assert.equal(printArchitectureDsl(model, workload), eventWorkloads, 'Mix lines follow RequestClass and precede Start');
  assert.deepEqual(parseDesignDsl(printDesignDsl(model)), model);
});

test('text: "Event X Is A, B;" keeps the parents\' order', async () => {
  const { applyArchitectureDsl, printArchitectureDsl } = await api();
  const base = await example('relay');
  for (const parents of [['Large', 'Failed'], ['Failed', 'Large']]) {
    const declarations = `Library {\n  Event Large;\n  Event Failed;\n  Event LargeFailure Is ${parents.join(', ')};\n`;
    const source = printArchitectureDsl(base, library).replace('Library {\n', declarations);
    const changed = applyArchitectureDsl(base, library, source);
    assert.deepEqual(changed.eventTypes, [{ id: 'Large', parents: [] }, { id: 'Failed', parents: [] }, { id: 'LargeFailure', parents }]);
    assert.equal(printArchitectureDsl(changed, library), source);
  }
});

test('text: an undeclared or impossible type is an error on its line and column', async () => {
  const { parseDesignDsl, ArchitectureDslError } = await api();
  const design = uploadDesign();
  /** Replace `before` once in the design and expect a refusal at the first character of `token` on that line. */
  function refused(before, after, token, message) {
    const source = design.replace(before, after);
    assert.notEqual(source, design, before);
    const lineIndex = source.split('\n').findIndex(line => line.includes(after.split('\n')[0]));
    const line = source.split('\n')[lineIndex];
    assert.throws(() => parseDesignDsl(source), error => {
      assert.ok(error instanceof ArchitectureDslError, String(error));
      assert.deepEqual([error.line, error.column], [lineIndex + 1, line.indexOf(token) + 1], `${after}: ${error.message}`);
      assert.match(error.message, message);
      return true;
    });
  }
  refused('Is LargeUpload;', 'Is HugeUpload;', 'HugeUpload', /declares or a port carries/);
  refused('Is LargeUpload;', 'Is Stored;', 'Stored', /No Stored can arrive at save/);
  refused('Emit reply As TimedOut;', 'Emit reply As SmallUpload;', 'SmallUpload', /Send a Reply or one of its subtypes on reply/);
  refused('Mix LargeUpload 20 %;', 'Mix Failed 20 %;', 'Failed', /Choose Upload or one of its subtypes/);
  refused('Completion gateway.done Is Stored;', 'Completion gateway.done Is Upload;', 'Upload', /No Upload can leave gateway\.done/);
  refused('Observe failed At gateway.done Is Failed {}', 'Observe failed At gateway.done Is Missing {}', 'Missing', /declares or a port carries/);
  refused('Event TimedOut Is Failed;', 'Event TimedOut Is Failed, Unknown;', 'Unknown', /Choose a known event type as a parent/);
  // One outcome sends an output as one type, so every Emit of it states the same As.
  const twice = design.replace('Emit reply As TimedOut;', 'Emit reply As TimedOut;\n        Emit reply As Stored;');
  assert.throws(() => parseDesignDsl(twice), /Send reply as one event type in this outcome/);
});

test('text: Suggest after "Emit reply As " lists Reply\'s subtypes', async () => {
  const { parseDesignDsl } = await api();
  const { readArchitectureDslDraft } = await import('../../js/architecture-studio/studio-dsl-assist.mjs');
  const model = parseDesignDsl(uploadDesign());
  const view = { kind: 'behavior', typeId: 'Store' };
  const draft = 'Behavior Store {\n  Port save Input Upload;\n  Port reply Output Reply;\n  On save { Outcome { Emit reply As ';
  const labels = source => readArchitectureDslDraft(source, view).suggest(model, source.length)?.options.map(option => option.label);
  assert.deepEqual(labels(draft), ['Stored', 'Failed', 'TimedOut']);
  assert.deepEqual(labels(`${draft}T`), ['TimedOut'], 'the typed prefix narrows the subtypes');
});

test('text: Suggest offers the event types valid at a guard, a mix, a filter and a parent', async () => {
  const { parseDesignDsl } = await api();
  const { readArchitectureDslDraft } = await import('../../js/architecture-studio/studio-dsl-assist.mjs');
  const model = parseDesignDsl(uploadDesign());
  const labels = (view, source) => readArchitectureDslDraft(source, view).suggest(model, source.length)?.options.map(option => option.label);
  const behavior = { kind: 'behavior', typeId: 'Store' };
  // Is in On: the types that can occur together with the input's Upload, so no Reply.
  assert.deepEqual(labels(behavior, 'Behavior Store {\n  Port save Input Upload;\n  On save { Is ').sort(), ['LargeUpload', 'SmallUpload', 'Upload']);
  const workloads = { kind: 'workload' };
  // Mix: the target's Upload or one of its subtypes.
  assert.deepEqual(labels(workloads, 'Workloads {\n  Workload upload {\n    Target gateway.upload;\n    Mix ').sort(), ['LargeUpload', 'SmallUpload', 'Upload']);
  // Completion and Observe: the types that can leave gateway.done, a Reply output.
  const replies = ['Failed', 'Reply', 'Stored', 'TimedOut'];
  assert.deepEqual(labels(workloads, 'Workloads {\n  Workload upload {\n    Completion gateway.done Is ').sort(), replies);
  assert.deepEqual(labels(workloads, 'Workloads {\n  Workload upload {\n    Observe late At gateway.done Is ').sort(), replies);
  // A parent: any known type that is not the declared type or one of its subtypes, so no cycle.
  const draft = eventLibrary.replace('Event Failed Is Reply;', 'Event Failed Is ;');
  const caret = draft.indexOf('Is ;') + 3;
  const parents = readArchitectureDslDraft(draft, { kind: 'library' }).suggest(model, caret).options.map(option => option.label);
  assert.ok(parents.includes('Reply') && parents.includes('Upload'), parents.join());
  assert.ok(!parents.includes('Failed') && !parents.includes('TimedOut'), parents.join());
});

test('text: every example round-trips through its whole document and through each view', async () => {
  const { applyArchitectureDsl, parseDesignDsl, printArchitectureDsl, printDesignDsl } = await api();
  const { studioExamples } = await examples;
  for (const { id, model: shipped } of studioExamples) {
    const model = JSON.parse(JSON.stringify(shipped));
    assert.deepEqual(parseDesignDsl(printDesignDsl(model)), model, `${id} document`);
    for (const view of [topology, deployment, workload, library, ...model.types.map(type => ({ kind: 'behavior', typeId: type.id }))]) {
      assert.deepEqual(applyArchitectureDsl(model, view, printArchitectureDsl(model, view)), model, `${id} ${view.kind} ${view.typeId ?? ''}`);
    }
  }
  assert.ok(studioExamples.some(({ model }) => model.eventTypes), 'an example with event types round-trips too');
});

test('a host\'s scheduling and a workload\'s priority round-trip as text', async () => {
  const { printDesignDsl, parseDesignDsl } = await api();
  const plain = await example('relay');
  const printedPlain = printDesignDsl(plain);
  assert.doesNotMatch(printedPlain, /\bScheduling\b/, 'an absent policy prints nothing');
  assert.doesNotMatch(printedPlain, /\bPriority\b/, 'an absent priority prints nothing');

  const design = structuredClone(plain);
  design.hosts[0].scheduling = 'deadline';
  design.workloads[0].priority = 4;
  const source = printDesignDsl(design);
  const block = keyword => source.match(new RegExp(`\\b${keyword} ${'\\S+'} \\{[^}]*\\}`))?.[0] ?? '';
  assert.match(block('Host'), /Scheduling deadline;/);
  assert.match(block('Workload'), /Priority 4;/);
  assert.deepEqual(parseDesignDsl(source), design);
  assert.throws(() => parseDesignDsl(source.replace('Scheduling deadline;', 'Scheduling fifo;')), /arrival.*priority.*deadline/);
});

test('outages at a set time round-trip as text', async () => {
  const { printDesignDsl, parseDesignDsl } = await api();
  const plain = await example('relay');
  assert.doesNotMatch(printDesignDsl(plain), /\bOutage\b/, 'a host without outages prints none');

  const design = structuredClone(plain);
  design.hosts[0].outages = [{ atMs: 3000, forMs: 1000 }, { atMs: 9000, forMs: 500 }];
  const source = printDesignDsl(design);
  const first = source.indexOf('Outage At 3000 ms For 1000 ms;');
  const second = source.indexOf('Outage At 9000 ms For 500 ms;');
  assert.ok(first >= 0 && second > first, 'both outages print, in order');
  assert.deepEqual(parseDesignDsl(source), design);
});

test('a warm spare round-trips as text, and a replica without one prints as before', async () => {
  const { printDesignDsl, parseDesignDsl } = await api();
  const { gatedDesign } = require('./helpers/architecture-studio-watch-models.js');
  const design = gatedDesign({ method: 'heartbeat' });
  design.tacticApplications = [{ id: 'scaleOut', request: {
    id: 'replicate-and-distribute', instanceId: 'worker', ingressConnectionId: 'handoff', requireDistinctHosts: false,
    replicas: [{ id: 'worker2', host: 'Machine' }, { id: 'spare', host: 'Machine', standby: true }],
  } }];
  const source = printDesignDsl(design);
  assert.match(source, /Replica worker2 On Machine;/);
  assert.match(source, /Replica spare On Machine \{\s*Standby true;\s*\}/);
  assert.deepEqual(parseDesignDsl(source), design);
});

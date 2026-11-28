import { blankModel } from './model.mjs';

const port = (id, event) => ({ id, event });
const action = (input, emit, guard = {}) => ({ input, ...guard, outcomes: [{ probability: 1, durationMs: 0, emit }] });
const memory = (input, nextState, requestClass) => ({
  input, ...(requestClass && { requestClass }),
  outcomes: [{ probability: 1, durationMs: 0, emit: ['updated'], nextState }],
});
const resource = { id: 'Device', slots: 4, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 };
const occurrence = (id, type, host = resource.id) => ({ id, type, host, queue: 8 });
const nested = (id, definition) => ({ id, definition, hosts: { processor: resource.id } });
const at = (id, target, completion, startMs, requestClass) => ({
  id, target, completion, startMs, requestClass, schedule: 'once', intervalMs: null, untilMs: null, deadlineMs: 8,
});
const run = { horizonMs: 15, replications: 1, seed: 17 };
const input = (id, event, to) => ({ id, event, to });
const output = (id, event, from) => ({ id, event, from });

const batcher = {
  id: 'BatchGate',
  inputs: [port('ingest', 'Record')], outputs: [port('release', 'CompleteBatch')],
  states: ['Empty', 'OneRecord'], initialState: 'Empty',
  handlers: [
    { input: 'ingest', state: 'Empty', outcomes: [{ probability: 1, durationMs: 0, emit: [], nextState: 'OneRecord' }] },
    { input: 'ingest', state: 'OneRecord', outcomes: [{ probability: 1, durationMs: 0, emit: ['release'], nextState: 'Empty' }] },
  ],
};

const batch = {
  ...blankModel(), title: 'Incremental pipe and complete batch',
  styleClaims: [{ id: 'whole-batch', profile: 'batch-sequential', roles: { gate: ['batch'], consumer: ['batchArchive'] } }],
  types: [
    { id: 'Emitter', inputs: [port('offer', 'Record')], outputs: [port('send', 'Record')], handlers: [action('offer', ['send'])] },
    { id: 'StreamingArchive', inputs: [port('receive', 'Record')], outputs: [port('saved', 'Stored')], handlers: [action('receive', ['saved'])] },
    { id: 'BatchArchive', inputs: [port('receive', 'CompleteBatch')], outputs: [port('saved', 'Stored')], handlers: [action('receive', ['saved'])] },
    batcher,
  ],
  hosts: [resource],
  instances: [occurrence('sender', 'Emitter'), occurrence('streamArchive', 'StreamingArchive'), occurrence('batchArchive', 'BatchArchive')],
  assemblies: [nested('batch', 'TwoRecordBatch')],
  assemblyLibrary: [{
    id: 'TwoRecordBatch', label: 'Complete batch of two records', kind: 'connector', hostRoles: ['processor'],
    inputs: [input('record', 'Record', 'gate.ingest')], outputs: [output('ready', 'CompleteBatch', 'gate.release')],
    instances: [occurrence('gate', 'BatchGate', 'processor')], connections: [],
  }],
  connections: [{ id: 'handoff-complete', from: 'batch.ready', to: 'batchArchive.receive', mode: 'queue', delayMs: 2 }],
  connectorTypes: [{ id: 'Incremental', kind: 'pipe', roles: [
    { id: 'writer', event: 'Record', direction: 'input' }, { id: 'reader', event: 'Record', direction: 'output' },
  ], settings: { delayMs: 2, capacity: 2, overflow: 'block' } }],
  connectorInstances: [{ id: 'pipe', type: 'Incremental', attachments: [
    { role: 'writer', endpoint: 'sender.send' }, { role: 'reader', endpoint: 'streamArchive.receive' },
  ] }],
  workloads: [
    at('stream-records', 'sender.offer', 'streamArchive.saved', 0),
    at('batch-records', 'batch.record', 'batchArchive.saved', 0),
  ].map(item => ({ ...item, schedule: 'periodic', intervalMs: 1, untilMs: 3 })),
  experiment: run,
};

const outputs = ['updated', 'absent', 'valueA', 'valueB'];
const repository = {
  ...blankModel(), title: 'Read and write through a repository',
  styleClaims: [{ id: 'shared-store', profile: 'repository', roles: { store: ['repository'] } }],
  types: [{
    id: 'ValueStore', inputs: [port('write', 'WriteValue'), port('read', 'ReadValue')],
    outputs: [port('updated', 'Written'), ...outputs.slice(1).map(id => port(id, 'ReadResult'))],
    states: ['Empty', 'SavedA', 'SavedB'], initialState: 'Empty',
    handlers: [
      memory('write', 'SavedA', 'a'), memory('write', 'SavedB', 'b'),
      action('read', ['absent'], { state: 'Empty' }), action('read', ['valueA'], { state: 'SavedA' }),
      action('read', ['valueB'], { state: 'SavedB' }),
    ],
  }],
  hosts: [resource],
  assemblies: [nested('repository', 'RepositoryAccess')],
  assemblyLibrary: [{
    id: 'RepositoryAccess', label: 'Shared value access', kind: 'connector', hostRoles: ['processor'],
    inputs: [input('put', 'WriteValue', 'store.write'), input('get', 'ReadValue', 'store.read')],
    outputs: [output('updated', 'Written', 'store.updated'),
      ...outputs.slice(1).map(id => output(id, 'ReadResult', `store.${id}`))],
    instances: [occurrence('store', 'ValueStore', 'processor')], connections: [],
  }],
  workloads: [
    at('lookup-empty', 'repository.get', 'repository.absent', 0),
    at('store-a', 'repository.put', 'repository.updated', 1, 'a'),
    at('lookup-a', 'repository.get', 'repository.valueA', 2),
    at('store-b', 'repository.put', 'repository.updated', 3, 'b'),
    at('lookup-b', 'repository.get', 'repository.valueB', 4),
  ],
  experiment: run,
};

export const connectorExamples = [
  { id: 'batch', label: batch.title, model: batch },
  { id: 'repository', label: repository.title, model: repository },
];

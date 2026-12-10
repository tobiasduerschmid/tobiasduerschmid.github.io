import { blankModel } from './model.mjs';
import { connectorExamples } from './connector-examples.mjs';
import { showCueExamples } from './show-cue-examples.mjs';
import { workflowExamples } from './workflow-examples.mjs';
import { stateExamples } from './state-examples.mjs';
import { serviceExamples } from './service-examples.mjs';
import { variationExamples } from './variation-examples.mjs';
import { availabilityExamples } from './availability-examples.mjs';
import { eventTypeExamples } from './event-type-examples.mjs';

function port(id, event = 'Frame') {
  return { id, event };
}

function outcome(durationMs, emit, probability = 1) {
  return { probability, durationMs, emit };
}

function component(id, input, outputs, outcomes) {
  return { id, inputs: [input], outputs, handlers: [{ input: input.id, outcomes }] };
}

function host(id, { slots = 1, mttfMs = null, mttrMs = null, idleW = 10, activeW = 20, downW = 0 } = {}) {
  return { id, slots, mttfMs, mttrMs, idleW, activeW, downW };
}

function instance(id, type, assignedHost, queue = 16) {
  return { id, type, host: assignedHost, queue };
}

function link(id, from, to, mode = 'queue', delayMs = 0) {
  return { id, from, to, mode, delayMs };
}

/** What a type is for and must know, do or decide, as on a CRC card; the simulation never reads it. */
function responsible(type, purpose, responsibilities) {
  return { ...type, purpose, responsibilities: responsibilities.map(([kind, text]) => ({ kind, text })) };
}

const relay = {
  ...blankModel(), title: 'Interplanetary Relay',
  types: [
    responsible({
      ...component('Receiver', port('receive'), [port('dispatch')], [outcome(0, ['dispatch'])]),
      routes: [{ output: 'dispatch', policy: 'round-robin', telemetry: { kind: 'live' } }],
    }, 'Takes in each frame the antenna picks up and hands it to a decoder.', [
      ['decides', 'which decoder takes each frame'],
      ['does', 'accepts every frame the antenna picks up'],
    ]),
    responsible(component('Decoder', port('decode'), [port('decoded')], [outcome(820, ['decoded'])]),
      'Turns a raw frame from deep space into readable telemetry.', [
        ['knows', 'the coding scheme of the spacecraft'],
        ['does', 'recovers the telemetry each frame carries'],
      ]),
    responsible(component('Forwarder', port('forward'), [port('save'), port('alert', 'Alert')], [
      outcome(0, ['save'], 0.8), outcome(0, ['alert', 'save'], 0.2),
    ]), 'Sends each decoded frame where it is needed.', [
      ['does', 'has every decoded frame archived'],
      ['decides', 'whether a frame needs the attention of operations'],
    ]),
    responsible(component('Archive', port('write'), [port('written')], [outcome(10, ['written'])]),
      'Keeps every decoded frame for later analysis.', [
        ['knows', 'which frames it holds'],
        ['does', 'stores each frame it is given'],
      ]),
    responsible(component('AlertReceiver', port('notify', 'Alert'), [port('delivered', 'Alert')], [
      outcome(50, ['delivered'], 0.9), outcome(1200, ['delivered'], 0.1),
    ]), 'Brings alerts to the operations team.', [
      ['knows', 'which operators are on duty'],
      ['does', 'delivers each alert to an operator'],
    ]),
  ],
  hosts: [host('Antenna', { idleW: 6 }), host('Compute', { slots: 4 }), host('Operations', { slots: 3 })],
  networkLinks: [
    { id: 'ground-ingest', from: 'Antenna', to: 'Compute', latencyMs: 2, bandwidthMbps: 100, bidirectional: true },
    { id: 'operations-feed', from: 'Compute', to: 'Operations', latencyMs: 1, bandwidthMbps: 100, bidirectional: true },
  ],
  eventSizes: { Frame: 50000 },
  instances: [
    instance('receiver', 'Receiver', 'Antenna'),
    ...[1, 2, 3, 4].map(index => instance(`decoder${index}`, 'Decoder', 'Compute')),
    instance('forwarder', 'Forwarder', 'Operations'),
    instance('archive', 'Archive', 'Operations'),
    instance('alerts', 'AlertReceiver', 'Operations'),
  ],
  connections: [
    ...[1, 2, 3, 4].flatMap(index => [
      link(`dispatch${index}`, 'receiver.dispatch', `decoder${index}.decode`, 'dispatch'),
      link(`decoded${index}`, `decoder${index}.decoded`, 'forwarder.forward'),
    ]),
    link('archive-frame', 'forwarder.save', 'archive.write'),
    link('live-alert', 'forwarder.alert', 'alerts.notify', 'queue', 10),
  ],
  workloads: [{
    id: 'contact', target: 'receiver.receive', schedule: 'periodic', startMs: 0,
    intervalMs: 250, untilMs: 20000, completion: 'archive.written', deadlineMs: 1200,
  }],
  experiment: { horizonMs: 23000, replications: 8, seed: 17 },
};

const pipeline = {
  ...blankModel(), title: 'Inspection pipeline',
  types: [component('Stage', port('take', 'Item'), [port('done', 'Item')], [
    outcome(1, ['done'], 0.5), outcome(2, ['done'], 0.5),
  ])],
  hosts: [host('Line', { slots: 2, mttfMs: 9000, mttrMs: 1000 })],
  instances: [instance('inspect', 'Stage', 'Line'), instance('pack', 'Stage', 'Line')],
  connections: [link('inspected', 'inspect.done', 'pack.take')],
  workloads: [{
    id: 'items', target: 'inspect.take', schedule: 'poisson', startMs: 0,
    intervalMs: 100, untilMs: 20000, completion: 'pack.done', deadlineMs: 100,
  }],
  experiment: { horizonMs: 20100, replications: 16, seed: 17 },
};

const workers = Array.from({ length: 8 }, (_, index) => `CheckoutHost${index + 1}`);
const checkoutDevices = [host('GatewayHost'), ...workers.map(id => host(id)), host('InventoryHost', { slots: 2 }),
  host('DatabaseHost'), host('ObserverHost')];
const item = id => port(id, 'CheckoutRequest');
const checkout = {
  ...blankModel(), title: 'Checkout microservices',
  styleClaims: [{ id: 'checkout-services', profile: 'microservice', roles: {
    gateway: ['gateway'], service: ['checkout', 'inventoryRead', 'inventoryReserve'], store: ['database'],
  } }],
  types: [
    {
      ...component('Gateway', item('submit'), [item('route')], [outcome(10, ['route'])]),
      routes: [{ output: 'route', policy: 'least-outstanding', telemetry: { kind: 'blind' } }],
    },
    component('Checkout', item('request'), [item('read'), item('reserve'), item('reply')],
      [outcome(40, ['read', 'reserve', 'reply'])]),
    component('Inventory', item('visit'), [item('store')], [outcome(5, ['store'])]),
    component('Database', item('query'), [item('applied')], [outcome(10, ['applied'])]),
    component('Observer', item('response'), [item('received')], [outcome(0, ['received'])]),
  ],
  hosts: [...checkoutDevices, host('Switch', { idleW: 5, activeW: 5 })],
  networkLinks: checkoutDevices.map(({ id }) => ({
    id: `lan-${id}`, from: id, to: 'Switch', bidirectional: true, latencyMs: 0.02, bandwidthMbps: 100,
  })),
  eventSizes: { CheckoutRequest: 1000 },
  instances: [instance('gateway', 'Gateway', 'GatewayHost', 64), instance('checkout', 'Checkout', workers[0]),
    instance('inventoryRead', 'Inventory', 'InventoryHost'), instance('inventoryReserve', 'Inventory', 'InventoryHost'),
    instance('database', 'Database', 'DatabaseHost', 32), instance('observer', 'Observer', 'ObserverHost', 64)],
  connections: [
    link('checkout-ingress', 'gateway.route', 'checkout.request', 'dispatch'),
    link('read-stock', 'checkout.read', 'inventoryRead.visit', 'call'),
    link('reserve-stock', 'checkout.reserve', 'inventoryReserve.visit', 'call'),
    link('read-db', 'inventoryRead.store', 'database.query', 'call'),
    link('reserve-db', 'inventoryReserve.store', 'database.query', 'call'),
    link('checkout-reply', 'checkout.reply', 'observer.response'),
  ],
  workloads: [{
    id: 'customers', target: 'gateway.submit', schedule: 'poisson', startMs: 0,
    intervalMs: 100, untilMs: 8000, completion: 'observer.received', deadlineMs: 200,
    assertions: [{ output: 'database.applied', count: 2, withinMs: 200 }],
  }],
  experiment: { horizonMs: 9400, observationStartMs: 1000, observationEndMs: 8000, replications: 4, seed: 17 },
};

const parcel = id => port(id, 'Parcel');
const nested = {
  ...blankModel(), title: 'Nested processing links',
  types: [
    component('Verify', parcel('take'), [parcel('done')], [outcome(3, ['done'], 0.5), outcome(6, ['done'], 0.5)]),
    component('Stamp', parcel('take'), [parcel('done')], [outcome(2, ['done'])]),
  ],
  hosts: [host('physical')],
  connections: [link('between-links', 'left.exit', 'right.entry')],
  workloads: [{
    id: 'parcels', target: 'left.entry', schedule: 'periodic', startMs: 0, intervalMs: 10,
    untilMs: 50, completion: 'right.exit', deadlineMs: 40,
  }],
  experiment: { horizonMs: 120, replications: 4, seed: 17 },
  assemblyLibrary: [
    {
      id: 'Leaf', label: 'Parcel verification', kind: 'component', hostRoles: ['processor'],
      inputs: [{ ...parcel('start'), to: 'work.take' }],
      outputs: [{ ...parcel('finish'), from: 'work.done' }],
      instances: [instance('work', 'Verify', 'processor')], connections: [],
    },
    {
      id: 'Link', label: 'Verify and stamp', kind: 'connector', hostRoles: ['processor'],
      inputs: [{ ...parcel('entry'), to: 'inner.start' }],
      outputs: [{ ...parcel('exit'), from: 'marker.done' }],
      instances: [instance('marker', 'Stamp', 'processor')],
      connections: [link('mark-verified', 'inner.finish', 'marker.take')],
      assemblies: [{ id: 'inner', definition: 'Leaf', hosts: { processor: 'processor' } }],
    },
  ],
  assemblies: ['left', 'right'].map(id => ({ id, definition: 'Link', hosts: { processor: 'physical' } })),
  styleClaims: ['left', 'right'].map(id => ({
    id: `pipeline-${id}`, inAssembly: id, profile: 'pipes-and-filters',
    roles: { filter: ['inner'], sink: ['marker'] },
  })),
};

const noticePort = id => port(id, 'Notice');
const notifications = {
  ...blankModel(), title: 'Notification channel',
  types: [
    component('Publisher', noticePort('post'), [noticePort('sent')], [outcome(2, ['sent'])]),
    component('Subscriber', noticePort('receive'), [noticePort('displayed')], [outcome(1, ['displayed'])]),
  ],
  hosts: [host('MessageHost', { slots: 4 })],
  instances: [instance('publisher', 'Publisher', 'MessageHost'),
    ...['console', 'alerts', 'digest'].map(id => instance(id, 'Subscriber', 'MessageHost'))],
  connectorTypes: [{ id: 'NoticeChannel', kind: 'publish-subscribe', roles: [
    { id: 'publish', direction: 'input', event: 'Notice' }, { id: 'deliver', direction: 'output', event: 'Notice' },
  ], settings: { delayMs: 3 } }],
  connectorInstances: [{ id: 'notifications', type: 'NoticeChannel', attachments: [
    { role: 'publish', endpoint: 'publisher.sent' }, { role: 'deliver', endpoint: 'console.receive' },
    { role: 'deliver', endpoint: 'alerts.receive', match: 'urgent' }, { role: 'deliver', endpoint: 'digest.receive', match: 'daily' },
  ] }],
  workloads: [{ id: 'urgent-notice', target: 'publisher.post', requestClass: 'urgent', schedule: 'once', startMs: 0,
    intervalMs: null, untilMs: null, completion: 'console.displayed', deadlineMs: 6,
    assertions: [{ output: 'alerts.displayed', count: 1 }, { output: 'digest.displayed', count: 0 }] }],
  experiment: { horizonMs: 10, replications: 1, seed: 7 },
};

const uplink = {
  ...blankModel(), title: 'Two-device uplink',
  types: [
    component('Sender', port('offer'), [port('send')], [outcome(0, ['send'])]),
    component('Receiver', port('receive'), [port('stored')], [outcome(4, ['stored'])]),
  ],
  hosts: [host('Edge'), host('Core')],
  instances: [instance('sender', 'Sender', 'Edge'), instance('receiver', 'Receiver', 'Core')],
  connections: [link('forward', 'sender.send', 'receiver.receive')],
  networkLinks: [{ id: 'uplink', from: 'Edge', to: 'Core', latencyMs: 5, bandwidthMbps: 1 }],
  eventSizes: { Frame: 1000 },
  workloads: [{
    id: 'frames', target: 'sender.offer', completion: 'receiver.stored', deadlineMs: 25,
    schedule: 'periodic', startMs: 0, intervalMs: 1, untilMs: 2,
  }],
  experiment: { horizonMs: 32, replications: 1, seed: 17 },
};

export const studioExamples = [
  { id: 'relay', label: relay.title, model: relay },
  { id: 'pipeline', label: pipeline.title, model: pipeline },
  { id: 'checkout', label: checkout.title, model: checkout },
  { id: 'nested', label: nested.title, model: nested },
  { id: 'notifications', label: notifications.title, model: notifications },
  { id: 'network', label: 'Two-device uplink', model: uplink },
  ...connectorExamples,
  ...showCueExamples,
  ...workflowExamples,
  ...stateExamples,
  ...serviceExamples,
  ...variationExamples,
  ...availabilityExamples,
  ...eventTypeExamples,
];

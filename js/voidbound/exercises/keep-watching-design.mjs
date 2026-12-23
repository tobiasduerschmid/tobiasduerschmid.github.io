// Keep Watching the Star's architecture: the readings as the crew wired them, the named designs the exercise
// recognises, Kite's patch, and the count of what a third consumer edits. Everything the student reads lives in
// keep-watching.mjs; the measurement lives in measure-stream.mjs.
//
// One collector produces a reading every 50 ms. Two consumers need them: guidance steers by the newest, the archive
// stores every one. The archive recalibrates once, at second 1, for two seconds: a job on the archive, which does
// one job at a time, so readings wait for it in its own waiting place or in whatever connection feeds it.
// Each named design differs only in how readings reach the two consumers:
// - a dispatcher that calls the archive, then guidance, and waits for each reply (as found), or in the other order;
// - a publish–subscribe connection: the collector publishes, each consumer subscribes with a queue of its own;
// - the dispatcher with a message queue of its own for each consumer, dropping the newest reading when full;
// - Kite's broker: queues that make the broker wait when one is full, the archive's of 16 (the control).
import { classifyElements, connectorElements, elementPipeline, evaluateStyleClaim } from '../../architecture-studio/analysis.mjs';
import { attachment, behavior, claim, device, leg, member, offer, when } from '../../architecture-studio/example-constructors.mjs';
import { designDifferences } from '../../architecture-studio/design-differences.mjs';
import { blankModel } from '../../architecture-studio/model.mjs';

export const READING_MS = 50;
export const READINGS_UNTIL_MS = 6000;
export const WINDOW_MS = 200;
export const STALL = Object.freeze({ atMs: 1000, forMs: 2000 });
export const FRESH_LIMIT_MS = 200;
export const ARCHIVE_LIMIT_MS = 5000;
const STORE_MS = 25;
const STEER_MS = 10;
const INBOX = 64;
const SUBSCRIBER_QUEUE = 64;
const CONSUMERS = Object.freeze([
  { id: 'archive', input: 'archive.store', output: 'archive' },
  { id: 'guidance', input: 'guidance.update', output: 'guide' },
]);
const RELAYS = Object.freeze({ dispatcher: 'Dispatcher', broker: 'Broker' });

const relayType = (id, order = ['archive', 'guide']) =>
  behavior(id, { in: 'Reading' }, { archive: 'Reading', guide: 'Reading' }, [when('in', order)]);

function consumerTypes() {
  return [
    behavior('Collector', { tick: 'Clock' }, { out: 'Reading' }, [when('tick', ['out'])]),
    behavior('Archive', { store: 'Reading', recalibrate: 'Stall' }, { stored: 'Stored', resumed: 'Resumed' },
      [when('store', ['stored'], { durationMs: STORE_MS }), when('recalibrate', ['resumed'], { durationMs: STALL.forMs })]),
    behavior('Guidance', { update: 'Reading' }, { steered: 'Steer' }, [when('update', ['steered'], { durationMs: STEER_MS })]),
  ];
}

function workloads() {
  return [
    {
      ...offer('readings', 'collector.tick', 'guidance.steered', 0, FRESH_LIMIT_MS),
      schedule: 'periodic', intervalMs: READING_MS, untilMs: READINGS_UNTIL_MS,
      observations: [{ id: 'stored', output: 'archive.stored', deadlineMs: ARCHIVE_LIMIT_MS }],
    },
    offer('recalibrate', 'archive.recalibrate', 'archive.resumed', STALL.atMs, STALL.forMs + 1000),
  ];
}

const sizedMember = (id, type, queue) => ({ ...member(id, type, 'Ship'), queue });

function shared() {
  return {
    ...blankModel(),
    title: 'Stargazer · Keep Watching the Star',
    hosts: [device('Ship', 4)],
    eventSizes: {},
    workloads: workloads(),
    experiment: { horizonMs: 10000, replications: 1, seed: 17 },
  };
}

/** The dispatcher that calls each consumer in `order` and waits for each reply. */
function callDesign(order) {
  return {
    ...shared(),
    types: [...consumerTypes(), relayType('Dispatcher', order)],
    instances: [sizedMember('collector', 'Collector', 8), sizedMember('dispatcher', 'Dispatcher', INBOX),
      sizedMember('archive', 'Archive', 1), sizedMember('guidance', 'Guidance', 8)],
    connections: [leg('c', 'collector.out', 'dispatcher.in'), leg('a', 'dispatcher.archive', 'archive.store', 'call'),
      leg('g', 'dispatcher.guide', 'guidance.update', 'call')],
    connectorTypes: [],
    connectorInstances: [],
    styleClaims: [claim('call-return', { caller: ['dispatcher'], callee: ['archive', 'guidance'] })],
  };
}

/** The readings as the crew wired them: the dispatcher calls the archive, then guidance. */
export function startingDesign() {
  return callDesign(['archive', 'guide']);
}

/** The dispatcher's calls in the other order: guidance first, then the archive. */
export function reordered() {
  return callDesign(['guide', 'archive']);
}

/** The collector publishes each reading; the archive and guidance subscribe, each with a queue of 64. */
export function publishSubscribe() {
  return {
    ...shared(),
    types: consumerTypes(),
    instances: [sizedMember('collector', 'Collector', 8), sizedMember('archive', 'Archive', SUBSCRIBER_QUEUE),
      sizedMember('guidance', 'Guidance', SUBSCRIBER_QUEUE)],
    connections: [],
    connectorTypes: [{ id: 'Readings', kind: 'publish-subscribe', roles: [
      { id: 'publisher', event: 'Reading', direction: 'input' }, { id: 'subscriber', event: 'Reading', direction: 'output' },
    ] }],
    connectorInstances: [{ id: 'readings', type: 'Readings', attachments: [
      attachment('publisher', 'collector.out'), attachment('subscriber', 'archive.store'), attachment('subscriber', 'guidance.update'),
    ] }],
    // A design the student builds claims its style in the Studio; the claim is theirs to make.
    styleClaims: [],
  };
}

const queueType = (id, capacity, overflow) => ({
  id, kind: 'message-queue', settings: { capacity, overflow },
  roles: [{ id: 'producer', event: 'Reading', direction: 'input' }, { id: 'consumer', event: 'Reading', direction: 'output' }],
});

/**
 * A relay (the dispatcher, or Kite's broker) that hands each consumer its readings through a message queue of its
 * own: `{ archive, guidance }` capacities and what a full queue does, `'drop'` (the newest reading is dropped) or
 * `'block'` (the relay waits).
 */
export function withQueues(_design, { archive = INBOX, guidance = INBOX, overflow = 'drop', relay = 'dispatcher' } = {}) {
  return {
    ...shared(),
    types: [...consumerTypes(), relayType(RELAYS[relay])],
    instances: [sizedMember('collector', 'Collector', 8), sizedMember(relay, RELAYS[relay], INBOX),
      sizedMember('archive', 'Archive', 1), sizedMember('guidance', 'Guidance', 0)],
    connections: [leg('c', 'collector.out', relay + '.in')],
    connectorTypes: [queueType('ArchiveQueue', archive, overflow), queueType('GuidanceQueue', guidance, overflow)],
    connectorInstances: [
      { id: 'toArchive', type: 'ArchiveQueue', attachments: [attachment('producer', relay + '.archive'), attachment('consumer', 'archive.store')] },
      { id: 'toGuidance', type: 'GuidanceQueue', attachments: [attachment('producer', relay + '.guide'), attachment('consumer', 'guidance.update')] },
    ],
    styleClaims: [],
  };
}

/** The dispatcher with a queue of 64 for each consumer that drops the newest reading when full. */
export const dispatcherQueues = design => withQueues(design, { archive: INBOX, guidance: INBOX, overflow: 'drop' });

/**
 * Kite's broker, the control: a broker in front of both consumers whose queues make it wait when one is full, so no
 * reading is dropped, with the archive's queue shrunk to 16. Kite calls it publish–subscribe, and claims that style.
 */
export function waitingBroker(design) {
  const broker = withQueues(design, { archive: 16, guidance: INBOX, overflow: 'block', relay: 'broker' });
  broker.styleClaims = [claim('publish-subscribe', { publisher: ['broker'], channel: ['toArchive', 'toGuidance'], subscriber: ['archive', 'guidance'] })];
  return broker;
}

/**
 * The designs Keep Watching the Star recognises, in the order of its quality impact table. Kite's waiting broker is
 * not among them: it is Guard's patch, and a row for it in Decide would give away what Guard finds.
 */
export const options = Object.freeze([
  { id: 'as-found', build: () => startingDesign() },
  { id: 'reordered', build: () => reordered() },
  { id: 'publish-subscribe', build: () => publishSubscribe() },
  { id: 'dispatcher-queues', build: design => dispatcherQueues(design) },
].map(Object.freeze));

/** The design with the crew's readings, recalibration and experiment, whatever the student did to them. */
export function normalize(design) {
  const { workloads: crew, experiment } = shared();
  return { ...design, workloads: crew, experiment };
}

/**
 * The design as one run takes it: the student's one periodic workload of readings split into windows of 200 ms,
 * because a run holds at most 32 workloads, and each window reports its own worst age.
 */
export function windowed(design) {
  const copy = structuredClone(design);
  const readings = copy.workloads.find(workload => workload.id === 'readings');
  const windows = [];
  for (let atMs = 0; atMs < readings.untilMs; atMs += WINDOW_MS) {
    windows.push({ ...structuredClone(readings), id: 'r' + atMs, startMs: atMs, untilMs: atMs + WINDOW_MS });
  }
  copy.workloads = [...windows, ...copy.workloads.filter(workload => workload !== readings)];
  return copy;
}

// ---------------------------------------------------------------- Recognising a design

// Studio's text editor can reorder object fields while preserving array order (as in dead-air-design.mjs).
function equivalent(left, right) {
  if (left === right) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  const keys = Object.keys(left);
  return Array.isArray(left) === Array.isArray(right) && keys.length === Object.keys(right).length
    && keys.every(key => Object.hasOwn(right, key) && equivalent(left[key], right[key]));
}

const instanceOf = (design, id) => design?.instances?.find(item => item.id === id);
const relayOf = design => Object.keys(RELAYS).map(id => instanceOf(design, id)).find(Boolean) ?? null;

/** How readings reach the consumer at `input`: a call, a publish–subscribe or message-queue connector, or another way. */
function feedOf(design, input) {
  const legs = (design.connections ?? []).filter(item => item.to === input);
  const connectors = (design.connectorInstances ?? []).filter(item => (item.attachments ?? []).some(a => a.endpoint === input));
  if (legs.length + connectors.length !== 1) return { kind: 'other' };
  if (legs.length) return legs[0].mode === 'call' ? { kind: 'call', from: legs[0].from } : { kind: 'other' };
  const [instance] = connectors;
  const type = (design.connectorTypes ?? []).find(item => item.id === instance.type);
  if (!type) return { kind: 'other' };
  const elements = connectorElements(type, instance.settings);
  const kind = classifyElements(elements, type.kind);
  const sender = (instance.attachments ?? []).find(a => ['publisher', 'producer'].includes(a.role))?.endpoint;
  const buffer = elementPipeline(elements).shared;
  return { kind, from: sender, connector: instance.id, capacity: buffer?.capacity ?? null, whenFull: buffer?.whenFull ?? null };
}

/** How readings reach each consumer, by consumer id: what the plan's connections are compared with. */
export function feeds(design) {
  return Object.fromEntries(CONSUMERS.map(consumer => {
    const feed = feedOf(design, consumer.input);
    const queue = instanceOf(design, consumer.id)?.queue ?? null;
    return [consumer.id, { ...feed, consumerQueue: queue }];
  }));
}

const SERVICE_TIMES = 'Keep Watching the Star keeps the collector’s rate, the archive’s recalibration and every service time as Mara measured them.';
const reference = Object.fromEntries(consumerTypes().map(type => [type.id, type]));
const relayKeeps = type => {
  const handler = type?.handlers?.[0];
  const emits = handler?.outcomes?.[0]?.emit ?? [];
  return equivalent(type.inputs, relayType(type.id).inputs) && equivalent(type.outputs, relayType(type.id).outputs)
    && type.handlers.length === 1 && handler.input === 'in' && handler.outcomes.length === 1
    && (handler.outcomes[0].durationMs ?? 0) === 0 && emits.length === 2 && ['archive', 'guide'].every(id => emits.includes(id));
};

// Each part the exercise holds fixed: whether a design keeps it, and the sentence that names it when it does not.
const fixedParts = [
  {
    keeps: design => Array.isArray(design.instances) && ['collector', 'archive', 'guidance'].every(id => instanceOf(design, id)?.type === id[0].toUpperCase() + id.slice(1))
      && design.instances.length === 3 + (relayOf(design) ? 1 : 0)
      && Object.keys(RELAYS).filter(id => instanceOf(design, id)).length <= 1
      && (!relayOf(design) || relayOf(design).type === RELAYS[relayOf(design).id]),
    sentence: 'Keep Watching the Star keeps its parts: the collector, the archive, guidance, and at most one dispatcher between them.',
  },
  {
    keeps: design => Array.isArray(design.types) && Object.values(reference).every(type => equivalent(design.types.find(item => item.id === type.id), type))
      && design.types.filter(type => !reference[type.id]).every(relayKeeps)
      && equivalent(design.workloads, workloads()),
    sentence: SERVICE_TIMES,
  },
  {
    keeps: design => design.hosts?.length === 1 && design.hosts[0].id === 'Ship' && design.hosts[0].slots === 4
      && design.instances.every(item => item.host === 'Ship'),
    sentence: 'Keep Watching the Star keeps every part on the ship’s one computer, with its four lanes.',
  },
  {
    keeps: design => !relayOf(design) || relayOf(design).queue === INBOX,
    sentence: 'Keep Watching the Star keeps the dispatcher’s inbox at 64 readings, as the crew built it.',
  },
  {
    // Where a call or a queue in front of the archive holds the readings, the archive's own waiting place holds one.
    keeps: design => !relayOf(design) || instanceOf(design, 'archive').queue === 1,
    sentence: 'Keep Watching the Star keeps the archive’s own waiting place at one reading, as the crew built it.',
  },
];

const UNNAMED = 'Keep Watching the Star measures designs in which both consumers get their readings the same way: ' +
  'each called by the dispatcher, each through a queue of its own behind the dispatcher, or both as subscribers. ' +
  'Change both consumers’ connections the same way.';

function classify(design) {
  const relay = relayOf(design);
  const { archive, guidance } = feeds(design);
  if (!relay) {
    const published = [archive, guidance].every(feed => feed.kind === 'publish-subscribe' && feed.from === 'collector.out');
    return published && archive.connector === guidance.connector ? 'publish-subscribe' : null;
  }
  const fromCollector = (design.connections ?? []).some(item => item.from === 'collector.out' && item.to === relay.id + '.in' && item.mode !== 'call');
  const fromRelay = archive.from === relay.id + '.archive' && guidance.from === relay.id + '.guide';
  if (!fromCollector || !fromRelay) return null;
  if (archive.kind === 'call' && guidance.kind === 'call' && relay.id === 'dispatcher') {
    const order = design.types.find(type => type.id === relay.type).handlers[0].outcomes[0].emit;
    return order[0] === 'archive' ? 'as-found' : 'reordered';
  }
  // Each consumer behind a queue of its own; the queues' sizes and what a full one does are the design's to choose,
  // and the instrument measures them as they are.
  if (archive.kind === 'message-queue' && guidance.kind === 'message-queue') return 'dispatcher-queues';
  return null;
}

/**
 * Which named option a reported design is. A design that changes a part the exercise holds fixed is no option, and
 * `fixedPart` names that part; a design whose consumers get their readings in two different ways is named too.
 */
export function recognise(design) {
  if (!design || typeof design !== 'object' || !Array.isArray(design.instances)) return { optionId: null, fixedPart: fixedParts[0].sentence };
  const broken = fixedParts.find(part => !part.keeps(design));
  if (broken) return { optionId: null, fixedPart: broken.sentence };
  const optionId = classify(design);
  return optionId ? { optionId } : { optionId: null, fixedPart: UNNAMED };
}

/** Kite's patch: the student's consumers behind a broker that waits when a queue is full, the archive's of 16. */
export function kitePatch(design) {
  return { design: waitingBroker(design), consumers: CONSUMERS.map(consumer => consumer.id) };
}

// ---------------------------------------------------------------- Style claims

/**
 * The design with `profile` claimed for it, the roles read off its parts: what the simple control applies, as the
 * Studio's style claim form would. `'none'` removes the claim.
 */
export function withStyleClaim(design, profile) {
  const copy = structuredClone(design);
  const relay = relayOf(copy);
  const queues = (copy.connectorInstances ?? []).map(item => item.id);
  const consumers = CONSUMERS.map(item => item.id);
  const roles = {
    'call-return': relay ? { caller: [relay.id], callee: consumers } : { caller: ['collector'], callee: consumers },
    'publish-subscribe': { publisher: [relay ? relay.id : 'collector'], channel: queues, subscriber: consumers },
    'asynchronous-messaging': { producer: [relay ? relay.id : 'collector'], queue: queues, consumer: consumers },
  }[profile];
  copy.styleClaims = roles ? [claim(profile, roles)] : [];
  return copy;
}

/** The style the design claims and how many problems the Studio's style check finds, or null with no claim. */
export function claimedStyle(design) {
  const [first] = design?.styleClaims ?? [];
  if (!first) return null;
  let problems;
  try {
    problems = evaluateStyleClaim(design, first).length;
  } catch {
    problems = 1;
  }
  return { profile: first.profile, problems };
}

// ---------------------------------------------------------------- A third consumer

const display = () => behavior('BridgeDisplay', { show: 'Reading' }, { shown: 'Shown' }, [when('show', ['shown'], { durationMs: 5 })]);

/** The design with the bridge display as a third consumer of every reading, added the way the design adds one. */
export function addConsumer(design) {
  const copy = structuredClone(design);
  copy.types.push(display());
  copy.instances.push(sizedMember('display', 'BridgeDisplay', 8));
  const relay = relayOf(copy);
  if (!relay) {
    copy.connectorInstances.find(item => item.id === 'readings')?.attachments.push(attachment('subscriber', 'display.show'));
    return copy;
  }
  const type = copy.types.find(item => item.id === relay.type);
  type.outputs.push({ id: 'display', event: 'Reading' });
  type.handlers[0].outcomes[0].emit.push('display');
  const { archive } = feeds(design);
  if (archive.kind === 'call') copy.connections.push(leg('d', relay.id + '.display', 'display.show', 'call'));
  else {
    const overflow = archive.whenFull === 'block' ? 'block' : 'drop';
    copy.connectorTypes.push(queueType('DisplayQueue', INBOX, overflow));
    copy.connectorInstances.push({ id: 'toDisplay', type: 'DisplayQueue', attachments: [attachment('producer', relay.id + '.display'), attachment('consumer', 'display.show')] });
  }
  return copy;
}

/** The existing component types a third consumer edits, counted from the Studio's comparison of the two designs. */
export function existingComponentsEdited(design) {
  return designDifferences(design, addConsumer(design))
    .filter(item => item.kind === 'types' && item.change === 'changed')
    .map(item => item.id);
}

// The simulated contract of every connector element and every connector kind, as data. The engine's connector tests
// pin each line, and docs/architecture-studio.md prints both tables ("Connector elements", "Connector semantics");
// a test keeps them identical. A catalog kind's meaning is the sentence its elements compose (`describeElements`).
import { isMonitoringKind, namedConnectorProtocols, presetElements } from './analysis.mjs';

const sources = Object.freeze({
  allenGarlan: 'Allen and Garlan 1997, A Formal Basis for Architectural Connection',
  arbab: 'Arbab 2004, Reo: a channel-based coordination model (FIFOn)',
  birrellNelson: 'Birrell and Nelson 1984, Implementing Remote Procedure Calls',
  eugster: 'Eugster et al. 2003, The Many Faces of Publish/Subscribe',
  eipChannel: 'Hohpe and Woolf 2003, Point-to-Point Channel',
  eipCompeting: 'Hohpe and Woolf 2003, Competing Consumers',
  eipPublish: 'Hohpe and Woolf 2003, Publish-Subscribe Channel',
  eipAggregator: 'Hohpe and Woolf 2003, Aggregator',
  eipDispatcher: 'Hohpe and Woolf 2003, Message Dispatcher',
  eipDurable: 'Hohpe and Woolf 2003, Durable Subscriber',
  eipCorrelation: 'Hohpe and Woolf 2003, Correlation Identifier',
  availabilityTactics: 'Bass, Clements and Kazman, Software Architecture in Practice, availability tactics',
  felber: 'Felber, Défago, Guerraoui and Oser 1999, Failure detectors as first class objects',
});

/** One row per element: what it does, its parameters, its formal counterpart, and where that comes from. */
export const connectorElementContracts = Object.freeze({
  join: Object.freeze({
    label: 'Join',
    does: 'Releases one item per original request once every attached branch has arrived; an incomplete set is dropped at the timeout.',
    parameters: 'timeout',
    counterpart: 'Reo join node; the Aggregator’s wait-for-all completeness condition',
    source: `${sources.arbab}; ${sources.eipAggregator}`,
  }),
  buffer: Object.freeze({
    label: 'Buffer',
    does: 'Holds items first in, first out, counting items in transfer: one buffer shared by all receivers, or one per receiver.',
    parameters: 'shared or receiver; capacity; when full: block, drop newest, drop oldest',
    counterpart: 'FIFOn and its lossy variants; a per-receiver buffer is a durable subscription',
    source: `${sources.arbab}; ${sources.eipDurable}`,
  }),
  distribute: Object.freeze({
    label: 'Distribute',
    does: 'Chooses who receives an item: every receiver, every matching subscriber, or one ready receiver in turn.',
    parameters: 'all, matching, one-ready',
    counterpart: 'Reo replicator, filter and exclusive router',
    source: `${sources.arbab}; ${sources.eugster}`,
  }),
  transfer: Object.freeze({
    label: 'Transfer',
    does: 'Adds latency; transfers of different items overlap, and network time is added between hosts.',
    parameters: 'delay',
    counterpart: 'timed channel',
    source: sources.allenGarlan,
  }),
  deliver: Object.freeze({
    label: 'Deliver',
    does: 'Says what happens when a receiver cannot admit an item: drop it, wait until the receiver has room, or ask again at an interval.',
    parameters: 'reject, wait, poll at an interval',
    counterpart: 'LossySync toward the receiver, or a blocking Sync',
    source: sources.arbab,
  }),
  reply: Object.freeze({
    label: 'Reply',
    does: 'Correlates a reply with its request and returns it only to its caller, which waits for it or continues at once.',
    parameters: 'timeout, reply delay, caller waits or continues',
    counterpart: 'request–reply with correlation',
    source: `${sources.birrellNelson}; ${sources.eipCorrelation}`,
  }),
});

const grouped = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });

/** A duration as the rest of the Studio writes it, with a thousands separator: `1,000 ms`. */
export function formatMilliseconds(value) {
  return `${grouped.format(value)} ms`;
}

/** A count with a thousands separator, such as a buffer's capacity. */
export function formatCount(value) {
  return grouped.format(value);
}

const whenFullPhrases = { block: 'blocks the sender', 'drop-newest': 'drops the new item', 'drop-oldest': 'drops its oldest item' };
const distributePhrases = {
  all: 'Every receiver gets its own copy.',
  matching: 'Each matching subscriber gets its own copy.',
  'one-ready': 'One ready receiver, in turn, gets each item.',
};

/**
 * The phrase one element contributes to a connector's meaning sentence. With Reply the item is a request to the callee;
 * with Join, Transfer carries each branch to the join and Distribute addresses the one item released per request.
 */
function elementPhrase(element, { join, reply }) {
  const item = reply ? 'request' : 'item';
  switch (element.element) {
    case 'join':
      return `Each request is released once, when every branch has arrived; an incomplete set is dropped after ${formatMilliseconds(element.timeoutMs)}.`;
    case 'buffer':
      return element.scope === 'shared'
        ? `A shared buffer holds up to ${formatCount(element.capacity)} items, first in, first out, and ${whenFullPhrases[element.whenFull]} when full.`
        : `Each receiver has its own buffer of ${formatCount(element.capacity)} items, which ${whenFullPhrases[element.whenFull]} when full.`;
    case 'distribute':
      if (reply) return 'Each request goes to the callee.';
      if (join) {
        const released = 'Once every branch has arrived, the receiver gets one item for the request';
        return element.to === 'matching' ? `${released} when its subscription matches.` : `${released}.`;
      }
      return distributePhrases[element.to];
    case 'transfer': {
      const subject = join ? 'Each branch' : `The ${item}`;
      return element.delayMs === 0 ? `${subject} arrives without delay.` : `${subject} arrives after ${formatMilliseconds(element.delayMs)}.`;
    }
    case 'deliver':
      if (reply) return 'A callee that cannot admit the request fails the call.';
      if (element.whenBusy === 'reject') return 'A receiver that cannot admit the item drops it.';
      if (element.whenBusy === 'wait') return 'A busy receiver is waited for until it can admit the item.';
      return `A busy receiver is asked again every ${formatMilliseconds(element.retryMs)} until it admits the item.`;
    case 'reply': {
      const delay = element.replyDelayMs ? ` after ${formatMilliseconds(element.replyDelayMs)}` : '';
      const caller = element.callerWaits ? 'The caller waits for the reply.'
        : 'The caller continues at once, and the reply arrives later at its continuation input.';
      return `Each request must be answered within ${formatMilliseconds(element.timeoutMs)}; the matched reply returns only to its caller${delay}. ${caller}`;
    }
    default: return '';
  }
}

/** The meaning of a connector, composed from its elements in pipeline order. */
export function describeElements(elements) {
  const context = { join: elements.some(element => element.element === 'join'), reply: elements.some(element => element.element === 'reply') };
  const phrases = elements.map(element => elementPhrase(element, context));
  if (!elements.some(element => element.element === 'reply')) {
    const blocks = elements.some(element => element.element === 'buffer' && element.whenFull === 'block');
    phrases.push(blocks ? 'The sender continues once the item is accepted.' : 'The sender continues at once.');
  }
  return phrases.join(' ');
}

/**
 * The meaning of a typed connector of `kind` that executes `elements`. A monitoring connector's elements are fixed and
 * its participants are a watchdog and the components it watches, so its meaning is its contract's own sentence.
 */
export function connectorTypeMeaning(kind, elements) {
  return isMonitoringKind(kind) ? connectorContracts[kind].meaning : describeElements(elements);
}

const releasedAtEmission = 'The sender continues at emission; the delay is transfer latency.';
const releasedOnAcceptance = 'The writer continues when the buffer accepts the item: at once unless the buffer is full and blocks.';
const overlapping = 'Transfers overlap; a constant delay keeps the sending order.';

/**
 * Each connector's contract. A typed kind's label is the engine's (the catalog's name) and its meaning is composed
 * from its elements; the three line modes have no elements, so their meaning is written here, next to their contract.
 * The editor shows `meaning` under the Connector type field.
 */
export const connectorContracts = Object.freeze({
  queue: Object.freeze({
    label: 'Queued connection',
    synchronization: releasedAtEmission,
    buffer: 'None in the connection; the receiver’s waiting places hold arrivals.',
    recipients: 'Every connection on the output gets its own copy.',
    order: overlapping,
    loss: 'A receiver that cannot admit the copy rejects it; the sender is not told.',
    failure: 'Nothing returns to the sender.',
    meaning: 'The sender continues without waiting. It does not learn whether the receiver finished.',
    sources: [sources.eipChannel, sources.eugster],
  }),
  call: Object.freeze({
    label: 'Blocking call',
    synchronization: 'The caller holds its instance until the callee settles; the settlement returns over the same delay as the request.',
    buffer: 'None.',
    recipients: 'The first connection on the output.',
    order: 'One outstanding call per caller.',
    loss: 'None: every call settles once, unless a host fails.',
    failure: 'A rejected, aborted or failed callee stops the caller’s handler with status failed and trace event Call failed.',
    meaning: 'The caller waits until the callee finishes. A callee that rejects or fails the call fails the caller’s handler too.',
    sources: [sources.birrellNelson],
  }),
  dispatch: Object.freeze({
    label: 'Dispatch',
    synchronization: releasedAtEmission,
    buffer: 'None.',
    recipients: 'One destination chosen by the routing policy.',
    order: overlapping,
    loss: 'No eligible destination, or a destination that cannot admit, rejects the item.',
    failure: 'Settlement reaches the routing policy only when it asks for feedback.',
    meaning: 'The sender continues without waiting. The output’s routing policy hands each item to one of the receivers.',
    sources: [sources.eipDispatcher],
  }),
  broadcast: Object.freeze({
    label: namedConnectorProtocols.broadcast.label,
    synchronization: releasedAtEmission,
    buffer: 'None.',
    recipients: 'Every attached receiver gets its own copy.',
    order: overlapping,
    loss: 'A receiver that cannot admit its copy drops it; the other copies are unaffected.',
    failure: 'Nothing returns to the sender.',
    meaning: describeElements(presetElements('broadcast')),
    sources: [sources.eugster],
  }),
  'publish-subscribe': Object.freeze({
    label: namedConnectorProtocols['publish-subscribe'].label,
    synchronization: releasedAtEmission,
    buffer: 'None.',
    recipients: 'Every subscriber whose subscription matches the request class, and every subscriber without a match.',
    order: overlapping,
    loss: 'A subscriber that cannot admit its copy drops it.',
    failure: 'Nothing returns to the publisher.',
    meaning: describeElements(presetElements('publish-subscribe')),
    sources: [sources.eugster, sources.eipPublish],
  }),
  pipe: Object.freeze({
    label: namedConnectorProtocols.pipe.label,
    synchronization: releasedOnAcceptance,
    buffer: 'At most capacity items, counting items in transfer; capacity is at least 1.',
    recipients: 'The one reader.',
    order: 'First in, first out.',
    loss: 'None: a full pipe blocks its writer. End of data is not modeled.',
    failure: 'A writer whose host fails while blocked gives up its write.',
    meaning: describeElements(presetElements('pipe')),
    sources: [sources.allenGarlan, sources.arbab],
  }),
  'message-queue': Object.freeze({
    label: namedConnectorProtocols['message-queue'].label,
    synchronization: releasedOnAcceptance,
    buffer: 'At most capacity items, counting items in transfer; capacity is at least 1.',
    recipients: 'The one consumer, which the queue polls after each retry interval.',
    order: 'First in, first out.',
    loss: 'A full queue drops the new message or blocks its producer, by its overflow setting.',
    failure: 'A down consumer leaves messages queued.',
    meaning: describeElements(presetElements('message-queue')),
    sources: [sources.eipChannel, sources.arbab],
  }),
  'competing-queue': Object.freeze({
    label: namedConnectorProtocols['competing-queue'].label,
    synchronization: releasedOnAcceptance,
    buffer: 'At most capacity items, counting items in transfer; capacity is at least 1.',
    recipients: 'Exactly one consumer per item: the next ready consumer in turn. An item binds to a consumer only when it admits it.',
    order: 'Items leave in first-in, first-out order; consumers may finish them in any order.',
    loss: 'A full queue drops the new message or blocks its producer, by its overflow setting.',
    failure: 'A consumer that cannot admit on arrival returns the item to the head and the next ready consumer is tried.',
    meaning: describeElements(presetElements('competing-queue')),
    sources: [sources.eipCompeting, sources.arbab],
  }),
  'correlated-join': Object.freeze({
    label: namedConnectorProtocols['correlated-join'].label,
    synchronization: releasedAtEmission,
    buffer: 'One set of received branches per original request.',
    recipients: 'The one receiver, once per original request.',
    order: 'Releases in completion order.',
    loss: 'A set still incomplete at the timeout is dropped with trace event Join timed out; a release its receiver cannot admit is dropped.',
    failure: 'A receiver host failure forgets the sets it held.',
    meaning: describeElements(presetElements('correlated-join')),
    sources: [sources.eipAggregator],
  }),
  'call-return': Object.freeze({
    label: namedConnectorProtocols['call-return'].label,
    synchronization: 'A blocking caller waits for the matched reply; a nonblocking caller continues.',
    buffer: 'None.',
    recipients: 'The callee, and the matched reply only to its caller.',
    order: 'One outstanding call per blocking caller.',
    loss: 'Every request ends once: reply delivered, failure, or timeout.',
    failure: 'A failure or timeout stops a blocking caller’s handler with status failed; a nonblocking caller gets no continuation.',
    meaning: describeElements(presetElements('call-return')),
    sources: [sources.birrellNelson],
  }),
  // The two monitoring connectors belong to a watchdog, whose Watch element sets the interval and the timeout.
  'ping-echo': Object.freeze({
    label: namedConnectorProtocols['ping-echo'].label,
    synchronization: 'The watchdog continues at once after sending each ping; each watched component answers on its own.',
    buffer: 'None; a ping waits in the watched component’s queue like any request.',
    recipients: 'Every watched component gets each ping; each echo returns only to the watchdog.',
    order: overlapping,
    loss: 'A component that cannot admit the ping drops it; the watchdog is not told and judges the ping at its timeout.',
    failure: 'An echo later than the watchdog’s timeout counts as a missed check, and the watchdog suspects the component.',
    meaning: 'The watchdog continues without waiting. Each watched component answers on its own, and an answer that is later than the watchdog’s timeout counts as missed.',
    sources: [sources.availabilityTactics, sources.felber],
  }),
  heartbeat: Object.freeze({
    label: namedConnectorProtocols.heartbeat.label,
    synchronization: 'Each watched component sends at its Heartbeat routine’s interval and continues at once.',
    buffer: 'None; the watchdog’s Watch element takes in heartbeats without a queue.',
    recipients: 'The one watchdog.',
    order: overlapping,
    loss: 'The watchdog takes in every heartbeat that reaches it; one that does not arrive in time lets its timer run out.',
    failure: 'A component silent for longer than the timeout is suspected. Nothing returns to the sender.',
    meaning: 'Each watched component sends on its own, and the watchdog does not answer.',
    sources: [sources.availabilityTactics, sources.felber],
  }),
});

const elementColumns = [
  ['Element', 'label'], ['What it does', 'does'], ['Parameters', 'parameters'], ['Formal counterpart', 'counterpart'], ['Source', 'source'],
];

const columns = [
  ['Connector', 'label'], ['Synchronization', 'synchronization'], ['Buffer', 'buffer'], ['Recipients', 'recipients'],
  ['Order', 'order'], ['Loss', 'loss'], ['Failure', 'failure'], ['Meaning', 'meaning'], ['Sources', 'sources'],
];

function markdownTable(headings, rows) {
  const cell = value => (Array.isArray(value) ? value.join('; ') : value).replaceAll('|', '\\|');
  return [
    `| ${headings.map(([title]) => title).join(' | ')} |`,
    `| ${headings.map(() => '---').join(' | ')} |`,
    ...rows.map(row => `| ${headings.map(([, key]) => cell(row[key])).join(' | ')} |`),
  ].join('\n');
}

/** The per-kind contract table as Markdown, as printed in docs/architecture-studio.md. */
export function connectorSemanticsTable() {
  return markdownTable(columns, Object.values(connectorContracts));
}

/** The element contract table as Markdown, as printed in docs/architecture-studio.md. */
export function connectorElementsTable() {
  return markdownTable(elementColumns, Object.values(connectorElementContracts));
}

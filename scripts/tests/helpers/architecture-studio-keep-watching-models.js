// Designs shaped like Stargazer's exercise 3 (Keep Watching the Star), for the connector stage's tests: a telescope
// camera, the picture feed, Sophia's archive, Malik's view and the way out, joined by message queues, an event bus with a
// queue of its own for each subscriber, or a blocking call. Every port carries `Picture`.

const host = (id, slots = 4) => ({ id, slots, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 });
const port = id => ({ id, event: 'Picture' });
const component = (id, inputs, outputs, ms = 0) => ({
  id, inputs: inputs.map(port), outputs: outputs.map(port),
  handlers: inputs.map(input => ({ input, outcomes: [{ probability: 1, durationMs: ms, emit: outputs }] })),
});
const roles = [{ id: 'producer', event: 'Picture', direction: 'input' }, { id: 'consumer', event: 'Picture', direction: 'output' }];
const busRoles = [{ id: 'publisher', event: 'Picture', direction: 'input' }, { id: 'subscriber', event: 'Picture', direction: 'output' }];
const callRoles = [
  { id: 'caller', event: 'Picture', direction: 'input', phase: 'request' }, { id: 'callee', event: 'Picture', direction: 'output', phase: 'request' },
  { id: 'response', event: 'Picture', direction: 'input', phase: 'reply' }, { id: 'return', event: 'Picture', direction: 'output', phase: 'reply' },
];
const at = (role, endpoint, extra = {}) => ({ role, endpoint, ...extra });

/**
 * One of the exercise's designs:
 * - 'queues': Sophia's archive and Malik's view each on a message queue of its own (25 and 1 places);
 * - 'bus': Malik on a queue of his own, the archive and the way out on the event bus (queues of 27 and 6);
 * - 'call': the as-found design, a blocking call to each, its reply left out;
 * - 'call-replied': the same with each call's reply stated (the callee's `done` back to the feed's `…Reply`);
 * - 'shared': one queue of 40 read by both (competing consumers);
 * - 'mixed': Malik on a queue of his own (listed first), Sophia's archive alone on the bus, the way out not connected yet;
 * - 'open': a queue with no reader yet and a bus with no subscriber yet, the way out not connected.
 */
function watchDesign(variant = 'bus') {
  const outs = ['toArchive', 'toView', 'toBus'];
  const replied = variant === 'call-replied';
  const types = [
    component('Camera', ['tick'], ['out']), component('Feed', replied ? ['in', 'toArchiveReply', 'toViewReply'] : ['in'], outs, 1),
    component('Archive', ['in'], replied ? ['stored', 'done'] : ['stored'], 40),
    component('View', ['in'], replied ? ['shown', 'done'] : ['shown'], 30), component('WayOut', ['in'], ['done'], 20),
  ];
  const connectorTypes = [
    { id: 'Queue25', kind: 'message-queue', roles, settings: { capacity: 25, overflow: 'drop' } },
    { id: 'Queue1', kind: 'message-queue', roles, settings: { capacity: 1, overflow: 'drop' } },
    { id: 'Shared40', kind: 'competing-queue', roles, settings: { capacity: 40, overflow: 'drop' } },
    // A queue of its own for each subscriber: the bus's receiver buffer, which an attachment may replace.
    { id: 'Bus', kind: 'publish-subscribe', roles: busRoles, elements: [
      { element: 'distribute', to: 'matching' }, { element: 'buffer', scope: 'receiver', capacity: 8, whenFull: 'drop-newest' },
      { element: 'transfer', delayMs: 0 }, { element: 'deliver', whenBusy: 'wait' }] },
    { id: 'Call', kind: 'call-return', roles: callRoles, settings: { blocking: true, timeoutMs: 1000 } },
  ];
  const connectorInstances = {
    queues: [
      { id: 'toArchive', type: 'Queue25', attachments: [at('producer', 'feed.toArchive'), at('consumer', 'archive.in')] },
      { id: 'toView', type: 'Queue1', attachments: [at('producer', 'feed.toView'), at('consumer', 'view.in')] },
    ],
    bus: [
      { id: 'bus', type: 'Bus', attachments: [at('publisher', 'feed.toBus'),
        at('subscriber', 'archive.in', { buffer: { capacity: 27, whenFull: 'drop-newest' } }),
        at('subscriber', 'wayOut.in', { buffer: { capacity: 6, whenFull: 'drop-newest' } })] },
      { id: 'toView', type: 'Queue1', attachments: [at('producer', 'feed.toView'), at('consumer', 'view.in')] },
    ],
    call: [
      { id: 'callArchive', type: 'Call', attachments: [at('caller', 'feed.toArchive'), at('callee', 'archive.in')] },
      { id: 'callView', type: 'Call', attachments: [at('caller', 'feed.toView'), at('callee', 'view.in')] },
    ],
    'call-replied': [
      { id: 'callArchive', type: 'Call', attachments: [at('caller', 'feed.toArchive'), at('callee', 'archive.in'), at('response', 'archive.done'), at('return', 'feed.toArchiveReply')] },
      { id: 'callView', type: 'Call', attachments: [at('caller', 'feed.toView'), at('callee', 'view.in'), at('response', 'view.done'), at('return', 'feed.toViewReply')] },
    ],
    shared: [
      { id: 'shared', type: 'Shared40', attachments: [at('producer', 'feed.toArchive'), at('consumer', 'archive.in'), at('consumer', 'view.in')] },
    ],
    // Kite has named the bus; nobody is on it yet, and the way out is not connected.
    'empty-bus': [
      { id: 'toArchive', type: 'Queue25', attachments: [at('producer', 'feed.toArchive'), at('consumer', 'archive.in')] },
      { id: 'toView', type: 'Queue1', attachments: [at('producer', 'feed.toView'), at('consumer', 'view.in')] },
      { id: 'bus', type: 'Bus', attachments: [at('publisher', 'feed.toBus')] },
    ],
    // The cheapest design: only the newcomer on the bus.
    newcomer: [
      { id: 'toArchive', type: 'Queue25', attachments: [at('producer', 'feed.toArchive'), at('consumer', 'archive.in')] },
      { id: 'toView', type: 'Queue1', attachments: [at('producer', 'feed.toView'), at('consumer', 'view.in')] },
      { id: 'bus', type: 'Bus', attachments: [at('publisher', 'feed.toBus'), at('subscriber', 'wayOut.in', { buffer: { capacity: 6, whenFull: 'drop-newest' } })] },
    ],
    mixed: [
      { id: 'toView', type: 'Queue1', attachments: [at('producer', 'feed.toView'), at('consumer', 'view.in')] },
      { id: 'bus', type: 'Bus', attachments: [at('publisher', 'feed.toBus'), at('subscriber', 'archive.in', { buffer: { capacity: 27, whenFull: 'drop-newest' } })] },
    ],
    open: [
      { id: 'toArchive', type: 'Queue25', attachments: [at('producer', 'feed.toArchive')] },
      { id: 'bus', type: 'Bus', attachments: [at('publisher', 'feed.toBus')] },
      { id: 'toView', type: 'Queue1', attachments: [at('producer', 'feed.toView'), at('consumer', 'view.in')] },
    ],
  }[variant];
  const receivers = ['bus', 'open', 'empty-bus', 'newcomer', 'mixed'].includes(variant) ? ['archive', 'view', 'wayOut'] : ['archive', 'view'];
  return {
    version: 1, title: `Keep watching: ${variant}`,
    types, hosts: [host('Ship', 8)],
    instances: [['camera', 'Camera'], ['feed', 'Feed'], ...receivers.map(id => [id, { archive: 'Archive', view: 'View', wayOut: 'WayOut' }[id]])]
      .map(([id, type]) => ({ id, type, host: 'Ship', queue: 8 })),
    connections: [{ id: 'camera--feed', from: 'camera.out', to: 'feed.in', mode: 'queue', delayMs: 0 }],
    connectorTypes, connectorInstances,
    workloads: [{ id: 'flashes', target: 'camera.tick', schedule: 'periodic', startMs: 0, intervalMs: 800, untilMs: 40000,
      completion: 'view.shown', deadlineMs: 400000 }],
    experiment: { horizonMs: 40500, replications: 1, seed: 1 },
  };
}

/** The stage's pipeline keys for those designs: one row, the camera's; names as the crew says them. */
function watchPipeline(extra = {}) {
  return {
    rows: [{ id: 'flashes', label: 'Flashes', source: 'camera' }],
    names: { camera: 'Telescope camera', feed: 'Picture feed', archive: 'Sophia’s archive', view: 'Malik’s view', wayOut: 'Way out' },
    // «source» and «sink» would cost each card a line: three receivers fit 270 px only without them.
    marks: false,
    ...extra,
  };
}

module.exports = { watchDesign, watchPipeline };

// A design whose uploads arrive as two event types, for the results' tests: 80 % SmallUpload and 20 % LargeUpload
// arrive at a store once a second. The store has a rule for LargeUpload (slow: about half of them miss the 500 ms
// deadline, and 10 % time out) and a rule for any other upload (fast, 2 % time out). It replies Stored or TimedOut to a
// gateway, and only a Stored at the gateway completes a request. Overall about 87 % are on time, above the 80 % target,
// while LargeUpload alone is far below it.
const outcome = (probability, durationMs, reply) => ({ probability, durationMs, emit: ['reply'], emitAs: { reply } });

/** The design; `{ mix: false }` leaves out the arrival mix and the completion type, so a test can set them. */
function uploadTypesDesign({ mix = true } = {}) {
  return {
    version: 1,
    title: 'Upload types',
    eventTypes: [
      { id: 'SmallUpload', parents: ['Upload'] }, { id: 'LargeUpload', parents: ['Upload'] },
      { id: 'Stored', parents: ['Reply'] }, { id: 'Failed', parents: ['Reply'] }, { id: 'TimedOut', parents: ['Failed'] },
    ],
    types: [
      {
        id: 'Store', inputs: [{ id: 'save', event: 'Upload' }], outputs: [{ id: 'reply', event: 'Reply' }],
        handlers: [
          { input: 'save', event: 'LargeUpload', outcomes: [outcome(0.45, 300, 'Stored'), outcome(0.45, 800, 'Stored'), outcome(0.1, 300, 'TimedOut')] },
          { input: 'save', outcomes: [outcome(0.98, 40, 'Stored'), outcome(0.02, 40, 'TimedOut')] },
        ],
      },
      {
        id: 'Gateway', inputs: [{ id: 'result', event: 'Reply' }], outputs: [{ id: 'done', event: 'Reply' }],
        handlers: [{ input: 'result', outcomes: [{ probability: 1, durationMs: 1, emit: ['done'] }] }],
      },
    ],
    instances: [
      { id: 'store', type: 'Store', host: 'machine', queue: 8 },
      { id: 'gateway', type: 'Gateway', host: 'machine', queue: 8 },
    ],
    hosts: [{ id: 'machine', slots: 2, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 }],
    connections: [{ id: 'replies', from: 'store.reply', to: 'gateway.result', mode: 'queue', delayMs: 0 }],
    workloads: [{
      id: 'uploads', target: 'store.save', schedule: 'periodic', startMs: 0, intervalMs: 1000, untilMs: 60000,
      completion: 'gateway.done', deadlineMs: 500, onTimeTarget: 0.8,
      ...(mix && { mix: [{ event: 'SmallUpload', share: 0.8 }, { event: 'LargeUpload', share: 0.2 }], completionEvent: 'Stored' }),
    }],
    experiment: { horizonMs: 61000, replications: 8, seed: 1 },
  };
}

module.exports = { uploadTypesDesign };

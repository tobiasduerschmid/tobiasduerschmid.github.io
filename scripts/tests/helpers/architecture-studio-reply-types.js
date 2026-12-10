// A small design with an event type hierarchy, for the editor's tests: a store replies Stored or TimedOut on an
// output that carries Reply, a gateway takes every Reply, and an alarm takes Failed. Stored and Failed are Replies,
// TimedOut is a Failed.
const outcome = (probability, emit, emitAs) => ({ probability, durationMs: 10, emit, ...(emitAs && { emitAs }) });

function replyTypesDesign() {
  return {
    version: 1,
    title: 'Reply types',
    eventTypes: [
      { id: 'Stored', parents: ['Reply'] }, { id: 'Failed', parents: ['Reply'] }, { id: 'TimedOut', parents: ['Failed'] },
    ],
    types: [
      {
        id: 'Store', inputs: [{ id: 'save', event: 'Upload' }], outputs: [{ id: 'reply', event: 'Reply' }],
        handlers: [{ input: 'save', outcomes: [outcome(0.9, ['reply'], { reply: 'Stored' }), outcome(0.1, ['reply'], { reply: 'TimedOut' })] }],
      },
      {
        id: 'Gateway', inputs: [{ id: 'result', event: 'Reply' }], outputs: [{ id: 'done', event: 'Reply' }],
        handlers: [{ input: 'result', outcomes: [outcome(1, ['done'])] }],
      },
      {
        id: 'Alarm', inputs: [{ id: 'failed', event: 'Failed' }, { id: 'late', event: 'TimedOut' }],
        outputs: [{ id: 'raised', event: 'Failed' }, { id: 'timeout', event: 'TimedOut' }],
        handlers: [{ input: 'failed', outcomes: [outcome(1, [])] }, { input: 'late', outcomes: [outcome(1, [])] }],
      },
    ],
    instances: ['store', 'gateway', 'alarm'].map(id => ({ id, type: id[0].toUpperCase() + id.slice(1), host: 'machine', queue: 8 })),
    hosts: [{ id: 'machine', slots: 2, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 }],
    connections: [{ id: 'replies', from: 'store.reply', to: 'gateway.result', mode: 'queue', delayMs: 0 }],
    workloads: [{
      id: 'uploads', target: 'store.save', schedule: 'poisson', startMs: 0, intervalMs: 100, untilMs: 2000,
      completion: 'gateway.done', deadlineMs: 100,
    }],
    experiment: { horizonMs: 2100, replications: 1, seed: 1 },
  };
}

module.exports = { replyTypesDesign };

// The example of event types: photo uploads that keep their kind on every hop. An upload arrives as a SmallUpload or a
// LargeUpload, and the type travels with it, so a large upload is large at every stage: it takes longer on the
// network, at the resizer and at the store, and the store times out on it more often. The store replies Stored or
// TimedOut, and only a Stored at the gateway completes a request; a milestone counts the failures. Overall the
// workload meets its on-time target, while large uploads alone miss it.
import { behavior, device, example, leg, member, when } from './example-constructors.mjs';

/** An outcome of the store: after `durationMs`, it replies as `reply`. */
const replies = (probability, durationMs, reply) => ({ probability, durationMs, emit: ['reply'], emitAs: { reply } });

const uploads = example('uploads', 'Photo uploads · event types', {
  eventTypes: [
    { id: 'SmallUpload', parents: ['Upload'] },
    { id: 'LargeUpload', parents: ['Upload'] },
    { id: 'Stored', parents: ['Reply'] },
    { id: 'Failed', parents: ['Reply'] },
    { id: 'TimedOut', parents: ['Failed'] },
  ],
  types: [
    behavior('Gateway', { upload: 'Upload', answer: 'Reply' }, { forward: 'Upload', done: 'Reply' }, [
      when('upload', ['forward'], { durationMs: 2 }),
      when('answer', ['done'], { durationMs: 1 }),
    ]),
    behavior('Resizer', { photo: 'Upload' }, { resized: 'Upload' }, [
      { ...when('photo', ['resized'], { durationMs: 240 }), event: 'LargeUpload' },
      when('photo', ['resized'], { durationMs: 30 }),
    ]),
    behavior('Store', { save: 'Upload' }, { reply: 'Reply' }, [
      { input: 'save', event: 'LargeUpload', outcomes: [replies(0.85, 160, 'Stored'), replies(0.15, 1000, 'TimedOut')] },
      { input: 'save', outcomes: [replies(0.98, 25, 'Stored'), replies(0.02, 1000, 'TimedOut')] },
    ]),
  ],
  hosts: [device('Edge', 1), device('Worker', 2)],
  instances: [member('gateway', 'Gateway', 'Edge'), member('resizer', 'Resizer', 'Worker'), member('store', 'Store', 'Worker')],
  connections: [
    leg('send', 'gateway.forward', 'resizer.photo'),
    leg('save', 'resizer.resized', 'store.save'),
    leg('answer', 'store.reply', 'gateway.answer'),
  ],
  eventSizes: { Upload: 200000, LargeUpload: 5000000, Reply: 500 },
  workloads: [{
    id: 'uploads', target: 'gateway.upload', completion: 'gateway.done', completionEvent: 'Stored',
    deadlineMs: 1000, onTimeTarget: 0.85, schedule: 'poisson', startMs: 0, intervalMs: 500, untilMs: null,
    mix: [{ event: 'SmallUpload', share: 0.8 }, { event: 'LargeUpload', share: 0.2 }],
    observations: [{ id: 'failed', output: 'gateway.done', event: 'Failed' }],
  }],
  experiment: { horizonMs: 60000, replications: 10, seed: 17 },
}, 60000);

export const eventTypeExamples = [uploads];

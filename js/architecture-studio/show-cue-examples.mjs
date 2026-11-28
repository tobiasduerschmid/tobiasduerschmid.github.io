import { blankModel } from './model.mjs';

const port = (id, event) => ({ id, event });
const action = (input, emit, durationMs = 0, requestClass) => ({
  input, ...(requestClass && { requestClass }),
  outcomes: [{ probability: 1, durationMs, emit }],
});
const host = id => ({ id, slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 });
const member = (id, type, host) => ({ id, type, host, queue: 12 });
const subscriber = (id, output, event, duration) => ({
  id, inputs: [port('cue', 'Cue')], outputs: [port(output, event)],
  handlers: [action('cue', [output], duration)],
});
const role = (id, direction, event, phase) => ({ id, direction, event, ...(phase && { phase }) });
const attachment = (role, endpoint, match) => ({ role, endpoint, ...(match && { match }) });

const display = subscriber('StageDisplay', 'displayed', 'DisplayReply', 20);
const archive = subscriber('ShowArchive', 'recorded', 'ArchiveReply', 120);
const syncDesk = {
  id: 'CallCueDesk',
  inputs: [port('offer', 'Cue'), port('displayReply', 'DisplayReply'), port('archiveReply', 'ArchiveReply')],
  outputs: [port('show', 'Cue'), port('record', 'Cue'), port('confirmed', 'DeskSignal')],
  handlers: [
    action('offer', ['show'], 0, 'stage'),
    action('offer', ['record'], 0, 'operator'),
    action('displayReply', ['record']),
    action('archiveReply', ['confirmed']),
  ],
};
const eventDesk = {
  id: 'EventCueDesk', inputs: [port('offer', 'Cue')], outputs: [port('publish', 'Cue'), port('accepted', 'DeskSignal')],
  handlers: [action('offer', ['publish', 'accepted'])],
};
const timing = { horizonMs: 1200, observationStartMs: 0, observationEndMs: 900, replications: 1, seed: 17 };

function workload(id, requestClass, startMs, deskSignal) {
  return {
    id, target: 'desk.offer', requestClass, startMs, intervalMs: 60, untilMs: startMs + 180,
    schedule: 'periodic', completion: 'archive.recorded', deadlineMs: 700,
    assertions: [{ output: 'archive.recorded', count: 1 }],
    observations: [
      { id: 'display', output: 'display.displayed', deadlineMs: 80, requestClasses: ['stage'] },
      { id: 'archive', output: 'archive.recorded', deadlineMs: 700 },
      { id: deskSignal, output: `desk.${deskSignal}`, deadlineMs: 900 },
    ],
  };
}

function design(title, deskType, deskSignal, connectorTypes, connectorInstances) {
  return {
    ...blankModel(),
    title, types: [deskType, display, archive],
    hosts: ['DeskDevice', 'StageDevice', 'ArchiveDevice'].map(host),
    networkLinks: [
      { id: 'stage-line', from: 'DeskDevice', to: 'StageDevice', bidirectional: true, latencyMs: 0.001, bandwidthMbps: 1000 },
      { id: 'archive-line', from: 'DeskDevice', to: 'ArchiveDevice', bidirectional: true, latencyMs: 0.001, bandwidthMbps: 1000 },
    ],
    eventSizes: { Cue: 64, DisplayReply: 64, ArchiveReply: 64 },
    instances: [member('desk', deskType.id, 'DeskDevice'), member('display', display.id, 'StageDevice'),
      member('archive', archive.id, 'ArchiveDevice')],
    workloads: [workload('stage-cues', 'stage', 0, deskSignal), workload('operator-notes', 'operator', 30, deskSignal)],
    experiment: timing, connectorTypes, connectorInstances,
  };
}

function call(id, type, participant, request, reply, completion, replyEvent) {
  return {
    type: {
      id: type, kind: 'call-return',
      roles: [
        role('caller', 'input', 'Cue', 'request'), role('callee', 'output', 'Cue', 'request'),
        role('reply', 'input', replyEvent, 'reply'), role('return', 'output', replyEvent, 'reply'),
      ],
      settings: { delayMs: 0, replyDelayMs: 0, timeoutMs: 1000, blocking: true },
    },
    connector: { id, type, attachments: [
      attachment('caller', `desk.${request}`), attachment('callee', `${participant}.cue`),
      attachment('reply', `${participant}.${completion}`), attachment('return', `desk.${reply}`),
    ] },
  };
}

const calls = [
  call('display-call', 'ShowCueCall', 'display', 'show', 'displayReply', 'displayed', 'DisplayReply'),
  call('archive-call', 'RecordCueCall', 'archive', 'record', 'archiveReply', 'recorded', 'ArchiveReply'),
];
const sync = design('Concert cues · call–return', syncDesk, 'confirmed',
  calls.map(specification => specification.type), calls.map(specification => specification.connector));

const channel = {
  id: 'ShowCueBus', kind: 'publish-subscribe',
  roles: [role('publisher', 'input', 'Cue'), role('subscriber', 'output', 'Cue')],
  settings: { delayMs: 0 },
};
const events = {
  ...design('Concert cues · publish–subscribe', eventDesk, 'accepted', [channel], [{
    id: 'show-cue-bus', type: channel.id, attachments: [
      attachment('publisher', 'desk.publish'),
      attachment('subscriber', 'display.cue', 'stage'),
      attachment('subscriber', 'archive.cue'),
    ],
  }]),
  styleClaims: [{ id: 'cue-distribution', profile: 'publish-subscribe',
    roles: { publisher: ['desk'], channel: ['show-cue-bus'], subscriber: ['display', 'archive'] } }],
};

export const showCueExamples = [
  { id: 'show-cue-call', label: sync.title, model: sync },
  { id: 'show-cue-events', label: events.title, model: events },
];

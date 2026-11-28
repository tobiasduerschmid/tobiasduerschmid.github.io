import { blankModel } from './model.mjs';

/** Shorthand for authored records. Each example exports a normal, editable Studio model. */
export function device(id, slots = 4) {
  return { id, slots, idleW: 4, activeW: 6, downW: 0, mttfMs: null, mttrMs: null };
}

export function member(id, type, host = 'Studio') {
  return { id, type, host, queue: 8 };
}

export function behavior(id, inputs, outputs, handlers, states) {
  const ports = entries => Object.entries(entries).map(([id, event]) => ({ id, event }));
  return { id, inputs: ports(inputs), outputs: ports(outputs), handlers,
    ...(states && { states, initialState: states[0] }) };
}

export function when(input, emit = [], { durationMs = 0, state, requestClass, nextState, timers } = {}) {
  return { input, ...(state && { state }), ...(requestClass && { requestClass }),
    outcomes: [{ probability: 1, durationMs, emit, ...(nextState && { nextState }), ...(timers && { timers }) }] };
}

export function leg(id, from, to, mode = 'queue') {
  return { id, from, to, mode, delayMs: 0 };
}

export function channel(id, kind, event, input, output, settings) {
  return { id, kind, roles: [{ id: input, event, direction: 'input' }, { id: output, event, direction: 'output' }],
    ...(settings && { settings }) };
}

export function attachment(role, endpoint) {
  return { role, endpoint };
}

export function callProtocol(id, requestEvent, replyEvent, { blocking = true, timeoutMs = 20 } = {}) {
  return { id, kind: 'call-return', settings: { blocking, timeoutMs },
    roles: [
      { id: 'caller', event: requestEvent, direction: 'input', phase: 'request' },
      { id: 'callee', event: requestEvent, direction: 'output', phase: 'request' },
      { id: 'response', event: replyEvent, direction: 'input', phase: 'reply' },
      { id: 'return', event: replyEvent, direction: 'output', phase: 'reply' },
    ] };
}

export function call(id, type, caller, callee, response, continuation) {
  return { id, type, attachments: [attachment('caller', caller), attachment('callee', callee),
    attachment('response', response), attachment('return', continuation)] };
}

export function offer(id, target, completion, startMs, deadlineMs, requestClass) {
  return { id, target, completion, startMs, deadlineMs, schedule: 'once', intervalMs: null, untilMs: null,
    ...(requestClass && { requestClass }) };
}

export function claim(profile, roles) {
  return { id: profile, profile, roles };
}

export function example(id, title, model, horizonMs = 50) {
  return { id, label: title, model: { ...blankModel(), title, hosts: [device('Studio')],
    experiment: { horizonMs, replications: 1, seed: 17 }, ...model } };
}

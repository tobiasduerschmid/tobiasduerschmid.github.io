import { createLoadBalancerType } from './analysis.mjs';
import { unusedId } from './diagram-edit-utils.mjs';
import { monitoringEvents } from './model.mjs';

/*
 * Starting points for a new component type. Each kind is a working type a student can place and run at
 * once, then adjust in Properties or in its behavior view. The processor is what New component creates.
 */

const serviceTimeMs = 10;
const event = id => ({ id, event: 'Event' });
const outcome = (emit, probability = 1) => ({ probability, durationMs: serviceTimeMs, emit });
const handler = (input, ...outcomes) => ({ input, outcomes });
// A watchdog's Watch sends and takes in its monitoring messages itself, so its ports need no handler (spec section 2).
const watchdog = (method, timeoutMs, ports) => ({ ...ports, handlers: [],
  watch: { method, intervalMs: 1000, timeoutMs, onFailure: 'restart', ...(ports.outputs.length && { output: ports.outputs[0].id }),
    input: ports.inputs[0].id } });

const kinds = [
  {
    id: 'processor', label: 'Processor', prefix: 'Component',
    describe: 'Receives an event, works on it for 10 ms and sends it on.',
    build: id => ({ id, inputs: [event('receive')], outputs: [event('send')], handlers: [handler('receive', outcome(['send']))] }),
  },
  {
    id: 'sink', label: 'Sink', prefix: 'Sink',
    describe: 'Receives an event and ends its path after 10 ms of work.',
    build: id => ({ id, inputs: [event('receive')], outputs: [], handlers: [handler('receive', outcome([]))] }),
  },
  {
    id: 'splitter', label: 'Splitter', prefix: 'Splitter',
    describe: 'Sends a copy of every event to both of its outputs.',
    build: id => ({ id, inputs: [event('receive')], outputs: [event('first'), event('second')],
      handlers: [handler('receive', outcome(['first', 'second']))] }),
  },
  {
    id: 'router', label: 'Router', prefix: 'Router',
    describe: 'Sends each event to one of its two outputs, with equal chance.',
    build: id => ({ id, inputs: [event('receive')], outputs: [event('first'), event('second')],
      handlers: [handler('receive', outcome(['first'], 0.5), outcome(['second'], 0.5))] }),
  },
  {
    id: 'service', label: 'Request–reply service', prefix: 'Service',
    describe: 'Answers each Request event with a Reply event.',
    build: id => ({ id, inputs: [{ id: 'request', event: 'Request' }], outputs: [{ id: 'reply', event: 'Reply' }],
      handlers: [handler('request', outcome(['reply']))] }),
  },
  {
    id: 'balancer', label: 'Load balancer', prefix: 'Balancer',
    describe: 'Passes each event to the next of the components it connects to, in turn.',
    build: id => createLoadBalancerType({ id, event: 'Event', policy: 'round-robin' }),
  },
  {
    id: 'ping-echo-watchdog', label: 'Ping/echo watchdog', prefix: 'PingEchoWatchdog',
    describe: 'Pings the components it watches every interval and restarts one that does not answer in time.',
    build: id => ({ id, ...watchdog('ping-echo', 200, {
      inputs: [{ id: 'echo', event: monitoringEvents.echo }], outputs: [{ id: 'ping', event: monitoringEvents.ping }] }) }),
  },
  {
    id: 'heartbeat-watchdog', label: 'Heartbeat watchdog', prefix: 'HeartbeatWatchdog',
    describe: 'Expects a heartbeat from every component it watches and restarts one that stays silent too long.',
    build: id => ({ id, ...watchdog('heartbeat', 2000, { inputs: [{ id: 'heartbeat', event: monitoringEvents.heartbeat }], outputs: [] }) }),
  },
];

/** The kinds a palette offers, in order: the processor first, as New component creates it. */
export const componentKinds = kinds.map(({ id, label, describe }) => ({ id, label, describe }));

/** Whether the kind makes a watchdog, which the Availability view offers instead of the Architecture view. */
export const isWatchdogKind = kindId => kindId === 'ping-echo-watchdog' || kindId === 'heartbeat-watchdog';

/** Append a new component type of the given kind to the design and return it. */
export function createComponentKind(model, kindId) {
  const kind = kinds.find(item => item.id === kindId);
  if (!kind) throw new Error('Choose a component kind from the palette.');
  const type = kind.build(unusedId(kind.prefix, model.types.map(item => item.id)));
  model.types.push(type);
  return type;
}

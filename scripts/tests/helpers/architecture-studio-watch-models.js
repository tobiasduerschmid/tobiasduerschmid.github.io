// A small design with one watchdog and one watched component, for the watchdog unit tests.

const monitoringRoles = {
  'ping-echo': [
    { id: 'watchdog', direction: 'input', event: 'Ping', phase: 'request' },
    { id: 'monitored', direction: 'output', event: 'Ping', phase: 'request' },
    { id: 'answer', direction: 'input', event: 'Echo', phase: 'reply' },
    { id: 'report', direction: 'output', event: 'Echo', phase: 'reply' },
  ],
  heartbeat: [
    { id: 'monitored', direction: 'input', event: 'Heartbeat' },
    { id: 'watchdog', direction: 'output', event: 'Heartbeat' },
  ],
};

function watchdogType(method, watch) {
  if (method === 'ping-echo') {
    return { id: 'PingEchoWatchdog', inputs: [{ id: 'echo', event: 'Echo' }], outputs: [{ id: 'ping', event: 'Ping' }], handlers: [],
      watch: { method, ...watch, output: 'ping', input: 'echo' } };
  }
  return { id: 'HeartbeatWatchdog', inputs: [{ id: 'heartbeat', event: 'Heartbeat' }], outputs: [], handlers: [],
    watch: { method, ...watch, input: 'heartbeat' } };
}

function workerType(method, echoMs) {
  const work = { input: 'receive', outcomes: [{ probability: 1, durationMs: 10, emit: ['send'] }] };
  if (method === 'ping-echo') {
    return { id: 'Worker', inputs: [{ id: 'receive', event: 'Job' }, { id: 'ping', event: 'Ping' }],
      outputs: [{ id: 'send', event: 'Job' }, { id: 'echo', event: 'Echo' }],
      handlers: [work, { input: 'ping', outcomes: [{ probability: 1, durationMs: echoMs, emit: ['echo'] }] }] };
  }
  return { id: 'Worker', inputs: [{ id: 'receive', event: 'Job' }],
    outputs: [{ id: 'send', event: 'Job' }, { id: 'heartbeat', event: 'Heartbeat' }],
    handlers: [work], heartbeats: [{ output: 'heartbeat' }] };
}

function monitoringConnector(method, { delayMs, replyDelayMs }) {
  if (method === 'ping-echo') {
    return { id: 'watch', type: 'PingEcho', settings: { delayMs, replyDelayMs }, attachments: [
      { role: 'watchdog', endpoint: 'monitor.ping' }, { role: 'monitored', endpoint: 'worker.ping' },
      { role: 'answer', endpoint: 'worker.echo' }, { role: 'report', endpoint: 'monitor.echo' },
    ] };
  }
  return { id: 'watch', type: 'Heartbeat', settings: { delayMs }, attachments: [
    { role: 'monitored', endpoint: 'worker.heartbeat' }, { role: 'watchdog', endpoint: 'monitor.heartbeat' },
  ] };
}

const steadyHost = id => ({ id, slots: 2, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 });

/**
 * One host `Machine` that never fails, a watchdog `monitor`, a component `worker` of type `Worker` (input `receive`,
 * output `send`, 10 ms of work, plus the monitoring ports), and the monitoring connector `watch`.
 * `monitorHost: { mttfMs, mttrMs }` or `link: { latencyMs }` put `monitor` on a second host `Monitor`, joined to
 * `Machine` by a 1000 Mbps link with that latency.
 */
function watchedDesign({
  method = 'ping-echo', intervalMs = 1000, timeoutMs, onFailure = 'restart', delayMs = 10, replyDelayMs = 10, echoMs = 5,
  mttfMs = null, startupMs = 0, horizonMs = 10500, replications = 1, seed = 1, workload = false, monitorHost = null, link = null,
} = {}) {
  const timeout = timeoutMs ?? (method === 'ping-echo' ? 200 : 2000);
  const separate = monitorHost !== null || link !== null;
  const hosts = [steadyHost('Machine')];
  if (separate) hosts.push({ ...steadyHost('Monitor'), mttfMs: monitorHost?.mttfMs ?? null, mttrMs: monitorHost?.mttrMs ?? null });
  return {
    version: 1,
    title: 'Watched worker',
    types: [workerType(method, echoMs), watchdogType(method, { intervalMs, timeoutMs: timeout, onFailure })],
    instances: [
      { id: 'monitor', type: method === 'ping-echo' ? 'PingEchoWatchdog' : 'HeartbeatWatchdog', host: separate ? 'Monitor' : 'Machine', queue: 8 },
      { id: 'worker', type: 'Worker', host: 'Machine', queue: 8, ...(mttfMs !== null && { mttfMs }), ...(startupMs !== 0 && { startupMs }) },
    ],
    hosts,
    connections: [],
    ...(separate && { networkLinks: [
      { id: 'wire', from: 'Monitor', to: 'Machine', latencyMs: link?.latencyMs ?? 0, bandwidthMbps: 1000, bidirectional: true },
    ] }),
    eventSizes: { Ping: 128, Echo: 128, Heartbeat: 128 },
    connectorTypes: [{ id: method === 'ping-echo' ? 'PingEcho' : 'Heartbeat', kind: method, roles: monitoringRoles[method] }],
    connectorInstances: [monitoringConnector(method, { delayMs, replyDelayMs })],
    workloads: workload ? [{ id: 'jobs', target: 'worker.receive', schedule: 'periodic', startMs: 50, intervalMs: 100, untilMs: null,
      completion: 'worker.send', deadlineMs: 1000 }] : [],
    experiment: { horizonMs, replications, seed },
  };
}

/**
 * A watched worker behind a gate (`gate`, on `Machine`) whose queued connection `handoff` is the ingress that
 * Replicate and distribute distributes. `options` go to `watchedDesign`; by default the worker crashes about every 5 s.
 */
function gatedDesign(options = {}) {
  const design = watchedDesign({ mttfMs: 5000, startupMs: 300, workload: true, horizonMs: 600000, ...options });
  design.hosts[0].slots = 4;
  design.types.push({ id: 'Gate', inputs: [{ id: 'receive', event: 'Job' }], outputs: [{ id: 'send', event: 'Job' }],
    handlers: [{ input: 'receive', outcomes: [{ probability: 1, durationMs: 1, emit: ['send'] }] }] });
  design.instances.push({ id: 'gate', type: 'Gate', host: 'Machine', queue: 8 });
  design.connections.push({ id: 'handoff', from: 'gate.send', to: 'worker.receive', mode: 'queue', delayMs: 0 });
  design.workloads[0].target = 'gate.receive';
  return design;
}

module.exports = { gatedDesign, watchedDesign };

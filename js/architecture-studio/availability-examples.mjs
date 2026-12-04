import { behavior, device, example, member, when } from './example-constructors.mjs';

// Availability tactics as runnable designs. A component crashes now and then, and a watchdog notices it and restarts it.

/**
 * A worker that crashes about every 20 s and takes 1 s to start, under a steady stream of jobs. A ping/echo watchdog on
 * a second host pings it every second, waits 200 ms for the echo, and restarts it after a missed check. The worker's
 * ping input, echo output and echo handler are what connecting a watchdog creates.
 */
const watchedWorker = example('watched-worker', 'Watched worker · ping/echo and restart', {
  types: [
    behavior('Worker', { receive: 'Job', ping: 'Ping' }, { done: 'Job', echo: 'Echo' }, [
      when('receive', ['done'], { durationMs: 20 }), when('ping', ['echo']),
    ]),
    { ...behavior('PingEchoWatchdog', { echo: 'Echo' }, { ping: 'Ping' }, []),
      watch: { method: 'ping-echo', intervalMs: 1000, timeoutMs: 200, onFailure: 'restart', output: 'ping', input: 'echo' } },
  ],
  hosts: [device('Server', 2), device('Supervisor', 1)],
  networkLinks: [{ id: 'lan', from: 'Supervisor', to: 'Server', latencyMs: 1, bandwidthMbps: 100, bidirectional: true }],
  eventSizes: { Ping: 128, Echo: 128 },
  instances: [{ ...member('worker', 'Worker', 'Server'), mttfMs: 20000, startupMs: 1000 }, member('monitor', 'PingEchoWatchdog', 'Supervisor')],
  connectorTypes: [{ id: 'PingEcho', kind: 'ping-echo', roles: [
    { id: 'watchdog', direction: 'input', event: 'Ping', phase: 'request' },
    { id: 'monitored', direction: 'output', event: 'Ping', phase: 'request' },
    { id: 'answer', direction: 'input', event: 'Echo', phase: 'reply' },
    { id: 'report', direction: 'output', event: 'Echo', phase: 'reply' },
  ] }],
  connectorInstances: [{ id: 'watch', type: 'PingEcho', attachments: [
    { role: 'watchdog', endpoint: 'monitor.ping' }, { role: 'report', endpoint: 'monitor.echo' },
    { role: 'monitored', endpoint: 'worker.ping' }, { role: 'answer', endpoint: 'worker.echo' },
  ] }],
  workloads: [{ id: 'jobs', target: 'worker.receive', completion: 'worker.done', schedule: 'periodic', startMs: 0, intervalMs: 100,
    untilMs: null, deadlineMs: 1000 }],
}, 120000);

export const availabilityExamples = [watchedWorker];

// Contract tests of the TypeScript framework's watchdogs: the same cases as the Python framework's test_watchdogs.py.
// The Watch of each watchdog must keep what docs/architecture-studio.md states under "What a watchdog does", which is
// what the engine's watchdog runtime does. Time is the platform's clock: here a clock the test advances by hand, so
// that no case depends on how fast the machine runs. The monitoring connectors are checked with real components.
// Run with `npm run check:architecture-studio-code`.
import assert from 'node:assert/strict';
import test from 'node:test';
import { loadFramework } from './load-framework.mjs';

const { Component, Heartbeat, HeartbeatWatchdog, Output, PingEcho, PingEchoWatchdog } = await loadFramework();

/**
 * The platform's clock, advanced by the test. Actions due at the same instant run in the order they were scheduled,
 * and a timeout after every other action due then.
 */
class ManualClock {
  time = 0;
  #due = [];
  #order = 0;

  now() {
    return this.time;
  }

  after(ms, action) {
    this.#schedule(ms, 0, action);
  }

  timeout(ms, action) {
    this.#schedule(ms, 1, action);
  }

  #schedule(ms, phase, action) {
    this.#due.push({ when: this.time + ms, phase, order: this.#order++, action });
    this.#due.sort((left, right) => left.when - right.when || left.phase - right.phase || left.order - right.order);
  }

  advanceTo(time) {
    while (this.#due.length && this.#due[0].when <= time) {
      const { when, action } = this.#due.shift();
      this.time = when;
      action();
    }
    this.time = time;
  }
}

/** Records each restart with its time, and gives each component its startup time. */
class FakePlatform {
  clock = new ManualClock();
  restarts = [];

  constructor(startupMs = {}) {
    this.startupMs = startupMs;
  }

  restart = component => {
    this.restarts.push([this.clock.now(), component.name]);
    return this.startupMs[component.name] ?? 0;
  };
}

/** A watched component, known by its name, with a heartbeat output. */
class Watched extends Component {
  heartbeat = Output(this);

  constructor(name) {
    super();
    this.name = name;
  }
}

/**
 * Its pings reach no connector: each watched component answers after the delay the test gives it, or never. The answer
 * is scheduled once the ping is on its way, after the Watch has scheduled its judgment, as a real echo is.
 */
class ScriptedPingEchoWatchdog extends PingEchoWatchdog {
  answersAfter = {};

  constructor(platform, options) {
    super({ ping: () => ({}), ...options });
    this.platform = platform;
  }

  sendPing(check) {
    const delay = this.answersAfter[check.component.name];
    const { clock } = this.platform;
    if (delay !== null && delay !== undefined) clock.after(0, () => clock.after(delay, () => this.echoed(check)));
  }
}

/** A heartbeat watchdog wired to the components' heartbeat outputs through its Heartbeat connector. */
function heartbeatWatchdog(platform, watched, options) {
  const watchdog = new HeartbeatWatchdog(options);
  watchdog.platform = platform;
  const beat = new Heartbeat();
  beat.watchdog.attach(watchdog.takeIn);
  for (const component of watched) beat.monitored.attach(component.heartbeat);
  return watchdog;
}

/** Heartbeats from `component` reach the watchdog at each of `times`. */
function beats(platform, watchdog, component, times) {
  for (const time of times) platform.clock.after(time - platform.clock.now(), () => watchdog.heard(component));
}

const range = (from, to, step) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, index) => from + index * step);

test('a ping/echo watchdog restarts a component whose echo is missing at the timeout', () => {
  const platform = new FakePlatform();
  const watchdog = new ScriptedPingEchoWatchdog(platform, { intervalMs: 1000, timeoutMs: 200 });
  const worker = new Watched('worker');
  watchdog.watch(worker);
  watchdog.answersAfter.worker = null;
  watchdog.began();
  platform.clock.advanceTo(199);
  assert.deepEqual(platform.restarts, []);
  platform.clock.advanceTo(999);
  assert.deepEqual(platform.restarts, [[200, 'worker']]);
  assert.ok(watchdog.suspected.has(worker));
});

test('a ping/echo watchdog does not restart a component that answers in time', () => {
  const platform = new FakePlatform();
  const watchdog = new ScriptedPingEchoWatchdog(platform, { intervalMs: 1000, timeoutMs: 200 });
  const worker = new Watched('worker');
  watchdog.watch(worker);
  watchdog.answersAfter.worker = 50;
  watchdog.began();
  platform.clock.advanceTo(5000);
  assert.deepEqual(platform.restarts, []);
  assert.equal(watchdog.suspected.size, 0);
});

test('an echo that arrives exactly at the timeout is in time', () => {
  const platform = new FakePlatform();
  const watchdog = new ScriptedPingEchoWatchdog(platform, { intervalMs: 1000, timeoutMs: 200 });
  const worker = new Watched('worker');
  watchdog.watch(worker);
  watchdog.answersAfter.worker = 200;
  watchdog.began();
  platform.clock.advanceTo(3000);
  assert.deepEqual(platform.restarts, []);
});

test('the grace period of the startup time prevents a restart loop', () => {
  const platform = new FakePlatform({ worker: 300 });
  const watchdog = new ScriptedPingEchoWatchdog(platform, { intervalMs: 100, timeoutMs: 50 });
  const worker = new Watched('worker');
  watchdog.watch(worker);
  watchdog.answersAfter.worker = null;
  watchdog.began();
  platform.clock.advanceTo(500);
  // Restarted at 50; no ping until 350, the end of its startup; the round at 400 misses again at 450.
  assert.deepEqual(platform.restarts, [[50, 'worker'], [450, 'worker']]);
});

test('report only never restarts and trusts again after the next echo', () => {
  const platform = new FakePlatform();
  const watchdog = new ScriptedPingEchoWatchdog(platform, { intervalMs: 100, timeoutMs: 50, onFailure: 'report' });
  const worker = new Watched('worker');
  watchdog.watch(worker);
  watchdog.answersAfter.worker = null;
  watchdog.began();
  platform.clock.advanceTo(160);
  assert.ok(watchdog.suspected.has(worker));
  watchdog.answersAfter.worker = 10;
  platform.clock.advanceTo(260);
  assert.equal(watchdog.suspected.size, 0);
  assert.deepEqual(platform.restarts, []);
});

test('several watched components are judged independently', () => {
  const platform = new FakePlatform();
  const watchdog = new ScriptedPingEchoWatchdog(platform, { intervalMs: 1000, timeoutMs: 200 });
  const answering = new Watched('answering');
  const silent = new Watched('silent');
  watchdog.watch(answering);
  watchdog.watch(silent);
  Object.assign(watchdog.answersAfter, { answering: 20, silent: null });
  watchdog.began();
  platform.clock.advanceTo(999);
  assert.deepEqual(platform.restarts, [[200, 'silent']]);
  assert.deepEqual([...watchdog.suspected], [silent]);
});

test('a heartbeat watchdog restarts a component silent for longer than the timeout', () => {
  const platform = new FakePlatform();
  const worker = new Watched('worker');
  const watchdog = heartbeatWatchdog(platform, [worker], { intervalMs: 100, timeoutMs: 250 });
  watchdog.began();
  beats(platform, watchdog, worker, [0, 100, 200]);
  platform.clock.advanceTo(449);
  assert.deepEqual(platform.restarts, []);
  platform.clock.advanceTo(600);
  assert.deepEqual(platform.restarts, [[450, 'worker']]);
});

test('a heartbeat watchdog restarts a component it never heard from after its timeout and its startup time', () => {
  const platform = new FakePlatform({ worker: 300 });
  const worker = new Watched('worker');
  const watchdog = heartbeatWatchdog(platform, [worker], { intervalMs: 100, timeoutMs: 250 });
  watchdog.began();
  platform.clock.advanceTo(1000);
  // Its timer runs out at 250; after the restart it waits the startup time and the timeout: 250 + 300 + 250.
  assert.deepEqual(platform.restarts, [[250, 'worker'], [800, 'worker']]);
});

test('a heartbeat watchdog does not restart a component while its heartbeats arrive', () => {
  const platform = new FakePlatform();
  const worker = new Watched('worker');
  const watchdog = heartbeatWatchdog(platform, [worker], { intervalMs: 100, timeoutMs: 250 });
  watchdog.began();
  beats(platform, watchdog, worker, range(0, 2000, 100));
  platform.clock.advanceTo(2000);
  assert.deepEqual(platform.restarts, []);
  assert.equal(watchdog.suspected.size, 0);
});

test('report only never restarts and trusts again after the next heartbeat', () => {
  const platform = new FakePlatform();
  const worker = new Watched('worker');
  const watchdog = heartbeatWatchdog(platform, [worker], { intervalMs: 100, timeoutMs: 250, onFailure: 'report' });
  watchdog.began();
  beats(platform, watchdog, worker, [0, 600]);
  platform.clock.advanceTo(550);
  assert.ok(watchdog.suspected.has(worker));
  platform.clock.advanceTo(600);
  assert.equal(watchdog.suspected.size, 0);
  assert.deepEqual(platform.restarts, []);
});

/** A watched component with a heartbeat output. */
class Beating extends Component {
  heartbeat = Output(this);
}

/** Lets every send that was started run to its end. */
const flush = () => new Promise(resolve => setImmediate(resolve));

/** Counts the heartbeats offered to it, without carrying them. */
class CountingHeartbeat extends Heartbeat {
  offered = 0;

  async offer() {
    this.offered += 1;
  }
}

/** A heartbeat connector from the component's heartbeat output to a watchdog with the interval. */
function countingHeartbeat(component, intervalMs) {
  const beat = new CountingHeartbeat();
  beat.watchdog.attach(new HeartbeatWatchdog({ intervalMs, timeoutMs: 2 * intervalMs }).takeIn);
  beat.monitored.attach(component.heartbeat);
  return beat;
}

test('a heartbeat routine sends at once and every interval of its watchdog until it stops', async () => {
  const platform = new FakePlatform();
  const component = new Beating();
  component.platform = platform;
  const beat = countingHeartbeat(component, 100);
  const counts = [];
  component.began();
  component.sendHeartbeats(component.heartbeat, () => ({}));
  for (const time of [0, 99, 100, 250]) {
    platform.clock.advanceTo(time);
    await flush();
    counts.push(beat.offered);
  }
  component.stopped();
  platform.clock.advanceTo(1000);
  await flush();
  counts.push(beat.offered);
  assert.deepEqual(counts, [1, 1, 2, 3, 3]);
});

test('a heartbeat output attached to two watchdogs beats at the interval of each', async () => {
  const platform = new FakePlatform();
  const component = new Beating();
  component.platform = platform;
  const fast = countingHeartbeat(component, 100);
  const slow = countingHeartbeat(component, 250);
  component.began();
  component.sendHeartbeats(component.heartbeat, () => ({}));
  platform.clock.advanceTo(500);
  await flush();
  assert.deepEqual([fast.offered, slow.offered], [6, 3]);
});

test('a heartbeat output attached to no watchdog sends nothing', async () => {
  const platform = new FakePlatform();
  const component = new Beating();
  component.platform = platform;
  const sent = [];
  component.heartbeat.sinks.push(async item => { sent.push(item); });
  component.began();
  component.sendHeartbeats(component.heartbeat, () => ({}));
  platform.clock.advanceTo(1000);
  await flush();
  assert.deepEqual(sent, []);
});

/** Wait until `condition()` holds, letting other tasks run in between. */
async function until(condition, ms = 5000) {
  const deadline = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`Still not true after ${ms} ms: ${condition}`);
    await new Promise(resolve => setImmediate(resolve));
  }
}

/** A watched component whose ping handler answers with an echo. */
class Answering extends Component {
  echo = Output(this);

  async onPing() {
    await this.echo({});
  }
}

/** Keeps every check it sends, so that a test can see which were echoed. */
class RecordingPingEchoWatchdog extends PingEchoWatchdog {
  ping = Output(this);
  checks = [];

  constructor(platform) {
    super({ ping: () => ({}), intervalMs: 1000, timeoutMs: 200 });
    this.platform = platform;
  }

  sendPing(check) {
    this.checks.push(check);
    super.sendPing(check);
  }
}

class RecordingHeartbeatWatchdog extends HeartbeatWatchdog {
  heardFrom = [];

  constructor(platform) {
    super({ intervalMs: 100, timeoutMs: 250 });
    this.platform = platform;
  }

  heard(component) {
    this.heardFrom.push(component);
    super.heard(component);
  }
}

test('ping/echo carries a ping to each watched component and its echo back to the watchdog', async () => {
  const watchdog = new RecordingPingEchoWatchdog(new FakePlatform());
  const first = new Answering();
  const second = new Answering();
  const watch = new PingEcho();
  watch.watchdog.attach(watchdog.ping);
  watch.report.attach(watchdog.takeIn);
  for (const component of [first, second]) {
    watch.monitored.attach(component.onPing);
    watch.answer.attach(component.echo);
  }
  watchdog.began();
  assert.deepEqual(watchdog.checks.map(check => check.component), [first, second]);
  await until(() => watchdog.checks.every(check => check.echoed));
  watchdog.platform.clock.advanceTo(200);
  assert.equal(watchdog.suspected.size, 0);
});

test('heartbeat carries each heartbeat to the watchdog from its sender', async () => {
  const watchdog = new RecordingHeartbeatWatchdog(new FakePlatform());
  const first = new Beating();
  const second = new Beating();
  const beat = new Heartbeat();
  beat.watchdog.attach(watchdog.takeIn);
  for (const component of [first, second]) beat.monitored.attach(component.heartbeat);
  watchdog.began();
  await second.heartbeat({});
  await first.heartbeat({});
  await until(() => watchdog.heardFrom.length === 2);
  assert.deepEqual(watchdog.heardFrom, [second, first]);
});

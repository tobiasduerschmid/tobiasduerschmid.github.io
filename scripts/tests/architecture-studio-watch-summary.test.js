// The tagged values of watchdogs and components, and the sentence that states what a watchdog's settings imply.
const assert = require('node:assert/strict');
const test = require('node:test');

const summaryModule = import('../../js/architecture-studio/watch-summary.mjs');

const pingEcho = (onFailure = 'restart') => ({ method: 'ping-echo', intervalMs: 1000, timeoutMs: 200, onFailure, output: 'ping', input: 'echo' });
const heartbeat = { method: 'heartbeat', intervalMs: 1000, timeoutMs: 2000, onFailure: 'restart', input: 'heartbeat' };
/** A design with one watchdog `monitor` of the given Watch element and plain workers. */
const design = watch => ({
  version: 1, title: 'Watched', hosts: [{ id: 'Machine', slots: 1 }],
  types: [{ id: 'Worker', inputs: [], outputs: [], handlers: [] }, { id: 'Watchdog', inputs: [], outputs: [], handlers: [], watch }],
  instances: [{ id: 'monitor', type: 'Watchdog', host: 'Machine' }, ...['a', 'b', 'c'].map(id => ({ id, type: 'Worker', host: 'Machine' }))],
  connections: [], workloads: [],
});
/** What `watchExpectations` returns for one watched component. */
const expectation = (component, maxMs, watchdog = 'monitor', method = 'ping-echo') =>
  ({ watchdog, component, method, travelMs: 10, answerMs: 5, minMs: 185, maxMs });

test('a watchdog shows its interval and timeout as tagged values', async () => {
  const { watchdogTags } = await summaryModule;
  assert.deepEqual(watchdogTags(pingEcho()), ['interval = 1000 ms', 'timeout = 200 ms']);
  assert.deepEqual(watchdogTags({ ...heartbeat, timeoutMs: 350 }), ['interval = 1000 ms', 'timeout = 350 ms']);
});

test('a component shows only the life-cycle values that differ from the defaults', async () => {
  const { lifecycleTags } = await summaryModule;
  assert.deepEqual(lifecycleTags({ id: 'worker' }), []);
  assert.deepEqual(lifecycleTags({ id: 'worker', mttfMs: null, startupMs: 0 }), [], 'never and 0 ms are the defaults');
  assert.deepEqual(lifecycleTags({ id: 'worker', startupMs: 1000 }), ['startup = 1000 ms']);
  assert.deepEqual(lifecycleTags({ id: 'worker', mttfMs: 60000, startupMs: 1000 }), ['mean failure = 60000 ms', 'startup = 1000 ms']);
});

test('a ping/echo watchdog states how many components it pings and the longest detection time', async () => {
  const { watchSentence } = await summaryModule;
  const expectations = [expectation('a', 1200), expectation('b', 1150), expectation('c', 1180), expectation('a', 9999, 'other')];
  assert.equal(watchSentence(design(pingEcho()), expectations, 'monitor'),
    'monitor pings 3 components every 1000 ms. A crash is detected at most 1200 ms after it happens.');
  assert.equal(watchSentence(design({ ...pingEcho(), timeoutMs: 350 }), [expectation('a', 1350)], 'monitor'),
    'monitor pings 1 component every 1000 ms. A crash is detected at most 1350 ms after it happens.');
});

test('a heartbeat watchdog states how many components it expects heartbeats from', async () => {
  const { watchSentence } = await summaryModule;
  const expectations = [expectation('a', 2010, 'monitor', 'heartbeat'), expectation('b', 2010, 'monitor', 'heartbeat')];
  assert.equal(watchSentence(design(heartbeat), expectations, 'monitor'),
    'monitor expects a heartbeat from 2 components every 1000 ms. A crash is detected at most 2010 ms after it happens.');
});

test('a watchdog that watches nothing says how to connect one', async () => {
  const { watchSentence } = await summaryModule;
  assert.equal(watchSentence(design(pingEcho()), [expectation('a', 1200, 'other')], 'monitor'),
    'monitor watches no component yet. Drag from its port onto a component, or add one under Watched components.');
});

test('a watchdog that only reports says that it does not restart', async () => {
  const { watchSentence } = await summaryModule;
  assert.equal(watchSentence(design(pingEcho('report')), [expectation('a', 1200)], 'monitor'),
    'monitor pings 1 component every 1000 ms. A crash is detected at most 1200 ms after it happens. It reports failures and does not restart.');
  assert.equal(watchSentence(design(pingEcho('report')), [], 'monitor'),
    'monitor watches no component yet. Drag from its port onto a component, or add one under Watched components. It reports failures and does not restart.');
});

test('a component that is not a watchdog has no watch sentence', async () => {
  const { watchSentence } = await summaryModule;
  assert.equal(watchSentence(design(pingEcho()), [expectation('a', 1200)], 'a'), null);
  assert.equal(watchSentence(design(pingEcho()), [], 'missing'), null);
});

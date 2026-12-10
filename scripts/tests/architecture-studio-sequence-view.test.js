const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const view = import('../../js/architecture-studio/editor-sequences.mjs');
const sandbox = {
  document: { readyState: 'loading', addEventListener() {}, documentElement: {} },
  MutationObserver: class { observe() {} },
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../js/ArchUML/uml-bundle.js'), 'utf8'), sandbox);

const participants = {
  edge: { reference: 'edge', type: 'Gateway', host: 'Antenna' },
  api: { reference: 'delivery/api', type: 'Service', host: 'Station' },
  store: { reference: 'delivery/store', type: 'Store', host: 'Station' },
  spare: { reference: 'delivery/spare', type: 'Service', host: 'Station' },
};

test('the sequence projects the recorded endpoints into ArchUML device boxes and preserves same-time message order', async () => {
  const { projectExecutionSequence } = await view;
  const sample = { workloadId: 'capture', startedAtMs: 20, messages: [
    { kind: 'arrival', from: null, to: 'edge.read', event: 'Frame', timeMs: 20 },
    { kind: 'async', from: 'edge.work', to: 'api.receive', event: 'Job', connection: 'intake', sentAtMs: 23, timeMs: 26 },
    { kind: 'call', from: 'api.call', to: 'store.write', event: 'Write', connection: 'connector-instance:delivery/rpc', sentAtMs: 26, timeMs: 26 },
    { kind: 'return', from: 'store.response', to: 'api.confirm', event: 'Response', sentAtMs: 29, timeMs: 30 },
    { kind: 'output', from: 'api.complete', to: null, event: 'Done', timeMs: 31 },
  ] };
  const { source, rows } = projectExecutionSequence(sample, participants);
  const { boxes, participants: lifelines, messages } = sandbox.UMLSequenceDiagram.parse(source);
  assert.deepEqual(Array.from(boxes, box => [box.title, box.stereotype]), [['Antenna', 'device'], ['Station', 'device']]);
  assert.deepEqual(Array.from(lifelines, part => [part.id, part.label, part.box, part.isActor]), [
    ['«workload»', '«workload»', undefined, true],
    ['edge', 'Gateway', 0, false],
    ['delivery/api', 'Service', 1, false],
    ['delivery/store', 'Store', 1, false],
  ]);
  assert.deepEqual(Array.from(messages, message => [message.type, message.msgType, message.from, message.to]), [
    ['message', 'async', '«workload»', 'edge'],
    ['message', 'async', 'edge', 'delivery/api'],
    ['message', 'sync', 'delivery/api', 'delivery/store'],
    ['message', 'response', 'delivery/store', 'delivery/api'],
    ['note', undefined, undefined, undefined],
  ]);
  assert.deepEqual(Array.from(messages.slice(0, -1), message => message.label.split(' · ').slice(-2)), [
    ['Frame', '+0 ms'],
    ['+6 ms', 'leg 3 ms'],
    ['+6 ms', 'leg 0 ms'],
    ['+10 ms', 'leg 1 ms'],
  ]);
  assert.match(messages[1].label, /via intake/);
  assert.match(messages[2].label, /via delivery\/rpc/);
  assert.deepEqual(rows.slice(1, 3).map(row => row.connection), ['intake', 'delivery/rpc']);
  const emission = messages.at(-1);
  assert.equal(emission.position, 'over');
  assert.equal(emission.target, 'delivery/api');
  assert.match(emission.lines[0], /unbound output.*\+11 ms/i);
  assert.deepEqual(rows.map(row => [row.elapsed, row.leg, row.from, row.to]), [
    ['+0 ms', null, null, 'edge.read'],
    ['+6 ms', '3 ms', 'edge.work', 'delivery/api.receive'],
    ['+6 ms', '0 ms', 'delivery/api.call', 'delivery/store.write'],
    ['+10 ms', '1 ms', 'delivery/store.response', 'delivery/api.confirm'],
    ['+11 ms', null, 'delivery/api.complete', null],
  ]);
});

test('a recorded call without a return stays unanswered, even when labels include diagram syntax', async () => {
  const { projectExecutionSequence } = await view;
  const label = 'Frame\ndestroy edge';
  const sample = { workloadId: 'capture', startedAtMs: 0, messages: [
    { kind: 'arrival', from: null, to: 'edge.read', event: label, timeMs: 0 },
    { kind: 'call', from: 'edge.work', to: 'api.receive', event: 'Job', sentAtMs: 2, timeMs: 4 },
  ] };
  const { source, rows } = projectExecutionSequence(sample, participants);
  const { messages } = sandbox.UMLSequenceDiagram.parse(source);
  assert.deepEqual(Array.from(messages, item => item.msgType), ['async', 'sync']);
  assert.equal(rows[0].event, label);
  assert.equal(rows[1].elapsed, '+4 ms');
});

test('a nonblocking call uses an open arrow and keeps a witnessed return dashed', async () => {
  const { projectExecutionSequence } = await view;
  const sample = { workloadId: 'capture', startedAtMs: 0, messages: [
    { kind: 'call', blocking: false, from: 'edge.work', to: 'api.receive', event: 'Job', sentAtMs: 1, timeMs: 3 },
    { kind: 'return', from: 'api.done', to: 'edge.confirm', event: 'Reply', sentAtMs: 3, timeMs: 4 },
  ] };
  const { source, rows } = projectExecutionSequence(sample, participants);
  const { messages } = sandbox.UMLSequenceDiagram.parse(source);
  assert.deepEqual(Array.from(messages, item => item.msgType), ['async', 'response']);
  assert.match(messages[0].label, /Nonblocking call/);
  assert.equal(rows[0].label, 'Nonblocking call');
});

test('a message sent as a more specific event type is labelled with that type, not its port\'s', async () => {
  const { projectExecutionSequence } = await view;
  const sample = { workloadId: 'upload', startedAtMs: 0, messages: [
    { kind: 'arrival', from: null, to: 'edge.read', event: 'Frame', sentAs: 'LargeFrame', timeMs: 0 },
    { kind: 'async', from: 'edge.work', to: 'api.receive', event: 'Job', timeMs: 2 },
  ] };
  const { source, rows } = projectExecutionSequence(sample, participants);
  const { messages } = sandbox.UMLSequenceDiagram.parse(source);
  assert.deepEqual(Array.from(messages, message => message.label.split(' · ')[0]), ['LargeFrame', 'Job']);
  assert.deepEqual(rows.map(row => row.event), ['LargeFrame', 'Job']);
});

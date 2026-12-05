const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const repositoryRoot = path.resolve(__dirname, '../../..');
const runtimeDirectory = path.join(repositoryRoot, 'js/vendor/pyodide/0.27.0');

// Adapt browser transport and local asset URLs only. The production worker
// executes its ordinary run/write protocol against the actual bundled CPython.
const context = vm.createContext({
  console: { log() {}, info() {}, warn() {}, error() {} },
  postMessage: message => process.send(message),
  importScripts(url) {
    assert.equal(url, '/js/vendor/pyodide/0.27.0/pyodide.js');
    const { loadPyodide } = require(path.join(runtimeDirectory, 'pyodide.js'));
    context.loadPyodide = options => loadPyodide({
      ...options,
      indexURL: runtimeDirectory,
      stdout() {},
      stderr() {},
    });
  },
});
context.self = context;
vm.runInContext(fs.readFileSync(path.join(repositoryRoot, 'js/pyodide-worker.js'), 'utf8'), context);
// A SharedArrayBuffer cannot cross the process boundary, so an `interruptBuffer` message names when to interrupt
// (`interruptAfterMs`): the buffer is made here, and a helper thread sets it to 2 (SIGINT) then, as the page's main
// thread does in the browser while the worker runs.
const { Worker } = require('node:worker_threads');

function received(data) {
  if (data.type !== 'interruptBuffer') return data;
  const buffer = new Uint8Array(new SharedArrayBuffer(1));
  const interrupter = new Worker(`
    const { workerData } = require('node:worker_threads');
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, workerData.ms);
    new Uint8Array(workerData.buffer)[0] = 2;
  `, { eval: true, workerData: { buffer: buffer.buffer, ms: data.interruptAfterMs } });
  interrupter.unref();
  return { type: data.type, buffer };
}
process.on('message', data => context.onmessage({ data: received(data) }));

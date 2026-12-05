// The Code view's files: the design's code as one file per class (component, assembly, connector type, inline policy)
// and one for the system's wiring, each with its members, and the framework as one folder per layer with one file per
// class. Every entry leads to a model element or a framework class, and names follow each language's convention.
const assert = require('node:assert/strict');
const test = require('node:test');

const files = import('../../js/architecture-studio/code-files.mjs');
const printers = import('../../js/architecture-studio/code-printers/index.mjs');
const codeModel = import('../../js/architecture-studio/code-model.mjs');
const engine = import('../../js/architecture-studio/analysis.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');

async function filesOf(exampleId, language, shows = () => true) {
  const { studioExamples } = await examples;
  const { buildCodeModel } = await codeModel;
  const { inspectArchitecture } = await engine;
  const { codeNames } = await printers;
  const { codeFiles } = await files;
  const model = structuredClone(studioExamples.find(entry => entry.id === exampleId).model);
  const built = buildCodeModel(model, inspectArchitecture(model));
  return codeFiles(built, { language, naming: codeNames(language, built), model, shows });
}

const folder = (tree, name) => tree.find(entry => entry.kind === 'folder' && entry.name === name);
const fileNames = entries => entries.filter(entry => entry.kind === 'file').map(entry => entry.name);

test('the design is one file per class and one for the wiring, after the language\'s naming convention', async () => {
  const expected = {
    python: ['worker.py', 'ping_echo_watchdog.py', 'system.py'],
    typescript: ['worker.ts', 'ping-echo-watchdog.ts', 'system.ts'],
    java: ['Worker.java', 'PingEchoWatchdog.java', 'System.java'],
    cpp: ['worker.hpp', 'ping_echo_watchdog.hpp', 'system.hpp'],
  };
  for (const [language, names] of Object.entries(expected)) {
    const tree = await filesOf('watched-worker', language);
    assert.deepEqual(tree.map(entry => entry.name), ['Your design', 'Framework'], language);
    assert.deepEqual(fileNames(folder(tree, 'Your design').children), names, language);
  }
});

test('a file leads to its class and lists its members by their names in the code, each leading to its element', async () => {
  const tree = await filesOf('watched-worker', 'python');
  const worker = folder(tree, 'Your design').children.find(entry => entry.name === 'worker.py');
  assert.deepEqual(worker.target, { kind: 'type', id: 'Worker' });
  const members = worker.members.map(({ name, detail, target }) => [name, detail, `${target.kind} ${target.id}`]);
  assert.deepEqual(members.filter(([, detail]) => detail !== 'comment'), [
    ['done', 'output', 'output Worker.done'],
    ['echo', 'output', 'output Worker.echo'],
    ['on_receive', 'input', 'input Worker.receive'],
    ['on_receive', 'handler', 'handler Worker#0'],
    ['on_ping', 'input', 'input Worker.ping'],
    ['on_ping', 'handler', 'handler Worker#1'],
  ]);

  const system = folder(tree, 'Your design').children.find(entry => entry.name === 'system.py');
  assert.deepEqual(system.target, { kind: 'wiring', id: '' });
  const created = system.members.filter(({ detail }) => detail === 'creation').map(({ name }) => name);
  assert.deepEqual(created, ['worker', 'monitor', 'watch']);
});

test('assembly classes are files of their own; a style claim\'s reading is not a file', async () => {
  const tree = await filesOf('nested', 'python');
  const names = fileNames(folder(tree, 'Your design').children);
  assert.ok(names.includes('leaf.py') && names.includes('link.py'), names.join(', '));
  assert.ok(!names.some(name => name.startsWith('pipeline')), names.join(', '));
});

test('the framework is one folder per layer, with one file per class the Code view can show', async () => {
  const tree = await filesOf('watched-worker', 'python', target => target.id !== 'platform:remote');
  const layers = folder(tree, 'Framework').children;
  assert.deepEqual(layers.map(layer => layer.name), ['Components and ports', 'Connector elements', 'Connectors', 'Routing',
    'Styles', 'Tactics', 'Platform']);
  const elements = folder(layers, 'Connector elements').children;
  assert.deepEqual(fileNames(elements), ['join.py', 'buffer.py', 'distribute.py', 'transfer.py', 'deliver.py', 'reply.py']);
  const pipe = folder(layers, 'Connectors').children.find(entry => entry.name === 'pipe.py');
  assert.deepEqual(pipe.target, { kind: 'concept', id: 'connector:pipe' });
  assert.deepEqual(pipe.members, []);
  assert.deepEqual(fileNames(folder(layers, 'Tactics').children), ['ping_echo_watchdog.py', 'heartbeat_watchdog.py']);
  assert.ok(!fileNames(folder(layers, 'Platform').children).includes('remote.py'), 'a class the view cannot show is left out');
});

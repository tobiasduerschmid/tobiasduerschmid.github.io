const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { pathToFileURL } = require('node:url');

const modulePath = path.join(__dirname, '../../js/architecture-studio/editor-view-history.mjs');
const load = () => import(pathToFileURL(modulePath).href);

const place = (view, label = view, scope = null) => ({ view, scope, label });
const results = place('results', 'Results');
const deployment = place('deployment-diagram', 'Deployment');
const architecture = place('topology', 'Architecture');

test('back steps through the visited places, newest first, and then has none', async () => {
  const { createViewHistory } = await load();
  const history = createViewHistory();
  history.visit(architecture);
  history.visit(deployment);
  history.visit(results);
  assert.deepEqual(history.back(), deployment);
  assert.deepEqual(history.back(), architecture);
  assert.equal(history.back(), null);
});

test('visiting the current place again keeps one entry for it', async () => {
  const { createViewHistory } = await load();
  const history = createViewHistory();
  history.visit(architecture);
  history.visit(results);
  history.visit({ ...results });
  assert.deepEqual(history.back(), architecture);
  assert.equal(history.back(), null);
});

test('a place is the same place whatever its label says, and a different scope is a different place', async () => {
  const { createViewHistory } = await load();
  const history = createViewHistory();
  const behavior = place('library', 'Decoder behavior', '[{"kind":"behavior","typeId":"Decoder"}]');
  history.visit(architecture);
  history.visit(behavior);
  history.visit({ ...behavior, label: 'Renamed behavior' });
  history.visit(place('library', 'Library'));
  assert.deepEqual(history.back(), behavior);
  assert.deepEqual(history.back(), architecture);
});

test('past the limit the oldest place is dropped', async () => {
  const { createViewHistory } = await load();
  const history = createViewHistory({ limit: 3 });
  for (const view of ['a', 'b', 'c', 'd']) history.visit(place(view));
  assert.deepEqual(history.back(), place('c'));
  assert.deepEqual(history.back(), place('b'));
  assert.equal(history.back(), null);
});

test('peek names the previous place without leaving the current one', async () => {
  const { createViewHistory } = await load();
  const history = createViewHistory();
  assert.equal(history.peek(), null);
  history.visit(architecture);
  assert.equal(history.peek(), null);
  history.visit(results);
  assert.deepEqual(history.peek(), architecture);
  assert.deepEqual(history.peek(), architecture);
  assert.deepEqual(history.back(), architecture);
  assert.equal(history.peek(), null);
});

test('clear forgets every place', async () => {
  const { createViewHistory } = await load();
  const history = createViewHistory();
  history.visit(architecture);
  history.visit(results);
  history.clear();
  assert.equal(history.peek(), null);
  assert.equal(history.back(), null);
  history.visit(deployment);
  assert.equal(history.peek(), null);
});

test('prune drops places that no longer exist and merges the neighbors that become the same place', async () => {
  const { createViewHistory } = await load();
  const history = createViewHistory();
  const library = place('library', 'Library');
  const assembly = place('library', 'Assembly1', '[{"kind":"library"},{"kind":"topology","assembly":"Assembly1"}]');
  for (const visited of [architecture, library, assembly, library, deployment]) history.visit(visited);
  history.prune(visited => visited !== assembly);
  assert.deepEqual(history.peek(), library);
  assert.deepEqual(history.back(), library);
  assert.deepEqual(history.back(), architecture);
  assert.equal(history.back(), null);
});

test('prune keeps every place that still exists, in order', async () => {
  const { createViewHistory } = await load();
  const history = createViewHistory();
  for (const visited of [architecture, deployment, results]) history.visit(visited);
  history.prune(() => true);
  assert.deepEqual(history.back(), deployment);
  assert.deepEqual(history.back(), architecture);
});

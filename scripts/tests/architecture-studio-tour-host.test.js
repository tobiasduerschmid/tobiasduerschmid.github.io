// The guided tour's host (tour-host.mjs): it maps the script's names onto the editor's, and tells the tour's own
// changes from the student's. The editor is replaced by a recording stand-in that reports every change, as the real
// one does (editor.mjs, tourSeam).
const assert = require('node:assert/strict');
const test = require('node:test');

const hostModule = import('../../js/architecture-studio/tour-host.mjs');

/** An editor stand-in: records calls, reports a change for every edit and view change, shows what `drawn` lists. */
function fakeEditor({ drawn = [] } = {}) {
  const calls = [];
  let changed = () => {};
  const changing = name => (...args) => {
    calls.push([name, ...args]);
    changed();
    return true;
  };
  return {
    calls,
    named: name => calls.filter(([call]) => call === name).map(([, ...args]) => args),
    /** A change the student makes: the editor reports it like any other. */
    studentEdit: () => changed(),
    replaceProject: changing('replaceProject'),
    apply: changing('apply'),
    openView: changing('openView'),
    enterScope: changing('enterScope'),
    newVersion: changing('newVersion'),
    openVersion: changing('openVersion'),
    select(target) {
      calls.push(['select', target]);
      return target === null || drawn.includes(target.id);
    },
    setOverlay: (kind, on) => calls.push(['setOverlay', kind, on]),
    run: () => { changing('openView')('results'); return Promise.resolve(); },
    runInBackground: () => calls.push(['runInBackground']),
    results: () => Promise.resolve(),
    compare: () => { changing('openView')('comparison'); return Promise.resolve(); },
    elementFor: target => (drawn.includes(target.id) ? { drawn: target } : null),
    act: action => action(),
    design: () => 'design',
    project: () => 'project',
    onChange(listener) { changed = listener; },
  };
}

const scene = (overrides = {}) => ({
  project: { open: 'main' }, view: 'architecture', scope: null, selection: null, overlays: [], fresh: false, ...overrides,
});

test('the script\'s view names open the Studio\'s views, deployment as the Deployment diagram', async () => {
  const { createTourHost } = await hostModule;
  const editor = fakeEditor();
  const host = createTourHost(editor);
  for (const name of ['requirements', 'components', 'architecture', 'availability', 'deployment', 'workloads', 'results', 'comparison']) {
    host.openView(name);
  }
  assert.deepEqual(editor.named('openView').flat(), [
    'requirements', 'library', 'topology', 'availability', 'deployment-diagram', 'workload-diagram', 'results', 'comparison',
  ]);
});

test('an element is selected as the diagram draws it; a connector as a line, else as a named connector', async () => {
  const { createTourHost } = await hostModule;
  const editor = fakeEditor({ drawn: ['type:Orders', 'instance:orders', 'host:ShopServer', 'workload:checkout', 'connector-instance:bus'] });
  const host = createTourHost(editor);
  assert.equal(host.select({ type: 'Orders' }), true);
  assert.equal(host.select({ component: 'orders' }), true);
  assert.equal(host.select({ host: 'ShopServer' }), true);
  assert.equal(host.select({ workload: 'checkout' }), true);
  assert.equal(host.select({ connector: 'bus' }), true);
  assert.equal(host.select({ port: 'orders.mail' }), true, 'a port selects its component');
  assert.equal(host.select({ component: 'mailer' }), false, 'an element the diagram does not draw is not selected');
  assert.deepEqual(editor.named('select').slice(4, 6).flat(), [{ kind: 'edge', id: 'connection:bus' }, { kind: 'node', id: 'connector-instance:bus' }]);
  host.select(null);
  assert.deepEqual(editor.named('select').at(-1), [null]);
});

test('elementFor finds the drawn element of an element, a port on its component\'s card', async () => {
  const { createTourHost } = await hostModule;
  const host = createTourHost(fakeEditor({ drawn: ['instance:orders'] }));
  assert.deepEqual(host.elementFor({ port: 'orders.mail' }), { drawn: { kind: 'node', id: 'instance:orders', port: 'mail' } });
  assert.equal(host.elementFor({ host: 'ShopServer' }), null);
});

test('a scope opens a component type\'s behavior or a connector type\'s elements', async () => {
  const { createTourHost } = await hostModule;
  const editor = fakeEditor();
  const host = createTourHost(editor);
  host.openScope({ behavior: 'Orders' });
  host.openScope({ connector: 'Queue' });
  assert.deepEqual(editor.named('enterScope').flat(), [{ kind: 'behavior', typeId: 'Orders' }, { kind: 'connector', typeId: 'Queue' }]);
});

test('show replaces the project, then opens the view and scope, selects, and sets every overlay', async () => {
  const { createTourHost } = await hostModule;
  const editor = fakeEditor({ drawn: ['type:Orders'] });
  const host = createTourHost(editor);
  const shown = scene({ view: 'components', scope: { behavior: 'Orders' }, selection: { type: 'Orders' }, overlays: ['results'] });
  await host.show(shown);
  assert.deepEqual(editor.calls, [
    ['replaceProject', shown.project], ['openView', 'library'], ['enterScope', { kind: 'behavior', typeId: 'Orders' }],
    ['select', { kind: 'node', id: 'type:Orders' }],
    ['setOverlay', 'allocation', false], ['setOverlay', 'workloads', false], ['setOverlay', 'results', true],
  ]);
});

test('a fresh scene brings its results back: by a background run, or by comparing again in Compare versions', async () => {
  const { createTourHost } = await hostModule;
  const editor = fakeEditor();
  const host = createTourHost(editor);
  await host.show(scene({ fresh: true }));
  assert.deepEqual(editor.named('runInBackground'), [[]]);
  await host.show(scene({ fresh: true, view: 'comparison' }));
  assert.deepEqual(editor.named('runInBackground'), [[]], 'a comparison is not brought back by a run');
  assert.deepEqual(editor.named('openView').at(-1), ['comparison']);
  await host.show(scene({ fresh: false }));
  assert.deepEqual(editor.named('runInBackground'), [[]], 'results that were not fresh are not brought back');
});

test('the tour\'s own calls are not the student\'s changes; the student\'s are', async () => {
  const { createTourHost } = await hostModule;
  const editor = fakeEditor();
  const host = createTourHost(editor);
  let heard = 0;
  host.onStudentChange(() => { heard += 1; });
  await host.show(scene());
  host.apply('next design');
  host.openView('results');
  host.openScope({ behavior: 'Orders' });
  host.newVersion('queued');
  host.openVersion('main');
  await host.run();
  await host.compare();
  // A form the tour fills in and saves through the Studio's own controls: the save is reported like any edit.
  host.act(() => editor.studentEdit());
  assert.equal(heard, 0);
  editor.studentEdit();
  assert.equal(heard, 1);
});

test('a scene whose design the Studio refuses is not shown: show fails, so the step can say so', async () => {
  const { createTourHost } = await hostModule;
  const editor = fakeEditor();
  editor.replaceProject = project => {
    editor.calls.push(['replaceProject', project]);
    return false;
  };
  const host = createTourHost(editor);
  await assert.rejects(host.show(scene()), /refused/);
  assert.deepEqual(editor.named('openView'), [], 'nothing of the scene is opened over the old design');
});

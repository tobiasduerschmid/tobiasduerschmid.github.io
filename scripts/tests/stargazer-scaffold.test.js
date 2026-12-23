// The console comes back part by part (design section 22; docs/stargazer-exercises.md, "The console comes back
// part by part"). Each exercise declares, as data, what Architecture Studio shows at its start and what Kite reveals
// when; the Studio's mission mode shows and hides the parts (studio-console.mjs).
const assert = require('node:assert/strict');
const { test } = require('node:test');

const scaffold = import('../../js/voidbound/scaffold.mjs');
const content = import('../../js/voidbound/exercises/dead-air.mjs');

test('Dead Air’s reveals keep the console rules', async () => {
  const { revealProblems } = await scaffold;
  const { deadAir } = await content;
  assert.deepEqual(revealProblems([deadAir]), []);
});

test('Dead Air starts with the Deployment view alone and reveals in the order of the exercises file', async () => {
  const { deadAir } = await content;
  assert.deepEqual(deadAir.console.visibleAtStart, ['deployment-view']);
  // Every reveal happens in the software bay, the only place with the design console.
  assert.deepEqual(deadAir.console.reveals.map(reveal => [reveal.moment, reveal.parts]), [
    ['plan-committed', ['run', 'result-card']],
    ['studio-run', ['warm-spare-row']],
    ['task-done:move-spare', ['architecture-view']],
  ]);
  assert.ok(deadAir.console.reveals.every(reveal => reveal.style === 'highlight'), 'exercise 1 highlights every reveal');
});

test('a reveal with three parts, three sentences, a foreign task or an unknown part is refused', async () => {
  const { revealProblems } = await scaffold;
  const { deadAir } = await content;
  const broken = {
    ...deadAir,
    console: {
      visibleAtStart: ['deployment-view'], moments: [],
      reveals: [
        { id: 'too-much', moment: 'task-done:move-spare', parts: ['run', 'result-card', 'architecture-view'], highlight: 'run',
          kite: 'Run plays the cuts. The result card shows them. Read it now.', task: 'move-spare', style: 'highlight' },
        { id: 'elsewhere', moment: 'tea-time', parts: ['mystery-panel'], highlight: 'mystery-panel',
          kite: 'This panel is new.', task: 'brew-tea', style: 'highlight' },
        { id: 'again', moment: 'step-open:design', parts: ['run'], highlight: 'run', kite: 'Run it.', task: 'both-cuts', style: 'line' },
      ],
    },
  };
  assert.deepEqual(revealProblems([broken]), [
    'too-much: reveals 3 parts; at most two',
    'too-much: Kite says 3 sentences; at most two',
    'elsewhere: moment tea-time is no moment of dead-air',
    'elsewhere: mystery-panel is not a part of the console',
    'elsewhere: task brew-tea is no task of dead-air',
    'elsewhere: Kite names no part he reveals',
    'again: run is revealed twice in the game',
  ]);
});

test('every part an exercise reveals or shows at its start is in the console’s catalogue', async () => {
  const { consoleParts } = await import('../../js/voidbound/console-parts.mjs');
  const { deadAir } = await content;
  const ids = new Set(consoleParts.map(part => part.id));
  assert.equal(ids.size, consoleParts.length, 'part ids are unique');
  for (const id of [...deadAir.console.visibleAtStart, ...deadAir.console.reveals.flatMap(reveal => reveal.parts)]) assert.ok(ids.has(id), id);
  for (const part of consoleParts) assert.match(part.label, /\S/, part.id + ' has a label');
});

// ---------------------------------------------------------------- What is visible, what is due, what is saved

const registry = import('../../js/voidbound/exercise-registry.mjs');
const contentsOf = async () => (await registry).exercises.map(exercise => exercise.content);
const fresh = () => ({ revealed: [], wholeStudio: false, shownAgain: {}, showMe: {} });

test('Dead Air starts with the Deployment view only, and the whole Studio is everything', async () => {
  const { visibleParts } = await scaffold;
  const { deadAir } = await content;
  assert.deepEqual(visibleParts(await contentsOf(), deadAir, fresh()), ['deployment-view']);
  assert.equal(visibleParts(await contentsOf(), deadAir, { ...fresh(), wholeStudio: true }), 'all');
  assert.deepEqual(visibleParts(await contentsOf(), deadAir, { ...fresh(), revealed: ['run', 'result-card'] }), ['deployment-view', 'run', 'result-card']);
});

test('a revealed part is not revealed again', async () => {
  const { revealsAt, recordReveal } = await scaffold;
  const { deadAir } = await content;
  const [first, ...rest] = revealsAt(deadAir, 'plan-committed', fresh());
  assert.deepEqual(rest, []);
  assert.equal(first.highlight, 'run');
  const state = recordReveal(fresh(), first);
  assert.deepEqual(state.revealed, ['run', 'result-card']);
  assert.deepEqual(revealsAt(deadAir, 'plan-committed', state), []);
  assert.deepEqual(recordReveal(state, first).revealed, ['run', 'result-card'], 'recorded once');
  assert.deepEqual(revealsAt(deadAir, 'no-such-moment', fresh()), []);
});

test('reveals everything remaining expands to the catalogue parts not yet back', async () => {
  const { recordReveal, revealsAt } = await scaffold;
  const { consoleParts } = await import('../../js/voidbound/console-parts.mjs');
  const last = { id: 'last', console: { reveals: [{ id: 'all', moment: 'step-open:design', parts: ['all-remaining'], highlight: 'run', kite: 'Everything is back.', task: 'x', style: 'line' }] } };
  const [reveal] = revealsAt(last, 'step-open:design', { ...fresh(), revealed: ['run'] });
  const state = recordReveal({ ...fresh(), revealed: ['run'] }, reveal);
  assert.equal(state.revealed.length, consoleParts.length);
  assert.deepEqual(revealsAt(last, 'step-open:design', state), [], 'nothing remains');
});

test('a reveal is recorded once and survives the save', async () => {
  const { recordReveal, revealsAt } = await scaffold;
  const { emptyVoyage, saveVoyage, loadVoyage } = await import('../../js/voidbound/voyage-save.mjs');
  const { deadAir } = await content;
  const items = new Map();
  const storage = { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, value), removeItem: key => items.delete(key) };
  const voyage = emptyVoyage();
  const [reveal] = revealsAt(deadAir, 'plan-committed', voyage.console);
  voyage.console = recordReveal(recordReveal(voyage.console, reveal), reveal);
  saveVoyage(voyage, storage);
  const loaded = loadVoyage(storage);
  assert.deepEqual(loaded.console.revealed, ['run', 'result-card']);
  assert.deepEqual(revealsAt(deadAir, 'plan-committed', loaded.console), []);
});

test('show-again and show-me counts add up per part and per task', async () => {
  const { countShowAgain, countShowMe } = await scaffold;
  let state = fresh();
  for (let index = 0; index < 3; index++) state = countShowAgain(state, 'warm-spare-row');
  state = countShowMe(countShowMe(state, 'move-spare'), 'both-cuts');
  assert.deepEqual(state.shownAgain, { 'warm-spare-row': 3 });
  assert.deepEqual(state.showMe, { 'move-spare': 1, 'both-cuts': 1 });
  assert.deepEqual(fresh().shownAgain, {}, 'counting returns a copy');
});

test('while the whole Studio is shown, a highlighted reveal becomes a line', async () => {
  const { revealStyle } = await scaffold;
  const { deadAir } = await content;
  const [reveal] = deadAir.console.reveals;
  assert.equal(revealStyle(reveal, fresh()), 'highlight');
  assert.equal(revealStyle(reveal, { ...fresh(), wholeStudio: true }), 'line');
});

test('the tasks done in an exercise name the moments its reveals wait for', async () => {
  const { doneTasks } = await scaffold;
  const { deadAir } = await content;
  const { finishedDeadAirVoyage } = require('../../tests/helpers/stargazer-voyages.js');
  const { emptyProducts } = await import('../../js/voidbound/voyage-save.mjs');
  const view = { pins: new Set(['outage']) };
  assert.deepEqual([...doneTasks(deadAir, emptyProducts(), view)], []);
  const done = doneTasks(deadAir, (await finishedDeadAirVoyage()).products['dead-air'], view);
  for (const id of ['run-broken', 'loop-part', 'blocker', 'move-spare', 'readiness', 'both-cuts', 'each-rail']) assert.ok(done.has(id), id);
});

test('the console page lists the start parts, then the revealed ones with Kite’s line', async () => {
  const { consoleItems } = await scaffold;
  const { deadAir } = await content;
  const items = consoleItems(await contentsOf(), deadAir, { ...fresh(), revealed: ['run', 'result-card'] });
  assert.deepEqual(items.map(item => item.partId), ['deployment-view', 'run', 'result-card']);
  assert.equal(items[0].kite, null);
  assert.equal(items[0].label, 'The Deployment view');
  assert.match(items[1].kite, /^Run cuts each rail/);
  assert.equal(items[2].kite, items[1].kite, 'two parts of one reveal share its line');
});

// ---------------------------------------------------------------- The wrapper over the Studio's mission mode

test('without mission mode the console is unavailable and harmless', async () => {
  const { createStudioConsole } = await import('../../js/voidbound/studio-console.mjs');
  // A Studio that connects without a mission has no visible set: shown() is null.
  for (const api of [null, {}, { apply() {} }, { reveal: () => false, highlight() {}, clearHighlight() {}, shown: () => null }]) {
    const studio = createStudioConsole(api);
    assert.equal(studio.available, false);
    assert.equal(await studio.highlight('run', 'x'), 'unavailable');
    assert.equal(await studio.point({ component: 'primary' }), 'unavailable');
    studio.reveal(['run']);
    studio.clear();
    const off = studio.on('view', () => assert.fail('no event without a mission'));
    studio.emit({ kind: 'view', view: 'topology' });
    assert.equal(typeof off, 'function');
  }
});

/** A fake of the Studio's handle under a mission (docs/architecture-studio.md, "Embed the Studio in a page"). */
function fakeHandle(calls) {
  return {
    reveal: name => { calls.push(['reveal', name]); return true; },
    highlight: (target, text) => calls.push(['highlight', target, text]),
    clearHighlight: () => calls.push(['clear']),
    shown: () => ({ views: ['deployment-diagram'] }),
  };
}

test('with a mission, parts are revealed as the Studio’s steps and pointed at by their targets, ring only', async () => {
  const { createStudioConsole } = await import('../../js/voidbound/studio-console.mjs');
  const calls = [];
  const parts = [
    { id: 'run', label: 'Run simulation', studio: { show: { run: true }, highlight: { control: 'Run simulation' } } },
    { id: 'result-card', label: 'The result card', studio: null },
  ];
  const studio = createStudioConsole(fakeHandle(calls), parts);
  assert.equal(studio.available, true);
  studio.reveal(['run', 'result-card']);
  assert.equal(await studio.highlight('run', 'Run it.'), 'shown');
  assert.equal(await studio.highlight('result-card', 'Read it.'), 'unavailable', 'a part without a Studio name cannot be pointed at');
  assert.equal(await studio.point({ component: 'primary' }), 'shown');
  studio.clear();
  // The ring carries no note: the words stay in the game's own panel, so focus never moves into the frame.
  assert.deepEqual(calls, [['reveal', 'run'], ['highlight', { control: 'Run simulation' }, undefined],
    ['highlight', { component: 'primary' }, undefined], ['clear']]);
  const seen = [];
  const off = studio.on('view', event => seen.push(event.view));
  studio.emit({ kind: 'view', view: 'topology' });
  studio.emit({ kind: 'select', target: { kind: 'component', id: 'primary' } });
  off();
  studio.emit({ kind: 'view', view: 'results' });
  assert.deepEqual(seen, ['topology']);
});

test('the mission shows only the visible parts, and leaves the Studio whole when a part it may need has no Studio name', async () => {
  const { studioMission } = await import('../../js/voidbound/studio-console.mjs');
  const parts = [
    { id: 'deployment-view', label: 'The Deployment view', studio: { show: { views: ['deployment-diagram'] } } },
    { id: 'run', label: 'Run simulation', studio: { show: { run: true }, highlight: { control: 'Run simulation' } } },
    { id: 'module-check', label: 'The module rules check', studio: null },
  ];
  const mission = studioMission(['deployment-view'], { upcoming: ['run'] }, parts);
  assert.deepEqual(mission.revealed, ['deployment-view']);
  assert.deepEqual(Object.keys(mission.steps), ['deployment-view', 'run']);
  assert.deepEqual(mission.show.views, [], 'nothing shows until a step is taken');
  for (const unit of ['menu', 'run', 'palette', 'properties', 'guide', 'assistant']) assert.equal(mission.show[unit], false, unit);
  assert.equal(studioMission('all', {}, parts), undefined, 'the whole Studio needs no mission');
  assert.equal(studioMission(['deployment-view'], { upcoming: ['module-check'] }, parts), undefined,
    'an exercise that will reveal a part the Studio cannot name keeps the whole Studio');
});

test('every console part Dead Air shows or reveals is one the Studio’s mission mode can show', async () => {
  const { studioMission } = await import('../../js/voidbound/studio-console.mjs');
  const { readMission } = await import('../../js/architecture-studio/embedding-mission.mjs');
  const { startingDesign } = await import('../../js/voidbound/exercises/dead-air-design.mjs');
  const { deadAir } = await content;
  const upcoming = deadAir.console.reveals.flatMap(reveal => reveal.parts);
  const mission = studioMission(deadAir.console.visibleAtStart, { upcoming });
  assert.ok(mission, 'Dead Air opens the Studio under a mission');
  const read = readMission(mission, startingDesign(), { views: ['topology', 'deployment-diagram', 'results', 'workload-diagram', 'library', 'design'] });
  assert.deepEqual(read.show().views, ['deployment-diagram']);
  for (const part of upcoming) assert.ok(read.reveal(part), part);
  assert.ok(read.show().views.includes('topology'));
  assert.equal(read.show().run, true);
});

test('a Design task opens once the plan is committed and every task before it is done', async () => {
  const { openTask } = await scaffold;
  const { exerciseById } = await import('../../js/voidbound/exercise-registry.mjs');
  const { emptyProducts } = await import('../../js/voidbound/voyage-save.mjs');
  const { keepWatching } = { keepWatching: exerciseById('keep-watching').content };
  const products = emptyProducts();
  const view = { pins: new Set(), heard: new Set() };
  assert.equal(openTask(keepWatching, products, view), null, 'no task is open before the plan');
  products.design.plans = [{}];
  assert.equal(openTask(keepWatching, products, view), keepWatching.design.tasks[0].id);
  // Every exercise that reveals a part at a task's opening names one of its own Design tasks.
  const { exercises } = await import('../../js/voidbound/exercise-registry.mjs');
  for (const { content } of exercises) {
    const ids = content.design.tasks.map(task => task.id);
    for (const reveal of content.console.reveals.filter(item => item.moment.startsWith('task-open:'))) {
      assert.ok(ids.includes(reveal.moment.slice('task-open:'.length)), reveal.id);
    }
  }
});

test('a voyage saved before its reveals were recorded gets the parts whose moment has passed, but not a Studio run’s', async () => {
  const { passedReveals } = await scaffold;
  const { deadAir } = await content;
  const { emptyProducts } = await import('../../js/voidbound/voyage-save.mjs');
  const products = emptyProducts();
  const view = { pins: new Set(), heard: new Set() };
  const empty = { revealed: [], wholeStudio: false, shownAgain: {}, showMe: {} };
  assert.deepEqual(passedReveals(deadAir, products, view, empty, 'design'), []);
  products.diagnose.ranBroken = true;
  products.design.plans = [{ rail: 'RailB', reason: 'no-shared-rail' }];
  // Engineering has no design console, so the Architecture view comes back in the software bay, once the second
  // controller runs on its own rail.
  assert.deepEqual(passedReveals(deadAir, products, view, empty, 'design').map(reveal => reveal.id), ['dead-air-run']);
  products.design.optionId = 'passive-redundancy';
  assert.deepEqual(passedReveals(deadAir, products, view, empty, 'design').map(reveal => reveal.id), ['dead-air-run', 'dead-air-architecture-view']);
  assert.deepEqual(passedReveals(deadAir, products, view, { ...empty, revealed: ['architecture-view', 'run', 'result-card'] }, 'design'), []);
});

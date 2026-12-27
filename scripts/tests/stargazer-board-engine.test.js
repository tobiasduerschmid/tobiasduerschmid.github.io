const test = require('node:test');
const assert = require('node:assert/strict');

const load = name => import('../../js/voidbound/' + name + '.mjs');
function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}
const normal = { stimulusId: 'normal' };
const jump = { stimulusId: 'rail-a' };
const run = { id: 'run', act: { kind: 'run', stimulus: 'normal' } };
const pick = { id: 'pick', act: { kind: 'pick', stimulus: 'rail-a', duty: true } };
const beat = {
  id: 'read', phase: 'understand', stops: [
    { id: 'hello' }, run,
    { id: 'fail', act: { kind: 'run', stimulus: 'rail-a', duty: true } },
    pick, { id: 'explain' },
  ],
};
const board = {
  stimuli: { normal: { label: 'Normal' }, 'rail-a': { label: 'Jump' } },
  phases: [{ id: 'understand' }, { id: 'criteria' }, { id: 'design' }],
  beats: [beat, { id: 'measure', phase: 'criteria', stops: [{ id: 'mark' }] }],
};
const saved = {
  runs: { normal, 'rail-a': jump }, expectation: 'skipped',
  done: ['read/hello', 'read/run', 'read/fail', 'read/pick', 'read/explain'],
};
const backTo = key => ({ ...saved, place: { phase: 'understand', stops: { understand: key } } });

test('moving before the first run clears the strip even after reloading a completed phase', async () => {
  const { evidenceAtStop, evidenceOnReturn } = await load('board-evidence');
  const start = backTo('read/hello');
  assert.equal(evidenceAtStop(board, start), null);
  assert.equal(evidenceOnReturn(board, start), null);
});

test('two stops share the jump but only the completed guess reveals the lost parts', async () => {
  const { evidenceAtStop } = await load('board-evidence');
  const first = evidenceAtStop(board, backTo('read/fail'));
  assert.deepEqual(first.facts, jump);
  assert.equal(first.options.duty, true);
  assert.equal(first.options.parts, false);
  const open = { ...backTo(null), done: ['read/hello', 'read/run', 'read/fail'] };
  assert.equal(evidenceAtStop(board, open).options.parts, false);
  assert.equal(evidenceAtStop(board, backTo('read/explain')).options.parts, true);
});

test('reloading an interrupted guess shows the jump without revealing the lost parts until the replay completes', async () => {
  const { evidenceOnReturn } = await load('board-evidence');
  const { stopsOf } = await load('board-navigation');
  const { deadAirBoard } = await load('exercises/dead-air-board');
  const keys = stopsOf(deadAirBoard, 'understand').map(item => item.key);
  const done = keys.slice(0, keys.indexOf('where/pick'));
  const interrupted = { done, runs: { 'rail-a': jump }, picked: ['primary'], expectation: 'committed' };
  const restored = evidenceOnReturn(deadAirBoard, interrupted);
  assert.deepEqual(restored.facts, jump);
  assert.equal(restored.options.parts, false);
  const completed = { ...interrupted, done: [...done, 'where/pick'] };
  assert.equal(evidenceOnReturn(deadAirBoard, completed).options.parts, true);
});

test('a completed stop with missing facts falls back to the last available earlier run', async () => {
  const { evidenceAtStop } = await load('board-evidence');
  const result = evidenceAtStop(board, { ...backTo('read/pick'), runs: { normal } });
  assert.deepEqual(result.facts, normal);
  assert.equal(result.options.duty, false);
});

test('on return the saved run follows a forward game into criteria, where the duty row stays hidden', async () => {
  const { evidenceOnReturn } = await load('board-evidence');
  const read = evidenceOnReturn(board, { ...saved, done: saved.done.slice(0, -1) });
  assert.equal(read.options.duty, true);
  const criteria = evidenceOnReturn(board, saved);
  assert.deepEqual(criteria.facts, jump);
  assert.equal(criteria.options.duty, false);
  assert.equal(criteria.options.parts, true);
  assert.equal(evidenceOnReturn(board, { ...saved, place: { phase: 'design', stops: {} } }), null);
});

test('a simulation waits for the Studio and uses a fresh design even after a fault', async () => {
  const { simulateBoardRun } = await load('board-runs');
  const { boardRuns } = await load('exercises/dead-air-board-runs');
  const ready = deferred();
  const editor = boardRuns.design();
  editor.workloads[0].intervalMs = 7;
  const before = structuredClone(editor);
  const moods = [];
  const ctx = {
    entry: { board: boardRuns }, mood: value => moods.push(value),
    studio: { ready: () => ready.promise, design: () => editor },
  };
  const pending = simulateBoardRun(ctx, 'rail-a');
  await Promise.resolve();
  assert.deepEqual(moods, []);
  ready.resolve();
  assert.equal((await pending).airStopsAt, 26);
  const fresh = await simulateBoardRun(ctx, 'normal');
  assert.equal(fresh.airStopsAt, null);
  assert.equal(fresh.cycleTicks, 2);
  assert.deepEqual(editor, before);
  assert.deepEqual(moods, ['working', 'idle', 'working', 'idle']);
});

test('an action left while waiting for the Studio cannot start its simulation', async () => {
  const { simulateBoardRun } = await load('board-runs');
  const { boardRuns } = await load('exercises/dead-air-board-runs');
  const ready = deferred();
  const action = new AbortController();
  const moods = [];
  const ctx = { entry: { board: boardRuns }, studio: { ready: () => ready.promise }, mood: value => moods.push(value) };
  const pending = simulateBoardRun(ctx, 'rail-a', action.signal);
  action.abort();
  ready.resolve();
  await pending;
  assert.deepEqual(moods, []);
});

function phase() {
  let state = { done: [], runs: {} };
  let shown = null;
  const lifetime = new AbortController();
  const ended = deferred();
  const started = deferred();
  const ctx = {
    content: { board },
    state: () => state, change: mutate => { state = mutate(state); },
    studio: { run: async () => normal },
    strip: {
      facts: () => shown, clear: () => { shown = null; },
      play(facts, options) { shown = facts; started.resolve(options); return ended.promise; },
    },
  };
  const finish = () => state.done.push('read/run');
  return { ctx, started, ended, lifetime, visit: { finish, signal: lifetime.signal } };
}

test('a live run saves its facts and completes once playback ends', async () => {
  const { createBoardPlayback } = await load('board-runs');
  const { ctx, started, ended, visit } = phase();
  const running = createBoardPlayback(ctx).perform(beat, run, visit);
  assert.equal((await started.promise).title, 'Normal');
  assert.deepEqual(ctx.state(), { done: [], runs: {} });
  ended.resolve();
  await running;
  assert.deepEqual(ctx.state(), { done: ['read/run'], runs: { normal } });
});

test('the strip replays each earned stop once and clears on reaching the start', async () => {
  const { createBoardPlayback } = await load('board-runs');
  const { ctx, ended } = phase();
  ended.resolve();
  const playback = createBoardPlayback(ctx);
  const plays = [];
  const play = ctx.strip.play;
  ctx.strip.play = (facts, options) => { plays.push([facts, options.instant, options.parts]); return play(facts, options); };
  for (const key of ['read/pick', 'read/explain', 'read/fail', 'read/hello']) {
    ctx.change(() => backTo(key));
    playback.showStop();
  }
  playback.restore();
  assert.deepEqual(plays, [[jump, true, true], [jump, true, false]]);
  assert.equal(ctx.strip.facts(), null);
});

test('the return fallback leaves a measurement drawn by an exercise alone', async () => {
  const { createBoardPlayback } = await load('board-runs');
  const { ctx, ended } = phase();
  ended.resolve();
  ctx.change(() => saved);
  const measured = { stimulusId: 'measured' };
  await ctx.strip.play(measured);
  const playback = createBoardPlayback(ctx);
  playback.showStop();
  playback.restore();
  assert.deepEqual(ctx.strip.facts(), measured);
});

test('leaving during simulation prevents the old result from playing or completing', async () => {
  const { createBoardPlayback } = await load('board-runs');
  const { ctx, lifetime, ended, visit } = phase();
  const running = createBoardPlayback(ctx).perform(beat, run, visit);
  lifetime.abort();
  ended.resolve();
  await running;
  assert.equal(ctx.strip.facts(), null);
  assert.deepEqual(ctx.state(), { done: [], runs: {} });
});

test('leaving during playback cancels the replay without saving or completing the old stop', async () => {
  const { createBoardPlayback } = await load('board-runs');
  const { ctx, lifetime, started, ended, visit } = phase();
  const running = createBoardPlayback(ctx).perform(beat, run, visit);
  await started.promise;
  lifetime.abort();
  ended.resolve();
  await running;
  assert.equal(ctx.strip.facts(), null);
  assert.deepEqual(ctx.state(), { done: [], runs: {} });
});

test('an exercise can override a built-in action and its late finish expires with the stop', async () => {
  const { createActRenderer } = await load('board-acts');
  const { ctx, lifetime, visit } = phase();
  let delayed;
  ctx.entry = { board: { acts: { run(area, stop, currentBeat, finish, context, { revisited }) {
    assert.equal(context, ctx);
    assert.equal(revisited, false);
    delayed = finish;
  } } } };
  const render = createActRenderer(ctx, { signal: lifetime.signal });
  const leave = render(null, run, beat, visit.finish, { revisited: false });
  leave();
  delayed();
  assert.deepEqual(ctx.state().done, []);
});

test('a phase ends a custom action exactly once, even when the stop also closes', async () => {
  const { createActRenderer } = await load('board-acts');
  const { ctx, lifetime, visit } = phase();
  let releases = 0;
  let delayed;
  ctx.entry = { board: { acts: { run(area, stop, beat, finish) {
    delayed = finish;
    return () => { releases++; };
  } } } };
  const render = createActRenderer(ctx, { signal: lifetime.signal });
  const leave = render(null, run, beat, visit.finish, { revisited: false });
  lifetime.abort();
  delayed();
  leave();
  assert.equal(releases, 1);
  assert.deepEqual(ctx.state().done, []);
});

async function guessVisit(t, revisited = false) {
  const { createActRenderer } = await load('board-acts');
  const { createBoardPlayback } = await load('board-runs');
  const { ctx, lifetime, started, ended } = phase();
  const { document, MutationObserver, ResizeObserver } = globalThis;
  t.after(() => {
    lifetime.abort();
    for (const [name, value] of Object.entries({ document, MutationObserver, ResizeObserver })) {
      if (value === undefined) delete globalThis[name];
      else globalThis[name] = value;
    }
  });
  const elements = [];
  globalThis.document = { createElement() {
    const element = {
      append() {}, remove() {}, replaceChildren() {},
      setAttribute(name, value) { this[name] = value; },
      addEventListener(name, handler) { this[name] = handler; },
    };
    elements.push(element);
    return element;
  } };
  globalThis.MutationObserver = globalThis.ResizeObserver = class { disconnect() {} };
  let select;
  ctx.studio.on = (kind, handler) => { select = handler; return () => { select = null; }; };
  ctx.studio.frameDocument = () => null;
  ctx.studio.run = async () => ({ ...jump, lost: ['primary'] });
  ctx.names = id => id;
  ctx.entry = { board: { design: () => ({ hosts: [{ id: 'RailA' }], instances: [{ id: 'primary' }] }) } };
  ctx.content.board = { ...board, parts: { RailA: {}, primary: {} } };
  ctx.change(current => ({ ...current, picked: ['primary'], expectation: revisited ? 'committed' : null }));
  const render = createActRenderer(ctx, { signal: lifetime.signal, playback: createBoardPlayback(ctx) });
  const stop = { ...pick, act: { ...pick.act, label: 'Commit', skip: 'Skip', again: 'Again' } };
  render({ append() {} }, stop, beat, () => {}, { revisited });
  return {
    ctx, started, ended, selectRail: () => select({ target: { id: 'host:RailA' } }),
    button: text => elements.find(item => item.textContent === text),
    status: elements.find(item => item.role === 'status'),
  };
}

for (const action of ['Commit', 'Skip', 'Again']) {
  test(`${action} locks the guess in both the diagram and the list during replay`, async t => {
    const { ctx, started, ended, selectRail, button } = await guessVisit(t, action === 'Again');
    const pending = button(action).click();
    assert.ok(await Promise.race([started.promise, pending]), 'replay started');
    selectRail();
    assert.equal(button('RailA').disabled, true);
    assert.deepEqual(ctx.state().picked, ['primary']);
    ended.resolve();
    await pending;
    assert.equal(button('RailA').disabled, true);
    if (action === 'Again') assert.equal(button(action).disabled, false);
  });
}

test('a failed replay reports the cause and lets the student edit and resubmit the guess', async t => {
  const { ctx, status, ended, selectRail, button } = await guessVisit(t);
  const runJump = ctx.studio.run;
  ctx.studio.run = async () => { throw new Error('Studio offline'); };
  await button('Commit').click();
  assert.match(status.textContent, /Studio offline/);
  assert.equal(button('Commit').disabled, false);
  assert.equal(button('RailA').disabled, false);
  selectRail();
  assert.equal(status.textContent, '');
  assert.equal(button('RailA')['aria-pressed'], 'true');
  ctx.studio.run = runJump;
  ended.resolve();
  await button('Commit').click();
  assert.deepEqual(ctx.state().picked, ['primary', 'RailA']);
  assert.deepEqual(ctx.state().runs['rail-a'].lost, ['primary']);
});

/** Mount the real Criteria act with a delayed Studio connection and a strip that exposes its active instrument. */
async function criteriaVisit(t, kind) {
  const { acts } = await load('exercises/dead-air-board-play');
  const { createActRenderer } = await load('board-acts');
  const { ctx, lifetime } = phase();
  const connection = deferred();
  const previous = globalThis.document;
  globalThis.document = { createElement: () => ({ setAttribute() {} }) };
  t.after(() => {
    lifetime.abort();
    if (previous) globalThis.document = previous;
    else delete globalThis.document;
  });
  ctx.entry = { board: { acts } };
  ctx.gauges = { mount: () => ({ update() {} }) };
  ctx.studio.run = () => connection.promise;
  let instrument = null;
  ctx.strip.setLayout = () => {};
  ctx.strip.measure = task => {
    instrument = task.mode;
    return () => { instrument = null; };
  };
  const render = createActRenderer(ctx, { signal: lifetime.signal });
  const leave = render({ append() {} }, { act: { kind } }, beat, () => {}, { revisited: false });
  async function connect() {
    connection.resolve(jump);
    await new Promise(resolve => setImmediate(resolve));
  }
  return { leave, connect, shown: ctx.strip.facts, instrument: () => instrument };
}

for (const kind of ['bracket', 'mark']) {
  test(`Back before Studio connects keeps the ${kind} task off the preceding stop`, async t => {
    const visit = await criteriaVisit(t, kind);
    visit.leave();
    await visit.connect();
    assert.deepEqual([visit.shown(), visit.instrument()], [null, null]);
  });

  test(`the current ${kind} task activates on connection and releases its instrument on Back`, async t => {
    const visit = await criteriaVisit(t, kind);
    await visit.connect();
    assert.deepEqual([visit.shown(), visit.instrument()], [jump, kind]);
    visit.leave();
    assert.equal(visit.instrument(), null);
  });
}

const test = require('node:test');
const assert = require('node:assert/strict');

// Use the real Studio host protocol, with an inert document in place of a browser.
function testScreen(t) {
  const { document, matchMedia, ResizeObserver } = globalThis;
  const globals = { document, matchMedia, ResizeObserver };
  const phase = new AbortController();
  t.after(() => {
    phase.abort();
    for (const [key, original] of Object.entries(globals)) {
      if (original === undefined) delete globalThis[key];
      else globalThis[key] = original;
    }
  });
  const frames = [];
  function createElement(tag) {
    const node = Object.assign(new EventTarget(), {
      ownerDocument: globalThis.document, dataset: {}, classList: { add() {}, remove() {} },
      children: [], setAttribute() {}, append() {}, remove() {},
      focus() { globalThis.document.activeElement = this; },
      replaceChildren(...nodes) {
        if (this.children.includes(globalThis.document.activeElement)) globalThis.document.activeElement = null;
        this.children = nodes;
      },
      querySelector(selector) { return selector === 'iframe' ? frames.at(-1) : null; },
    });
    if (tag === 'iframe') {
      frames.push(node);
      node.contentDocument = Object.assign(new EventTarget(), {
        querySelector() { return null; },
        defaultView: { requestAnimationFrame: setImmediate, cancelAnimationFrame: clearImmediate },
      });
    }
    return node;
  }
  const narrow = Object.assign(new EventTarget(), { matches: true });
  globalThis.document = { createElement };
  globalThis.matchMedia = () => narrow;
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  return { phase, root: createElement('div'), narrow, frames };
}

async function pipeline(t) {
  const { createBoardStage } = await import('../../js/voidbound/board-stage.mjs');
  const { root, phase } = testScreen(t);
  const board = {
    phases: [{ id: 'read' }],
    beats: [{ id: 'chain', phase: 'read', view: 'pipeline', stops: [{ id: 'look' }] }],
    studio: { mission: { show: { views: ['pipeline'] } } },
  };
  const events = [];
  let emit;
  const exercise = {
    design: () => ({}), prepare: design => design,
    stage(container, options) {
      emit = options.emit;
      return {
        view: () => 'pipeline', describe: () => 'Camera to filter',
        refresh: () => events.push('refresh'), openView: view => events.push(view),
        dispose: () => events.push('disposed'),
      };
    },
  };
  const stage = createBoardStage(root, {
    board, exercise, state: () => ({ done: [] }), signal: phase.signal, onPlace() {},
  });
  stage.studio.on('select', event => events.push(event.target.box));
  stage.start({});
  return { stage, events, phase, select: () => emit({ kind: 'select', target: { box: 'camera' } }) };
}

test('a narrow exercise stage receives its view and forwards selections only during its phase', async t => {
  const { stage, events, phase, select } = await pipeline(t);
  await stage.studio.ready();
  select();
  phase.abort();
  select();
  assert.deepEqual(events, ['refresh', 'pipeline', 'camera', 'disposed']);
});

test('replacing a stage before its first refresh discards the old drawing work', async t => {
  const { stage, events } = await pipeline(t);
  events.length = 0;
  stage.studio.relock([]);
  stage.studio.relock([]);
  await stage.studio.ready();
  assert.deepEqual(events, ['disposed', 'disposed', 'refresh', 'pipeline']);
});

async function embedded(t, state = { done: [] }) {
  const { createBoardStage } = await import('../../js/voidbound/board-stage.mjs');
  const { boardRuns } = await import('../../js/voidbound/exercises/dead-air-board-runs.mjs');
  const { deadAirBoard } = await import('../../js/voidbound/exercises/dead-air-board.mjs');
  const { root, phase, frames, narrow } = testScreen(t);
  const stage = createBoardStage(root, {
    board: deadAirBoard, exercise: boardRuns, signal: phase.signal, names: id => id, onPlace() {},
    state: () => state,
  });
  const selected = [];
  stage.studio.on('select', event => selected.push(event.target.id));
  stage.start({});
  const handle = { snapshot: () => ({ model: boardRuns.design() }), openView() {}, highlight() {} };
  return { stage, frames, handle, narrow, selected };
}

test('Studio readiness follows a relock during loading', async t => {
  const { stage, frames, handle } = await embedded(t);
  const firstReady = stage.studio.ready();
  const previous = frames.at(-1).studioExercise;
  stage.studio.relock([]);
  previous.connect({});
  frames.at(-1).studioExercise.connect(handle);
  assert.equal(await firstReady, handle);
});

test('an exercise cannot unlock Studio while the screen is narrow', async t => {
  const { stage, frames, handle, narrow } = await embedded(t);
  const current = frames.at(-1);
  current.studioExercise.connect(handle);
  stage.studio.setLocked(false);
  assert.equal(current.inert, true);
  narrow.matches = false;
  narrow.dispatchEvent(new Event('change'));
  assert.equal(current.inert, false);
});

test('after a relock only selections from the live frame reach the exercise', async t => {
  const { stage, frames, handle, selected } = await embedded(t);
  const previous = frames.at(-1).studioExercise;
  previous.connect(handle);
  stage.studio.relock([]);
  const current = frames.at(-1);
  current.studioExercise.connect(handle);
  previous.event({ kind: 'select', target: { id: 'old' } });
  current.studioExercise.event({ kind: 'select', target: { id: 'live' } });
  assert.deepEqual(selected, ['live']);
});

test('activating a diagram view keeps keyboard focus on its key', async t => {
  const { stage, frames, handle } = await embedded(t, { done: [], place: { phase: 'design', stops: {} } });
  frames.at(-1).studioExercise.connect(handle);
  const architecture = stage.viewSwitch.children.find(key => key.textContent === 'Architecture');
  architecture.focus();
  architecture.dispatchEvent(new Event('click'));
  assert.equal(document.activeElement?.textContent, 'Architecture');
});

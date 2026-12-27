// A mission for the embedded Studio: what a parent page that embeds the Studio may restrict, read the way an exercise
// file's `studio` and `given` blocks are read, against the design the frame opens with.
const assert = require('node:assert/strict');
const test = require('node:test');

const missionModule = import('../../js/architecture-studio/embedding-mission.mjs');
const hostModule = import('../../js/architecture-studio/exercise-host.mjs');

const host = id => ({ id, slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 });

/** Two rails and one controller on rail A. */
function railDesign() {
  return {
    version: 1, title: 'Rails',
    types: [{ id: 'Controller', inputs: [{ id: 'take', event: 'Reading' }], outputs: [{ id: 'done', event: 'Reading' }],
      handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 10, emit: ['done'] }] }] }],
    instances: [{ id: 'controller', type: 'Controller', host: 'railA', queue: 8 }],
    hosts: [host('railA'), host('railB')], connections: [],
    workloads: [{ id: 'readings', target: 'controller.take', completion: 'controller.done', schedule: 'once', startMs: 0,
      intervalMs: null, untilMs: null, deadlineMs: 100 }],
    experiment: { horizonMs: 100, replications: 1, seed: 1 },
  };
}

test('without a mission the Studio is not restricted', async () => {
  const { readMission } = await missionModule;
  assert.equal(readMission(undefined, railDesign(), { views }), null);
});

test('a faulty mission says what is wrong', async () => {
  const { readMission } = await missionModule;
  const design = railDesign();
  const fault = (raw, sentence) => assert.throws(() => readMission(raw, design, { views }), { name: 'ExerciseError', message: sentence });
  fault({ show: { tactics: ['nope'] } }, /: Unknown "nope"; use /);
  fault({ given: [{ path: 'hosts.none', name: 'X' }] }, /: The given path "hosts\.none" selects nothing in the given design\.$/);
  fault({ extra: 1 }, /: Unknown key "extra"; use given, show, steps, revealed, pipeline\.$/);
  fault({ show: { menu: 'no' } }, /^mission\.show\.menu: Write true or false\.$/);
  fault({ show: { views: ['topology', 'map'] } }, /^mission\.show\.views: Unknown "map"; use /);
  fault({ show: { results: ['outcome:jobs', 'charts'] } }, /^mission\.show\.results: Unknown "charts"; use /);
  fault({ steps: { first: { show: {}, say: 'hi' } } }, /^mission\.steps\.first: Unknown key "say"; use show, highlight, text\.$/);
  fault({ revealed: ['later'] }, /^mission\.revealed: Unknown "later"; use \.$/);
});

const views = ['topology', 'deployment-diagram', 'results', 'design'];

test('a given host cannot change in a field the mission never named, and a new host is allowed', async () => {
  const { readMission } = await missionModule;
  const { exerciseRefusalFor } = await hostModule;
  const design = railDesign();
  const mission = readMission({ given: [{ path: 'hosts.railA', name: 'Rail A' }] }, design, { views });
  const refusal = exerciseRefusalFor(mission);
  const changed = change => {
    const next = structuredClone(design);
    change(next);
    return refusal(next);
  };
  assert.equal(changed(next => { next.hosts[0].scheduling = 'deadline'; }), 'Given by the exercise: Rail A cannot be changed here.');
  assert.equal(changed(next => { next.hosts[0].outages = [{ atMs: 10, forMs: 10 }]; }), 'Given by the exercise: Rail A cannot be changed here.');
  assert.equal(changed(next => { next.hosts.push(host('railC')); }), '');
});

test('a step widens what is shown and never narrows it; a part left out shows everything', async () => {
  const { readMission, shows, showsUnit, showsField, showsResult } = await missionModule;
  const mission = readMission({
    show: { views: ['deployment-diagram'], menu: false, properties: false, fields: { host: [] }, results: ['outcome:readings'], tactics: [] },
    steps: {
      properties: { show: { properties: true, fields: { host: ['slots'] } }, highlight: { field: 'Processing lanes' }, text: 'Lanes run jobs.' },
      tactics: { show: { tactics: ['replicate-and-distribute'], views: ['design'] } },
    },
  }, railDesign(), { views });
  let show = mission.show();
  assert.equal(shows(show, 'views', 'topology'), false);
  assert.equal(showsUnit(show, 'properties'), false);
  assert.equal(showsUnit(show, 'palette'), true, 'a part the mission leaves out shows');
  assert.equal(showsField(show, 'host', 'slots'), false);
  assert.equal(showsField(show, 'instance', 'host'), true, 'a kind the mission leaves out shows every field');
  assert.equal(mission.offer.tactic('replicate-and-distribute'), false);

  assert.deepEqual(mission.reveal('properties').highlight, { field: 'Processing lanes' });
  show = mission.show();
  assert.equal(showsUnit(show, 'properties'), true);
  assert.equal(showsField(show, 'host', 'slots'), true);
  assert.equal(showsField(show, 'host', 'id'), false);
  assert.equal(showsUnit(show, 'menu'), false, 'a step that leaves a part out does not hide or show it');
  mission.reveal('tactics');
  assert.equal(mission.offer.tactic('replicate-and-distribute'), true, 'the offer reads the visible set as it is now');
  assert.equal(shows(mission.show(), 'views', 'design'), true);
  assert.equal(mission.reveal('nothing'), null);

  assert.equal(showsResult(show, 'outcome:readings'), true);
  assert.equal(showsResult(show, 'outcome:other'), false);
  assert.equal(showsResult(show, 'outcomes', { inside: ['outcome:readings'] }), true, 'the section around a listed card shows');
  assert.equal(showsResult(show, 'trace'), false);
});

test('steps already taken are applied at once', async () => {
  const { readMission, showsUnit } = await missionModule;
  const mission = readMission({ show: { run: false }, steps: { run: { show: { run: true } } }, revealed: ['run'] }, railDesign(), { views });
  assert.equal(showsUnit(mission.show(), 'run'), true);
});

test('a mission that shows a watchdog\'s timeout opens that field of a given type, and nothing else of it', async () => {
  const { withoutOpenFields } = await import('../../js/architecture-studio/embedding-mission.mjs');
  const start = { types: [{ id: 'Dog', watch: { intervalMs: 1000, timeoutMs: 2000, onFailure: 'restart' } }, { id: 'Worker' }] };
  const timeout = structuredClone(start);
  timeout.types[0].watch.timeoutMs = 3000;
  const shown = { fields: { instance: ['timeoutMs'] } };
  assert.deepEqual(withoutOpenFields(timeout, start, shown), start, 'a changed timeout is not a change to the given type');
  assert.deepEqual(withoutOpenFields(timeout, start, {}), timeout, 'without the field shown, the timeout stays a change');
  const interval = structuredClone(start);
  interval.types[0].watch.intervalMs = 400;
  assert.deepEqual(withoutOpenFields(interval, start, shown), interval, 'the interval stays a change');
});

test('the read-only parts of the Studio are shown as wholes, and a mission may leave each out', async () => {
  const { readMission } = await import('../../js/architecture-studio/embedding-mission.mjs');
  const keys = ['ports', 'history', 'overlays', 'more', 'help', 'banner', 'toasts'];
  const mission = readMission({ show: Object.fromEntries(keys.map(key => [key, false])) }, { version: 1, types: [], instances: [], hosts: [] });
  assert.deepEqual(keys.map(key => mission.show()[key]), keys.map(() => false));
  assert.throws(() => readMission({ show: { toasts: 'no' } }, { version: 1 }), /mission\.show\.toasts: Write true or false\./);
});

test('a stage\'s layout keys are off unless a mission sets them, and a step may set them again', async () => {
  const { readMission } = await import('../../js/architecture-studio/embedding-mission.mjs');
  const design = { version: 1, types: [], instances: [], hosts: [] };
  const plain = readMission({ show: {} }, design).show();
  assert.deepEqual([plain.linkLabels, plain.cards, plain.fill], [undefined, undefined, undefined]);
  const stage = readMission({ show: { linkLabels: false, cards: 'compact', fill: true },
    steps: { edit: { show: { cards: 'full' } } } }, design);
  assert.deepEqual([stage.show().linkLabels, stage.show().cards, stage.show().fill], [false, 'compact', true]);
  stage.reveal('edit');
  assert.equal(stage.show().cards, 'full');
  assert.throws(() => readMission({ show: { cards: 'small' } }, design), /mission\.show\.cards: Write full, compact or pipeline\./);
  assert.throws(() => readMission({ show: { fill: 'yes' } }, design), /mission\.show\.fill: Write true or false\./);
});

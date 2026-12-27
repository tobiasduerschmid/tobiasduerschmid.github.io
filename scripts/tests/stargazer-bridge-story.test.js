const assert = require('node:assert/strict');
const { test } = require('node:test');

const story = import('../../js/voidbound/bridge-story.mjs');
const voyage = import('../../js/voidbound/voyage.mjs');
const registry = import('../../js/voidbound/exercise-registry.mjs');

test('Last Light keeps the original bridge transmission and recording', async () => {
  const { sceneAt } = await story;
  const { missions } = await voyage;
  const scene = sceneAt(3);
  assert.equal(scene.dialogue, missions[3].dialogue);
  assert.equal(scene.clip, 'bridge-3');
});

test('a replacement scene keeps its station readings and uses the exercise’s briefing and voice', async () => {
  const { sceneAt } = await story;
  const { missions } = await voyage;
  const { exerciseById } = await registry;
  const { content } = exerciseById('new-instrument');
  const scene = sceneAt(1);
  assert.equal(scene.station, 'radio');
  assert.deepEqual(scene.status, missions[1].status);
  assert.equal(scene.title, content.title);
  assert.equal(scene.objective, content.objective);
  assert.equal(scene.dialogue, content.bridge.dialogue);
  assert.equal(scene.recap, content.bridge.recap);
  assert.equal(scene.clip, 'bridge-new-instrument');
});

test('the fifth exercise borrows the last station and readings, then the bridge debriefs', async () => {
  const { sceneAt } = await story;
  const { missions } = await voyage;
  const { exercises } = await registry;
  const scene = sceneAt(4);
  assert.equal(scene.station, missions.at(-1).station);
  assert.deepEqual(scene.status, missions.at(-1).status);
  assert.deepEqual(scene.speaker, exercises[4].content.bridge.speaker);
  assert.equal(scene.clip, 'bridge-builders-machine');
  assert.equal(sceneAt(exercises.length), undefined);
});

test('the saved log follows the registry once per exercise, stopping at the first gap', async () => {
  const { restoredMissions } = await story;
  assert.deepEqual(restoredMissions([]), []);
  assert.deepEqual(restoredMissions(['new-instrument']), []);
  const saved = ['last-light', 'new-instrument', 'dead-air', 'dead-air'];
  assert.deepEqual(restoredMissions(saved), ['dead-air', 'new-instrument']);
});

test('a deployment after a gap keeps its own title, debrief key and docking passage', async () => {
  const { updateDeployments, orderedDeployments, passagesAfter } = await story;
  const { createVoyageSession } = await import('../../js/voidbound/voyage-session.mjs');
  const session = createVoyageSession();
  const log = { deployed: [], recovered: new Set() };
  const docking = { design: 'dock', plan: { voice: 'full' } };
  session.visitAfter('keep-watching');
  session.complete();
  await updateDeployments(log, session, docking);
  assert.deepEqual(orderedDeployments(log), [{ id: 'last-light', title: 'Last Light', entry: docking }]);
  assert.deepEqual(passagesAfter(3, log, false), ['voices']);
  assert.deepEqual(passagesAfter(0, log, false), []);
});

test('the ending still finds a docking plan before a gap in deployments', async () => {
  const { voyageEnding } = await story;
  const deployed = [{ plan: { voice: 'full' } }];
  deployed[3] = {};
  assert.equal(voyageEnding({ deployed, recovered: new Set() }).clip, 'voices');
});

test('closing a gap restores newly consecutive decisions once in registry order', async () => {
  const { updateDeployments, orderedDeployments, passagesAfter } = await story;
  const { createVoyageSession } = await import('../../js/voidbound/voyage-session.mjs');
  const visit = createVoyageSession();
  visit.visitAfter('dead-air');
  visit.complete();
  visit.advance();
  const session = createVoyageSession(JSON.parse(JSON.stringify(visit.forSave())));
  const loaded = [];
  const camera = { design: 'camera' };
  const air = { design: 'air' };
  const flow = { ...session, entry: async id => { loaded.push(id); return camera; } };
  const log = { deployed: [], recovered: new Set() };
  await updateDeployments(log, flow);
  assert.deepEqual(loaded, [], 'the later module waits for its predecessor');
  assert.deepEqual(orderedDeployments(log), []);
  session.complete();
  await updateDeployments(log, flow, air);
  await updateDeployments(log, flow, air);
  assert.deepEqual(loaded, ['new-instrument']);
  assert.deepEqual(orderedDeployments(log), [
    { id: 'dead-air', title: 'Dead Air', entry: air },
    { id: 'new-instrument', title: 'A New Instrument Before Dawn', entry: camera },
  ]);
  assert.deepEqual(passagesAfter(0, log, false), []);
});

test('docking follows the latest plan and the ending keeps it after another deployment', async () => {
  const { passagesAfter, voyageEnding } = await story;
  const deployed = [{ plan: { charts: 'full' } }, {}, {}, { plan: { voice: 'full' } }, {}];
  const log = { deployed, recovered: new Set() };
  assert.deepEqual(passagesAfter(2, log, false), []);
  assert.deepEqual(passagesAfter(3, log, false), ['voices']);
  assert.deepEqual(passagesAfter(4, log, true), []);
  assert.equal(voyageEnding(log).clip, 'voices');
});

test('the reunion needs the whole voyage and every station recording, and follows docking', async () => {
  const { passagesAfter } = await story;
  const log = { deployed: [{ plan: { charts: 'full' } }], recovered: new Set(['air', 'command']) };
  assert.deepEqual(passagesAfter(0, log, true), ['home']);
  log.recovered.add('radio');
  assert.deepEqual(passagesAfter(0, log, false), ['home']);
  assert.deepEqual(passagesAfter(0, log, true), ['home', 'reunion']);
  log.deployed.push({});
  assert.deepEqual(passagesAfter(1, log, true), ['reunion']);
});

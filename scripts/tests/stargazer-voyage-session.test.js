const assert = require('node:assert/strict');
const { test } = require('node:test');
const { finishedVoyage } = require('../../tests/helpers/stargazer-voyages.js');

const load = () => import('../../js/voidbound/voyage-session.mjs');

test('a linked film opens the following exercise while saves still resume the original one', async () => {
  const { createVoyageSession } = await load();
  const session = createVoyageSession(await finishedVoyage('dead-air'));
  session.interview().notes = 'Camera notes';
  session.forSave();

  session.visitAfter('keep-watching');
  assert.equal(session.content().id, 'last-light');
  session.interview().notes = 'Docking notes';
  const saved = session.forSave();

  assert.equal(session.voyage().current, 'last-light');
  assert.equal(saved.current, 'new-instrument');
  assert.equal(saved.interviews['last-light'].notes, 'Docking notes');
  assert.equal(createVoyageSession(saved).interview().notes, 'Camera notes');
});

test('replay of a finished exercise and a film with no successor leave the interview open', async () => {
  const { createVoyageSession } = await load();
  const session = createVoyageSession(await finishedVoyage('new-instrument'));
  session.interview().notes = 'Keep the archive open';
  session.visitAfter('dead-air');
  session.visitAfter('builders-machine');
  assert.equal(session.content().id, 'keep-watching');
  assert.equal(session.interview().notes, 'Keep the archive open');
});

test('closing a gap after a linked exercise resumes at the next unfinished mission', async () => {
  const { createVoyageSession } = await load();
  const visit = createVoyageSession();
  visit.visitAfter('dead-air');
  visit.interview().notes = 'Camera work';
  visit.complete();
  assert.equal(visit.advance().id, 'keep-watching');
  const saved = JSON.parse(JSON.stringify(visit.forSave()));
  assert.equal(saved.current, 'dead-air');
  assert.deepEqual(saved.finished, ['new-instrument']);

  const resumed = createVoyageSession(saved);
  resumed.complete();
  assert.equal(resumed.advance().id, 'keep-watching');
  const continued = resumed.forSave();
  assert.equal(continued.current, 'keep-watching');
  assert.equal(continued.interviews['new-instrument'].notes, 'Camera work');
  assert.deepEqual(continued.finished, ['new-instrument', 'dead-air']);
});

test('a second clip visit skips finished successors without changing where the save returns', async () => {
  const { createVoyageSession } = await load();
  const session = createVoyageSession();
  session.visitAfter('dead-air');
  session.complete();
  session.advance();
  session.complete();
  session.advance();
  const resumed = createVoyageSession(session.forSave());
  resumed.visitAfter('dead-air');
  assert.equal(resumed.content().id, 'last-light');
  assert.equal(resumed.forSave().current, 'dead-air');
});

test('advancing over an already finished final mission stops at the end', async () => {
  const { createVoyageSession } = await load();
  const visit = createVoyageSession(await finishedVoyage('keep-watching'));
  visit.visitAfter('last-light');
  visit.complete();
  assert.equal(visit.advance(), null);
  const resumed = createVoyageSession(visit.forSave());
  assert.equal(resumed.content().id, 'last-light');
  resumed.complete();
  assert.equal(resumed.advance(), null);
  assert.equal(resumed.finished(), true);
});

test('restart clears the visit, interview and progress, including the saved return position', async () => {
  const { createVoyageSession } = await load();
  const session = createVoyageSession(await finishedVoyage('dead-air'));
  session.visitAfter('new-instrument');
  session.interview().notes = 'Before restart';

  session.reset();
  assert.equal(session.content().id, 'dead-air');
  assert.equal(session.interview().notes, '');
  const saved = session.forSave();
  assert.equal(saved.current, 'dead-air');
  assert.deepEqual(saved.finished, []);
  assert.deepEqual(saved.checkIns, []);
  assert.equal(saved.products['dead-air'].guard.done, false);
});

test('only a finished exercise advances, with exactly one copy of each check-in after repeated completion', async () => {
  const { createVoyageSession } = await load();
  const session = createVoyageSession();
  assert.equal(session.advance(), null);
  assert.equal(session.complete(), true, 'the first completion hands off to the bridge');
  assert.equal(session.complete(), false, 'another press while the log loads cannot start a second handoff');

  assert.deepEqual(session.voyage().finished, ['dead-air']);
  assert.deepEqual(session.voyage().checkIns, [
    { lesson: 'air', due: 'exercise-2', from: 'dead-air', answers: [] },
    { lesson: 'tactics', due: 'exercise-2', from: 'dead-air', answers: [] },
    { lesson: 'tradeoffs', due: 'debrief', from: 'dead-air', answers: [] },
  ]);
  assert.equal(session.advance().id, 'new-instrument');
  assert.equal(session.forSave().current, 'new-instrument');
});

test('the current preface reflects check-in answers even when an answer replaces the voyage', async () => {
  const { createVoyageSession } = await load();
  const session = createVoyageSession(await finishedVoyage('dead-air'));
  const pending = () => session.getState().view.preface.pending.map(item => item.kind);
  assert.deepEqual(pending(), ['check-in']);
  session.answerCheckIn('air', 'new-instrument', 0);
  assert.deepEqual(pending(), ['check-in']);
  session.answerCheckIn('tactics', 'new-instrument', 0);
  assert.deepEqual(pending(), []);
  assert.equal(session.forSave().checkIns[1].answers[0].at, 'new-instrument');
});

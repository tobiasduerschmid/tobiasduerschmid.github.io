const test = require('node:test');
const assert = require('node:assert/strict');

const board = {
  phases: [{ id: 'read' }, { id: 'edit' }],
  beats: [
    { id: 'start', phase: 'read', view: 'topology', stops: [{ id: 'look' }] },
    { id: 'watch', phase: 'read', view: 'availability', stops: [{ id: 'read' }, { id: 'answer' }] },
    { id: 'fix', phase: 'edit', view: 'deployment-diagram', stops: [{ id: 'move' }] },
  ],
  studio: { mission: {
    given: ['rail'], show: { views: ['topology'] },
    steps: { availability: {}, 'deployment-diagram': {} },
  } },
};

async function atWatch(requested) {
  const { createBoardViews } = await import('../../js/voidbound/board-views.mjs');
  const saved = { done: ['start/look'] };
  const views = createBoardViews(board, { state: () => structuredClone(saved), requested });
  return { saved, views };
}

test('a view key survives repeated updates and reconnecting until the student advances within the same beat', async () => {
  const { saved, views } = await atWatch();
  assert.equal(views.connect(), 'availability');
  views.choose('topology');
  assert.equal(views.current(), 'topology');
  assert.equal(views.connect(), 'topology');
  saved.done.push('watch/read');
  assert.equal(views.current(), 'availability');
});

test('opening an earned view from the address counts as a choice for that stop only', async () => {
  const { saved, views } = await atWatch('topology');
  assert.equal(views.current(), 'topology');
  assert.equal(views.connect(), 'topology');
  assert.equal(views.current(), 'topology');
  saved.done.push('watch/read');
  assert.equal(views.connect(), 'availability');
});

test('a future view in the address cannot open it or reveal its mission step', async () => {
  const { views } = await atWatch('deployment-diagram');
  assert.equal(views.current(), 'availability');
  assert.equal(views.connect(), 'availability');
  assert.deepEqual(views.mission().revealed, ['availability']);
});

test('on Back the earlier beat opens but all earned views remain available after relocking', async () => {
  const { saved, views } = await atWatch();
  saved.done.push('watch/read', 'watch/answer');
  saved.place = { phase: 'read', stops: { read: 'start/look', edit: null } };
  assert.equal(views.connect(), 'topology');
  assert.deepEqual(views.offered(), ['topology', 'availability', 'deployment-diagram']);
  const mission = views.mission(['computer']);
  assert.deepEqual(mission.revealed, ['availability', 'deployment-diagram']);
  assert.deepEqual(mission.given, ['computer']);
  assert.deepEqual(views.mission().given, ['rail']);
});

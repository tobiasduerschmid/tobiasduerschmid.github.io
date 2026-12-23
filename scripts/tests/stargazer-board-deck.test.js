// The deck's instrument pages on short screens (design section 28): which instrument's page the board shows after
// each event, and what each key says about its instrument. Pure functions of js/voidbound/board-deck.mjs; the browser
// side is tests/stargazer-board.spec.js.
const assert = require('node:assert/strict');
const { test } = require('node:test');

const load = () => import('../../js/voidbound/board-deck.mjs');
const deckOf = (showing, present, before = null) => ({ showing, before, present });

// ---------------------------------------------------------------- Which instruments have keys

test('the keys follow the console’s order, Criterion, Air strip, Mara’s pins, Comms, whatever order they appeared in', async () => {
  const { deckPages } = await load();
  assert.deepEqual(deckPages(['comms', 'pins', 'air', 'criterion']), ['criterion', 'air', 'pins', 'comms']);
  assert.deepEqual(deckPages(['pins', 'air']), ['air', 'pins']);
});

test('a deck with one instrument has no row of keys; two or more have one', async () => {
  const { hasKeys } = await load();
  assert.equal(hasKeys(['air']), false);
  assert.equal(hasKeys([]), false);
  assert.equal(hasKeys(['air', 'criterion']), true);
});

// ---------------------------------------------------------------- The board turns the page

test('a replay that starts shows the air strip', async () => {
  const { turnPage } = await load();
  assert.equal(turnPage(deckOf('criterion', ['criterion', 'air', 'pins']), { kind: 'replay' }).showing, 'air');
});

test('a run’s result shows the worst news: a drill over the limit, else a pin over, else the criterion', async () => {
  const { turnPage } = await load();
  const deck = deckOf('air', ['criterion', 'air', 'pins']);
  assert.equal(turnPage(deck, { kind: 'result', over: 1, pinsOver: 1 }).showing, 'criterion');
  assert.equal(turnPage(deck, { kind: 'result', over: 0, pinsOver: 1 }).showing, 'pins');
  assert.equal(turnPage(deck, { kind: 'result', over: 0, pinsOver: 0 }).showing, 'criterion');
  // Before Mara pins anything, a run without a drill over still shows the criterion.
  assert.equal(turnPage(deckOf('air', ['criterion', 'air']), { kind: 'result', over: 0, pinsOver: 0 }).showing, 'criterion');
});

test('a conversation shows Comms, and when it closes the page that showed before it comes back', async () => {
  const { turnPage } = await load();
  const opened = turnPage(deckOf('pins', ['criterion', 'air', 'pins', 'comms']), { kind: 'talk-open' });
  assert.equal(opened.showing, 'comms');
  const closed = turnPage({ ...opened, present: ['criterion', 'air', 'pins'] }, { kind: 'talk-close' });
  assert.equal(closed.showing, 'pins');
});

test('while a conversation lasts, what the board would show waits until it closes; the student’s own choice does not', async () => {
  const { turnPage } = await load();
  let deck = turnPage(deckOf('air', ['air', 'comms']), { kind: 'talk-open' });
  // Mara pins her first limit while she talks: her pins appear, Comms stays in front.
  deck = turnPage({ ...deck, present: ['air', 'pins', 'comms'] }, { kind: 'appear', page: 'pins' });
  assert.equal(deck.showing, 'comms');
  assert.equal(turnPage({ ...deck, present: ['air', 'pins'] }, { kind: 'talk-close' }).showing, 'pins');
  assert.equal(turnPage(deck, { kind: 'choose', page: 'air' }).showing, 'air');
});

test('an instrument that appears for the first time is shown', async () => {
  const { turnPage } = await load();
  assert.equal(turnPage(deckOf('air', ['air', 'criterion']), { kind: 'appear', page: 'criterion' }).showing, 'criterion');
});

test('a line of Kite’s that names an instrument shows it; a line that names none leaves the page', async () => {
  const { turnPage } = await load();
  const deck = deckOf('criterion', ['criterion', 'air', 'pins']);
  assert.equal(turnPage(deck, { kind: 'line', deck: 'air' }).showing, 'air');
  assert.equal(turnPage(deck, { kind: 'line', deck: 'pins' }).showing, 'pins');
  assert.equal(turnPage(deck, { kind: 'line' }).showing, 'criterion');
});

test('the student’s choice of page stays until the next event that turns it', async () => {
  const { turnPage } = await load();
  let deck = turnPage(deckOf('criterion', ['criterion', 'air', 'pins']), { kind: 'choose', page: 'pins' });
  assert.equal(deck.showing, 'pins');
  deck = turnPage(deck, { kind: 'line' });
  assert.equal(deck.showing, 'pins');
  assert.equal(turnPage(deck, { kind: 'replay' }).showing, 'air');
});

test('a page that is not on the deck is never shown: the board keeps the page it has, or the first one there is', async () => {
  const { turnPage } = await load();
  assert.equal(turnPage(deckOf('air', ['air']), { kind: 'line', deck: 'pins' }).showing, 'air');
  assert.equal(turnPage(deckOf('pins', ['criterion', 'air']), { kind: 'line' }).showing, 'criterion');
  assert.equal(turnPage(deckOf(null, []), { kind: 'replay' }).showing, null);
});

// ---------------------------------------------------------------- What each key says

test('the criterion’s key says whether it is set, whether it was run, and how many drills are over the limit', async () => {
  const { criterionWords } = await load();
  assert.equal(criterionWords({ set: false, run: false, over: 0 }), 'not set');
  assert.equal(criterionWords({ set: true, run: false, over: 0 }), 'not run');
  assert.equal(criterionWords({ set: true, run: true, over: 0 }), 'all within');
  assert.equal(criterionWords({ set: true, run: true, over: 1 }), '1 over');
  assert.equal(criterionWords({ set: true, run: true, over: 3 }), '3 over');
});

test('the air strip’s key says what the replay it shows did to the air', async () => {
  const { airWords } = await load();
  assert.equal(airWords(null), 'no run yet');
  assert.equal(airWords({ airStopsAt: null }), 'air kept moving');
  assert.equal(airWords({ airStopsAt: 20 }), 'air stopped');
});

test('the pins’ key says whether they were measured, and how many are over', async () => {
  const { pinsWords } = await load();
  assert.equal(pinsWords([]), 'not measured');
  assert.equal(pinsWords([{ holds: true }, { holds: true }]), 'hold');
  assert.equal(pinsWords([{ holds: false }, { holds: true }]), '1 over');
  assert.equal(pinsWords([{ holds: false }, { holds: false }]), '2 over');
});

// ---------------------------------------------------------------- Keys whose page changed out of sight

test('a key whose words changed while its page was hidden is marked until its page shows', async () => {
  const { markChanged } = await load();
  const before = { criterion: 'not run', air: 'no run yet', pins: 'not measured' };
  const after = { criterion: '1 over', air: 'air stopped', pins: 'not measured' };
  assert.deepEqual([...markChanged(new Set(), before, after, 'criterion')].sort(), ['air']);
  // Opening the air strip takes its mark away; the mark of a page still hidden stays.
  assert.deepEqual([...markChanged(new Set(['air', 'pins']), after, after, 'air')], ['pins']);
});

test('a key that has just appeared is not marked as changed', async () => {
  const { markChanged } = await load();
  assert.deepEqual([...markChanged(new Set(), { air: 'air stopped' }, { air: 'air stopped', pins: 'not measured' }, 'air')], []);
});

test('another run on the strip marks its key, even when its words stay the same', async () => {
  const { markChanged } = await load();
  const lastNight = { airStopsAt: 20 };
  const drill = { airStopsAt: 20 };
  assert.deepEqual([...markChanged(new Set(), { air: lastNight }, { air: drill }, 'criterion')], ['air']);
  assert.deepEqual([...markChanged(new Set(), { air: lastNight }, { air: lastNight }, 'criterion')], []);
});

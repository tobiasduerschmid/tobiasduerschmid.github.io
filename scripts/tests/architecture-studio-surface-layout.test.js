// Saved positions and taller cards: a card that grows (overlay or tactic rows) pushes the cards below it down
// for display, and the saved positions stay as they were.
const assert = require('node:assert/strict');
const test = require('node:test');

const layout = import('../../js/architecture-studio/diagram-surface-layout.mjs');

/** A card as the layout measures it: its node, its rendered size, and the height its rows add. */
const card = (id, width, height, rows = 0) => ({ node: { id }, card: { offsetWidth: width, offsetHeight: height }, rowsHeight: rows });
const gap = 30;

test('a card that grows over the card saved 20 px below it pushes that card down by the overlap plus the gap', async () => {
  const { diagramBoxes } = await layout;
  // Saved when the upper card was 60 px tall; overlay rows have made it 100 px tall.
  const positions = { upper: { x: 100, y: 100 }, lower: { x: 100, y: 180 } };
  const saved = structuredClone(positions);
  const boxes = diagramBoxes([card('upper', 160, 100, 40), card('lower', 160, 60)], positions);
  assert.deepEqual([boxes.get('upper').y, boxes.get('lower').y], [100, 100 + 100 + gap]);
  assert.deepEqual(positions, saved, 'the shift is for display only');
});

test('the shift passes on to the cards further down', async () => {
  const { diagramBoxes } = await layout;
  const positions = { first: { x: 0, y: 0 }, second: { x: 0, y: 80 }, third: { x: 0, y: 160 } };
  const boxes = diagramBoxes([card('first', 160, 100, 40), card('second', 160, 60), card('third', 160, 60)], positions);
  assert.deepEqual(['first', 'second', 'third'].map(id => boxes.get(id).y), [0, 130, 220]);
});

test('cards that do not overlap keep their saved positions', async () => {
  const { diagramBoxes } = await layout;
  // Side by side, and one above the other with room to spare.
  const positions = { left: { x: 0, y: 0 }, right: { x: 200, y: 20 }, below: { x: 0, y: 120 } };
  const boxes = diagramBoxes([card('left', 160, 100), card('right', 160, 100), card('below', 160, 60)], positions);
  assert.deepEqual(['left', 'right', 'below'].map(id => [boxes.get(id).x, boxes.get(id).y]), [[0, 0], [200, 20], [0, 120]]);
});

test('a card pushed past the saved top of the next card pushes that card too', async () => {
  const { diagramBoxes } = await layout;
  // The second card moves to 130, below the third card's saved top at 110.
  const positions = { first: { x: 0, y: 0 }, second: { x: 0, y: 80 }, third: { x: 0, y: 110 } };
  const boxes = diagramBoxes([card('first', 160, 100, 40), card('second', 160, 20), card('third', 160, 60)], positions);
  assert.deepEqual(['first', 'second', 'third'].map(id => boxes.get(id).y), [0, 130, 180]);
});

test('cards that already overlap where they were saved stay there, as a drop on a card leaves them', async () => {
  const { diagramBoxes } = await layout;
  const positions = { first: { x: 0, y: 0 }, dropped: { x: 40, y: 30 } };
  const boxes = diagramBoxes([card('first', 160, 100), card('dropped', 160, 60)], positions);
  assert.deepEqual(['first', 'dropped'].map(id => boxes.get(id).y), [0, 30]);
});

test('with rows shown, a card dropped onto a card it looked clear of moves below it instead of covering it', async () => {
  const { diagramBoxes } = await layout;
  // The upper card shows 40 px of rows; the second card is shifted below them, and a third is dropped just under
  // the upper card's displayed bottom, over the shifted second card but clear of the upper card.
  const positions = { upper: { x: 0, y: 0 }, second: { x: 0, y: 70 }, dropped: { x: 0, y: 106 } };
  const boxes = diagramBoxes([card('upper', 160, 100, 40), card('second', 160, 100, 40), card('dropped', 160, 100, 40)], positions);
  const ys = ['upper', 'second', 'dropped'].map(id => boxes.get(id).y);
  assert.deepEqual(ys, [0, 100 + gap, 2 * (100 + gap)]);
});

test('a role stereotype line counts as added height, so the card below moves down instead of being covered', async () => {
  const { diagramBoxes } = await layout;
  // Saved when the upper card had no stereotype; the «filter» line now makes it 20 px taller.
  const upper = { node: { id: 'upper' }, card: { offsetWidth: 160, offsetHeight: 80 }, styleRole: { offsetHeight: 20 } };
  const positions = { upper: { x: 0, y: 0 }, lower: { x: 0, y: 70 } };
  const boxes = diagramBoxes([upper, card('lower', 160, 60)], positions);
  assert.equal(boxes.get('lower').y, 80 + gap);
});

// A connector's reply row runs right to left, from the left side of one card to the right side of the next.
test('a right-to-left route between facing card sides is straight or elbowed, never a loop around the cards', async () => {
  const { diagramRoute } = await layout;
  const right = { x: 400, y: 100, width: 120, height: 60 };
  const left = { x: 100, y: 100, width: 120, height: 60 };
  const straight = diagramRoute({ x: 400, y: 130 }, { x: 220, y: 130 }, right, left);
  assert.equal(straight.path, 'M400 130 H220');
  const lower = { ...left, y: 110 };
  const elbow = diagramRoute({ x: 400, y: 130 }, { x: 220, y: 140 }, right, lower);
  assert.ok(elbow.segments.every(segment => segment.x >= 220 && segment.x + segment.width <= 400), 'stays between the two cards');
});

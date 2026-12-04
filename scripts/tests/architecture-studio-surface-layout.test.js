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

test('stereotype and tagged-value lines count as added height, so the card below moves down instead of being covered', async () => {
  const { diagramBoxes } = await layout;
  // Saved when the upper card had neither; the «filter» line and a {startup = 1000 ms} line now make it 20 px taller.
  const upper = { node: { id: 'upper' }, card: { offsetWidth: 160, offsetHeight: 80 }, annotations: [{ offsetHeight: 12 }, { offsetHeight: 8 }] };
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

// Saved positions sit on the 10-unit layout grid, but a port's height on its card follows the card's text, so a
// component's port and a connector's port never meet on the same grid line by placement alone.
const ports = { tolerance: 5 };
const wire = (fromNode, fromY, toNode, toY) => ({ from: { node: fromNode, y: fromY }, to: { node: toNode, y: toY } });

test('a card whose port is within half a grid step of its partner port moves by the difference, so the wire is straight', async () => {
  const { portAlignmentShifts } = await layout;
  const boxes = new Map([['component', { x: 0, y: 200 }], ['connector', { x: 300, y: 150 }]]);
  // The component's port is 72.83 below its top, the connector's 119.74: 272.83 against 269.74.
  const shifts = portAlignmentShifts(boxes, [wire('component', 272.83, 'connector', 269.74)], ports);
  assert.deepEqual([...shifts.keys()], ['connector'], 'the card further right moves; the other keeps its place');
  assert.ok(Math.abs(269.74 + shifts.get('connector') - 272.83) < 1e-9);
});

test('ports further apart than half a grid step stay where the student put them', async () => {
  const { portAlignmentShifts } = await layout;
  const boxes = new Map([['left', { x: 0, y: 200 }], ['right', { x: 300, y: 200 }]]);
  assert.equal(portAlignmentShifts(boxes, [wire('left', 270, 'right', 275.01)], ports).size, 0);
  assert.equal(portAlignmentShifts(boxes, [wire('left', 270, 'right', 280)], ports).size, 0);
  assert.equal(portAlignmentShifts(boxes, [wire('left', 270, 'right', 275)], ports).get('right'), -5, 'half a step still lines up');
});

test('a chain lines up from left to right, each card moving to its already placed neighbour', async () => {
  const { portAlignmentShifts } = await layout;
  const boxes = new Map([['source', { x: 0, y: 200 }], ['channel', { x: 300, y: 150 }], ['sink', { x: 600, y: 200 }]]);
  const shifts = portAlignmentShifts(boxes, [
    wire('channel', 269.74, 'sink', 272.83), wire('source', 272.83, 'channel', 269.74),
  ], ports);
  assert.ok(Math.abs(shifts.get('channel') - 3.09) < 1e-9);
  assert.equal(shifts.has('sink'), false, 'the sink already meets the channel as the channel is shown');
});

test('a card that already meets one neighbour keeps that wire straight instead of chasing another', async () => {
  const { portAlignmentShifts } = await layout;
  const boxes = new Map([['upper', { x: 0, y: 100 }], ['lower', { x: 0, y: 300 }], ['joint', { x: 300, y: 200 }]]);
  const shifts = portAlignmentShifts(boxes, [wire('upper', 250, 'joint', 250), wire('lower', 253, 'joint', 250)], ports);
  assert.equal(shifts.size, 0);
});

test('a card that holds other cards never moves, so what it holds stays inside it', async () => {
  const { portAlignmentShifts } = await layout;
  const boxes = new Map([['device', { x: 0, y: 200 }], ['server', { x: 300, y: 200 }]]);
  const shifts = portAlignmentShifts(boxes, [wire('server', 250, 'device', 253)], { ...ports, fixed: new Set(['device']) });
  assert.equal(shifts.get('server'), 3, 'the movable card moves to meet it instead');
});

test('a route whose ends differ by less than half a unit is drawn straight', async () => {
  const { diagramRoute } = await layout;
  const route = diagramRoute({ x: 100, y: 272.83 }, { x: 300, y: 272.8300000001 });
  assert.equal(route.path, 'M100 272.83 H300');
});

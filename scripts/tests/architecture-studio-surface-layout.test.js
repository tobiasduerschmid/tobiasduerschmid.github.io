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

// The snap grid: every place a student can move a card to (a drag or a Move button) is a crossing of this grid, so
// the layout shows cards only there. A card it put between grid lines could never be moved back into line with it.
const grid = 10;
const onGrid = box => box.x % grid === 0 && box.y % grid === 0;

test('cards without a saved position are placed on the snap grid, whatever their sizes', async () => {
  const { diagramBoxes } = await layout;
  const cards = [card('a', 163, 71), card('b', 157, 47), card('c', 171, 93), card('d', 149, 58)]
    .map((item, index) => ({ ...item, node: { ...item.node, column: index % 2 } }));
  const boxes = diagramBoxes(cards, {}, { grid });
  for (const [id, box] of boxes) assert.ok(onGrid(box), `${id} at ${box.x}, ${box.y} is on the grid`);
  // Still apart: each card in a column starts at least a row gap below the one above it.
  assert.ok(boxes.get('c').y >= boxes.get('a').y + 71 + gap);
  assert.ok(boxes.get('d').y >= boxes.get('b').y + 47 + gap);
});

test('a card pushed below a taller card lands on the snap grid, at least a row gap below it', async () => {
  const { diagramBoxes } = await layout;
  // The upper card shows rows that make it 103 px tall; the lower card was saved 80 px below its top.
  const boxes = diagramBoxes([card('upper', 160, 103, 43), card('lower', 160, 60)],
    { upper: { x: 100, y: 100 }, lower: { x: 100, y: 180 } }, { grid });
  const lower = boxes.get('lower');
  assert.ok(onGrid(lower), `lower at ${lower.y} is on the grid`);
  assert.ok(lower.y >= 100 + 103 + gap, 'clear of the upper card');
  assert.ok(lower.y < 100 + 103 + gap + grid, 'and no further than the next grid line');
});

test('a position saved between grid lines, as older drafts hold, is shown on the nearest grid line', async () => {
  const { diagramBoxes } = await layout;
  const positions = { legacy: { x: 24, y: 57 } };
  const saved = structuredClone(positions);
  const boxes = diagramBoxes([card('legacy', 160, 60)], positions, { grid });
  assert.deepEqual([boxes.get('legacy').x, boxes.get('legacy').y], [20, 60]);
  assert.deepEqual(positions, saved, 'the saved position is not rewritten until the card is moved');
});

// Captions of routes that run between close cards: each caption stays beside its own route and no line crosses it.
const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const geometry = { overlaps };
/** An orthogonal route through `points`, as diagramRoute returns it. */
function routeThrough(points) {
  const segments = points.slice(1).map((end, index) => {
    const start = points[index];
    return { start, end, horizontal: start.y === end.y, x: Math.min(start.x, end.x), y: Math.min(start.y, end.y),
      width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y) };
  });
  return { segments };
}
const crosses = (segment, box) => segment.x <= box.x + box.width && segment.x + segment.width >= box.x
  && segment.y <= box.y + box.height && segment.y + segment.height >= box.y;
const distance = (segment, box) => Math.hypot(
  Math.max(0, box.x - (segment.x + segment.width), segment.x - (box.x + box.width)),
  Math.max(0, box.y - (segment.y + segment.height), segment.y - (box.y + box.height)));

test('a caption wider than the gap between two cards sits beside its own route, crossed by no line', async () => {
  const { diagramLabelBox, diagramRouteLabel } = await layout;
  // Two outcomes, one above the other, both emit on one output card to their right: an activity diagram with two
  // rules for one input. The upper route carries the caption; the gap between the cards is narrower than it.
  const cards = [
    { x: 830, y: 188, width: 208, height: 132 }, { x: 830, y: 358, width: 208, height: 132 }, { x: 1158, y: 268, width: 210, height: 130 },
  ];
  const upper = routeThrough([{ x: 1040, y: 283 }, { x: 1090, y: 283 }, { x: 1090, y: 368 }, { x: 1158, y: 368 }]);
  const lower = routeThrough([{ x: 1040, y: 453 }, { x: 1105, y: 453 }, { x: 1105, y: 368 }, { x: 1158, y: 368 }]);
  const lines = [...upper.segments, ...lower.segments];
  const size = { width: 150, height: 24 };
  const box = diagramLabelBox(diagramRouteLabel(geometry, upper, cards, size, lines), size);
  assert.deepEqual(lines.filter(segment => crosses(segment, box)), [], 'no line runs through the caption');
  assert.deepEqual(cards.filter(other => overlaps(other, box)), [], 'the caption covers no card');
  const own = Math.min(...upper.segments.map(segment => distance(segment, box)));
  const other = Math.min(...lower.segments.slice(0, 2).map(segment => distance(segment, box)));
  assert.ok(own <= 30, `the caption is beside its own route (${own} px away)`);
  assert.ok(own < other, `the caption is nearer its own route (${own} px) than the other route (${other} px)`);
});

test('a caption with room beside the middle of its route stays there', async () => {
  const { diagramRouteLabel } = await layout;
  const route = routeThrough([{ x: 0, y: 100 }, { x: 400, y: 100 }]);
  assert.deepEqual(diagramRouteLabel(geometry, route, [], { width: 100, height: 20 }, route.segments), { x: 200, y: 85 });
});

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

test('a caption with no room beside the middle or the quarters of its route slides along it to a free place', async () => {
  const { diagramLabelBox, diagramRouteLabel } = await layout;
  // A channel between a card on its left and three on its right. The caption is wider than the channel, so it only fits
  // where two of the cards on the right leave a gap, a little below the first quarter of the route.
  const cards = [{ x: 0, y: 0, width: 200, height: 420 }, { x: 260, y: 0, width: 200, height: 118 }, { x: 260, y: 150, width: 200, height: 270 }];
  const channel = routeThrough([{ x: 230, y: 20 }, { x: 230, y: 400 }]);
  const size = { width: 90, height: 24 };
  const box = diagramLabelBox(diagramRouteLabel(geometry, channel, cards, size, channel.segments), size);
  assert.deepEqual(cards.filter(card => overlaps(card, box)), [], `it covers no card: ${JSON.stringify(box)}`);
  assert.deepEqual(channel.segments.filter(segment => crosses(segment, box)), [], 'and its own line does not cross it');
});

test('a caption a little too wide for every free place just touches the cards, and no line runs through its text', async () => {
  const { diagramLabelBox, diagramRouteLabel, sharedArea } = await layout;
  // The gap between the cards is 4 narrower than the caption, and a second line runs where the caption would stand first.
  const cards = [{ x: 0, y: 0, width: 200, height: 300 }, { x: 300, y: 0, width: 200, height: 300 }];
  const own = routeThrough([{ x: 200, y: 100 }, { x: 250, y: 100 }, { x: 250, y: 200 }, { x: 300, y: 200 }]);
  const lines = [...own.segments, ...routeThrough([{ x: 200, y: 85 }, { x: 300, y: 85 }]).segments];
  const size = { width: 104, height: 20 };
  const box = diagramLabelBox(diagramRouteLabel(geometry, own, cards, size, lines), size);
  assert.deepEqual(lines.filter(segment => crosses(segment, box)), [], `no line crosses it: ${JSON.stringify(box)}`);
  assert.equal(cards.reduce((sum, card) => sum + sharedArea(card, box), 0), 4 * size.height, 'the cards cover only what cannot fit between them');
});

test('a caption with room beside the middle of its route stays there', async () => {
  const { diagramRouteLabel } = await layout;
  const route = routeThrough([{ x: 0, y: 100 }, { x: 400, y: 100 }]);
  assert.deepEqual(diagramRouteLabel(geometry, route, [], { width: 100, height: 20 }, route.segments), { x: 200, y: 85 });
});

// Lines that cannot run directly from an output (a card's right side) to an input (a card's left side): the target
// stands above, below or left of its source. Lines are painted under the cards, so a line that runs behind a card is
// lost there: it must go round every card, the two it joins included.
const edgesOf = box => ({ left: box.x, right: box.x + box.width, top: box.y, bottom: box.y + box.height });
/** The ports the lines join: an output in the middle of a card's right side, an input in the middle of its left side. */
const output = box => ({ x: box.x + box.width, y: box.y + box.height / 2 });
const input = box => ({ x: box.x, y: box.y + box.height / 2 });
/** The cards a route runs behind, or nearer than `room` to. Where it leaves and enters its own two it may be nearer, but not behind them. */
function cardsMet(route, cards, { from, to, room = 0 }) {
  const last = route.segments.length - 1;
  return cards.filter(card => route.segments.some((segment, index) => {
    const least = (card === from && index === 0) || (card === to && index === last) ? 0 : room;
    return segment.x < card.x + card.width + least && segment.x + segment.width > card.x - least
      && segment.y < card.y + card.height + least && segment.y + segment.height > card.y - least;
  }));
}
/** Whether the route is one unbroken line of horizontal and vertical stretches from `source` to `target`. */
function joins(route, source, target) {
  const points = [route.segments[0].start, ...route.segments.map(segment => segment.end)];
  return points[0].x === source.x && points[0].y === source.y && points.at(-1).x === target.x && points.at(-1).y === target.y
    && points.slice(1).every((point, index) => point.x === points[index].x || point.y === points[index].y);
}
const crossings = (route, line) => route.segments.filter(a => line.segments.some(b => a.horizontal !== b.horizontal && overlaps(a, b))).length;
// Two stretches of different lines on one track read as a junction.
const sharesTrack = (route, line) => route.segments.some(a => line.segments.some(b => a.horizontal === b.horizontal
  && Math.abs(a.horizontal ? a.y - b.y : a.x - b.x) < 4
  && (a.horizontal ? Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) : Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)) > 4));

test('a line to a card above that reaches over its source runs midway through the gap between the two, behind neither', async () => {
  const { diagramRoute } = await layout;
  // Dead Air's fans, moved under the cabin air they blow into: the cabin's left side stands above the middle of the fans.
  const fans = { x: 18, y: 92, width: 224, height: 112 };
  for (const gap of [24, 35, 39, 60]) {
    const cabin = { x: 148, y: fans.y - gap - 152, width: 224, height: 152 };
    const [source, target] = [{ x: 242, y: 178 }, { x: 148, y: cabin.y + 126 }];
    const route = diagramRoute(source, target, fans, cabin);
    assert.ok(joins(route, source, target));
    assert.deepEqual(cardsMet(route, [fans, cabin], { from: fans, to: cabin }), [], `${gap} apart: ${route.path}`);
    const across = route.segments.filter(segment => segment.horizontal).sort((a, b) => b.width - a.width)[0];
    const [above, below] = [across.y - edgesOf(cabin).bottom, edgesOf(fans).top - across.y];
    assert.ok(Math.abs(above - below) <= 1, `${gap} apart, it runs ${above} under the one card and ${below} over the other`);
  }
});

test('with no room between the two cards, the line goes round them', async () => {
  const { diagramRoute } = await layout;
  const lower = { x: 0, y: 200, width: 220, height: 110 };
  for (const [label, x] of [['reaching right of', 130], ['reaching left of', -130], ['straight above', 0]]) {
    const upper = { x, y: 42, width: 220, height: 150 };
    for (const [from, to] of [[lower, upper], [upper, lower]]) {
      const route = diagramRoute(output(from), input(to), from, to);
      assert.ok(joins(route, output(from), input(to)));
      assert.deepEqual(cardsMet(route, [lower, upper], { from, to }), [], `a card ${label} the other, 8 px apart`);
    }
  }
});

test('a card close in front of a port still leaves the line its way out between the two', async () => {
  const { diagramRoute } = await layout;
  const from = { x: 300, y: 200, width: 200, height: 120 };
  const to = { x: 0, y: 200, width: 200, height: 120 };
  for (const gap of [16, 8]) {
    const inFront = { x: 500 + gap, y: 180, width: 200, height: 200 };
    const route = diagramRoute(output(from), input(to), from, to, { obstacles: [inFront] });
    assert.ok(joins(route, output(from), input(to)));
    assert.deepEqual(cardsMet(route, [from, to, inFront], { from, to }), [], `a card ${gap} in front: ${route.path}`);
  }
});

test('wherever cards stand apart, no line runs behind one or against its ports', async () => {
  const { diagramRoute } = await layout;
  // A fixed pseudo-random stream (mulberry32), so the arrangements are the same on every run.
  let seed = 20261223;
  const next = () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  const apart = (a, b) => !overlaps({ x: a.x - 24, y: a.y - 24, width: a.width + 48, height: a.height + 48 }, b);
  // A port's pin and its handle stand out of the card's edge by less than this.
  const room = 9;
  for (let arrangement = 0; arrangement < 300; arrangement++) {
    const cards = [];
    while (cards.length < 6) {
      const card = { x: Math.round(next() * 90) * 10, y: Math.round(next() * 70) * 10, width: 200 + Math.round(next() * 6) * 10, height: 70 + Math.round(next() * 14) * 10 };
      if (cards.every(other => apart(card, other))) cards.push(card);
    }
    for (const from of cards) for (const to of cards) {
      const obstacles = cards.filter(card => card !== from && card !== to);
      const route = diagramRoute(output(from), input(to), from, to, { obstacles });
      assert.ok(joins(route, output(from), input(to)));
      // A direct line may pass nearer than a detour: it only has to miss the card.
      const met = cardsMet(route, cards, { from, to, room: route.segments.length > 3 ? room : 0 });
      assert.deepEqual(met, [], `arrangement ${arrangement}: ${JSON.stringify({ from, to, met, path: route.path })}`);
    }
  }
});

test('a line to a card just right of its source stays in the gap between them', async () => {
  const { diagramRoute } = await layout;
  const left = { x: 0, y: 0, width: 200, height: 100 };
  const right = { x: 230, y: 30, width: 200, height: 100 };
  const [source, target] = [output(left), input(right)];
  const route = diagramRoute(source, target, left, right);
  assert.ok(joins(route, source, target));
  assert.ok(route.segments.every(segment => segment.x >= source.x && segment.x + segment.width <= target.x
    && segment.y >= source.y && segment.y + segment.height <= target.y), `no loop below or above the cards: ${route.path}`);
});

test('a detour takes the way round that crosses no drawn line, when it is not much longer', async () => {
  const { diagramRoute } = await layout;
  // A feedback line from the last card of a row to the first can go below the row or above it. Below is a little
  // shorter, but another line comes up from there.
  const first = { x: 0, y: 0, width: 200, height: 120 };
  const last = { x: 500, y: 0, width: 200, height: 120 };
  const [source, target] = [{ x: 700, y: 80 }, { x: 0, y: 80 }];
  const alone = diagramRoute(source, target, last, first);
  assert.ok(alone.segments.some(segment => segment.horizontal && segment.y > 120), 'on its own it runs below');
  const drawn = routeThrough([{ x: 350, y: 60 }, { x: 350, y: 400 }]);
  const beside = diagramRoute(source, target, last, first, { drawn: drawn.segments });
  assert.equal(crossings(beside, drawn), 0);
  assert.deepEqual(cardsMet(beside, [first, last], { from: last, to: first }), []);
});

test('a detour keeps off the track of a drawn line, so the two never read as one', async () => {
  const { diagramRoute } = await layout;
  const first = { x: 0, y: 0, width: 200, height: 120 };
  const last = { x: 500, y: 0, width: 200, height: 120 };
  const outer = diagramRoute({ x: 700, y: 60 }, { x: 0, y: 60 }, last, first);
  const inner = diagramRoute({ x: 700, y: 90 }, { x: 0, y: 90 }, last, first, { drawn: outer.segments });
  assert.equal(sharesTrack(inner, outer), false);
  assert.deepEqual(cardsMet(inner, [first, last], { from: last, to: first }), []);
});

// Stargazer's first exercise leaves room under its row of three computers for the cable between the outer two
// (js/voidbound/board-blueprint.mjs), so a line that meets nothing on this way keeps it.
test('a line to a card ahead passes what stands between below the lower of its two cards, while nothing is in its way there', async () => {
  const { diagramRoute } = await layout;
  const railA = { x: 0, y: 0, width: 267, height: 460 };
  const reserve = { x: 315, y: 0, width: 267, height: 305 };
  const railB = { x: 630, y: 0, width: 211, height: 95 };
  const [source, target] = [{ x: 267, y: 79 }, { x: 630, y: 79 }];
  const across = route => route.segments.filter(segment => segment.horizontal).sort((a, b) => b.width - a.width)[0];
  const cable = diagramRoute(source, target, railA, railB, { obstacles: [reserve] });
  assert.ok(joins(cable, source, target));
  assert.deepEqual(cardsMet(cable, [railA, reserve, railB], { from: railA, to: railB }), []);
  assert.ok(across(cable).y > 460 && across(cable).y < 490, `just below the lowest computer: ${cable.path}`);

  // A card under the row, or a line that comes up through it, is in the way there: over the top it meets neither.
  const below = { x: 315, y: 440, width: 267, height: 120 };
  const comingUp = routeThrough([{ x: 448, y: 600 }, { x: 448, y: 305 }]);
  for (const [label, options] of [['a card', { obstacles: [reserve, below] }], ['a line', { obstacles: [reserve], drawn: comingUp.segments }]]) {
    const other = diagramRoute(source, target, railA, railB, options);
    assert.ok(joins(other, source, target));
    assert.deepEqual(cardsMet(other, [railA, reserve, railB, ...options.obstacles], { from: railA, to: railB }), [], `${label} in the way: ${other.path}`);
    assert.ok(across(other).y < 0, `${label} in the way, it runs over the top: ${other.path}`);
  }
});

test('two lines between the same two ports leave room for a caption between them, all the way from one card to the other', async () => {
  const { diagramRoute } = await layout;
  const { parallelGap } = await import('../../js/architecture-studio/diagram-detour.mjs');
  // Two transitions between the same two states: to a state ahead, behind and above. Their ports sit low on the cards, so
  // both lines to the state behind are shortest below the two, one under the other; that state is a little taller, and the
  // usual distance below it would leave the second line only 12 under the first.
  const state = { x: 0, y: 200, width: 210, height: 120 };
  const low = point => ({ ...point, y: point.y + 40 });
  for (const [label, other] of [['ahead', { ...state, x: 440 }], ['behind', { ...state, x: -440, height: 132 }], ['above', { ...state, y: 0 }]]) {
    const [source, target] = [low(output(state)), low(input(other))];
    const first = diagramRoute(source, target, state, other);
    const second = diagramRoute(source, target, state, other, { offset: parallelGap, drawn: first.segments.map(segment => ({ ...segment, gap: parallelGap })) });
    assert.ok(joins(second, source, target));
    // Both leave and enter by the same ports, so their first and last stretches lie on one another.
    for (const a of second.segments.slice(1, -1)) for (const b of first.segments) {
      const [across, along, length] = a.horizontal ? ['y', 'x', 'width'] : ['x', 'y', 'height'];
      const together = a.horizontal === b.horizontal && Math.min(a[along] + a[length], b[along] + b[length]) - Math.max(a[along], b[along]) > 0;
      if (together) assert.ok(Math.abs(a[across] - b[across]) >= parallelGap, `to a state ${label}: ${first.path} and ${second.path}`);
    }
  }
});

test('a right-to-left line that cannot run directly goes round the cards too', async () => {
  const { diagramRoute } = await layout;
  // A connector's reply row leaves a card's left side for another's right side; here the target stands below its source.
  const upper = { x: 100, y: 0, width: 200, height: 100 };
  const lower = { x: 180, y: 160, width: 200, height: 100 };
  const [source, target] = [input(upper), output(lower)];
  const route = diagramRoute(source, target, upper, lower);
  assert.ok(joins(route, source, target));
  assert.deepEqual(cardsMet(route, [upper, lower], { from: upper, to: lower }), []);
});

test('a card dropped on another still has its line', async () => {
  const { diagramRoute } = await layout;
  const under = { x: 0, y: 0, width: 220, height: 120 };
  const over = { x: 60, y: 20, width: 220, height: 120 };
  assert.ok(joins(diagramRoute(output(under), input(over), under, over), output(under), input(over)));
});

// Arrowheads: drawn over the cards, so that the port a line enters does not cover them.
test('an arrowhead points into the port, its tip on the edge the line comes from', async () => {
  const { diagramArrowheads } = await layout;
  const line = routeThrough([{ x: 100, y: 50 }, { x: 160, y: 50 }, { x: 160, y: 90 }, { x: 300, y: 90 }]);
  const numbers = path => path.match(/-?[\d.]+/g).map(Number);
  // A port 12 across stands with its middle at the line's end.
  const [backX, , tipX, tipY, otherBackX] = numbers(diagramArrowheads(line, {}, { reach: 6 }));
  assert.deepEqual([tipX, tipY], [294, 90]);
  assert.ok(backX < tipX && backX === otherBackX, 'it opens against the direction of the line');
  // Without a port, as at a state, it reaches the card's edge itself.
  assert.deepEqual(numbers(diagramArrowheads(line, {}, {})).slice(2, 4), [300, 90]);
  // A line both ways has one at its source too, pointing the other way.
  const both = numbers(diagramArrowheads(line, { reach: 6 }, { reach: 6 }, true));
  assert.deepEqual(both.slice(8, 10), [106, 50]);
  assert.ok(both[6] > 106, 'it opens towards the line');
});

test('a line that overshoots its turn and comes back is drawn straight, turning where it came back to', async () => {
  const { diagramStraightened } = await layout;
  // As the connector stage drew it: right past its turn, a step aside, back left, then on.
  const route = diagramStraightened([{ x: 436, y: 89.9 }, { x: 453.5, y: 89.9 }, { x: 453.5, y: 98 }, { x: 450, y: 98 }, { x: 450, y: 64.1 }, { x: 470, y: 64.1 }]);
  assert.equal(route.path, 'M436 89.9 H450 V64.1 H470');
  assert.ok(route.segments.every((segment, index, all) => index === 0 || segment.horizontal !== all[index - 1].horizontal));
  // A line that never comes back is left as it is.
  assert.equal(diagramStraightened([{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 40 }, { x: 60, y: 40 }]).path, 'M0 0 H20 V40 H60');
});

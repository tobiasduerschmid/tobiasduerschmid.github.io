// The shapes of all lines of a diagram together: which lines give way to which, and what stays still while a student
// drags a card. How one line finds its way is tested in architecture-studio-surface-layout.test.js.
const assert = require('node:assert/strict');
const test = require('node:test');

const routing = import('../../js/architecture-studio/diagram-line-routes.mjs');

const card = (x, y, width = 200, height = 100) => ({ x, y, width, height });
/** A line from an output of card `source` to an input of card `target`; `row` places its ports down the cards' sides. */
function line(cards, id, source, target, { row = 50, sourcePort = `${source}.${id}`, targetPort = `${target}.${id}` } = {}) {
  const [from, to] = [cards.get(source), cards.get(target)];
  return { id, source, target, sourcePort, targetPort, offset: 0, from: { x: from.x + from.width, y: from.y + row }, to: { x: to.x, y: to.y + row } };
}
const overlap = (a, b, along, length) => Math.min(a[along] + a[length], b[along] + b[length]) - Math.max(a[along], b[along]);
/** Whether stretches of two lines lie on one track, where they read as one line that branches. */
const shareTrack = (one, other) => one.segments.some(a => other.segments.some(b => a.horizontal === b.horizontal
  && Math.abs(a.horizontal ? a.y - b.y : a.x - b.x) < 4 && overlap(a, b, ...(a.horizontal ? ['x', 'width'] : ['y', 'height'])) > 4));
const runsBehind = (shape, box) => shape.segments.some(segment => segment.x < box.x + box.width && segment.x + segment.width > box.x
  && segment.y < box.y + box.height && segment.y + segment.height > box.y);

test('a line that has to go round keeps off the lines that run directly, also those listed after it', async () => {
  const { createLineRoutes } = await routing;
  // The feedback line comes first in the design. The direct line after it turns 22 right of the same card: just where a
  // way round would leave it.
  const cards = new Map([['first', card(0, 0)], ['last', card(400, 0)], ['next', card(644, 160)]]);
  const feedback = line(cards, 'feedback', 'last', 'first', { row: 40 });
  const direct = { ...line(cards, 'direct', 'last', 'next', { row: 70 }), to: { x: 644, y: 230 } };
  const shapes = createLineRoutes()([feedback, direct], cards);
  assert.equal(shapes.get('direct').segments.length, 3, 'the direct line has its elbow between the two cards');
  assert.equal(shareTrack(shapes.get('feedback'), shapes.get('direct')), false,
    `${shapes.get('feedback').path} and ${shapes.get('direct').path}`);
});

test('lines that meet at one port may run together, others not', async () => {
  const { createLineRoutes } = await routing;
  const cards = new Map([['first', card(0, 0)], ['last', card(400, 0)]]);
  const back = (id, row, options) => line(cards, id, 'last', 'first', { row, ...options });
  const together = createLineRoutes()([back('a', 50, { sourcePort: 'last.out' }), back('b', 50, { sourcePort: 'last.out' })], cards);
  assert.equal(together.get('a').path, together.get('b').path, 'two branches of one output, to the same place');
  const apart = createLineRoutes()([back('a', 40), back('b', 70)], cards);
  assert.equal(shareTrack(apart.get('a'), apart.get('b')), false, 'two outputs');
});

test('while a card is dragged, its own lines follow it and only the lines it gets in the way of give way', async () => {
  const { createLineRoutes } = await routing;
  const routes = createLineRoutes();
  const cards = new Map([['source', card(0, 0)], ['target', card(700, 0)], ['far', card(0, 600)], ['farther', card(700, 760)], ['moving', card(350, 300)]]);
  const lines = () => [line(cards, 'across', 'source', 'target'), line(cards, 'elsewhere', 'far', 'farther'), line(cards, 'own', 'source', 'moving')];
  const before = routes(lines(), cards);

  // Onto the line between the source and the target.
  cards.set('moving', card(350, -10));
  const during = routes(lines(), cards, { dragging: true });
  assert.equal(during.get('elsewhere'), before.get('elsewhere'), 'a line far away stays as it is');
  assert.equal(runsBehind(during.get('across'), cards.get('moving')), false, 'the line in its way goes round it');
  assert.deepEqual([during.get('own').segments.at(-1).end.x, during.get('own').segments.at(-1).end.y], [350, 40], 'its own line follows');

  // On beyond it: the line that gave way is back where it was.
  cards.set('moving', card(350, -300));
  assert.equal(routes(lines(), cards, { dragging: true }).get('across').path, before.get('across').path);
});

test('a drawing in which nothing has changed keeps its shapes without looking for them again', async () => {
  const { createLineRoutes } = await routing;
  const routes = createLineRoutes();
  const cards = new Map([['first', card(0, 0)], ['last', card(400, 0)]]);
  const lines = [line(cards, 'feedback', 'last', 'first')];
  assert.equal(routes(structuredClone(lines), new Map(cards)), routes(lines, cards));
  cards.set('first', card(0, 20));
  assert.notEqual(routes([line(cards, 'feedback', 'last', 'first')], cards), routes(lines, new Map([['first', card(0, 0)], ['last', card(400, 0)]])));
});

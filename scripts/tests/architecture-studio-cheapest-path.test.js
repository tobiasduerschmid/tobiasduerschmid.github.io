// The search behind the diagram's lines. With all the patience in the world it finds the cheapest path; with little it
// still finds one wherever there is one, and it notices a closed-in end without looking everywhere.
const assert = require('node:assert/strict');
const test = require('node:test');

const search = import('../../js/architecture-studio/cheapest-path.mjs');

/** A repeatable random stream (mulberry32). */
function random(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
/** A field of `side` × `side` places, some of them walls; a step to a neighbour costs 1 or more. From the first corner to the last. */
function field(side, next, walls = .25) {
  const cost = Array.from({ length: side * side }, () => (next() < walls ? Infinity : 1 + Math.floor(next() * 5)));
  cost[0] = cost[cost.length - 1] = 1;
  const neighbours = place => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [place % side + dx, Math.floor(place / side) + dy])
    .filter(([x, y]) => x >= 0 && y >= 0 && x < side && y < side).map(([x, y]) => y * side + x).filter(at => cost[at] < Infinity);
  return {
    cost, neighbours, count: side * side, first: 0, last: side * side - 1,
    visitNext: (place, visit) => { for (const at of neighbours(place)) visit(at, cost[at]); },
    costToGo: place => 2 * (side - 1) - place % side - Math.floor(place / side),
    isClosedIn: () => false,
  };
}
/** The cost of the cheapest path by trying every place over and over until nothing gets cheaper; Infinity if there is none. */
function plainCost({ cost, neighbours, count, first, last }) {
  const best = Array(count).fill(Infinity);
  best[first] = 0;
  for (let changed = true; changed;) {
    changed = false;
    for (let place = 0; place < count; place++) for (const at of neighbours(place)) {
      if (best[place] + cost[at] < best[at]) { best[at] = best[place] + cost[at]; changed = true; }
    }
  }
  return best[last];
}
const costOf = ({ cost }, path) => path.slice(1).reduce((sum, place) => sum + cost[place], 0);
const isPath = ({ neighbours, first, last }, path) => path[0] === first && path.at(-1) === last
  && path.slice(1).every((place, index) => neighbours(path[index]).includes(place));

test('the path it finds is as cheap as any, and there is none where there is no way', async () => {
  const { cheapestPath } = await search;
  const next = random(5);
  let blocked = 0;
  for (let round = 0; round < 200; round++) {
    const ground = field(7, next, .3);
    const found = cheapestPath(ground);
    const least = plainCost(ground);
    if (least === Infinity) blocked += 1;
    assert.equal(found?.cost ?? Infinity, least, `field ${round}`);
    if (found) assert.ok(isPath(ground, found.path) && costOf(ground, found.path) === found.cost, `field ${round}`);
  }
  assert.ok(blocked > 10 && blocked < 190, `both kinds occur (${blocked} of 200 without a way)`);
});

test('with little patience it still finds a way wherever there is one', async () => {
  const { cheapestPath } = await search;
  const next = random(9);
  for (let round = 0; round < 200; round++) {
    const ground = field(12, next);
    const found = cheapestPath(ground, { patience: 5 });
    assert.equal(Boolean(found), plainCost(ground) < Infinity, `field ${round}`);
    if (found) assert.ok(isPath(ground, found.path));
  }
});

test('with a limit it only returns a cheaper path', async () => {
  const { cheapestPath } = await search;
  const ground = field(10, random(3), 0);
  const { cost } = cheapestPath(ground);
  assert.equal(cheapestPath(ground, { limit: cost }), null);
  assert.equal(cheapestPath(ground, { limit: cost + 1 }).cost, cost);
});

test('an end that is closed in is noticed once patience runs out, not after a look at every place', async () => {
  const { cheapestPath } = await search;
  const side = 60;
  const ground = field(side, random(1), 0);
  // Walls round the last corner.
  for (const at of [side * side - 2, side * (side - 1) - 1]) ground.cost[at] = Infinity;
  let looked = 0;
  const visitNext = (place, visit) => { looked += 1; ground.visitNext(place, visit); };
  assert.equal(cheapestPath({ ...ground, visitNext, isClosedIn: () => true }, { patience: 50 }), null);
  assert.equal(looked < 60, true, `it looked at ${looked} of ${side * side} places`);
});

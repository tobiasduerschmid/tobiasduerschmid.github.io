// The ship look of the board (design section 34), as far as it can be told without a page: what the airflow gauge reads
// through a run, how much of the bridge's view fits the free room, where the blueprint's lines run, and the switch that
// leaves the look out. The screen is tests/stargazer-ship-look.spec.js.
const test = require('node:test');
const assert = require('node:assert/strict');

const at = path => import('../../js/voidbound/' + path);
const railFails = async () => {
  const { boardRuns } = await at('exercises/dead-air-board-runs.mjs');
  return boardRuns.runInPage(boardRuns.design(), 'rail-a');
};

test('the airflow is full while the fans are driven, falls through every coasting tick, and is none once the air has stopped', async () => {
  const { airflowAt } = await at('exercises/dead-air-board-signals.mjs');
  const facts = await railFails();
  const readings = facts.cells.map(cell => airflowAt(facts, cell.tick));
  const stopped = facts.airStopsAt;
  const lastDriven = facts.lastCommandTick;
  assert.deepEqual(new Set(readings.slice(0, lastDriven + 1)), new Set([1]));
  const coasting = readings.slice(lastDriven + 1, stopped);
  assert.equal(coasting.length, facts.coastTicks);
  assert.ok(coasting.every((value, index) => value > 0 && value < (index ? coasting[index - 1] : 1)), coasting.join(' '));
  assert.equal(readings[stopped], 0);
  assert.equal(readings[facts.resumeTick], 1);
});

test('the gauge’s word is its needle’s place: full, falling or none', async () => {
  const { airflowWord } = await at('board-ship-look.mjs');
  assert.deepEqual([1, 0.9, 0.05, 0].map(airflowWord), ['Full', 'Falling', 'Falling', 'None']);
  const { needleAngle } = await at('airflow-gauge.mjs');
  assert.equal(needleAngle(0), -needleAngle(1));
  assert.ok(needleAngle(0) < needleAngle(0.5) && needleAngle(0.5) < needleAngle(1));
});

test('the blueprint’s rails run outside the computers, each breaker reaches its own computer, and the hull lies outside the rails', async () => {
  const { blueprintOf } = await at('board-blueprint.mjs');
  const { deploymentLayout } = await at('exercises/dead-air-board-design.mjs');
  for (const design of [{}, { spare: 'RailB', detector: 'RailB' }]) {
    const place = deploymentLayout(design);
    const box = (id, width) => ({ ...place['host:' + id], width, height: 300 });
    const [port, core, starboard] = [box('RailA', 267), box('Reserve', 267), box('RailB', design.spare ? 267 : 211)];
    const drawing = blueprintOf({ port, core, starboard });
    const across = path => [...path.matchAll(/[ML](-?[\d.]+) /g)].map(match => Number(match[1]));
    assert.ok(across(drawing.port.bus).every(x => x < port.x), 'the port rail');
    assert.ok(across(drawing.starboard.bus).every(x => x > starboard.x + starboard.width), 'the starboard rail');
    assert.equal(Math.max(...across(drawing.port.feed)), port.x);
    assert.equal(Math.min(...across(drawing.starboard.feed)), starboard.x + starboard.width);
    assert.ok(Math.min(...across(drawing.hull)) < Math.min(...across(drawing.port.bus)));
    // Bulkheads stand between two computers, never behind a card.
    for (const x of across(drawing.bulkheads)) assert.ok((x > port.x + port.width && x < core.x) || (x > core.x + core.width && x < starboard.x), String(x));
  }
});

test('the blueprint’s labels stand beside their computers while a fitted diagram leaves room there, else under them, and the core’s clear of the cable', async () => {
  const { labelPlaces } = await at('board-blueprint.mjs');
  const box = (x, width, height) => ({ x, y: 0, width, height });
  const asFound = { port: box(0, 267, 480), core: box(315, 267, 312), starboard: box(630, 211, 95) };
  assert.equal(labelPlaces(asFound, { width: 922, height: 455 }).below, false);
  const wide = { port: box(0, 267, 190), core: box(315, 267, 312), starboard: box(630, 267, 345) };
  assert.equal(labelPlaces(asFound, { width: 844, height: 420 }).below, false);
  // The tall rail A computer fills the canvas: under it a label would be cut off, however narrow the side is.
  for (let width = 860; width <= 940; width += 10) assert.equal(labelPlaces(asFound, { width, height: 460 }).below, false, `${width} px wide`);
  assert.equal(labelPlaces(wide, { width: 922, height: 430 }).below, true);
  assert.equal(labelPlaces(wide, { width: 1590, height: 940 }).below, false);
  // With room neither beside nor under them, the rails' labels are left out: half a word says less than none.
  assert.equal(labelPlaces(asFound, { width: 855, height: 476 }).rails, false);
  for (const [design, canvas] of [[asFound, { width: 844, height: 420 }], [wide, { width: 922, height: 430 }], [wide, { width: 1590, height: 940 }]]) {
    assert.equal(labelPlaces(design, canvas).rails, true, `${canvas.width} by ${canvas.height}`);
  }
  // 34 px under the computer is Mara's tag; the label is 24 px high and never on the cable.
  for (const [design, canvas] of [[asFound, { width: 922, height: 455 }], [wide, { width: 922, height: 430 }], [wide, { width: 850, height: 420 }]]) {
    const { coreAt } = labelPlaces(design, canvas);
    const across = design.starboard.x + design.starboard.width;
    const bottom = Math.max(...Object.values(design).map(item => item.height));
    const cable = (bottom + 20 - design.core.height) * Math.min((canvas.width - 50) / across, (canvas.height - 34) / (bottom + 20), 1.2);
    assert.ok(coreAt >= 34 && (coreAt + 24 <= cable || coreAt > cable), `${coreAt} px, the cable at ${cable.toFixed(1)} px`);
  }
});

test('in Deployment the computers stand as in the ship: rail A to port, the reserve in the core, rail B to starboard, 48 px apart', async () => {
  const { deploymentLayout } = await at('exercises/dead-air-board-design.mjs');
  for (const primary of ['RailA', 'RailB']) for (const spare of ['RailA', 'RailB']) {
    const place = deploymentLayout({ primary, spare, detector: spare });
    const [a, core, b] = ['RailA', 'Reserve', 'RailB'].map(id => place['host:' + id].x);
    assert.ok(a < core && core < b);
    assert.equal(b - core, 267 + 48);
  }
});

test('“?look=plain” leaves the look out, and nothing else does', async () => {
  const { plainLook } = await at('board-ship-look.mjs');
  assert.deepEqual(['?look=plain', '?a=1&look=plain', '', '?look=ship', '?looks=plain'].map(plainLook), [true, true, false, false, false]);
});

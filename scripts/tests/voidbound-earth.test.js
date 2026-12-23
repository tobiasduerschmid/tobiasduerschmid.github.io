const test = require('node:test');
const assert = require('node:assert/strict');

const load = name => import(`../../js/voidbound/${name}.mjs`);
const radians = Math.PI / 180;
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const globe = ([lat, lon]) => [Math.cos(lat * radians) * Math.sin(lon * radians), Math.sin(lat * radians), Math.cos(lat * radians) * Math.cos(lon * radians)];
const between = (a, b) => Math.acos(dot(globe(a), globe(b))) / radians;

test('the views show different parts of Earth', async () => {
  const { earthViews: { lost, photograph, yard, departure } } = await load('earth-views');
  // From the Moon one sees half the globe, so the dock's may hold the orbit's.
  for (const [a, b] of [[lost, photograph], [lost, departure], [photograph, departure], [yard, lost], [yard, photograph]]) {
    assert.ok(between(a.place, b.place) >= 50, `${a.place} and ${b.place}`);
  }
});

test('the Moon stands over the middle of the globe one sees from the dock', async () => {
  const { earthViews: { yard } } = await load('earth-views');
  assert.deepEqual(yard.at, [0, 0]);
  assert.ok(Math.abs(yard.place[0]) <= 28.5, 'the Moon never leaves the tropics by more');
  assert.ok(Math.abs(yard.bearing) <= 24, 'the axis leans no further');
  assert.ok(Math.abs(yard.distance - 60) < 5);
});

const unit = v => v.map(x => x / Math.hypot(...v));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// A direction of the dock's camera, right, up and ahead, in the axes of the
// Earth it sees: right, up and towards the camera.
function besideEarth(direction) {
  const earth = unit([1208 - 836, 470.5 - 44, 1480]);
  const right = unit(cross([0, 1, 0], earth)), sun = unit(direction);
  return [dot(sun, right), dot(sun, cross(earth, right)), -dot(sun, earth)];
}

test('the Sun stands where it can stand over Earth', async () => {
  // The composition of the departure is an artistic one, see its field.
  const { earthViews: { lost, yard, photograph }, groundAt, viewRay } = await load('earth-views');
  const suns = {
    lost: [lost, viewRay([(1776 - lost.disc.middle[0]) / lost.disc.radius, Math.sqrt(1 - ((1776 - lost.disc.middle[0]) / lost.disc.radius) ** 2)], lost.distance)],
    yard: [yard, besideEarth(yard.sun)], photograph: [photograph, besideEarth(photograph.sun)],
  };
  for (const [name, [view, sun]] of Object.entries(suns)) {
    const [latitude] = groundAt(view, sun);
    assert.ok(Math.abs(latitude) <= 23.44, `${name}: the Sun stands over latitude ${latitude.toFixed(1)}`);
  }
});

test('the dawn spreads from the sunrise over the globe', async () => {
  const { dawnLight } = await load('earth-views');
  // Gate pixels away from the Sun, to the left along the horizon and down.
  const falls = values => values.every((v, i) => !i || v <= values[i - 1]);
  assert.ok(dawnLight(0, 20) > .7, 'the land below the Sun lies in the light');
  assert.ok(falls([0, -200, -500, -900, -1400].map(along => dawnLight(along, 40))));
  assert.ok(falls([0, 50, 150, 300, 550].map(depth => dawnLight(0, depth))));
  assert.equal(dawnLight(-1400, 400), 0, 'the far side is night');
  assert.ok(dawnLight(0, 60, -1) < dawnLight(0, 60, 0), 'before the Sun is up less light arrives');
});

test('gold floods the east of Europe and leaves the west in the dusk', async () => {
  const { earthViews: { departure }, sunGold } = await load('earth-views');
  // Gate pixels from the Sun: Poland, and Iberia far to the left and below.
  const east = time => sunGold(departure.gold, 60, 90, time), west = time => sunGold(departure.gold, -800, 330, time);
  assert.ok(east(1) < .05, 'the night comes first');
  for (let time = 2; time <= 33; time++) assert.ok(east(time) >= east(time - 1), `no step back at ${time} s`);
  assert.ok(east(14) > .7);
  assert.equal(west(33), 0);
});

test('a spot of the disc finds its way to the globe and back', async () => {
  const { earthViews: { lost, departure }, sheetBends, sheetSpot, globePoint, groundAt } = await load('earth-views');
  for (const view of [lost, departure]) {
    const [lat, lon] = groundAt(view, globePoint(view, view.at));
    assert.ok(between([lat, lon], view.place) < .01, 'the place stands where the table puts it');
    // The upper edge of the sheet is the horizon.
    for (const right of [0, .3, 1]) assert.ok(Math.abs(Math.hypot(...sheetSpot(sheetBends(view.window), right, 1)) - 1) < 1e-9);
  }
});

test('the sheet in memory holds everything the gate shows from the cut to a long hold', async () => {
  const { earthViews, sheetBends } = await load('earth-views');
  const { launchAt } = await load('launch');
  const edges = Array.from({ length: 21 }, (_, i) => i / 20).flatMap(k => [[1672 * k, 941], [0, 941 * k], [1672, 941 * k]]);
  for (const name of ['lost', 'departure']) {
    const { disc: { radius, middle }, window } = earthViews[name];
    const { turn: [left, , right], depth: [bottom] } = sheetBends(window);
    for (let seconds = 0; seconds <= 120; seconds += seconds < 15 ? .1 : 1) {
      const { horizon, ground } = launchAt(name, seconds);
      const centre = [middle[0] + 52 * Math.atan(seconds * .096), middle[1] + 16 * Math.cos(seconds * .115) - horizon];
      for (const [x, y] of edges) {
        const spot = [(x - centre[0]) / radius, (centre[1] - y) / radius];
        if (Math.hypot(...spot) > 1) continue;
        const turn = Math.atan2(...spot) - ground / radius;
        assert.ok(turn > left && turn < right && Math.hypot(...spot) > bottom,
          `${name} at ${seconds.toFixed(1)} s needs turn ${turn.toFixed(3)}, depth ${Math.hypot(...spot).toFixed(3)}`);
      }
    }
  }
});

test('a graphics card gets the sharpest sheets it can hold', async () => {
  const { sheetEdition } = await load('earth-layers');
  const { earthViews: { departure, lost } } = await load('earth-views');
  const desk = { limit: 4096, card: 16384, constrained: false };
  assert.equal(sheetEdition(departure, desk), '');
  assert.equal(sheetEdition(departure, { ...desk, constrained: true }), '-half');
  // The planes of Europe are 8118 rows high, those of America 5004.
  assert.equal(sheetEdition(departure, { ...desk, card: 4096 }), '-half');
  assert.equal(sheetEdition(lost, { ...desk, card: 8192 }), '');
  assert.equal(sheetEdition(departure, { ...desk, card: 8192 }), '');
  // Then the coarse maps have to do.
  assert.equal(sheetEdition(departure, { limit: 2048, card: 2048, constrained: true }), undefined);
});

test('water, banks, snow and lamps are told apart by their colour on the maps', async () => {
  const { openWater, shallowWater, cityLight } = await load('earth-views');
  // Red, green and blue of places on NASA's maps.
  const sea = [3, 5, 20], shelf = [0, 5, 4], bank = [33, 99, 100], forest = [22, 35, 9], desert = [197, 171, 127], ice = [240, 240, 240];
  for (const colour of [sea, shelf, bank]) assert.ok(openWater(...colour) > .8, `water ${colour}`);
  for (const colour of [forest, desert, ice]) assert.ok(openWater(...colour) < .1, `land ${colour}`);
  assert.ok(shallowWater(...bank) > .7);
  for (const colour of [sea, shelf, forest, ice]) assert.ok(shallowWater(...colour) < .05, `no bank ${colour}`);
  assert.ok(cityLight(242, 202) > .7, 'Seoul');
  for (const [red, blue] of [[36, 66], [43, 85]]) assert.equal(cityLight(red, blue), 0, 'moonlit desert and ice');
});

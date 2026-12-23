const test = require('node:test');
const assert = require('node:assert/strict');

const field = async options => {
  const { starField, starStride } = await import('../../js/voidbound/star-field.mjs');
  const values = starField(options);
  return Array.from({ length: values.length / starStride }, (_, i) => Array.from(values.slice(i*starStride, (i+1)*starStride)));
};
const night = { seed: 7, count: 4000, area: [100, 20, 900, 420], faintest: .05, brightest: .8, slope: 1.35 };

test('a star field is the same every time it is drawn', async () => {
  assert.deepEqual(await field(night), await field(night));
});

test('stars fill their part of the sky and stay inside it', async () => {
  const stars = await field(night);
  assert.equal(stars.length, night.count);
  const [left, top, right, bottom] = night.area;
  assert.ok(stars.every(([x, y]) => x >= left && x <= right && y >= top && y <= bottom));
  const quarter = stars.filter(([x, y]) => x < (left+right)/2 && y < (top+bottom)/2).length;
  assert.ok(Math.abs(quarter/night.count - .25) < .04, `${quarter} stars in a quarter of the sky`);
});

test('most stars are faint and few are bright', async () => {
  const lights = (await field(night)).map(star => star[2]);
  assert.ok(lights.every(light => light >= night.faintest*.999 && light <= night.brightest*1.001));
  const bright = lights.filter(light => light > night.brightest/2).length;
  const faint = lights.filter(light => light < 2*night.faintest).length;
  assert.ok(bright > 0 && faint > 8*bright, `${faint} faint and ${bright} bright stars`);
});

test('every fir has its own outline, and its tip stands where it was placed', async () => {
  const { growFir } = await import('../../js/voidbound/ridge-firs.mjs');
  let seed = 5;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const grow = (x, height) => {
    const points = [];
    const mesh = { indices: [], quad() {}, point(place) { points.push(place); return points.length - 1; } };
    growFir(mesh, random, [x, 900, -5000], height, { boughs: 60, twigs: 8, sprays: 2, breadth: .3 });
    // The width of the tree in each tenth of its height.
    const edges = Array.from({ length: 10 }, () => [Infinity, -Infinity]);
    for (const [px, py] of points) {
      const tenth = Math.min(9, Math.max(0, Math.floor((900 - py) / height * 10)));
      edges[tenth] = [Math.min(edges[tenth][0], px), Math.max(edges[tenth][1], px)];
    }
    const outline = edges.map(([left, right]) => (right - left) / height);
    const tip = points.reduce((highest, place) => place[1] < highest[1] ? place : highest);
    return { outline, tip };
  };
  const first = grow(300, 1000), second = grow(300, 1000);
  const difference = first.outline.reduce((sum, reach, i) => sum + Math.abs(reach - second.outline[i]), 0) / 10;
  assert.ok(difference > .01, `outlines differ by ${difference} of the height`);
  for (const { tip } of [first, second]) {
    assert.ok(Math.abs(tip[0] - 300) < 20, `tip at ${tip[0]}`);
    assert.ok(Math.abs(tip[1] + 100) < 60, `tip at a height of ${900 - tip[1]}`);
  }
  assert.ok(first.outline[2] > 2 * first.outline[8], 'broad below and narrow above');
});

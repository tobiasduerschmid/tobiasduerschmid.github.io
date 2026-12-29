'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const orbits = import('../../js/voidbound/other-astronomers/cosmos-orbits.mjs');

// Points above and below the disc at several radii.
function cloud() {
  const grid = [-1.35, -.55, .55, 1.35];
  return Float32Array.from(grid.flatMap(x => grid.flatMap(y => [-1, .7].flatMap(z => [x, y, z]))));
}

function rows({ data, width, height }) {
  const stride = 4 * width;
  return Array.from({ length:height }, (_, i) => data.subarray(i * stride, (i + 1) * stride));
}

test('Each orbit starts at its seed and is independent of the other parcels', async () => {
  const { collapse } = await orbits;
  const seeds = new Float32Array([.35, 0, 0, -.8, .4, .7, 0, -2.4, 0]);
  const options = { start:2, end:11, samples:19 };
  const tracks = collapse(seeds.slice(), options);
  assert.deepEqual([tracks.start, tracks.end, tracks.width, tracks.height], [2, 11, 19, 3]);
  assert.ok(tracks.data instanceof Float32Array);
  assert.equal(tracks.data.length, 4 * 19 * 3);
  for (const [i, row] of rows(tracks).entries()) {
    const xyz = seeds.slice(i * 3, i * 3 + 3);
    assert.deepEqual(row.subarray(0, 3), xyz, 'Seed ' + i);
    assert.deepEqual(row, collapse(xyz, options).data, 'Orbit ' + i);
  }
});

test('Invalid orbit dimensions and time ranges are rejected', async () => {
  const { collapse } = await orbits;
  const seed = new Float32Array([1, 0, 0]);
  assert.throws(() => collapse(seed.subarray(0, 2)), RangeError);
  for (const options of [{ samples:1 }, { samples:2.5 }, { start:1, end:1 }, { start:2, end:1 }, { end:Infinity }]) {
    assert.throws(() => collapse(seed, options), RangeError, Object.entries(options).join(' '));
  }
});

test('Sparse and dense orbits agree even at the centre and poles', async () => {
  const { collapse } = await orbits;
  const seeds = new Float32Array([0, 0, 0, 0, 0, 2.4, 0, 0, -2.4, 1e-7, -1e-8, 2, 1.35, .8, 1.1]);
  const sparse = rows(collapse(seeds, { samples:2 }));
  const fine = rows(collapse(seeds, { samples:1081 }));
  assert.equal(Math.hypot(...sparse[0].subarray(4, 7)), 0, 'The centre must remain stationary');
  for (const [i, row] of fine.entries()) {
    assert.ok(row.every(Number.isFinite), 'Non-finite trajectory in row ' + i);
    // Position in disc radii and age in shot seconds.
    const [x, y, z, age] = sparse[i].subarray(4).map((n, j) => n - row.at(j - 4));
    assert.ok(Math.hypot(x, y, z) < .01 && Math.abs(age) < .01, `Row ${i} drifted by ${[x, y, z, age]}`);
  }
});

test('Positions and ages stay continuous through star formation', async () => {
  const { collapse } = await orbits;
  const tracks = collapse(cloud());
  const dt = (tracks.end - tracks.start) / (tracks.width - 1);
  for (const [i, row] of rows(tracks).entries()) {
    assert.ok(row[3] < 0 && row.at(-1) > 0, 'Missing gas-to-star transition in row ' + i);
    for (let j = 4; j < row.length; j += 4) {
      const elapsed = row[j + 3] - row[j - 1];
      const distance = Math.hypot(row[j] - row[j - 4], row[j + 1] - row[j - 3], row[j + 2] - row[j - 2]);
      const where = `row ${i}, sample ${j / 4}`;
      assert.ok(Math.abs(elapsed - dt) < 2e-6, `Age step ${elapsed} at ${where}`);
      // Allow twice the mature disc's circular speed.
      assert.ok(distance < 2 * dt, `Position jump ${distance} at ${where}`);
    }
  }
});

test('Clockwise angular momentum survives infall and cooling', async () => {
  const { collapse } = await orbits;
  for (const [i, row] of rows(collapse(cloud())).entries()) {
    // Equal steps sweep equal areas, up to chord error on tight arcs.
    const area = j => row[j] * row[j + 5] - row[j + 1] * row[j + 4];
    const initial = area(0);
    assert.ok(initial < 0, 'Expected clockwise rotation in row ' + i);
    for (let j = 4; j < row.length - 4; j += 4) {
      const drift = Math.abs(area(j) / initial - 1);
      assert.ok(drift < .04, `Momentum drift ${drift} in row ${i}, sample ${j / 4}`);
    }
  }
});

test('Older stars keep inclined orbits as younger stars settle into a disc', async () => {
  const { collapse } = await orbits;
  const tracks = collapse(cloud());
  const old = [], young = [], radii = [];
  const rms = values => Math.sqrt(values.reduce((sum, n) => sum + n * n, 0) / values.length);
  // A single mid-plane crossing can hide an inclined orbit.
  for (const row of rows(tracks)) {
    const birth = tracks.end - row.at(-1);
    for (let j = 4 * Math.floor(tracks.width * .75); j < row.length; j += 4) {
      radii.push(Math.hypot(row[j], row[j + 1]));
      if (birth < 5) old.push(row[j + 2]);
      if (birth > 8) young.push(row[j + 2]);
    }
  }
  const radius = rms(radii);
  assert.ok(radius > .2 && radius < .8, `Disc radius ${radius}`);
  assert.ok(rms(old) > .04 && rms(young) < .02, `Heights, old ${rms(old)}, young ${rms(young)}`);
});

test('The nucleus, infalling clusters and surrounding web turn together throughout the spiral close-up and pullback', async () => {
  const { discMotion } = await orbits;
  const first = discMotion(7);
  const step = discMotion(8).angle - first.angle;
  assert.ok(step < 0, 'The visible spiral must keep turning clockwise');
  for (const time of [10.9, 7.25, 11.35, 8, 14.6, 9.5, 7, 20.5]) {
    const pose = discMotion(time);
    const travel = step * (time - 7);
    assert.ok(Math.abs(pose.angle - first.angle - travel) < 1e-10, 'Disc rate at ' + time);
    assert.ok(Math.abs(pose.webAngle - first.webAngle - travel) < 1e-10, 'Outer knots at ' + time);
    assert.ok(Math.abs(pose.infallAngle - first.infallAngle) < 1e-10, 'Extra rotation on clusters at ' + time);
    assert.equal(pose.sample, first.sample, 'A rotating orbit would add its own velocity at ' + time);
  }
});

test('Falling gas settles into the disc without reversing, double rotation or an abrupt stop', async () => {
  const { discMotion, settled } = await orbits;
  const dt = 1/60;
  let before = discMotion(2), previousRate = 1;
  assert.equal(before.sample, 2, 'Follow the original infall');
  assert.equal(before.angle + before.infallAngle, 0, 'No additional spin during infall');
  for (let time = 2 + dt; time < settled + 2*dt; time += dt) {
    const now = discMotion(time);
    const rate = (now.sample - before.sample)/dt;
    assert.ok(rate >= -1e-10 && rate <= previousRate + 1e-10, 'Collapse clock at ' + time);
    assert.ok(previousRate - rate < .05, 'Sudden change in speed at ' + time);
    assert.ok(Math.abs(now.angle + now.infallAngle - now.webAngle) < 1e-10, 'Knot detaches at ' + time);
    before = now;
    previousRate = rate;
  }
  assert.ok(previousRate < 1e-10, 'Infall has finished');
});

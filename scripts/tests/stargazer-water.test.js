'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const surface = () => import('../../js/voidbound/film-swell.mjs');
const gravity = 9.81;

function near(actual, expected, tolerance = 1e-5) {
  assert.ok(Math.abs(actual - expected) < tolerance, `expected ${expected}, got ${actual}`);
}

test('a sculpted sea starts at rest and follows the same path as a flat mesh with its first pose baked in', async () => {
  const { swell } = await surface();
  const waves = [[11, .6, .2, .19], [3.2, -1.55, .9, .04]];
  const sculpted = swell({ waves, gravity });
  const flat = swell({ waves, gravity, baked: false });
  const at = [4, -6, .22];
  const first = flat.offsetAt(...at, 0);
  assert.ok(Math.hypot(...first) > .01);
  for (const time of [0, 15.2, 3.47]) {
    const shift = sculpted.offsetAt(...at, time);
    flat.offsetAt(...at, time).forEach((value, i) => near(first[i] + shift[i], value));
  }
});

test('a wave moves an object in a shallow ellipse and its effect decays over one inverse wave number of depth', async () => {
  const { swell } = await surface();
  for (const k of [1, 18]) {
    const height = .1, waves = [[2 * Math.PI / k, 0, 0, height]];
    const ocean = swell({ waves, gravity, baked: false });
    const quarter = Math.PI / (2 * Math.sqrt(gravity * k + .000074 * k ** 3));
    const [x, y, z] = ocean.offsetAt(0, 0, 0, 0);
    near(x, -.66 * height);
    near(y, 0);
    near(z, 0);
    near(ocean.offsetAt(0, 0, 0, quarter)[1], -height);
    near(ocean.offsetAt(0, 0, 1 / k, quarter)[1], -height / Math.E);
    near(ocean.offsetAt(0, 0, 0, 3 * quarter)[1], height);
  }
});

test('the fine waves fade before the long swell at the same distance', async () => {
  const { swell } = await surface();
  const amplitude = wavelength => {
    const sea = swell({ gravity, waves: [[wavelength, .8, 2, 1]], baked: false, falloff: .05 });
    const [x, y, z] = sea.offsetAt(0, 20, 0, 1.9);
    return Math.hypot(x / .66, y, z / .66);
  };
  near(amplitude(1), 1 / Math.E);
  assert.ok(amplitude(.25) < .001);
  assert.ok(amplitude(10) > .98);
});

test('a rolled camera and its water reflection agree at the waterline, including overscan', async () => {
  const T = await import('../../js/vendor/three/0.185.1/three.module.min.js');
  const { reflectCamera } = await import('../../js/voidbound/film-reflection.mjs');
  const camera = new T.PerspectiveCamera(46, 16 / 9, .08, 3200);
  camera.position.set(5, 4, 26);
  camera.lookAt(1, 6, 0);
  camera.rotateZ(.16);
  camera.updateMatrixWorld();
  const original = camera.matrixWorld.clone();
  for (const wide of [1, 1.35]) {
    const mirror = camera.clone();
    reflectCamera(camera, mirror, wide);
    mirror.updateMatrixWorld();
    for (const y of [0, 7]) {
      const upright = new T.Vector3(-6, y, -3).project(camera);
      const reflected = new T.Vector3(-6, -y, -3).project(mirror);
      near(reflected.x, upright.x / wide);
      near(reflected.y, -upright.y / wide);
      near(reflected.z, upright.z);
    }
    assert.ok(camera.matrixWorld.equals(original));
  }
});

test('the adaptive sea covers the disc with upward facing triangles even at offline resolution', async () => {
  const { oceanDisc } = await import('../../js/voidbound/other-astronomers/ocean-surface.mjs');
  for (const [rings, spokes] of [[96, 160], [384, 576]]) {
    const reach = 2600;
    const shape = oceanDisc({ reach, inner: 2.4, rings, spokes });
    try {
      const p = shape.getAttribute('position'), indices = shape.index.array;
      let area = 0;
      for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i], b = indices[i + 1], c = indices[i + 2];
        const twice = (p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a))
          - (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a));
        assert.ok(twice > 0, 'upward facing triangle');
        area += twice / 2;
      }
      near(area / (Math.PI * reach ** 2), 1, .0004);
    } finally {
      shape.dispose();
    }
  }
});

test('the light below the launch shares the sunrise bearing and bends towards vertical at the waterline', async () => {
  const { Vector3 } = await import('../../js/vendor/three/0.185.1/three.module.min.js');
  const { refractedSun } = await import('../../js/voidbound/other-astronomers/water-optics.mjs');
  const below = new Vector3();
  for (const elevation of [0, 3.7, 42, 90]) {
    const angle = elevation * Math.PI / 180;
    const above = new Vector3(-.6 * Math.cos(angle), Math.sin(angle), -.8 * Math.cos(angle));
    const before = above.clone();
    refractedSun(above, below);
    near(below.length(), 1);
    near(1.34 * Math.hypot(below.x, below.z), Math.cos(angle));
    near(below.x * above.z, above.x * below.z);
    assert.ok(below.dot(above) > 0 && below.y >= above.y);
    assert.deepEqual(above, before);
  }
});

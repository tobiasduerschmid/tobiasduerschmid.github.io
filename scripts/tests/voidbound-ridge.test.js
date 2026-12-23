const test = require('node:test');
const assert = require('node:assert/strict');

const camera = import('../../js/voidbound/night-camera.mjs');
const budget = import('../../js/voidbound/render-budget.mjs');
const film = 1000/60;

test('looking at the ridge again neither moves the picture nor leaves the pixel', async () => {
  const { ridgeLooks } = await camera;
  for (const width of [640, 1280, 1296, 3456]) {
    const looks = ridgeLooks().next(width, 1, false);
    assert.ok(looks.length > 1, `${width} px`);
    for (const axis of [0, 1]) {
      assert.ok(Math.abs(looks.reduce((sum, look) => sum + look[axis], 0)) < 1e-9, `${width} px`);
      for (const look of looks) assert.ok(Math.abs(look[axis]) < .5, `${width} px`);
    }
  }
});

test('a weak device draws the ridge only once', async () => {
  const { ridgeLooks } = await camera;
  assert.deepEqual(ridgeLooks().next(960, 1, true), [[0, 0]]);
});

test('a machine that is in time only with one look changes over once in a shot', async () => {
  const { ridgeLooks } = await camera, { lightingScale } = await budget;
  const looks = ridgeLooks(), scale = lightingScale();
  const counts = [];
  let elapsed = 0;
  // The screen shows 60 frames a second, whether or not the film is in time.
  for (let frame = 0; frame < 10; frame++) scale.refresh(frame*film);
  for (let now = 0; now < 8700; now += elapsed) {
    counts.push(looks.next(1728, scale('lost', elapsed, film), false).length);
    // A second look makes this machine miss every refresh.
    elapsed = counts.at(-1) > 1 ? 2*film : film;
  }
  const changes = counts.filter((count, i) => i && count !== counts[i-1]);
  assert.deepEqual(changes, [1]);
  // The load has recovered by the time the shot starts again.
  looks.cut();
  assert.ok(looks.next(1728, scale('lost', 0, film), false).length > 1);
});

test('a machine that keeps up draws the same looks wherever the film is sought', async () => {
  const { ridgeLooks } = await camera;
  const looks = ridgeLooks();
  const first = looks.next(1728, 1, false);
  assert.deepEqual(looks.next(1728, 1, false), first);
  looks.cut();
  assert.deepEqual(looks.next(1728, 1, false), first);
});

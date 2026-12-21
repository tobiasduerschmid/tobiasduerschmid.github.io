const { test } = require('node:test');
const assert = require('node:assert/strict');

const camera = import('../../js/voidbound/render-budget.mjs');

test('a stable 30 Hz display and isolated stalls keep full camera detail', async () => {
  const { lightingScale } = await camera;
  const sample = lightingScale();
  for (let i = 0; i < 300; i++) {
    const elapsed = i % 48 === 0 ? 85 : 1000/30 + Math.sin(i);
    assert.equal(sample('lost', elapsed, 1000/60), 1);
  }
});

test('overload is local to the shot and detail recovers despite occasional missed frames', async () => {
  const { lightingScale } = await camera;
  const sample = lightingScale();
  const slow = () => sample('bridge', 65, 1000/30);
  for (let i = 0; i < 64; i++) slow();
  const reduced = slow();
  assert.ok(reduced > 0 && reduced < 1);
  assert.equal(sample('jump', 0, 1000/60), 1);
  assert.equal(sample('bridge', 0, 1000/30), reduced);
  let scale;
  for (let i = 0; i < 240; i++) {
    scale = sample('bridge', i % 32 === 0 ? 58 : 1000/30, 1000/30);
  }
  assert.equal(scale, 1);
});

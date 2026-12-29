const assert = require('node:assert/strict');
const { test } = require('node:test');

const archive = () => import('../../js/voidbound/other-astronomers/glass-dive.mjs');

test('the push through the glass keeps moving through the change of scale', async () => {
  const { archiveCamera } = await archive();
  const handoff = 22.95;
  const depth = time => archiveCamera(time)[2];
  const step = 1 / 6000;
  const entering = (depth(handoff - step) - depth(handoff)) / step;
  const continuing = (depth(handoff) - depth(handoff + step)) / step;
  // Even as the camera slows down, it should cross the handoff at least as
  // fast as it travels through the next 4.3 mm on average.
  const mean = (depth(handoff) - depth(23.25)) / (23.25 - handoff);
  assert.ok(continuing >= mean && continuing > 0, `camera stalled at ${handoff}s (${continuing} m/s)`);
  assert.ok(Math.abs(entering - continuing) < .01 * continuing,
    `camera jumped from ${entering} to ${continuing} m/s`);
});

test('the lens hits the same focal planes when seeking between the photographs', async () => {
  const { archiveCamera } = await archive();
  // A photograph stays in focus while the lens moves closer, including
  // the moving image of the moon. Each plane is measured from the glass centre.
  for (const [arrive, leave, millimetres] of [[23.72, 25.30, .90], [25.70, 27.28, -1.08], [27.68, 30.40, -3.25]]) {
    for (const time of [leave, arrive, (arrive + leave) / 2]) {
      const [x, y, eye, targetX, targetY, subject] = archiveCamera(time);
      assert.ok(Math.abs(subject * 1000 - millimetres) < 1e-6,
        `expected focus at ${millimetres} mm at ${time}s, got ${subject * 1000} mm`);
      assert.ok(eye > subject && Math.hypot(x - targetX, y - targetY) < 1e-9,
        `camera no longer looks straight into the print at ${time}s`);
    }
  }
});

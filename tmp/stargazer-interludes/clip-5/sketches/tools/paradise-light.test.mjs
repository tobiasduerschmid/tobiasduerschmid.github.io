import test from 'node:test';
import assert from 'node:assert/strict';
import './builders-on-paper.mjs';

const { lagoon } = await import('/js/film-lagoon.mjs');
const { water } = await import('/js/water.mjs');

test('The reef water and the shadows agree on the sun bearing after a seek from either waterline', async t => {
  // Only the sand texture bake needs a renderer. Read the actual lighting
  // supplied to the lens, before any incidental rounding to screen pixels.
  const renderer = { initTexture() {}, getRenderTarget() { return null; }, setRenderTarget() {}, render() {} };
  const reef = await lagoon({ renderer, rest:async () => {}, fineness:0 });
  t.after(() => reef.dispose());
  const { sun, water:medium } = reef.scene.userData;
  function bearing(time) {
    reef.update({ time });
    medium.apply();
    const direction = water.toSun.clone();
    medium.leave();
    const rays = sun.position.clone().sub(sun.target.position);
    const azimuth = v => Math.atan2(v.x, v.z);
    assert.ok(Math.abs(azimuth(direction) - azimuth(rays)) < 1e-6, 'sun and caustics diverge at ' + time);
    return direction;
  }
  const entry = bearing(178.67);
  const channel = bearing(181.23);
  const exit = bearing(183.12);
  assert.ok(entry.distanceTo(exit) > .01, 'the sunlight moves during the crossing');
  assert.ok(bearing(181.23).distanceTo(channel) < 1e-6, 'a reverse seek must recover the same light');
});

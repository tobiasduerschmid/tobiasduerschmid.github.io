import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from './builders-on-paper.mjs';

const { lagoon } = await import('/js/film-lagoon.mjs');
const { water } = await import('/js/water.mjs');
const { bayView, descent, reefLevel } = await import('/js/film-paradise-path.mjs');

test('The Paradise lens descends through the surface once and pitches up smoothly into the reef', () => {
  const camera = new T.PerspectiveCamera(42, 16 / 9);
  function view(time) {
    bayView(camera, time);
    return { height:camera.position.y - reefLevel, ray:camera.getWorldDirection(new T.Vector3()) };
  }
  const { clouds, contact, submerged } = descent;
  assert.ok(view(clouds).height > 0 && view(submerged).height < 0);
  assert.ok(Math.abs(view(contact).height) < 1e-6, 'the water must reach the lens on the contact cue');
  const frames = Math.ceil((submerged - clouds) * 24);
  let last = view(clouds);
  for (let i = 1; i <= frames; i++) {
    const time = Math.min(submerged, clouds + i / 24);
    const current = view(time);
    assert.ok(current.height < last.height, 'descent stalls or reverses at ' + time);
    assert.ok(current.ray.y > last.ray.y, 'tilt reverses at ' + time);
    assert.ok(current.ray.angleTo(last.ray) < 4 * Math.PI / 180, 'tilt jumps over 4 degrees at ' + time);
    last = current;
  }
});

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

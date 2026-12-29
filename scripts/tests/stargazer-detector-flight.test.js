'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

async function descent() {
  const { PerspectiveCamera, Vector3 } = await import('../../js/vendor/three/0.185.1/three.module.min.js');
  const { descentTo } = await import('../../js/voidbound/other-astronomers/cosmos-descent.mjs');
  const { soloCamera } = await import('../../js/voidbound/other-astronomers/cosmos-traveller.mjs');
  const glass = new Vector3(7 * Math.sqrt(3), -346.6, 28);
  const { aim, contact } = descentTo(glass, glass.y);
  const camera = new PerspectiveCamera(46, 16 / 9, .05, 400);
  const solo = soloCamera({ free:3.3, gone:9.45 }, contact);
  function particle(time) {
    aim(camera, time);
    solo.follow(camera, time);
    const { target, velocity } = solo.uniforms;
    const { x, y, z } = target.value;
    return { position:new Vector3(x, y, 0).divideScalar(-z), velocity:velocity.value.clone() };
  }
  return { camera, aim, contact, particle };
}

test('Looking down the shaft has no one-frame kick when the camera picks up the detector', async () => {
  const { camera, aim } = await descent();
  // Compare steps during the brief near-vertical hold at 60 fps.
  aim(camera, 16.01);
  for (let i = 1; i <= 6; i++) {
    const before = camera.quaternion.clone();
    aim(camera, 16.01 + i / 60);
    const degrees = before.angleTo(camera.quaternion) * 180 / Math.PI;
    assert.ok(degrees < .1, `Step ${i} turned ${degrees}°`);
  }
});

test('The tracer follows the particle’s projected motion up to contact even after a seek', async () => {
  const { contact, particle } = await descent();
  const step = 1 / 600;
  for (const left of [.43, .09, .31, .6, .04]) {
    const t = contact.time - left;
    const after = particle(t + step).position;
    const before = particle(t - step).position;
    const motion = after.sub(before).divideScalar(2 * step);
    const { velocity } = particle(t);
    const error = Math.hypot(velocity.x - motion.x, velocity.y - motion.y);
    assert.ok(error < .005, `Projected speed mismatch ${error} at ${left}s to contact`);
  }
});

test('The particle lands on the same spot as the flash on the glass', async () => {
  const { camera, contact, particle } = await descent();
  const { position } = particle(contact.time - .001);
  const flash = contact.point.clone().applyMatrix4(camera.matrixWorldInverse);
  const gap = Math.hypot(position.x + flash.x / flash.z, position.y + flash.y / flash.z);
  const pixels = gap * 1080 * camera.projectionMatrix.elements[5];
  assert.ok(pixels < 1, `Particle missed its flash by ${pixels} pixels at 4K`);
});

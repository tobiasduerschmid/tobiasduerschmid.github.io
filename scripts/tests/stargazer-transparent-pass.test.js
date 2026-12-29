'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

// Only the external WebGL state is simulated. Three copies colours into
// existing objects and resets face and level when binding a new target.
async function frame() {
  const { Color } = await import('../../js/vendor/three/0.185.1/three.module.min.js');
  const colour = new Color(.1, .2, .3);
  let alpha = .72, target = 'room', face = 3, level = 2;
  return {
    autoClear:true,
    getClearColor:out => out.copy(colour), getClearAlpha:() => alpha,
    setClearColor(c, a) { colour.set(c); alpha = a; },
    getRenderTarget:() => target, getActiveCubeFace:() => face, getActiveMipmapLevel:() => level,
    setRenderTarget(t, f = 0, l = 0) { target = t; face = f; level = l; },
    state() { return { colour:colour.toArray(), alpha, target, face, level, auto:this.autoClear }; },
  };
}

test('transparent layers leave the surrounding frame intact', async () => {
  const { transparentPass } = await import('../../js/voidbound/other-astronomers/light-pass.mjs');
  const renderer = await frame(), before = renderer.state();
  let layer;
  transparentPass(renderer, () => {
    renderer.setRenderTarget('vessels');
    layer = renderer.state();
  });
  assert.deepEqual(layer.colour, [0, 0, 0]);
  assert.equal(layer.alpha, 0);
  assert.equal(layer.auto, false);
  assert.deepEqual(renderer.state(), before);
});

test('an interrupted reflection restores the frame and propagates the rendering error', async () => {
  const { transparentPass } = await import('../../js/voidbound/other-astronomers/light-pass.mjs');
  const renderer = await frame(), failure = new Error('reflection interrupted');
  renderer.autoClear = false;
  renderer.setRenderTarget(null);
  const before = renderer.state();
  assert.throws(() => transparentPass(renderer, () => {
    renderer.setRenderTarget('reader');
    throw failure;
  }), error => error === failure);
  assert.deepEqual(renderer.state(), before);
});

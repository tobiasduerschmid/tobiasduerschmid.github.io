'use strict';

// How a film lets the graphics card translate its programs one by one (js/voidbound/first-draws.mjs).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const load = async gl => (await import(process.env.FIRST_DRAWS ?? '../../js/voidbound/first-draws.mjs')).createFirstDraws(gl);

/** A context that only notes what really reaches the card, and on which part of the sheet. */
function card() {
  const did = [], box = { on: false, at: [0, 0, 100, 100] };
  const note = name => (...values) => { did.push([name, ...values, box.on ? box.at.join() : 'whole']); };
  const gl = { BLEND: 1, SCISSOR_TEST: 2, READ_FRAMEBUFFER: 3, FRAMEBUFFER: 4, did };
  for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'clear', 'blitFramebuffer', 'copyTexSubImage2D', 'generateMipmap', 'invalidateFramebuffer']) gl[name] = note(name);
  for (const name of ['useProgram', 'bindFramebuffer', 'blendFunc', 'blendFuncSeparate', 'colorMask']) gl[name] = () => {};
  gl.enable = what => { if (what === gl.SCISSOR_TEST) box.on = true; };
  gl.disable = what => { if (what === gl.SCISSOR_TEST) box.on = false; };
  gl.scissor = (...at) => { box.at = at; };
  return gl;
}
const [red, blue] = [{}, {}];
/** A picture with three draws that differ, two of them by the program and one by how it blends. */
const picture = gl => () => {
  gl.clear(1);
  for (const [program, blends] of [[red, false], [blue, false], [red, true], [red, false]]) {
    gl.useProgram(program);
    gl[blends ? 'enable' : 'disable'](gl.BLEND);
    gl.drawArrays(0, 0, 3);
  }
  gl.blitFramebuffer();
};

test('each attempt lets one new draw take place, on a single point, until all have been', async () => {
  const gl = card(), firstDraws = await load(gl);
  for (let i = 0; i < 3; i++) {
    assert.equal(firstDraws.oneOf(picture(gl)), true);
    assert.deepEqual(gl.did.splice(0), [['drawArrays', 0, 0, 3, '0,0,1,1']]);
  }
  assert.equal(firstDraws.oneOf(picture(gl)), false);
  assert.deepEqual(gl.did, []);
});

test('outside of an attempt a picture is drawn as it is', async () => {
  const gl = card(), firstDraws = await load(gl);
  firstDraws.oneOf(picture(gl));
  gl.did.length = 0;
  picture(gl)();
  assert.deepEqual(gl.did.map(([name]) => name), ['clear', 'drawArrays', 'drawArrays', 'drawArrays', 'drawArrays', 'blitFramebuffer']);
  assert.ok(gl.did.every(call => call.at(-1) === 'whole'));
});

test('what a real picture has drawn already needs no attempt', async () => {
  const gl = card(), firstDraws = await load(gl);
  picture(gl)();
  gl.did.length = 0;
  assert.equal(firstDraws.oneOf(picture(gl)), false);
  assert.deepEqual(gl.did, []);
});

test('a picture that fails in the middle leaves the context as it was', async () => {
  const gl = card(), firstDraws = await load(gl);
  assert.throws(() => firstDraws.oneOf(() => { throw new Error('no picture'); }), /no picture/);
  gl.clear(1);
  assert.equal(gl.did.length, 1);
});

test('what gets ready draws on sheets of its own, but never on the one that is seen', async () => {
  const gl = card(), firstDraws = await load(gl), own = {};
  const done = firstDraws.offTheSheet(() => {
    picture(gl)();
    gl.bindFramebuffer(gl.FRAMEBUFFER, own);
    gl.clear(1);
    gl.drawArrays(0, 0, 3);
    gl.generateMipmap(5);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.drawArrays(0, 0, 3);
    gl.generateMipmap(5);
    return 'done';
  });
  assert.equal(done, 'done');
  assert.deepEqual(gl.did.splice(0).map(([name]) => name), ['clear', 'drawArrays', 'generateMipmap', 'generateMipmap']);
  // What has been left out is still to be translated, and afterwards pictures are drawn again.
  assert.equal(firstDraws.oneOf(picture(gl)), true);
  gl.did.length = 0;
  gl.clear(1);
  assert.equal(gl.did.length, 1);
});

test('a sheet that is kept is drawn for real after a rehearsal, even one that failed', async () => {
  const gl = card();
  const { createFirstDraws, isRehearsal } = await import(process.env.FIRST_DRAWS ?? '../../js/voidbound/first-draws.mjs');
  const firstDraws = createFirstDraws(gl);
  let kept = false;
  const show = () => {
    if (!kept) picture(gl)();
    kept = !isRehearsal(gl);
  };
  firstDraws.oneOf(show);
  assert.throws(() => firstDraws.oneOf(() => { show(); throw new Error('no picture'); }), /no picture/);
  gl.did.length = 0;
  show();
  assert.equal(gl.did.filter(([name]) => name === 'drawArrays').length, 4);
  // From then on it is really there.
  gl.did.length = 0;
  show();
  assert.deepEqual(gl.did, []);
});

const { test } = require('node:test');
const assert = require('node:assert/strict');
const card = import('../../js/face-engine/card.mjs');

// Every question makes the page wait for the graphics card, so a film that
// repeats one stands still for a moment.
test('the graphics card is asked for a limit only once per context', async () => {
  const { limitOf, filterSlanted, meetCard } = await card;
  const context = () => {
    const asked = [], filters = [], canvas = new EventTarget();
    return {
      asked, filters, canvas, TEXTURE_2D:1, MAX_TEXTURE_SIZE:2, MAX_VIEWPORT_DIMS:3,
      getParameter(name) { asked.push(name); return name === 5 ? 16 : 8192; },
      getExtension(name) { asked.push(name); return { TEXTURE_MAX_ANISOTROPY_EXT:4, MAX_TEXTURE_MAX_ANISOTROPY_EXT:5 }; },
      texParameterf(...filter) { filters.push(filter); },
    };
  };
  const gl = context();
  meetCard(gl);
  const known = gl.asked.length;
  assert.equal(limitOf(gl, gl.MAX_TEXTURE_SIZE), 8192);
  filterSlanted(gl, 4);
  filterSlanted(gl, 64);
  assert.equal(gl.asked.length, known, 'asked again in the running film');
  assert.deepEqual(gl.filters, [[1,4,4],[1,4,16]]);
  // The extension of a lost context is gone, too.
  gl.canvas.dispatchEvent(new Event('webglcontextlost'));
  filterSlanted(gl, 4);
  assert.ok(gl.asked.length > known, 'did not ask the new context');
  const other = context();
  limitOf(other, other.MAX_TEXTURE_SIZE);
  assert.deepEqual(other.asked, [2], 'another context has a card of its own');
});

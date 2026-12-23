const { test } = require('node:test');
const assert = require('node:assert/strict');

// A graphics card that only remembers what is alive on it.
function card() {
  const alive = new Set();
  const gl = new Proxy({}, { get(_, name) {
    if (/^create/.test(name)) return () => { const made = { name }; alive.add(made); return made; };
    if (/^delete/.test(name)) return made => { alive.delete(made); };
    return /^[A-Z]/.test(name) ? 1 : () => 1;
  } });
  return { gl, alive };
}

// The film can be played again and again in one page.
test('the view from the cabin leaves nothing on the graphics card', async () => {
  const { cabinView } = await import('../../js/voidbound/cabin-view.mjs');
  const { gl, alive } = card();
  const view = cabinView(gl, () => ({ program:gl.createProgram(), uniforms:{} }));
  view.release(new Map());
  assert.deepEqual([...alive].map(({ name }) => name), []);
});

test('the shadow of the ship fits on the smallest card of its shape', async () => {
  const { shadowTarget } = await import('../../js/voidbound/ship-light.mjs');
  const sizeOn = largest => {
    let size;
    const { gl } = card();
    shadowTarget(new Proxy(gl,{ get(target, name) {
      if (name === 'MAX_TEXTURE_SIZE') return name;
      if (name === 'getParameter') return asked => asked === 'MAX_TEXTURE_SIZE' ? largest : 1;
      if (name === 'texStorage2D') return (...all) => { size = all.slice(-2); };
      return target[name];
    } }),3072,1536);
    return size;
  };
  assert.deepEqual(sizeOn(2048),[2048,1024]);
  assert.deepEqual(sizeOn(16384),[3072,1536]);
});

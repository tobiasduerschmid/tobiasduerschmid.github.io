const { test } = require('node:test');
const assert = require('node:assert/strict');

// The star has one face for all scenes, see star-gas.mjs. This card remembers what lies on its units.
function card() {
  const bound = new Map(), told = new Map();
  let unit;
  const gl = new Proxy({}, { get(_, name) {
    if (name === 'activeTexture') return which => { unit = which; };
    if (name === 'bindTexture') return (kind, image) => { bound.set(unit, image); };
    if (name === 'createTexture') return () => ({});
    // This card is slow: each part takes it a millisecond.
    if (name === 'readPixels') return () => { for (const until = performance.now()+1; performance.now() < until;); };
    if (/^uniform/.test(name)) return (place, value) => { told.set(place, value); };
    if (/^TEXTURE\d+$/.test(name)) return Number(name.slice(7));
    return /^[A-Z]/.test(name) ? name : () => ({});
  } });
  return { gl, bound, told };
}

test('the pictures of the star go to the program that asks for them, and leave no unit behind', async () => {
  const { paintStar } = await import('../../js/voidbound/star-gas.mjs');
  const { gl, bound, told } = card(), painting = paintStar(gl, 512, () => {}, (program, name) => `${program} ${name}`);
  let step, parts = 0;
  do { step = painting.next(); parts++; } while (!step.done);
  assert.ok(parts > 10, 'the film goes on between the parts');
  step.value.hand(name => name);
  const units = ['heatMap', 'cellMap'].map(name => told.get(name));
  assert.equal(new Set(units).size, 2);
  for (const one of units) assert.ok(bound.get(one));
  assert.ok(told.get('heatFine') > 0);
  step.value.letGo();
  for (const one of units) assert.equal(bound.get(one), null);
});

test('time between two pictures on the screen does not count as time spent on the star', async () => {
  const { paintStar } = await import('../../js/voidbound/star-gas.mjs');
  const steps = async pause => {
    const painting = paintStar(card().gl, 512, () => {}, (program, name) => `${program} ${name}`);
    let taken = 1;
    for (; !painting.next().done; taken++) if (pause) await new Promise(next => setTimeout(next, pause));
    return taken;
  };
  const atOnce = await steps(0), withPictures = await steps(16);
  assert.ok(withPictures < atOnce*1.5, `${withPictures} pictures long, although ${atOnce} steps are enough`);
});

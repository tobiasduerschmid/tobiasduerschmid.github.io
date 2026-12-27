const assert = require('node:assert/strict');
const { test } = require('node:test');

// The frame has drawn its first portrait. Its facial motion comes over the network separately.
async function call(t, { reduced = false, drawn = true } = {}) {
  const { connectCrewFace } = await import('../../js/voidbound/board-crew-face.mjs');
  const { createCrewActing } = await import('../../js/voidbound/board-crew-acting.mjs');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const container = { dataset: {}, querySelector: () => ({ contentDocument: { querySelector: () => drawn } }) };
  const connection = connectCrewFace(container, { acting: createCrewActing({}), calls: true, reduced });
  let ready = false;
  connection.ready.then(() => { ready = true; });
  async function advance(ms) {
    t.mock.timers.tick(ms);
    await new Promise(resolve => setImmediate(resolve));
    return ready;
  }
  return { ...connection, advance, portrait: container.dataset };
}

test('the greeting plays during loading, then speech can start as soon as the solves arrive', async t => {
  const face = await call(t);
  await face.advance(300);
  assert.ok('live' in face.portrait);
  assert.equal(await face.advance(1900), false, 'the turn alone cannot release the first line');
  await face.loading(Promise.resolve());
  assert.equal(await face.advance(0), true, 'the student does not wait for a second greeting');
});

test('a stalled solve releases the voice at 4.5 seconds including the greeting', async t => {
  const face = await call(t);
  await face.advance(300);
  assert.equal(await face.advance(4199), false);
  assert.equal(await face.advance(1), true);
});

test('a fast solve still leaves time for the painted pose and the turn', async t => {
  const face = await call(t);
  await face.loading(Promise.resolve());
  await face.advance(300);
  assert.equal(await face.advance(1199), false);
  assert.equal(await face.advance(1), true);
});

test('a still portrait needs neither facial motion nor a turn', async t => {
  const face = await call(t, { reduced: true });
  assert.equal(await face.advance(0), true);
});

test('disposing a pending face leaves a replacement call’s connecting label alone', async t => {
  const face = await call(t, { drawn: false });
  face.dispose();
  face.portrait.connecting = '';
  await face.loading(Promise.resolve());
  assert.equal(await face.advance(4500), true);
  assert.ok('connecting' in face.portrait);
});

const { test } = require('node:test');
const assert = require('node:assert/strict');

const budget = import('../../js/voidbound/render-budget.mjs');
const film = 1000/60;
const idle = 1000/30;

test('a film losing every other refresh on a fast screen sheds load without softening idle scenes', async () => {
  const { lightingScale } = await budget;
  const camera = lightingScale();
  for (let frame=0; frame<20; frame++) camera.refresh(frame*film);
  // Only the full detail is too much for this machine.
  let detail = 1;
  for (let frame=0; frame<60; frame++) {
    assert.equal(camera('bridge', idle, idle), 1);
    detail = camera('lost', frame%2 || detail < 1 ? film : idle, film);
  }
  const reduced = camera('lost',0,film);
  assert.ok(reduced < 1);
  assert.equal(camera('jump',0,film), 1);
  // A skip to another shot and back is neither a stall nor a recovery.
  assert.equal(camera('lost',2400,film), reduced);
  for (let frame=0; frame<20; frame++) camera('lost',film,film);
  assert.equal(camera('lost',0,film), reduced);
  for (let frame=0; frame<500; frame++) camera('lost',film,film);
  assert.equal(camera('lost',0,film), 1);
});

test('brief hitches on a 60 Hz screen leave the picture alone', async () => {
  const { lightingScale } = await budget;
  const camera = lightingScale();
  for (let frame=0; frame<300; frame++) {
    camera.refresh(frame*film);
    assert.equal(camera('departure',frame%22 ? film : 87,film),1);
  }
});

test('the film can wake in a 30 Hz battery-saving mode without blurring', async () => {
  const { lightingScale } = await budget;
  const camera = lightingScale();
  for (let frame=0; frame<12; frame++) camera.refresh(frame*film);
  for (let frame=0; frame<120; frame++) {
    camera.refresh(12000+frame*idle);
    assert.equal(camera('lost',idle,film),1);
  }
});

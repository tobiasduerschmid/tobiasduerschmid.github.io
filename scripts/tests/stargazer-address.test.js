'use strict';

// The address of the place on screen (js/voidbound/voyage-address.mjs, design section 38): a reload or a pasted link
// lands where the student was.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const load = () => import('../../js/voidbound/voyage-address.mjs');

test('an address names the bridge, the scene after an exercise, or an exercise with its phase and its diagram view', async () => {
  const { placeOf } = await load();
  assert.deepEqual(placeOf('?screen=bridge'), { screen: 'bridge' });
  assert.deepEqual(placeOf('?clip=dead-air'), { clip: 'dead-air' });
  assert.deepEqual(placeOf('?mission=dead-air&phase=design&view=deployment'), { mission: 'dead-air', phase: 'design', view: 'deployment-diagram' });
  assert.deepEqual(placeOf('?look=plain&view=architecture&mission=dead-air'), { mission: 'dead-air', phase: null, view: 'topology' });
});

test('an address without a place, or with a screen the game does not have, asks for none', async () => {
  const { placeOf } = await load();
  for (const search of ['', '?look=plain', '?screen=galley', '?phase=design&view=deployment', '?mission=', '?clip=']) assert.equal(placeOf(search), null, search);
});

test('a view the Studio does not have is left out, whatever its name', async () => {
  const { placeOf } = await load();
  for (const view of ['blueprint', 'constructor', '__proto__', '']) assert.equal(placeOf('?mission=dead-air&view=' + view).view, null, view);
});

test('every place comes back from the address written for it', async () => {
  const { placeOf, addressOf } = await load();
  const places = [{ screen: 'bridge' }, { clip: 'dead-air' }, { mission: 'last-light', phase: null, view: null },
    ...['topology', 'availability', 'deployment-diagram'].flatMap(view => ['understand', 'criteria', 'design'].map(phase => ({ mission: 'dead-air', phase, view })))];
  for (const place of places) assert.deepEqual(placeOf(addressOf('', place)), place);
});

test('writing a place replaces the one before it and keeps everything else in the address', async () => {
  const { addressOf } = await load();
  const at = addressOf('?look=plain&screen=bridge', { mission: 'dead-air', phase: 'design', view: 'deployment-diagram' });
  assert.equal(at, '?look=plain&mission=dead-air&phase=design&view=deployment');
  assert.equal(addressOf(at, { clip: 'dead-air' }), '?look=plain&clip=dead-air');
  assert.equal(addressOf('?look=plain&clip=dead-air', { screen: 'bridge' }), '?look=plain&screen=bridge');
});

test('the views in the address are the names on their keys', async () => {
  const { addressOf } = await load();
  const written = ['topology', 'availability', 'deployment-diagram'].map(view => new URLSearchParams(addressOf('', { mission: 'dead-air', phase: 'design', view })).get('view'));
  assert.deepEqual(written, ['architecture', 'availability', 'deployment']);
});

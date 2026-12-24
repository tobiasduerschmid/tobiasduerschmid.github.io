// The speed of Kite's voice (js/voidbound/kite-speed.mjs): the five speeds a student can choose, the one a voyage has
// saved, and how a save that holds no speed, or one the game does not offer, reads. The playing element following the
// choice is tests/kite-voice-speed.spec.js; the control on the board is tests/stargazer-board.spec.js.
const assert = require('node:assert/strict');
const { test } = require('node:test');

const load = file => import('../../js/voidbound/' + file);

test('the student can choose 0.75×, 1×, 1.25×, 1.5× and 2×, and 1× is the speed until they do', async () => {
  const { KITE_SPEEDS, kiteSpeedOf } = await load('kite-speed.mjs');
  assert.deepEqual(KITE_SPEEDS, [0.75, 1, 1.25, 1.5, 2]);
  assert.equal(kiteSpeedOf({}), 1, 'a guide record without a speed');
  assert.equal(kiteSpeedOf(undefined), 1, 'no guide record yet');
});

test('a chosen speed is kept in the guide record beside his voice switch', async () => {
  const { kiteSpeedOf, withKiteSpeed } = await load('kite-speed.mjs');
  const record = { voice: false, setting: { 'dead-air': 'full' } };
  const changed = withKiteSpeed(record, 1.5);
  assert.equal(kiteSpeedOf(changed), 1.5);
  assert.equal(changed.voice, false, 'the voice switch is kept');
  assert.deepEqual(changed.setting, { 'dead-air': 'full' }, 'the guide setting is kept');
  assert.equal(kiteSpeedOf(record), 1, 'the record it was made from is unchanged');
  for (const speed of [0.75, 2]) assert.equal(kiteSpeedOf(withKiteSpeed(record, speed)), speed, `the end speed ${speed}`);
});

test('a speed outside the five is refused when chosen and read as 1× from a save', async () => {
  const { kiteSpeedOf, withKiteSpeed } = await load('kite-speed.mjs');
  for (const speed of [0.5, 0.74, 2.01, 3, 0, -1, NaN, '1.5', null]) {
    assert.throws(() => withKiteSpeed({}, speed), /speed/i, `choosing ${String(speed)}`);
    assert.equal(kiteSpeedOf({ voiceSpeed: speed }), 1, `a save holding ${String(speed)}`);
  }
});

test('the speed survives the voyage being saved and read again', async () => {
  const { withKiteSpeed, kiteSpeedOf } = await load('kite-speed.mjs');
  const { emptyVoyage, parseVoyage } = await load('voyage-save.mjs');
  const voyage = emptyVoyage();
  voyage.guide = withKiteSpeed(voyage.guide, 1.25);
  assert.equal(kiteSpeedOf(parseVoyage(JSON.stringify(voyage)).guide), 1.25);
  assert.equal(kiteSpeedOf(parseVoyage(JSON.stringify(emptyVoyage())).guide), 1, 'a voyage saved before the choice');
});

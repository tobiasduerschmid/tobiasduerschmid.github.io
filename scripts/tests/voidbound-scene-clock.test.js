const { test } = require('node:test');
const assert = require('node:assert/strict');

test('the orbit goes on while the film is away from the bridge', async () => {
  const { sceneTime, timing } = await import('../../js/voidbound/edit.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const film = prologue.map(({ id }) => id);
  const arrived = film.indexOf('arrival-dark'), back = film.indexOf('your-watch');
  let passed = 0;
  for (const id of film.slice(arrived,back)) {
    const { lead, tail } = timing(id);
    passed += lead/1000 + openingAudio[id].duration + tail/1000;
  }
  assert.ok(Math.abs(sceneTime('your-watch',0) - sceneTime('arrival-dark',passed)) < 1e-6,
    `the bridge returns at ${sceneTime('your-watch',0)} s of its orbit, after ${passed} s`);
  assert.ok(Math.abs(sceneTime('your-watch',7) - sceneTime('your-watch',0) - 7) < 1e-6,'and runs at its own pace');
});

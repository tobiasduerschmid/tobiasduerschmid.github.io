'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

async function railTake() {
  const { faceAtRail } = await import('../../js/voidbound/other-astronomers/building-human.mjs');
  const { plan } = await import('../../js/voidbound/other-astronomers/edit.mjs');
  const { timeline } = await import('../../js/voidbound/other-astronomers/times.mjs');
  const { from, lightAt, innerCuts:[weld] } = plan(timeline).find(shot => shot.name === 'building');
  return { faceAtRail, lightAt, duration:weld-from };
}

test('Sophia looks up from the paired hands before smiling as the swimmer comes into the light', async () => {
  const { faceAtRail, lightAt } = await railTake();
  // A later reading should take the same reaction with it.
  for (const cue of [lightAt, lightAt + .6]) {
    const hands = faceAtRail(cue - .6, cue), firstLight = faceAtRail(cue, cue);
    const meeting = faceAtRail(cue + .5, cue), response = faceAtRail(cue + 1.7, cue);
    assert.ok(hands.gazeY > .7 && firstLight.gazeY < 0, 'Her eyes lift from the rail at the change of light');
    assert.ok(firstLight.nod > 0 && meeting.nod < 0, 'The chin follows the eyes');
    assert.ok(meeting.smile < .1 && response.smile > meeting.smile + .2, 'Recognition precedes the smile');
  }
});

test('The silent reaction at the rail uses natural blink timing and keeps the lips together', async () => {
  const { faceAtRail, lightAt, duration } = await railTake();
  const fps = 60;
  const faces = Array.from({ length:Math.ceil(duration*fps) }, (_, frame) => faceAtRail(frame/fps, lightAt));
  assert.ok(faces.every(pose => pose.jaw === 0), 'Sophia narrates the shot in voice-over');
  assert.ok(faces.some(pose => pose.blink > .9), 'The lids should meet during the glance');
  const longest = Math.ceil(.35*fps);
  assert.ok(faces.every((_, frame) => frame < longest || faces.slice(frame-longest, frame+1).some(pose => pose.blink < .05)),
    'A blink must clear in under 350 ms');
});

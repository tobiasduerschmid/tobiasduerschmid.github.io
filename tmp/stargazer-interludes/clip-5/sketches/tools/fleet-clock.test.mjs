// The exterior fleet clock: node --test tools/fleet-clock.test.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import './sets/lounge/modules.mjs';
import {timelineOf,currentCut} from '../js/clip5-script.mjs';

const {exteriorClock} = await import('/js/ember/fleet-clock.mjs');
const read = path => JSON.parse(readFileSync(new URL('..'+path, import.meta.url)));
const script = read('/assets/clip5/'+currentCut+'.json');
const shots = timelineOf(script, read(script.lines)).scenes;
const shot = name => shots.find(scene => scene.name === name);
const rate = time => (exteriorClock(time+1/48)[0] - exteriorClock(time-1/48)[0]) * 24;

test('The launch stays on the beat and the fleet clock keeps moving forward', () => {
  assert.ok(Math.abs(exteriorClock(327.83)[0] - 327.83) < 0.02);
  let previous = exteriorClock(325.32)[0];
  const cabin = shot('whirl');
  for (let time = 325.32 + 1/24; time <= cabin.from + cabin.dissolve; time += 1/24) {
    const scene = exteriorClock(time)[0];
    assert.ok(scene > previous, 'the exterior clock went backward at '+time.toFixed(2));
    previous = scene;
  }
});

test('The fleet keeps a steady pace through the lead-in to the sail', () => {
  // The among shot opens on the wide fleet. By the sail shot the camera
  // is already on the approach. From the launch dwell through that
  // lead-in, the exterior pace changes gradually.
  const among = shot('among'), sail = shot('sail');
  assert.ok(exteriorClock(among.from)[0] < 332.9, 'among still opens on the wide fleet');
  const approach = exteriorClock(sail.from)[0];
  assert.ok(approach > 338.14 && approach < 339.52, 'the sail shot still opens on the approach');
  assert.ok(Math.abs(exteriorClock(340.45)[0] - 343.48) < 0.05, 'the hull approach still starts on time');
  let previous = rate(329.6);
  for (let time = 329.6; time <= 336.4; time += 0.25) {
    const pace = rate(time);
    assert.ok(pace > 0.85 && pace < 1.4, 'pace '+pace.toFixed(2)+' at '+time.toFixed(2));
    assert.ok(Math.abs(pace - previous) < 0.08, 'pace jumped at '+time.toFixed(2));
    previous = pace;
  }
});

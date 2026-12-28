'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

async function film() {
  const { plan } = await import('../../js/voidbound/other-astronomers/edit.mjs');
  const { timeline } = await import('../../js/voidbound/other-astronomers/times.mjs');
  const shots = plan(timeline);
  return {
    ...timeline,
    at: time => shots.findLast(shot => shot.from <= time),
    shot: name => shots.find(shot => shot.name === name),
  };
}

test('The moving archive holds until half a second before Sophia introduces the film', async () => {
  const { lines, at, shot } = await film();
  const introduction = lines.find(line => line.words.startsWith('This is the first bit of film'));
  assert.equal(at(31).name, 'library');
  assert.equal(shot('reef').from, 31.01);
  assert.equal(introduction.at - shot('reef').from, .5);
});

test('At the window we see the instruments, sink on “then” and tilt on “deep down”', async () => {
  const { lines, shot } = await film();
  const { PerspectiveCamera, Vector3 } = await import('../../js/vendor/three/0.185.1/three.module.min.js');
  const { windowTime, cameraAt, childAt } = await import('../../js/voidbound/other-astronomers/reef-journey.mjs');
  const { diveCamera } = await import('../../js/voidbound/other-astronomers/detector-path.mjs');
  const window = shot('window');
  const camera = new PerspectiveCamera(39, 16 / 9, .12, 320);
  function picture(at) {
    const frame = { ...window, seconds: at - window.from };
    const take = windowTime(frame);
    cameraAt(camera, take, false, frame);
    const distance = camera.position.distanceTo(new Vector3(...childAt(take, at).at));
    return {
      point: camera.position.clone(), direction: camera.getWorldDirection(new Vector3()),
      pastChild: camera.userData.focus - distance, fov: camera.fov,
    };
  }
  const sky = lines.find(line => line.words.startsWith('I was wondering how'));
  const then = lines.find(line => line.words.startsWith('But then')).at + .245;
  const deep = lines.find(line => line.words.includes('deep down')).at + 1.635;
  const outside = picture(sky.at), inside = picture(then);
  assert.ok(Math.abs(outside.pastChild) < .1);
  assert.ok(inside.pastChild > 2 && inside.fov < outside.fov);
  assert.ok(inside.point.distanceTo(outside.point) > 1.5);
  assert.ok(Math.abs(inside.point.y - outside.point.y) < .15, 'Do not drop while looking inside');
  assert.ok(picture(then + 2).point.y < inside.point.y - .2);
  assert.ok(picture(deep).direction.y > -.17);
  assert.ok(picture(deep + 1.25).direction.y < -.7);
  const last = picture(shot('descent').from);
  diveCamera(camera, 0);
  assert.ok(last.point.distanceTo(camera.position) < .001, 'Same position at the join');
  assert.ok(last.direction.distanceTo(camera.getWorldDirection(new Vector3())) < .001, 'Same sightline');
});

test('The dive never reverses and returns to normal speed before the final sensor approach', async () => {
  const { diveTime } = await import('../../js/voidbound/other-astronomers/dive-timing.mjs');
  const { shot } = await film();
  const span = shot('descent').duration;
  assert.equal(shot('detector').approach, span);
  assert.equal(diveTime(0, span), 0);
  let before = 0;
  for (let frame = 1; frame <= 60 * 10; frame++) {
    const now = diveTime(frame / 60, span);
    assert.ok(now > before && now - before < 3 / 60, 'Descent frame ' + frame);
    before = now;
  }
  for (const t of [9, 10, 12]) assert.ok(Math.abs(diveTime(span + t, span) - (9.5 + t)) < 1e-6);
});

test('The five peaks follow the recorded syllables and lead straight into recognition', async () => {
  const { lines, at, shot } = await film();
  const timed = lines.filter(line => line.peakOnsets);
  const calls = timed.flatMap(line => line.peakOnsets.map(offset => line.at + offset));
  const heard = [138.530, 139.032, 139.570, 140.145, 140.799];
  assert.equal(calls.length, heard.length);
  for (const [index, t] of calls.entries()) {
    assert.ok(Math.abs(heard[index] - t) < 1 / 60, 'Syllable ' + (index + 1));
    assert.equal(at(t).name, 'count');
  }
  const reaction = lines.find(line => line.words.startsWith('I knew those numbers'));
  const gap = reaction.at - timed.at(-1).until;
  assert.ok(gap >= 0 && gap < .15);
  assert.equal(shot('recognition').from, reaction.at);
});

test('Sophia identifies the astronomer in later footage before explaining the discovery', async () => {
  const { lines } = await film();
  const story = lines.map(line => line.words);
  let next = 0;
  for (const moment of [/three white spots/, /footage taken years later/, /observatory/,
    /called neutrinos/, /leading the team/, /sorted the neutrinos by momentum/,
    /Count the peaks/, /same pattern/, /second observatory/, /same groups.*counting primes/]) {
    const index = story.findIndex((line, i) => i >= next && moment.test(line));
    assert.ok(index >= next, 'Missing or out of order ' + moment);
    next = index + 1;
  }
});

test('Sophia finishes each line before starting the next', async () => {
  const { lines } = await film();
  for (const [i, line] of lines.entries()) {
    assert.ok(line.until > line.at, line.words);
    if (i > 0) assert.ok(lines[i - 1].until <= line.at, 'Overlap before ' + line.words);
  }
});

test('The first weld lands on “Generations later” and the wide shot follows the invitation', async () => {
  const { cues, lines, at, shot } = await film();
  const { beat2: welding, beat3: assembly, swell } = cues;
  const invitation = lines.find(line => line.words.startsWith('Generations later'));
  const counting = lines.find(line => line.words.startsWith('They made their star'));
  const builders = shot('building');
  const reveal = shot('star').from;
  const assemblySeconds = reveal - assembly;

  assert.ok(Math.abs(welding - builders.from - 6.02) < .001, 'Keep the full 6.02 seconds of the greeting');
  assert.equal(invitation.at, welding, 'Start the invitation on the first weld');
  assert.ok(welding < assembly && assembly < invitation.until, 'Start the truss while Sophia is still speaking');
  assert.equal(at(swell).name, 'building');
  assert.ok(assemblySeconds >= 5 && assemblySeconds <= 10, `Expected 5–10 seconds of assembly, got ${assemblySeconds}`);
  assert.equal(builders.from + builders.duration, reveal, 'Cut directly from assembly to the star');
  assert.ok(invitation.until < reveal && reveal < counting.at, 'Reveal the star in the musical pause');
  assert.equal(at(counting.at).name, 'star');
});

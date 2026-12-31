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

async function youngSwimmer() {
  const T = await import('../../js/vendor/three/0.185.1/three.module.min.js');
  const { createFace, faceUniforms } = await import('../../js/voidbound/other-astronomers/builder-face.mjs');
  const { childAt } = await import('../../js/voidbound/other-astronomers/reef-journey.mjs');
  const root = new T.Group();
  root.scale.setScalar(.46);
  const moving = {
    ...faceUniforms(), child: { value: 1 }, cradle: { value: new T.Vector4(0, 0, 0, 0) },
    swim: { value: new T.Vector4() }, laid: { value: new T.Vector2() },
  };
  const swimmer = { root, moving, face: createFace(root, moving), coarser() {} };
  return (take, time) => {
    const { at, turn } = childAt(take, time);
    root.position.fromArray(at);
    root.quaternion.copy(turn);
    moving.swim.value.x = time;
    return swimmer;
  };
}

test('Focus leaves the eyes for the three spots and returns by the next line', async () => {
  const { lines, shot } = await film();
  const { PerspectiveCamera } = await import('../../js/vendor/three/0.185.1/three.module.min.js');
  const { cameraAt, starts } = await import('../../js/voidbound/other-astronomers/reef-journey.mjs');
  const { eyeDistance } = await import('../../js/voidbound/other-astronomers/builder-face.mjs');
  const child = await youngSwimmer(), camera = new PerspectiveCamera(39, 16 / 9, .12, 320);
  const spots = shot('spots'), line = lines.find(l => l.words.includes('three white spots'));
  function focusAt(time) {
    const take = starts.spots + time - spots.from;
    const swimmer = child(take, time);
    cameraAt(camera, take, false, undefined, swimmer);
    return { focus: camera.userData.focus, eyes: eyeDistance(camera, swimmer) };
  }
  for (const at of [line.at + 1, lines[lines.indexOf(line) + 1].at]) {
    const { focus, eyes } = focusAt(at);
    assert.ok(Math.abs(focus - eyes) < .01, 'Face in focus at ' + at);
  }
  // Median depths in metres sampled from the three ivory patches in the rendered shot.
  for (const [offset, wing] of [[2.54, 1.668], [2.99, 1.683], [4.29, 1.618]]) {
    assert.ok(Math.abs(focusAt(line.at + offset).focus - wing) < .035, 'Wing in focus at +' + offset);
  }
});

test('The child bows into the window, turns to the chart, then faces the planet again', async () => {
  const { shot } = await film(), window = shot('window'), child = await youngSwimmer();
  const { Euler, Vector3 } = await import('../../js/vendor/three/0.185.1/three.module.min.js');
  const { play } = await import('../../js/voidbound/other-astronomers/builder-acting.mjs');
  const { windowTime } = await import('../../js/voidbound/other-astronomers/reef-journey.mjs');
  const places = { planet: new Vector3(-4.4, -.76, -1.27), chart: new Vector3(-5.67, .1, -4.63) };
  for (const [seconds, target] of [[15.4, 'planet'], [16.5, 'chart'], [17.8, 'planet']]) {
    const swimmer = child(windowTime({ ...window, seconds }), window.from + seconds);
    play('window', 'child', swimmer, seconds, places);
    const { x, y, z } = swimmer.moving.faceHead.value;
    const nose = new Vector3(0, 0, -1).applyEuler(new Euler(y, -x, z, 'ZXY')).applyQuaternion(swimmer.root.quaternion);
    const toward = places[target].clone().sub(swimmer.root.position).normalize();
    assert.ok(nose.dot(toward) > .75, 'The head follows the eyes toward the ' + target);
  }
});

test('At the window we see the instruments, sink on “then” and tilt on “deep down”', async () => {
  const { lines, shot } = await film();
  const { PerspectiveCamera, Vector3 } = await import('../../js/vendor/three/0.185.1/three.module.min.js');
  const { windowTime, cameraAt, childAt } = await import('../../js/voidbound/other-astronomers/reef-journey.mjs');
  const { diveCamera } = await import('../../js/voidbound/other-astronomers/detector-path.mjs');
  const window = shot('window');
  // Read the stand's world-space spindle directly from the shipped room.
  const bytes = require('node:zlib').gunzipSync(require('node:fs').readFileSync(
    require.resolve('../../assets/voidbound/other-astronomers/models/lantern-house.bin')));
  const { about } = JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32LE()));
  const lamp = new Vector3(...about.outside.rings.at);
  const camera = new PerspectiveCamera(39, 16 / 9, .12, 320);
  function picture(at) {
    const frame = { ...window, lamp, seconds: at - window.from };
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
  // Once the child turns back, both planets need room around the star.
  for (const time of [then - .3, then, then + 1.25]) {
    picture(time);
    const star = lamp.clone().project(camera);
    assert.ok(Math.abs(star.x) < .10 && Math.abs(star.y) < .16, 'Centre the instrument at ' + time);
    const depth = -lamp.clone().applyMatrix4(camera.matrixWorldInverse).z;
    assert.ok(Math.abs(camera.userData.focus - depth) < .05, 'Keep the spindle sharp at ' + time);
  }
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
  // First consonants and the opening vowel of “eleven” in the continuous take.
  const heard = [138.700, 139.207, 139.753, 140.149, 140.799];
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

test('The swimmer approaches on the drafts, then the waterline holds through the unanswered call', async () => {
  const { lines, shot } = await film();
  const reply = lines.find(line => line.words.startsWith('I found dozens'));
  const waiting = shot('silent');
  const [approach, waterline] = waiting.innerCuts;
  assert.ok(waiting.from < approach && approach <= reply.at && reply.at - approach < .3);
  // A pause in the recorded take separates “their reply” and “But they never knew”.
  assert.ok(waterline >= reply.at + 2.43 && waterline <= reply.at + 2.65);
  assert.ok(waterline < waiting.held && waiting.held < shot('listen').from + 21.3,
    'The held picture shows the fully open receiver from the waterline');
  assert.ok(reply.until < waiting.from + waiting.duration);
});

test('At the waterline the open fan clears the relay tower and the bright band of stars', async () => {
  const { shot } = await film();
  const { Vector3 } = await import('../../js/vendor/three/0.185.1/three.module.min.js');
  const { createListenerCamera } = await import('../../js/voidbound/other-astronomers/listeners-path.mjs');
  const { relaySite } = await import('../../js/voidbound/other-astronomers/listeners-waterlight.mjs');
  const { camera, aim } = createListenerCamera();
  const waiting = shot('silent');
  const { x, z, radius } = relaySite;
  function onScreen(point) {
    const p = point.project(camera);
    assert.ok(Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) < 1, 'Landmark outside the frame');
    return p.x;
  }

  // Check the full spread even during the fold, when a blocked view could go unnoticed.
  for (const time of [waiting.innerCuts[1], waiting.held, waiting.from + waiting.duration - 1 / 60]) {
    aim({ ...waiting, time }, time - shot('listen').from, 1.7);
    onScreen(new Vector3(x - radius, 0, z));
    onScreen(new Vector3(x, 118, z));
    const towerEdge = onScreen(new Vector3(x + radius, 0, z));
    // The receiver extends ten metres either side of its hub and fifteen above the sea.
    const left = onScreen(new Vector3(-10, 4, 0));
    const right = onScreen(new Vector3(10, 4, 0));
    onScreen(new Vector3(0, 15, 0));
    const stars = onScreen(camera.position.clone().add(new Vector3(180, 150, -1000)));
    assert.ok(towerEdge < 0 && towerEdge < left, 'The left wing obscures the tower');
    assert.ok(stars > 0 && right < stars, 'The right wing obscures the galaxy');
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

  const comparison = lines.find(line => line.words.startsWith('We grew up'));
  assert.ok(builders.from <= comparison.at && comparison.until < welding, 'Both suits stay in view for the full comparison');
  assert.ok(welding - comparison.until >= .25, 'Let the last word clear before the weld');
  assert.equal(invitation.at, welding, 'Start the invitation on the first weld');
  assert.ok(welding < assembly && assembly < invitation.until, 'Start the truss while Sophia is still speaking');
  assert.equal(at(swell).name, 'building');
  assert.ok(assemblySeconds >= 5 && assemblySeconds <= 10, `Expected 5–10 seconds of assembly, got ${assemblySeconds}`);
  assert.equal(builders.from + builders.duration, reveal, 'Cut directly from assembly to the star');
  assert.ok(invitation.until < reveal && reveal < counting.at, 'Reveal the star in the musical pause');
  assert.equal(at(counting.at).name, 'star');
});

test('The archive, offshore flight and weld leave room for the recorded commentary', async () => {
  const { shot, lines, cues } = await film();
  const { flightTime, moments, ignition } = await import('../../js/voidbound/other-astronomers/launch-path.mjs');
  const launch = shot('launch');
  const during = at => flightTime(at - launch.from, launch.duration);
  const archive = lines.findIndex(line => line.words.startsWith('Our astronomer put all three'));
  const [plates, fuel, suits, invitation] = lines.slice(archive);
  const { otherAstronomers } = await import('../../js/voidbound/other-astronomers-film.mjs');
  const answer = otherAstronomers.englishCaptions.find(c => c.words.endsWith('rocket fuel.'));
  assert.ok(plates.until <= launch.from && launch.from + 1 <= fuel.at, 'Establish the window before the next line');
  assert.ok(during(answer.at) < ignition && during(answer.until) >= ignition, 'Light the engines on “rocket fuel”');
  const rail = shot('building');
  assert.ok(during(rail.from - 3) >= moments.out, 'Give the crew at least three seconds in orbit after cutoff');
  assert.ok(rail.from < suits.at && suits.at - rail.from <= .4, 'Start “We grew up” just after the two-shot appears');
  assert.ok(rail.from - answer.until >= 5, 'Allow the rocket to finish its ascent before the two-shot');
  assert.equal(invitation.at, cues.beat2);
});

test('The flight captions follow the spoken phrases and the light crosses the rail on “They grew up”', async () => {
  const { lines, shot } = await film();
  const { otherAstronomers } = await import('../../js/voidbound/other-astronomers-film.mjs');
  const launch = shot('launch');
  const rail = shot('building');
  const [weld] = rail.innerCuts;
  const during = entry => entry.at >= launch.from && entry.at < weld;
  const takes = lines.filter(during);
  const captions = otherAstronomers.englishCaptions.filter(during);
  assert.equal(captions.map(c => c.words).join(' '), takes.map(t => t.words).join(' '));
  assert.ok(captions.every(c => c.at < c.until && c.until <= weld));
  const air = captions.find(c => c.words.startsWith('We grew up'));
  const water = captions.find(c => c.words.startsWith('They grew up'));
  const fuel = captions.find(c => c.words.endsWith('rocket fuel.'));
  const question = captions.find(c => c.words.endsWith('into space.'));
  const answer = captions.find(c => c.words.startsWith("They'd split seawater"));
  const crew = captions.find(c => c.words === 'And there they were,');
  const space = captions.find(c => c.words === 'swimming in space.');
  const { flightTime, moments } = await import('../../js/voidbound/other-astronomers/launch-path.mjs');
  assert.ok(question.at >= launch.from && answer.at - question.until >= 1.5, 'Clear the question for the pause before the answer');
  assert.ok(answer.until <= fuel.at && crew.at - fuel.until >= 1.5, 'Leave a stretch of the climb to the score');
  assert.ok(crew.until <= space.at && flightTime(space.at - launch.from, launch.duration) >= moments.out,
    'Reveal “swimming in space” as we see the crew after engine cutoff');
  assert.ok(space.until < rail.from && air.at > rail.from, 'Save the comparison for the two-shot');
  assert.equal(air.at, takes[1].at);
  assert.ok(Math.abs(rail.from + rail.lightAt - water.at) < 1 / 60);
});

test('Leaving the observatory, the camera can see the offshore launch before it crosses the channel', async () => {
  const { PerspectiveCamera, Vector3 } = await import('../../js/vendor/three/0.185.1/three.module.min.js');
  const { bankOffset, harbourBearing, home, observatory } = await import('../../js/voidbound/other-astronomers/launch-channel.mjs');
  const { cameraAt, moments } = await import('../../js/voidbound/other-astronomers/launch-path.mjs');
  const { ground } = require('../../assets/voidbound/other-astronomers/models/launch-cradle.json');
  const { high, low } = require('../../assets/voidbound/other-astronomers/models/vessel.json');
  const window = new Vector3(...observatory).add(new Vector3(...bankOffset));
  window.y += ground;
  window.applyAxisAngle(new Vector3(0, 1, 0), harbourBearing);
  const { eye, target, wide } = cameraAt(0);
  const camera = new PerspectiveCamera(wide, 16 / 9, .3, 2500);
  camera.position.set(...eye);
  camera.lookAt(...target);
  camera.updateMatrixWorld();
  const landmark = window.project(camera);
  assert.ok(landmark.x > -1 && landmark.x < 0 && Math.abs(landmark.y) < 1 && Math.abs(landmark.z) < 1);
  for (const end of [low, high]) {
    const ship = new Vector3(0, end, 0).project(camera);
    assert.ok(ship.x > 0 && ship.x < 1 && Math.abs(ship.y) < 1 && Math.abs(ship.z) < 1,
      'Both ends of the ship should be visible across the water from the amber window');
  }
  assert.ok(Math.hypot(...home) > 10 * (high - low), 'The launch must be well offshore');
  assert.ok(Math.hypot(...cameraAt(moments.free).eye) < high - low, 'Arrive at the cradle before release');
});

test('The water-filled ship coasts clear of the surface before ignition, even when seeking', async () => {
  const { shot } = await film();
  const { cameraAt, heightAt, thrustAt, moments, ignition, waterRate, flightTime } = await import('../../js/voidbound/other-astronomers/launch-path.mjs');
  const { low, high } = require('../../assets/voidbound/other-astronomers/models/vessel.json');
  const { free, nose, foot, out } = moments;
  const close = (x, y) => assert.ok(Math.abs(x - y) < .001, `Expected ${y}, got ${x}`);
  assert.ok(free < nose && nose < foot && foot < ignition && ignition < out);
  close(heightAt(free), heightAt(0));
  close(heightAt(nose) + high, 0);
  close(heightAt(foot) + low, 0);
  assert.ok(cameraAt(free).eye[1] + heightAt(free) < 0, 'Release is underwater');
  assert.ok(cameraAt(nose).eye[1] + heightAt(nose) > 0, 'Look back from the air as the nose emerges');

  // A free coast under Earth-like gravity, before the orbital time lapse.
  const midpoint = (foot + ignition) / 2;
  const step = (ignition - foot) * waterRate / 2;
  const acceleration = (heightAt(ignition) - 2 * heightAt(midpoint) + heightAt(foot)) / step ** 2;
  close(acceleration, -9.81);
  close(heightAt(ignition) + low, 12);
  assert.equal(thrustAt(foot, low), 0);
  assert.ok(thrustAt(ignition + .2, low) > .99);
  const { duration } = shot('launch');
  const time = frame => flightTime(frame / 60, duration);
  let next = Infinity;
  for (let frame = Math.floor(duration * 60); frame >= 0; frame--) {
    const t = time(frame);
    assert.ok(t < next, 'The camera path must always progress');
    next = t;
    const power = thrustAt(t, low);
    const bottom = heightAt(t) + low;
    assert.ok(Number.isFinite(bottom) && power >= 0 && power <= 1);
    if (t < ignition || bottom <= 12 || t >= out) assert.equal(power, 0, 'Unexpected exhaust at ' + t);
    if (t > free) assert.ok(heightAt(t) > heightAt(time(frame - 1)), 'Reversed at ' + t);
  }
});

const { test } = require('node:test');
const assert = require('node:assert/strict');

test('a head turn reaches the eye as the same angle, and the gaze is passed on untouched', async () => {
  const { headRadians, globeRadius, sightline } = await import('../../js/face-engine/pose-units.mjs');
  const yaw = .2*headRadians.turn, pitch = -.1*headRadians.nod;
  const s = sightline({ look:-.26, down:.14, follow:.14 },[yaw,pitch],.46);
  assert.deepEqual(s.look,[-.26,.14]);
  assert.deepEqual(s.counter,[yaw,pitch]);
  assert.ok(Math.abs(s.lid-(.14-pitch*globeRadius/.46)) < 1e-12);
});

test('the eyes of the large figures are told of the whole turn of the head, the chest included', async () => {
  const { facing, receiverRig } = await import('../../js/voidbound/receiver-rig.mjs');
  const { receiverMeasurements } = await import('../../js/voidbound/receiver-geometry.mjs');
  const yaw = .05, pitch = .04;
  for (const scene of ['signal','blackout']) {
    const pose = receiverRig(receiverMeasurements(scene));
    const still = pose([0,0,0,0],0), turned = pose([0,yaw,0,0],0), nodded = pose([pitch,0,0,0],0);
    assert.ok(Math.hypot(...facing(still.skull)) < 1e-9, scene+' at rest');
    // The rig turns the front of the face to the left and up for a positive angle.
    const chest = facing(turned.chest)[0], tilt = facing(nodded.chest)[1];
    assert.ok(chest < -.001, scene+' chest joins the turn');
    assert.ok(Math.abs(facing(turned.skull)[0]-(chest-yaw)) < 1e-9, scene+' turn');
    assert.ok(Math.abs(facing(nodded.skull)[1]-(tilt-pitch)) < 1e-9, scene+' nod');
  }
});

// The moments at which the eyes set off, on the clock of the film.
function leapTimes(gaze, seconds) {
  const times = [];
  let from = gaze(0), moving = false;
  for (let i=1; i<=seconds*60; i++) {
    const now = gaze(i/60);
    const moves = Math.hypot(now.look-from.look,now.down-from.down) > 1e-9;
    if (moves && !moving) times.push((i-1)/60);
    moving = moves;
    from = now;
  }
  return times;
}

test('looking around on an instrument never delays a glance the performance directs', async () => {
  const { channelGaze } = await import('../../js/voidbound/eye-motion.mjs');
  const { captain, restored, engineeringPose } = await import('../../js/voidbound/receiver-actor.mjs');
  for (const act of [captain,restored,engineeringPose]) for (const seed of [0,.53,2.32]) {
    const directed = leapTimes(channelGaze(act,{ seed, explore:0 }),16);
    const looking = leapTimes(channelGaze(act,{ seed }),16);
    assert.ok(directed.length > 3 && looking.length > directed.length, act.name+' looks around between the glances');
    for (const glance of directed) {
      const wait = Math.min(...looking.map(time => Math.abs(time-glance)));
      assert.ok(wait < 1.5/60, act.name+' glance at '+glance.toFixed(2)+' s with seed '+seed+' waits '+wait.toFixed(2)+' s');
    }
  }
});

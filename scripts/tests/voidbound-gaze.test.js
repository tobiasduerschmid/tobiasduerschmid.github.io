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

test('the eyes of the large figures are told of the whole turn of the head, the trunk included', async () => {
  const { facing } = await import('../../js/face-engine/neck.mjs');
  const { receiverRig } = await import('../../js/voidbound/receiver-rig.mjs');
  const { receiverMeasurements } = await import('../../js/voidbound/receiver-geometry.mjs');
  const { receiverEyes } = await import('../../js/voidbound/receiver-actor.mjs');
  const still = { nod:0, turn:0, tilt:0, breath:0, lean:0, twist:0, sway:0, sink:0, press:0 };
  for (const scene of ['signal','blackout']) {
    const pose = receiverRig(receiverMeasurements(scene)), eyes = receiverEyes(scene);
    const told = body => eyes(0,pose({ ...still, ...body }).skull,0).counter;
    assert.ok(Math.hypot(...told({})) < 1e-9, scene+' at rest');
    for (const body of [{ turn:.05 },{ nod:.04 },{ twist:.05 },{ lean:.04 }]) {
      const { skull, chest } = pose({ ...still, ...body }), name = scene+' '+Object.keys(body)[0];
      const [yaw,pitch] = told(body), [right,down] = facing(skull.slice(8,11));
      assert.ok(Math.abs(yaw-right) < 1e-9 && Math.abs(pitch-down) < 1e-9, name);
      // The neck takes a part of what the trunk turns, never all of it.
      if (scene === 'blackout' && (body.twist || body.lean)) {
        const trunk = Math.hypot(...facing(chest.slice(8,11))), head = Math.hypot(yaw,pitch);
        assert.ok(head > .3*trunk && head < .8*trunk, name+' reaches the head by '+(head/trunk).toFixed(2));
      }
    }
    // His face looks half aside, so a nod also carries the eyes sideways.
    for (const [axis,angle] of [['turn',.05],['nod',.04]]) {
      const arrives = Math.hypot(...told({ [axis]:angle }))/angle;
      assert.ok(arrives > .85 && arrives < 1.2, scene+' '+axis+' arrives as '+arrives.toFixed(2)+' of itself');
    }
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
  const { captain, restored } = await import('../../js/voidbound/receiver-actor.mjs');
  const { reportLook } = await import('../../js/voidbound/engineer-report.mjs');
  const report = t => ({ eyes:reportLook(t) });
  for (const act of [captain,restored,report]) for (const seed of [0,.53,2.32]) {
    const directed = leapTimes(channelGaze(act,{ seed, explore:0 }),16);
    const looking = leapTimes(channelGaze(act,{ seed }),16);
    assert.ok(directed.length > 3 && looking.length > directed.length, act.name+' looks around between the glances');
    for (const glance of directed) {
      const wait = Math.min(...looking.map(time => Math.abs(time-glance)));
      assert.ok(wait < 1.5/60, act.name+' glance at '+glance.toFixed(2)+' s with seed '+seed+' waits '+wait.toFixed(2)+' s');
    }
  }
});

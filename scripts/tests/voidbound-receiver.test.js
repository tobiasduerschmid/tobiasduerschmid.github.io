const { test } = require('node:test');
const assert = require('node:assert/strict');

const geometry = import('../../js/voidbound/receiver-geometry.mjs');
const rig = import('../../js/voidbound/receiver-rig.mjs');

// Use the actual joint centres from each shot. Test in camera space,
// where apparent foreshortening cannot masquerade as a change in length.
function move(matrix, [x,y,z]) {
  return [0,1,2].map(i => matrix[i]*x + matrix[i+4]*y + matrix[i+8]*z + matrix[i+12]);
}

function distance(a,b) {
  return Math.hypot(...a.map((x,i) => x-b[i]));
}

// A coincident endpoint alone is insufficient. A stretched arm can
// still hit both targets, so measure both bone lengths in every pose.
function checkReach(chest,upper,lower,arm,target) {
  const shoulder = move(chest,arm.shoulder);
  const elbow = move(upper,arm.elbow);
  assert.ok(distance(shoulder,move(upper,arm.shoulder)) < 1e-5, 'shoulder seated');
  assert.ok(distance(elbow,move(lower,arm.elbow)) < 1e-5, 'elbow joined');
  assert.ok(distance(target,move(lower,arm.wrist)) < 1e-5, 'wrist on target');
  assert.ok(Math.abs(distance(shoulder,elbow)-distance(arm.shoulder,arm.elbow)) < 1e-5, 'upper arm length');
  assert.ok(Math.abs(distance(elbow,target)-distance(arm.elbow,arm.wrist)) < 1e-5, 'forearm length');
}

for (const scene of ['signal','blackout']) {
  test(scene+' keeps the finger on the receiver and both arm segments joined while turning', async () => {
    const { actor } = (await geometry).receiverMesh(scene);
    const { camera, receiverRig } = await rig;
    const pose = receiverRig(actor);
    const joints = arm => ({
      shoulder:camera(arm.shoulder), elbow:camera(arm.elbow), wrist:camera(arm.wrist),
    });
    const raised = joints(actor), brace = actor.brace && joints(actor.brace);
    const tip = camera(actor.tip);
    const rest = pose([0,0,0,0],0);
    let travel = 0;
    for (let i = -50; i <= 50; ++i) {
      const t = i/50;
      const bones = pose([.06*t,-.055*t,.025*t*t,t],.75*(1+t));
      const contact = move(bones.hand,tip);
      travel = Math.max(travel, distance(contact,tip));
      assert.ok(distance(contact,move(bones.skull,tip)) < 1e-5, 'contact with the earpiece');
      const wrist = move(bones.hand,raised.wrist);
      checkReach(bones.chest,bones.sleeve,bones.forearm,raised,wrist);
      assert.ok(Math.abs(distance(contact,wrist)-distance(tip,raised.wrist)) < 1e-5, 'no hand stretch');
      if (brace) checkReach(bones.chest,bones.upperBrace,bones.lowerBrace,brace,brace.wrist);
    }
    assert.ok(travel > 4, 'the hand actually follows the head');
    assert.deepEqual(pose([0,0,0,0],0), rest, 'seeking back restores the same pose');
  });
}

test('Mara checks each instrument and meets the captain’s question with open eyes', async () => {
  const { engineeringPose } = await import('../../js/voidbound/receiver-actor.mjs');
  const { sceneTime, timing } = await import('../../js/voidbound/edit.mjs');
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const id = 'air-loss';
  const { starts, duration } = openingAudio[id];
  function eyes(time) {
    const [across,down,blink] = engineeringPose(sceneTime(id,timing(id).lead/1000+time)).eyes;
    return {across,down,blink};
  }
  const at = (i,word) => starts[i]+openingPerformances[id+'-'+i][1][word]/100;
  const breaker = eyes(at(0,'breaker')), backup = eyes(at(1,'backup'));
  assert.ok(breaker.down > .5 && breaker.across < 0, 'checks the breaker');
  assert.ok(backup.down > .5 && backup.across > 0, 'checks the other bank');
  const answer = at(2,'no');
  for (let frame=0; frame<=9; frame++) {
    const gaze = eyes(answer+frame/30);
    assert.ok(gaze.blink < .1 && Math.abs(gaze.down) < .25, 'looks up throughout “No”');
  }
  assert.ok(eyes(at(2,'myself')).down > .5, 'looks back at the test log');
  assert.ok(eyes(at(3,'twenty')).down < .25, 'looks up for the crew count');
  assert.ok(eyes(at(3,'air')).down > .5 && eyes(duration).down > .5, 'holds on the gauge');
});

test('Mara closes her lips over a moving jaw without a one-frame snap in the report', async () => {
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const { portraitCuts, openingTracks, engineeringPose } = await import('../../js/voidbound/opening-acting.mjs');
  const shot = prologue.find(s => s.id === 'air-loss');
  const tracks = openingTracks(shot,require('../../assets/voidbound/opening-performances.json'));
  const cuts = portraitCuts(shot,tracks);
  const pose = t => engineeringPose(shot,cuts,t);
  const frames = Array.from({length:Math.ceil(openingAudio[shot.id].duration*60)},(_,i) => pose(i/60));
  assert.ok(frames.some(f => f?.jaw > .5), 'open vowels remain distinct');
  assert.ok(frames.some(f => f?.compression > .99 && f.jaw < .001 && f.mandible > .1),
    'pressed lips meet even with the jaw still lowered');
  // At this framing full travel is about 17 pixels. Allow a change of
  // one pixel per frame in opening speed, and less on the heavier bone.
  for (const [key,limit] of [['jaw',.06],['mandible',.025]]) {
    const values = frames.map(f => f?.[key] ?? 0);
    for (let i=1; i<values.length-1; i++) {
      const change = values[i+1]-2*values[i]+values[i-1];
      assert.ok(Math.abs(change)<limit, key+' jumps at '+i+'/60 s');
    }
  }
  assert.deepEqual(pose(1),frames[60], 'replaying a syllable restores the same pose');
});

test('the private answer releases into silence before the public command', async () => {
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const { coverage, openingTracks, privateReply } = await import('../../js/voidbound/opening-acting.mjs');
  const { inPicture } = await import('../../js/voidbound/speaker-frame.mjs');
  const bundle = require('../../assets/voidbound/opening-performances.json');
  const jump = prologue.find(s => s.id === 'crossing');
  const room = { ...jump, scene:'signal' };
  const takes = coverage(room,openingTracks(room,bundle));
  const [answer,order] = takes;
  assert.ok(inPicture(room,answer), 'no duplicate captain in the private call');
  assert.ok(!inPicture(jump,order), 'the order has its own portrait over the ship');
  const beforeOrder = openingAudio.crossing.starts[1]-.5;
  const frames = Array.from({ length:60 }, (_,i) => privateReply(room,takes,i/60));
  assert.ok(Math.max(...frames.map(f => f.jaw)) > .31, 'the reply opens the mouth');
  assert.ok(Math.max(...frames.map(f => f.round)) > .4, 'rounded vowels change the lip shape');
  assert.equal(privateReply(room,takes,beforeOrder).jaw,0);
});

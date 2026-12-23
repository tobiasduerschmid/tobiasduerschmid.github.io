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

const degrees = radians => radians*180/Math.PI;
const fps = 60;
const every = (from,to) => Array.from({ length:Math.round((to-from)*fps)+1 },(_,i) => from+i/fps);
const reach = values => Math.max(...values)-Math.min(...values);
const middle = values => [...values].sort((a,b) => a-b)[values.length>>1];

// How long each picture stays on screen, in real seconds. Minho's runs on
// through his private reply.
const pictures = [['distress','signal',14.5],['air-loss','blackout',15.5]];

// The body of a large figure by the real time since the picture began.
async function lifeOf(id,scene) {
  const { receiverLife } = await import('../../js/voidbound/receiver-actor.mjs');
  const { sceneTime } = await import('../../js/voidbound/edit.mjs');
  return t => receiverLife(scene,sceneTime(id,t));
}

// Degrees per second about all three axes.
function headSpeed(life,t) {
  const a = life(t-.5/fps), b = life(t+.5/fps);
  return degrees(Math.hypot(b.pitch-a.pitch,b.yaw-a.yaw,b.roll-a.roll))*fps;
}

test('the scene clock can be read back as real time', async () => {
  const { sceneTime, shotTime } = await import('../../js/voidbound/edit.mjs');
  for (const id of ['distress','air-loss']) for (const t of [0,1.3,3,7,12]) {
    assert.ok(Math.abs(shotTime(id,sceneTime(id,t))-t) < 1e-3, id+' at '+t+' s');
  }
});

test('Minho breathes at a resting pace even while the camera runs fast', async () => {
  const { cast } = await import('../../js/voidbound/crew-cast.mjs');
  const life = await lifeOf('distress','signal');
  const times = every(0,14.5), breaths = times.map(t => life(t).breath);
  const mean = breaths.reduce((sum,b) => sum+b,0)/breaths.length;
  const risesThrough = times.filter((_,i) => i && breaths[i-1]<mean && breaths[i]>=mean);
  assert.ok(risesThrough.length >= 2, 'more than one breath in the picture');
  for (const [i,t] of risesThrough.slice(1).entries()) {
    const period = t-risesThrough[i];
    assert.ok(Math.abs(period/cast.captain.period-1) < .03, 'a breath takes '+period.toFixed(2)+' s');
  }
});

// A visible point of each chest in the photograph. Minho's lies below the
// collar, Mara's between her collar and the strap.
const upperChest = { signal:[430,560], blackout:[380,460] };

// Where the breaths of a picture carry one point of the body, in pixels
// down the 920x757 view, sixty times a second.
async function breathHeights(id,scene,[from,to],pick) {
  const { receiverPerformance } = await import('../../js/voidbound/receiver-actor.mjs');
  const { sceneTime } = await import('../../js/voidbound/edit.mjs');
  const { camera, focus, lens, receiverRig } = await rig;
  const { receiverMeasurements, receiverMesh, receiverStride } = await geometry;
  const actor = receiverMeasurements(scene), pose = receiverRig(actor);
  // The mesh knows how deep the cloth lies at a point of the photograph.
  function onCloth([x,y]) {
    const { points } = receiverMesh(scene);
    let nearest = Infinity, found;
    for (let i=0; i<points.length; i+=receiverStride) {
      const away = Math.hypot(points[i]-x,points[i+1]-y);
      if (points[i+3] === 5 && away < nearest) [nearest,found] = [away,points.slice(i,i+3)];
    }
    return found;
  }
  const [bone,at] = pick === 'chest' ? ['chest',camera(onCloth(upperChest[scene]))] : ['skull',camera(actor.neck)];
  return every(from,to).map(t => {
    const breath = receiverPerformance(scene,sceneTime(id,t)).head[3];
    const [,y,z] = move(pose([0,0,0,breath],0)[bone],at);
    return focus[1]+(y-focus[1])*lens/(lens-z);
  });
}

// The stretches of the engineering picture in which Mara only listens. She
// draws breath for her next line in the last half second of the first.
async function maraListening() {
  const { speechPhrases } = await import('../../js/voidbound/articulation.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const { timing } = await import('../../js/voidbound/edit.mjs');
  const lead = timing('air-loss').lead/1000;
  const { starts } = openingAudio['air-loss'];
  const phrases = i => speechPhrases('air-loss-'+i,lead+starts[i],lead+starts[i+1]);
  return [[phrases(0).at(-1)[1],phrases(2)[0][0]-.5],[phrases(2).at(-1)[1],15.5]];
}

test('a quiet breath lifts the visible chest of each large figure', async () => {
  // Minho listens throughout. Take his picture one breath at a time.
  const quiet = [...[[0,5.1],[5.1,10.2],[9.4,14.5]].map(breath => ['distress','signal',breath]),
    ...(await maraListening()).map(stretch => ['air-loss','blackout',stretch])];
  for (const [id,scene,stretch] of quiet) {
    const lift = reach(await breathHeights(id,scene,stretch,'chest'));
    assert.ok(lift > 2.5 && lift < 4, id+' chest moves '+lift.toFixed(2)+' px in '+stretch.map(t => t.toFixed(1)));
  }
});

test('the neck takes up most of a breath, so the head stays calm', async () => {
  for (const [id,scene,seconds] of pictures) {
    const chest = reach(await breathHeights(id,scene,[0,seconds],'chest'));
    const head = reach(await breathHeights(id,scene,[0,seconds],'head'));
    assert.ok(head < .4*chest, id+' head travels '+head.toFixed(2)+' of '+chest.toFixed(2)+' px');
  }
});

test('the resting breath and the authored one never cancel each other for long', async () => {
  // A quiet breath lifts the chest by at least 2.5 px and takes four to five
  // seconds. Any three seconds hold about half of it.
  const halfBreath = 1.1;
  for (const [id,scene,seconds] of pictures) {
    const heights = await breathHeights(id,scene,[0,seconds],'chest');
    const span = 3*fps;
    for (let i=0; i+span<heights.length; i+=6) {
      const lift = reach(heights.slice(i,i+span));
      assert.ok(lift > halfBreath, id+' chest moves '+lift.toFixed(2)+' px in the 3 s from '+(i/fps).toFixed(1)+' s');
    }
  }
});

// The way a skull faces, in radians: right, down, and rolled to the right.
async function skullOf(scene,head) {
  const { facing, receiverRig } = await rig;
  const { skull } = receiverRig((await geometry).receiverMeasurements(scene))(head,0);
  const [yaw,pitch] = facing(skull);
  return { yaw, pitch, roll:Math.atan2(skull[1],skull[0]) };
}

test('the drawn head turns the way the body track moves it', async () => {
  const actor = await import('../../js/voidbound/receiver-actor.mjs');
  // How much of an authored turn this tight view keeps.
  const kept = [.72,.64,.80];
  for (const [act,scene,restored] of [[actor.captain,'signal',false],[actor.restored,'signal',true],[actor.engineeringPose,'blackout',false]]) {
    const compared = { pitch:0, yaw:0, roll:0 };
    for (let t=0; t<14; t+=.25) {
      const life = actor.receiverLife(scene,t,restored);
      const { head } = actor.receiverPerformance(scene,t,restored);
      const authored = act(t).head.map((angle,i) => i<3 ? kept[i]*angle : head[3]);
      const drawn = await skullOf(scene,head), alone = await skullOf(scene,authored);
      for (const axis of ['pitch','yaw','roll']) {
        if (Math.abs(degrees(life[axis])) < .2) continue;
        const share = (drawn[axis]-alone[axis])/life[axis];
        assert.ok(share > .5 && share < 1.1, act.name+' '+axis+' follows '+share.toFixed(2)+' of the track at '+t+' s');
        compared[axis]++;
      }
    }
    assert.ok(Object.values(compared).every(n => n > 3), act.name+' moves about each axis');
  }
});

test('Mara’s brow rises with the words her head marks', async () => {
  const { engineeringPose, receiverLife, receiverPerformance } = await import('../../js/voidbound/receiver-actor.mjs');
  const marked = every(0,15).filter(t => receiverLife('blackout',t).brow > .03);
  assert.ok(marked.length > 10);
  for (const t of marked) {
    const raised = receiverPerformance('blackout',t).eyes[3]-engineeringPose(t).eyes[3];
    assert.ok(raised > .015, 'the brow rises '+raised.toFixed(3)+' at '+t.toFixed(2)+' s');
  }
});

test('the heads of the large figures are still for at most half of the picture', async () => {
  const { receiverPerformance } = await import('../../js/voidbound/receiver-actor.mjs');
  const { sceneTime } = await import('../../js/voidbound/edit.mjs');
  for (const [id,scene,seconds] of pictures) {
    const heads = every(0,seconds).map(t => receiverPerformance(scene,sceneTime(id,t)).head.slice(0,3));
    const still = heads.slice(1).filter((head,i) => degrees(distance(head,heads[i]))*fps < .5).length;
    const share = still/(heads.length-1);
    assert.ok(share <= .5, id+' head is still for '+(100*share).toFixed(0)+' % of the time');
  }
});

test('the large figures keep moving a little between their cues', async () => {
  for (const [id,scene,seconds] of pictures) {
    const life = await lifeOf(id,scene);
    const poses = every(0,seconds).map(life);
    for (const axis of ['pitch','yaw']) {
      assert.ok(degrees(reach(poses.map(p => p[axis]))) > .4, id+' '+axis+' is frozen');
    }
    for (const axis of ['pitch','yaw','roll']) {
      const largest = degrees(Math.max(...poses.map(p => Math.abs(p[axis]))));
      assert.ok(largest < 1.6, id+' '+axis+' reaches '+largest.toFixed(2)+'°');
    }
  }
  const minho = await lifeOf('distress','signal');
  const fastest = Math.max(...every(.1,14.5).map(t => headSpeed(minho,t)));
  assert.ok(fastest < 6, 'a listening man turns his head at '+fastest.toFixed(1)+'°/s');
});

test('Mara’s head or brows mark her own words, not the captain’s', async () => {
  const { speechStresses } = await import('../../js/voidbound/articulation.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const { timing } = await import('../../js/voidbound/edit.mjs');
  const life = await lifeOf('air-loss','blackout');
  const lead = timing('air-loss').lead/1000;
  const { starts, duration } = openingAudio['air-loss'];
  const line = i => [lead+starts[i],lead+(starts[i+1] ?? duration)];
  const typical = middle(every(.1,lead+duration).map(t => headSpeed(life,t)));
  const peakNear = at => Math.max(...every(at-.3,at+.3).map(t => headSpeed(life,t)));
  const strongest = i => speechStresses('air-loss-'+i,...line(i)).filter(({size}) => size === 1);
  // Some words are marked by the brows alone.
  const browNear = at => Math.max(...every(at-.1,at+.3).map(t => life(t).brow));
  for (const i of [0,2]) for (const {at} of strongest(i)) {
    assert.ok(peakNear(at) > 2*typical || browNear(at) > .03, 'her word at '+at.toFixed(2)+' s goes unmarked');
  }
  // The last gesture of her own line has settled by then.
  for (const i of [1,3]) {
    const [from,to] = line(i);
    const fastest = Math.max(...every(from+.3,to-.3).map(t => headSpeed(life,t)));
    assert.ok(fastest < 6, 'she moves at '+fastest.toFixed(1)+'°/s on the captain’s line '+i);
  }
});

// The moments at which the eyes set off, in real time.
function leapsOf(gaze,seconds) {
  const looks = every(0,seconds).map(gaze);
  const moves = looks.map(({look,down},i) => i > 0 && Math.hypot(look-looks[i-1].look,down-looks[i-1].down) > 1e-9);
  return moves.flatMap((moving,i) => moving && !moves[i-1] ? [(i-1)/fps] : []);
}

test('the eyes of the large figures look at the next detail in real time', async () => {
  const actor = await import('../../js/voidbound/receiver-actor.mjs');
  const { sceneTime } = await import('../../js/voidbound/edit.mjs');
  const { channelGaze } = await import('../../js/voidbound/eye-motion.mjs');
  for (const [id,scene,seconds] of pictures) {
    const act = scene === 'signal' ? actor.captain : actor.engineeringPose;
    const directed = leapsOf(channelGaze(t => act(sceneTime(id,t)),{ explore:0 }),seconds);
    const gaze = actor.receiverGaze(scene);
    const all = [0,...leapsOf(t => gaze(sceneTime(id,t)),seconds)];
    for (const [i,leap] of all.slice(1).entries()) {
      const held = leap-all[i];
      assert.ok(held <= 2.5, id+' holds one look for '+held.toFixed(2)+' s');
      const isDetail = directed.every(glance => Math.abs(glance-leap) > .05);
      if (isDetail) assert.ok(held > .6-1.5/fps, id+' moves on after '+held.toFixed(2)+' s at '+leap.toFixed(2)+' s');
    }
    assert.ok(seconds-all.at(-1) <= 2.5, id+' stares at the end');
  }
});

test('a seek gives the large figures the same body', async () => {
  const { receiverLife, receiverPerformance } = await import('../../js/voidbound/receiver-actor.mjs');
  for (const [scene,restored] of [['signal',false],['signal',true],['blackout',false]]) {
    const at = t => ({ life:receiverLife(scene,t,restored), pose:receiverPerformance(scene,t,restored) });
    const first = at(5.2);
    for (const elsewhere of [0,14,5.21]) at(elsewhere);
    assert.deepEqual(at(5.2),first);
  }
});

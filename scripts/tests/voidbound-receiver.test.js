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

// A pose in which nothing moves.
const still = { nod:0, turn:0, tilt:0, breath:0, lean:0, twist:0, sway:0, sink:0, press:0 };

// Two bones meet in a joint if both take its rest point to the same place.
function gap(joint, a, b) {
  return distance(move(a,joint),move(b,joint));
}

// A stretched arm can still hit both of its targets.
function assertSolid(bone, name) {
  const axes = [0,4,8].map(i => bone.slice(i,i+3));
  for (const [i,a] of axes.entries()) for (const [j,b] of axes.entries()) {
    const dot = a.reduce((sum,x,k) => sum+x*b[k],0);
    assert.ok(Math.abs(dot-(i === j ? 1 : 0)) < 1e-6, name+' is stretched');
  }
}

for (const scene of ['signal','blackout']) {
  test(scene+' keeps the finger on the receiver and both arm segments joined while turning', async () => {
    const { actor } = (await geometry).receiverMesh(scene);
    const { camera, focus, lens, receiverRig } = await rig;
    const pose = receiverRig(actor);
    const drawn = ([x,y,z]) => [x,y].map((v,i) => focus[i]+(v-focus[i])*lens/(lens-z));
    const joints = arm => ({
      shoulder:camera(arm.shoulder), elbow:camera(arm.elbow), wrist:camera(arm.wrist),
    });
    const raised = joints(actor), brace = actor.brace && joints(actor.brace);
    const tip = camera(actor.tip);
    const rest = pose(still);
    let travel = 0;
    for (let i = -50; i <= 50; ++i) {
      const t = i/50;
      const bones = pose({ nod:-.06*t, turn:.055*t, tilt:.025*t*t, breath:t, press:.75*(1+t),
        lean:.012*t, twist:-.009*t, sway:.006*t, sink:3+3*t });
      for (const [name,bone] of Object.entries(bones)) assertSolid(bone,name);
      travel = Math.max(travel,distance(move(bones.hand,tip),tip));
      // The fingers meet the headset where one sees it. How deep in the picture
      // they do, nobody can tell.
      const [held,offered] = [bones.hand,bones.skull].map(bone => drawn(move(bone,tip)));
      assert.ok(distance(held,offered) < 1e-5, 'contact with the earpiece');
      assert.ok(gap(tip,bones.hand,bones.skull) < 6, 'the hand is as deep as the earpiece');
      assert.ok(gap(raised.wrist,bones.hand,bones.forearm) < 1e-5, 'wrist joined');
      assert.ok(gap(raised.elbow,bones.forearm,bones.sleeve) < 1e-5, 'elbow joined');
      // A shoulder blade glides over the ribs, here by less than a centimetre.
      const glide = gap(raised.shoulder,bones.sleeve,bones.chest);
      assert.ok(glide < (brace ? 11 : 1e-5), 'the shoulder leaves the chest by '+glide.toFixed(1));
      if (!brace) continue;
      assert.ok(gap(brace.elbow,bones.upperBrace,bones.lowerBrace) < 1e-5, 'braced elbow joined');
      assert.ok(distance(move(bones.lowerBrace,brace.wrist),brace.wrist) < 1e-5, 'the palm stays on the console');
      const planted = gap(brace.shoulder,bones.upperBrace,bones.chest);
      assert.ok(planted < 11, 'the braced shoulder leaves the chest by '+planted.toFixed(1));
    }
    assert.ok(travel > 4, 'the hand actually follows the head');
    assert.deepEqual(pose(still), rest, 'seeking back restores the same pose');
  });

  test(scene+' turns the head on the neck, each way as the pose says', async () => {
    const { camera, receiverRig } = await rig;
    const actor = (await geometry).receiverMeasurements(scene);
    const { atlas, down } = actor.neck, crown = atlas.map((x,i) => x-170*down[i]);
    const pose = receiverRig(actor), nose = camera([...actor.tipOfNose,160]);
    // A lowered chin, a face to the right and a crown tipped to the right.
    for (const [axis,seen,across] of [['nod',nose,1],['turn',nose,0],['tilt',crown,0]]) {
      const { skull } = pose({ ...still, [axis]:.07 });
      const moved = point => distance(move(skull,point),point);
      assert.ok(move(skull,seen)[across] > seen[across]+5, axis+' goes the wrong way');
      // The joint under the skull stays over the neck.
      assert.ok(moved(atlas) < .5*moved(seen), axis+' slides the head over the neck');
    }
  });

  test(scene+' wears the headset at the ear, and the hair beside it as deep', async () => {
    const { receiverMesh, receiverStride } = await geometry;
    const { cameras } = (await import('../../js/voidbound/head-data.mjs')).default;
    const { actor, points } = receiverMesh(scene);
    const { origin, axes } = cameras[scene];
    const perMillimetre = Math.hypot(axes[0],axes[1],axes[2]);
    // The ear on the side of the headset, in millimetres of the skull.
    const side = axes[2] > 0 ? 75 : -75;
    const earDepth = origin[2]+side*axes[2]+10*axes[5]-10*axes[8];
    const [x,y,z] = actor.receiver.center;
    const off = depth => Math.abs(depth-earDepth)/perMillimetre;
    assert.ok(off(z) < 12, 'the headset is '+off(z).toFixed(0)+' mm away from the ear');
    const beside = [];
    for (let i=0; i<points.length; i+=receiverStride) {
      const away = Math.hypot(points[i]-x,points[i+1]-y)/perMillimetre;
      if (points[i+3] === 8 && away < 50) beside.push(off(points[i+2]));
    }
    beside.sort((a,b) => a-b);
    assert.ok(beside.length > 20 && beside[beside.length>>1] < 35,
      'the hair beside the headset is '+beside[beside.length>>1]?.toFixed(0)+' mm away from the ear');
  });
}

test('Mara closes her lips over a moving jaw without a one-frame snap in the report', async () => {
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const { portraitCuts, openingTracks, engineeringPose } = await import('../../js/voidbound/opening-acting.mjs');
  const shot = prologue.find(s => s.id === 'air-loss');
  const tracks = openingTracks(shot,require('../../assets/voidbound/opening-performances.json'));
  const cuts = portraitCuts(shot,tracks);
  const pose = t => engineeringPose(shot,cuts,t);
  const { timing } = await import('../../js/voidbound/edit.mjs');
  const lead = Math.ceil(timing(shot.id).lead*60/1000);
  const frames = Array.from({length:lead+Math.ceil(openingAudio[shot.id].duration*60)},(_,i) => pose((i-lead)/60));
  // The listening pose supplies its own breath and pressure. A leftover
  // recording sample would move the chin or lips at the edge of the take.
  const quiet = frames.filter(f => f?.speech === 0);
  assert.ok(quiet.length, 'include the listening pose at the edge of the takes');
  for (const frame of quiet) {
    for (const key of ['jaw','mandible','compression']) {
      assert.ok(Math.abs(frame[key])<.001, key+' still moving after control returned to the listener');
    }
  }
  assert.ok(frames.some(f => f?.jaw > .5), 'open vowels remain distinct');
  assert.ok(frames.some(f => f?.compression > .99 && f.jaw < .001 && f.mandible > .1),
    'pressed lips meet even with the jaw still lowered');
  // At this framing full travel is about 17 pixels. Allow a change of
  // one pixel per frame in opening speed, and less on the heavier bone.
  for (const [key,limit] of [['jaw',.06],['mandible',.025]]) {
    const values = frames.map(f => f?.[key] ?? 0);
    for (let i=1; i<values.length-1; i++) {
      const change = values[i+1]-2*values[i]+values[i-1];
      assert.ok(Math.abs(change)<limit, key+' jumps at '+(i-lead)+'/60 s');
    }
  }
  assert.deepEqual(pose(1),frames[lead+60], 'replaying a syllable restores the same pose');
});

test('the captain answers in person and falls silent before his portrait gives the public command', async () => {
  const { opening, openingReel } = await import('../../js/voidbound/opening-film.mjs');
  const { cutAt } = await import('../../js/voidbound/story-reel.mjs');
  const { portraitCuts, openingTracks, privateReply } = await import('../../js/voidbound/opening-acting.mjs');
  const { inPicture } = await import('../../js/voidbound/speaker-frame.mjs');
  const bundle = require('../../assets/voidbound/opening-performances.json');
  const answer = opening.lines.find(line => line.words.startsWith('Let’s go and find out'));
  const order = opening.lines.find(line => line.words.startsWith('All hands, brace'));
  const { shot:room, voice } = cutAt(openingReel,answer.at);
  const command = cutAt(openingReel,order.at);
  const { shot:jump } = command;
  const takes = portraitCuts(room,openingTracks(room,bundle));
  const captain = takes.find(cut => cut.person === 'captain');
  assert.ok(inPicture(room,captain), 'no duplicate captain in the private call');
  assert.ok(!inPicture(jump,captain), 'the order has its own portrait over the ship');
  const { dissolve } = await import('../../js/voidbound/clip-pictures.mjs');
  const { timing } = await import('../../js/voidbound/edit.mjs');
  const seconds = timing(jump.id).dissolve/1000;
  const viewAt = t => dissolve(command,t-command.from,seconds,false);
  assert.equal(viewAt(command.from).previous,1);
  for (const time of every(command.from,command.from+seconds)) {
    const { previous, portrait } = viewAt(time);
    assert.equal(previous*portrait,0,'two captains at '+time);
  }
  assert.equal(viewAt(order.at).portrait,1,'the speaker is visible on “All hands”');
  const beforeOrder = order.at-voice-.5;
  const frames = every(answer.at,answer.until).map(t => privateReply(room,takes,t-voice));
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

// The pose of a large figure by the real time since the picture began.
async function posesOf(id,scene) {
  const { receiverPerformance } = await import('../../js/voidbound/receiver-actor.mjs');
  const { sceneTime } = await import('../../js/voidbound/edit.mjs');
  return t => receiverPerformance(scene,sceneTime(id,t)).body;
}

// The body of a large figure by the real time since the picture began.
async function lifeOf(id,scene) {
  const { receiverLife } = await import('../../js/voidbound/receiver-actor.mjs');
  const { sceneTime } = await import('../../js/voidbound/edit.mjs');
  return t => receiverLife(scene,sceneTime(id,t));
}

// Degrees per second about all three axes.
function headSpeed(body,t) {
  const a = body(t-.5/fps), b = body(t+.5/fps);
  return degrees(Math.hypot(b.nod-a.nod,b.turn-a.turn,b.tilt-a.tilt))*fps;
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
  const body = await posesOf(id,scene);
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
  const [bone,at] = pick === 'chest' ? ['chest',camera(onCloth(upperChest[scene]))] : ['skull',camera([...actor.tipOfNose,160])];
  return every(from,to).map(t => {
    const [,y,z] = move(pose({ ...still, breath:body(t).breath })[bone],at);
    return focus[1]+(y-focus[1])*lens/(lens-z);
  });
}

// The stretches of the engineering picture in which Mara only listens. She
// draws breath for her next line in the last half second of the first.
async function maraListening() {
  const { speechPhrases } = await import('../../js/voidbound/articulation.mjs');
  const { readings } = await import('../../js/voidbound/film-readings.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const { timing } = await import('../../js/voidbound/edit.mjs');
  const lead = timing('air-loss').lead/1000;
  const { starts } = openingAudio['air-loss'];
  const phrases = i => speechPhrases(readings['air-loss-'+i],lead+starts[i],lead+starts[i+1]);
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

test('while Minho’s cues rest, his head goes on the way the body track moves it', async () => {
  const actor = await import('../../js/voidbound/receiver-actor.mjs');
  const axes = { pitch:'nod', yaw:'turn', roll:'tilt' }, step = .5;
  const cues = actor.captain;
  const change = (sample,t,key) => sample('signal',t+step)[key]-sample('signal',t)[key];
  const body = (...at) => actor.receiverPerformance(...at).body;
  const compared = { pitch:0, yaw:0, roll:0 };
  for (let t=0; t<14; t+=.1) {
    const rests = cues(t).head.slice(0,3).every((angle,i) => Math.abs(angle-cues(t+step).head[i]) < 1e-9);
    if (!rests) continue;
    for (const [axis,angle] of Object.entries(axes)) {
      const wanted = change(actor.receiverLife,t,axis);
      if (Math.abs(degrees(wanted)) < .1) continue;
      const follows = change(body,t,angle)/wanted;
      assert.ok(follows > .5 && follows < 1.1, cues.name+' '+axis+' follows '+follows.toFixed(2)+' of the track at '+t.toFixed(1)+' s');
      compared[axis]++;
    }
  }
  assert.ok(Object.values(compared).every(n => n > 3), cues.name+' moves about each axis: '+JSON.stringify(compared));
});

test('the heads of the large figures are still for at most half of the picture', async () => {
  for (const [id,scene,seconds] of pictures) {
    const body = await posesOf(id,scene), times = every(0,seconds);
    const share = times.filter(t => headSpeed(body,t) < .5).length/times.length;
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
  const minho = await posesOf('distress','signal');
  const fastest = Math.max(...every(.1,14.5).map(t => headSpeed(minho,t)));
  assert.ok(fastest < 6, 'a listening man turns his head at '+fastest.toFixed(1)+'°/s');
});

test('Mara’s head marks her own words, and on the captain’s lines it only follows her eyes', async () => {
  const { speechStresses } = await import('../../js/voidbound/articulation.mjs');
  const { readings } = await import('../../js/voidbound/film-readings.mjs');
  const { readSounds } = await import('../../js/face-engine/spoken-mouth.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const { timing } = await import('../../js/voidbound/edit.mjs');
  const { receiverGaze } = await import('../../js/voidbound/receiver-actor.mjs');
  const body = await posesOf('air-loss','blackout');
  const lead = timing('air-loss').lead/1000;
  const { starts, duration } = openingAudio['air-loss'];
  const line = i => [lead+starts[i],lead+(starts[i+1] ?? duration)];
  const typical = middle(every(.1,lead+duration).map(t => headSpeed(body,t)));
  const peakNear = at => Math.max(...every(at-.3,at+.3).map(t => headSpeed(body,t)));
  const strongest = i => speechStresses(readings['air-loss-'+i],...line(i)).filter(({size}) => size === 1);
  for (const i of [0,2]) for (const {at} of strongest(i)) {
    assert.ok(peakNear(at) > 1.5*typical, 'her word at '+at.toFixed(2)+' s goes unmarked');
  }
  // “Yesterday” is the longer sound, but her admission lands on “self”.
  const self = readSounds(readings['air-loss-2'][2],...line(2)).findLast(({sound}) => sound === 'EH');
  assert.ok(peakNear(self.at) > 1.5*typical, 'she does not stress “myself”');
  const looks = leapsOf(receiverGaze('blackout'),lead+duration);
  for (const i of [1,3]) {
    const [from,to] = line(i);
    for (const t of every(from+.3,to-.3)) {
      if (headSpeed(body,t) < 6) continue;
      const since = Math.min(...looks.filter(look => look < t).map(look => t-look));
      assert.ok(since < 1, 'she moves at '+headSpeed(body,t).toFixed(1)+'°/s on the captain’s line '+i+' without a look');
    }
  }
});

// The moments at which the eyes set off, in real time.
function leapsOf(gaze,seconds) {
  const looks = every(0,seconds).map(gaze);
  const moves = looks.map(({look,down},i) => i > 0 && Math.hypot(look-looks[i-1].look,down-looks[i-1].down) > 1e-9);
  return moves.flatMap((moving,i) => moving && !moves[i-1] ? [(i-1)/fps] : []);
}

test('the captain’s lids take a full blink even while the receiver shot speeds up', async () => {
  const { receiverPerformance } = await import('../../js/voidbound/receiver-actor.mjs');
  const { sceneTime } = await import('../../js/voidbound/edit.mjs');
  const closed = t => receiverPerformance('signal',sceneTime('distress',t)).eyes[2];
  const lids = every(0,10).map(closed);
  assert.ok(Math.max(...lids.slice(0,2*fps)) > .95,'he blinks as he looks down');
  // Leave at least three frames at 60 Hz for a lid to travel across the eye.
  for (const [i,lid] of lids.slice(1).entries()) {
    assert.ok(Math.abs(lid-lids[i]) < .35,'the lid snaps at '+i/fps+' s');
  }
});

test('the captain’s log slows his hand but he opens his eyes again before “looking”', async () => {
  const { shots } = await import('../../js/voidbound/cold-plates-shots.mjs');
  const { line } = await import('../../js/voidbound/cold-plates-people.mjs');
  const { receiverPerformance } = await import('../../js/voidbound/receiver-actor.mjs');
  const { begins, cue } = line(1);
  const shot = shots.findLast(shot => shot.from <= begins);
  const lids = every(begins+cue[1].star/100,begins+cue[1].for/100).map(time => {
    let picture;
    shot.draw({
      foreground:() => ({}), place() {}, engine(layer, view) { picture = view; },
    },time);
    const { scene, seconds, speech } = picture;
    const log = receiverPerformance(scene,seconds,speech);
    const opening = receiverPerformance(scene,seconds);
    assert.deepEqual(log.body,opening.body);
    assert.deepEqual(log.eyes.slice(0,2),opening.eyes.slice(0,2));
    if (time >= begins+cue[1].looking/100) assert.ok(log.eyes[2] < .01,'his eyes are open on “looking”');
    return log.eyes[2];
  });
  assert.ok(Math.max(...lids) > .98,'the lids meet as he looks up');
  const duration = lids.filter(lid => lid > .01).length/fps;
  assert.ok(duration > .24 && duration < .36,'the blink takes '+duration+' seconds');
});

test('the eyes of the large figures look at the next detail in real time', async () => {
  const actor = await import('../../js/voidbound/receiver-actor.mjs');
  const { sceneTime } = await import('../../js/voidbound/edit.mjs');
  const { channelGaze } = await import('../../js/voidbound/eye-motion.mjs');
  const { reportLook } = await import('../../js/voidbound/engineer-report.mjs');
  for (const [id,scene,seconds] of pictures) {
    const cues = scene === 'signal' ? t => actor.captain(sceneTime(id,t)) : t => ({ eyes:reportLook(t) });
    const directed = leapsOf(channelGaze(cues,{ explore:0 }),seconds);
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
  for (const scene of ['signal','blackout']) {
    const at = t => ({ life:receiverLife(scene,t), pose:receiverPerformance(scene,t) });
    const first = at(5.2);
    for (const elsewhere of [0,14,5.21]) at(elsewhere);
    assert.deepEqual(at(5.2),first);
  }
});

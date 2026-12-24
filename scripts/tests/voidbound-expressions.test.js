const { test } = require('node:test');
const assert = require('node:assert/strict');
const bundle = require('../../assets/voidbound/opening-performances.json');
const opening = import('../../js/voidbound/opening-acting.mjs');
const story = import('../../js/voidbound/narrative.mjs');

test('the roll call resolves each face on its name without blending two faces in one corner', async () => {
  const { coverage } = await opening;
  const { portraitOpacity } = await import('../../js/voidbound/speaker-frame.mjs');
  const shot = (await story).prologue.find(s => s.id === 'preface');
  const cuts = coverage(shot, new Map());
  assert.deepEqual(cuts.slice(0,4).map(c => [c.person,c.placement]), [
    ['captain','right'], ['pilot','right'], ['engineer','right'], ['hana','left'],
  ]);
  const arrival = (await story).prologue.find(s => s.id === 'arrival-dark');
  assert.equal(coverage(arrival).find(c => c.person === 'captain').placement,'left');
  for (const [i, cut] of cuts.entries()) {
    assert.equal(portraitOpacity(cuts,i,cut.start),1,cut.person);
    const prior = cuts[i-1];
    if (!prior || prior.placement !== cut.placement) continue;
    for (let t = prior.end-1; t <= cut.start+1; t += 1/60) {
      const leaving = portraitOpacity(cuts,i-1,t);
      const entering = portraitOpacity(cuts,i,t);
      assert.equal(leaving*entering,0,'superimposed faces at '+t);
      for (const j of [i-1,i]) {
        const step = portraitOpacity(cuts,j,t+1/60)-portraitOpacity(cuts,j,t);
        assert.ok(Math.abs(step) < .2, 'abrupt portrait change at '+t);
      }
    }
  }
});

test('the visible hull strike coincides with the first impact sound and the jump never reverses', async () => {
  const { sceneTime, timing } = await import('../../js/voidbound/edit.mjs');
  const { jumpTime } = await import('../../js/voidbound/flight-time.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const camera = t => jumpTime(sceneTime('crossing', timing('crossing').lead/1000+t));
  // The first rock hit in render_voidbound_foley.py precedes the pilot's shout.
  const hit = openingAudio.crossing.starts[4] - .42;
  assert.ok(camera(hit-.02) < 6 && camera(hit+.02) >= 6, 'recoil begins on the thud');
  for (let t = 0; t < openingAudio.crossing.duration; t += 1/60) {
    assert.ok(camera(t+1/60) > camera(t), 'jump stalls at '+t);
  }
});

test('cruise is uniform until the boundary fails and the field is down before the hull strike', async () => {
  const { sceneTime, timing } = await import('../../js/voidbound/edit.mjs');
  const { jumpTime, tunnelTravel, jumpDistance, cameraBeta } = await import('../../js/voidbound/flight-time.mjs');
  const { jumpCommand, impact, collapseStart, fieldOff } = await import('../../js/voidbound/flight-clock.mjs');
  const at = time => jumpTime(sceneTime('crossing', timing('crossing').lead/1000+time));
  const distance = time => tunnelTravel(at(time+1))-tunnelTravel(at(time));
  const cruise = distance(jumpCommand+2);
  const hit = impact-.42;
  assert.ok(cruise > 0);
  for (let t = jumpCommand+3; t <= collapseStart-1; t += .25) {
    assert.ok(Math.abs(distance(t)/cruise-1) < .02, 'cruise speed changed at '+t);
  }
  assert.ok(collapseStart < fieldOff && fieldOff < hit);
  assert.ok(cameraBeta(at(collapseStart)) > 0);
  assert.equal(cameraBeta(at(fieldOff)), 0, 'the optical shift has ended before the rock hits');
  assert.ok(distance(hit) < cruise);
  assert.ok(distance(hit+2) > 0 && distance(hit+2) < .3*cruise);
  const separation = time => jumpDistance(at(time+1))-jumpDistance(at(time));
  assert.ok(Math.abs(separation(hit+2)) < .1*separation(hit-1));
});

test('the published cut has a matching facial performance for each visible speaking turn', async () => {
  const { coverage, openingTracks } = await opening;
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const missing = [];
  for (const shot of (await story).prologue) {
    assert.equal(openingAudio[shot.id].starts.length, shot.lines.length, shot.id+' cue count');
    const tracks = openingTracks(shot, bundle);
    for (const take of coverage(shot, tracks)) {
      for (const line of take.lines) if (!line.track) missing.push(line.clip);
    }
  }
  // The captain's public order is awaiting its final pronunciation take.
  // Once present it must pass the same checks as every other performance.
  assert.deepEqual(missing, bundle['crossing-1'] ? [] : ['crossing-1']);
});

test('the roll call and Kite keep their own takes outside the visible speaker download', async () => {
  const archive = require('../../assets/voidbound/opening-cutaways.json');
  const { openingTracks, coverage } = await opening;
  const { prologue } = await story;
  for (const [id, indices] of [['preface',[0,1,2]], ['kite',[2]]]) {
    const shot = prologue.find(s => s.id === id);
    const tracks = openingTracks(shot, archive);
    for (const i of indices) {
      const clip = id+'-'+i;
      assert.ok(tracks.has(clip),clip+' matches its recording');
      assert.ok(!bundle[clip],clip+' stays out of the download');
      assert.ok(!coverage(shot,tracks).some(cut => cut.indices.includes(i)));
    }
  }
});

test('an older cue sheet cannot put a different line in a speaker’s mouth', async () => {
  const { coverage, openingTracks } = await opening;
  const shot = (await story).prologue.find(s => s.id === 'air-loss');
  const valid = openingTracks(shot,bundle);
  assert.ok(coverage(shot,valid).length);
  for (const lines of [shot.lines.slice(1), [shot.lines[0],...shot.lines]]) {
    const recut = { ...shot, lines };
    assert.equal(openingTracks(recut,bundle).size,0);
    assert.deepEqual(coverage(recut,valid),[]);
  }
});

test('the emergency report cuts back to Malik after the captain asks where they are', async () => {
  const { coverage, portraitCuts } = await opening;
  const arrival = (await story).prologue.find(s => s.id === 'arrival-dark');
  for (const camera of [coverage, portraitCuts]) {
    const cuts = camera(arrival);
    assert.deepEqual(cuts.map(cut => cut.person), ['pilot', 'captain', 'pilot', 'hana']);
    for (const [index, cut] of cuts.entries()) {
      if (index) assert.ok(cut.start >= cuts[index-1].end, 'the last speaker has finished');
    }
  }
});

test('the pilot checks a second instrument, then registers the antenna loss', async () => {
  const { coverage, openingTracks, performanceAt } = await opening;
  const shot = (await story).prologue.find(s => s.id === 'arrival-dark');
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { headRadians } = await import('../../js/face-engine/pose-units.mjs');
  const words = openingPerformances['arrival-dark-0'][1];
  for (const tracks of [new Map(), openingTracks(shot, bundle)]) {
    const take = coverage(shot, tracks).find(c => c.person === 'pilot');
    const at = (word, offset = 0) => performanceAt(shot, take, words[word] / 100 + offset);
    const drive = at('offline'), second = at('lost', -.3), loss = at('antenna', .28);
    assert.ok(drive.gazeX - second.gazeX > .3, 'the eyes go to a second instrument');
    // Head and breath go on. The chin does not come up, as it does for a sight.
    assert.ok((second.nod-drive.nod)*headRadians.nod*180/Math.PI > -1.5, 'the chin stays down');
    assert.ok(loss.inner > second.inner + .12, 'concern on “antenna”');
    assert.deepEqual(at('offline'), drive, 'a seek restores the same look');
  }
});

test('each facial solve belongs to the published recording, even after a same-length retake', async () => {
  const { createHash } = require('node:crypto');
  const { readFileSync } = require('node:fs');
  const { join } = require('node:path');
  const { openingSources } = await import('../../js/voidbound/opening-sources.mjs');
  const takes = require('../../assets/voidbound/speech/takes.json');
  const { openingTracks } = await opening;
  for (const shot of (await story).prologue) {
    const { id, lines } = shot;
    if (!openingSources[id]) continue;
    const audio = readFileSync(join(__dirname, '../../assets/voidbound/speech', id + '.mp3'));
    const source = createHash('sha256').update(audio).digest('hex');
    assert.equal(openingSources[id].mix, source, id);
    for (const i of lines.keys()) {
      const clip = id + '-' + i;
      const fingerprint = takes[id].lineHashes?.[i];
      if (fingerprint) assert.equal(openingSources[id].lines[clip],fingerprint,clip);
      if (bundle[clip]) assert.equal(bundle[clip].sourceSha256, openingSources[id].lines[clip], clip);
    }
  }
  const shot = (await story).prologue.find(scene => scene.id === 'preface');
  const clip = 'preface-5';
  assert.ok(openingTracks(shot, bundle).has(clip), 'Mara has a verified sunrise take');
  const stale = { ...bundle[clip], sourceSha256:bundle['preface-3'].sourceSha256 };
  const tracks = openingTracks(shot, { ...bundle, [clip]:stale });
  assert.ok(tracks.has('preface-3') && tracks.has('preface-4') && !tracks.has(clip));
});

// Everybody in a corner portrait, speaking or listening, with their recordings.
async function cornerCuts() {
  const { portraitCuts, openingTracks, performanceAt } = await opening;
  const { inPicture } = await import('../../js/voidbound/speaker-frame.mjs');
  const { filmScore } = await import('../../js/voidbound/film-score.mjs');
  const takes = { ...require('../../assets/voidbound/opening-cutaways.json'), ...bundle };
  return (await story).prologue.filter(shot => shot.lines).flatMap(shot =>
    portraitCuts(shot,openingTracks(shot,takes)).filter(cut => !inPicture(shot,cut)).map(cut => ({
      name:shot.id+' '+cut.person+(cut.listening ? ' listening' : '')+' from '+cut.start.toFixed(1),
      shot, cut, pose:t => performanceAt(shot,cut,t),
      watching:cut.lines.some(({ clip }) => filmScore[clip].before?.follows),
    })));
}
// Every recorded answer of the interviews and the bridge, in the same form.
async function replies() {
  const { auditionLine, planReply } = await import('../../js/voidbound/delivery.mjs');
  const { actorKey } = await import('../../js/voidbound/crew-cast.mjs');
  return (await interviewClips()).map(({ clip, person:name }) => {
    const track = require('../../assets/voidbound/metahuman/'+clip+'.json');
    const person = actorKey(name), end = track.duration;
    const { line, looks } = planReply(person,clip,end,track);
    return { name:clip+' '+person, cut:{ person, start:0, end, lines:[line], looks }, pose:auditionLine(person,clip,end,track) };
  });
}
const everybody = async () => [...await cornerCuts(),...await replies()];
const gazeApart = (a,b) => Math.hypot(a.gazeX-b.gazeX,a.gazeY-b.gazeY);

test('nobody stares', async () => {
  for (const { name, cut, pose, watching } of await everybody()) {
    let from = cut.start, rested = pose(from), longest = 0;
    for (const t of frameTimes(cut.start,cut.end)) {
      const now = pose(t);
      if (gazeApart(now,rested)>.01) [from,rested] = [t,now];
      longest = Math.max(longest,t-from);
    }
    assert.ok(longest<=(watching ? 3.5 : 2.6),`${name} looks at one point for ${longest} s`);
  }
});

test('an emergency shows in the first two seconds, in the breath and in the eyes', async () => {
  const cuts = await cornerCuts();
  const [calm,urgent] = ['crossing-2','arrival-dark-0'].map(clip =>
    cuts.find(({ cut }) => cut.lines[0]?.clip === clip));
  for (const age of frameTimes(0,2)) {
    const [resting,strained] = [calm,urgent].map(({ cut, pose }) => pose(cut.start+age).breath);
    assert.ok(strained-resting>=.05,`Malik breathes ${strained-resting} higher after ${age.toFixed(2)} s`);
  }
  // He is wide awake as he calls it out, and frowns in every picture.
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const drive = openingPerformances['arrival-dark-0'][1]["drive's"]/100;
  const frown = [];
  for (const age of frameTimes(.1,2.5)) {
    const [resting,strained] = [calm,urgent].map(({ cut, pose }) => pose(cut.start+age));
    assert.ok(strained.brow<-.08,`his brows are at ${strained.brow} after ${age.toFixed(2)} s`);
    if (age<drive-.3) assert.ok(strained.squint<-.1,`his lids are at ${strained.squint} after ${age.toFixed(2)} s`);
    frown.push(resting.brow-strained.brow);
  }
  const lower = frown.reduce((sum,value) => sum+value,0)/frown.length;
  assert.ok(lower>.1,`brows only ${lower} lower than on a calm day`);
  const down = urgent.pose(urgent.cut.start+drive+.15).gazeY-urgent.pose(urgent.cut.start+drive-.3).gazeY;
  assert.ok(down>.6,`his eyes go down by ${down} to the console for the drive`);
  // He goes from one display to the next. Nobody has given him a cue yet.
  const { cut, pose } = urgent;
  let rested = pose(cut.start), changes = 0;
  for (const t of frameTimes(cut.start,cut.start+1.8)) {
    const now = pose(t), soon = pose(t+.1);
    if (gazeApart(now,soon)>.001 || gazeApart(now,rested)<.05) continue;
    changes++;
    rested = now;
  }
  assert.ok(changes>=2,`he looks at ${changes+1} points`);
});

test('a stressed word never wipes a frown off the face', async () => {
  const { performanceAt } = await opening;
  let frowns = 0;
  for (const { name, shot, cut } of await cornerCuts()) {
    if (cut.listening) continue;
    const still = { ...cut, body:t => ({ ...cut.body(t), brow:0 }) };
    for (const { at } of cut.lines.flatMap(({ stresses }) => stresses)) {
      const [marked,plain] = [cut,still].map(take => performanceAt(shot,take,at+.05).brow);
      const felt = cut.feeling(at+.05,cut.lines.findLast(({ start }) => at>=start).intent(at+.05)).brow;
      if (felt<-.18) {
        frowns++;
        assert.ok(marked<=plain+1e-9,`${name}: the brows rise from ${plain} to ${marked} at ${at}`);
      } else if (felt>0) assert.ok(marked>=plain-1e-9,`${name}: open brows sink at ${at}`);
    }
  }
  assert.ok(frowns>3,frowns+' stressed words with a frown');
});

test('the brows of a speaker never snap', async () => {
  for (const { name, cut, pose } of await everybody()) {
    if (cut.listening) continue;
    const brows = frameTimes(cut.start,cut.end).map(t => pose(t).brow);
    const fastest = Math.max(0,...brows.slice(6).map((brow,i) => Math.abs(brow-brows[i])));
    // The alarm at a bad piece of news is the fastest a face may be.
    assert.ok(fastest<=.35,`${name}: the brows move by ${fastest} within .1 s`);
  }
});

test('a recording plays around the feeling of a line and never replaces it', async () => {
  let takes = 0;
  for (const { name, cut } of await everybody()) for (const line of cut.lines) {
    if (!line.track) continue;
    takes++;
    const base = { brow:-.2, squint:.1, arch:0, tilt:0, smile:0 };
    const faces = frameTimes(line.start+.35,line.end-.35).map(t => line.speak(t,base));
    if (faces.length<60) continue;
    for (const key of ['brow','squint','arch','tilt']) {
      const shift = faces.reduce((sum,face) => sum+face[key]-base[key],0)/faces.length;
      assert.ok(Math.abs(shift)<.035,`${name}, ${line.clip}: ${key} is ${shift} off the feeling on average`);
      assert.ok(Math.max(...faces.map(face => face[key]))-Math.min(...faces.map(face => face[key]))>.02,`${line.clip}: ${key} does not play`);
    }
  }
  assert.ok(takes>20,takes+' takes');
});

test('a point is made eye to eye', async () => {
  for (const { name, cut, pose } of await everybody()) {
    for (const line of cut.lines) for (const accent of line.accents) {
      const at = line.start+accent;
      const { intent } = line;
      // A written look may land on the word itself. The eyes are there .1 s
      // later and then stay.
      const written = frameTimes(at-.3,at+.25).findLast(t => gazeApart(intent(t),intent(at+.25))>.02);
      const from = written===undefined ? at-.2 : Math.max(at-.2,written+.1);
      const gaze = frameTimes(Math.max(from,line.start),Math.min(at+.25,line.end)).map(pose);
      const moved = Math.max(0,...gaze.map(g => gazeApart(g,gaze[0])));
      assert.ok(moved<=.02,`${name}: the eyes move by ${moved} at ${at.toFixed(2)}, on a word that makes a point`);
    }
  }
});

test('a narrator looks away to think and comes back', async () => {
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { marks } = await import('../../js/voidbound/poses.mjs');
  // Her narration goes to somebody beside the camera, and her thanks into it.
  const { viewer, lens } = marks.hana;
  const narrations = (await cornerCuts()).filter(({ cut }) => cut.lines[0]?.narration);
  assert.equal(narrations.length,3);
  for (const { name, cut, pose } of narrations) {
    // On the way from the one to the other her eyes are away from neither.
    const between = { gazeX:(viewer.gazeX+lens.gazeX)/2, gazeY:(viewer.gazeY+lens.gazeY)/2 };
    const away = t => Math.min(...[viewer,between,lens].map(mark => gazeApart(pose(t),mark)))>.3;
    const range = frameTimes(cut.start,cut.end), gone = range.map(away);
    const looks = [];
    let from;
    for (const [i,t] of range.entries()) {
      if (gone[i]) from ??= t;
      else if (from!==undefined) {
        looks.push(t-from);
        from = undefined;
      }
    }
    assert.ok(looks.length>=3,`${name} looks away ${looks.length} times`);
    for (const length of looks) assert.ok(length>=.4 && length<=1.5,`${name} looks away for ${length} s`);
    const share = gone.filter(Boolean).length/gone.length;
    assert.ok(share>=.08 && share<=.3,`${name} looks away for ${share} of the time`);
    for (const line of cut.lines) for (const accent of line.accents) {
      assert.ok(!away(line.start+accent),`${name} is away on the word at ${(line.start+accent).toFixed(2)}`);
    }
    const thanks = cut.lines.find(({ clip }) => clip === 'preface-3');
    if (!thanks) continue;
    const you = thanks.start+openingPerformances['preface-3'][1].you/100;
    for (const t of frameTimes(you-.2,you+.4)) assert.ok(!away(t),'she looks at the player when she says “you”');
  }
});

test('whoever answers for a while looks away and comes back', async () => {
  const { viewerMark } = await import('../../js/voidbound/acting.mjs');
  let answers = 0, constant = 0;
  for (const { name, cut, pose } of await replies()) {
    if (cut.end<=4) continue;
    answers++;
    const range = frameTimes(0,cut.end), away = range.map(t => gazeApart(pose(t),viewerMark(cut.person))>.3);
    assert.ok(away.includes(false),name+' never looks at the student');
    if (away.includes(true)) continue;
    constant++;
    assert.ok(cut.end<7.5,name+' never looks away');
  }
  // A short answer full of important words can leave no room for a look away.
  assert.ok(answers>40 && constant<=2,`${constant} of ${answers} never look away`);
});

test('the eyes stay with us on the phrases the score holds them for', async () => {
  const { viewerMark } = await import('../../js/voidbound/acting.mjs');
  let phrases = 0;
  for (const { name, cut, pose } of await cornerCuts()) {
    for (const [from,to] of cut.lines.flatMap(({ held }) => held)) {
      phrases++;
      assert.ok(to-from>.8,`${name}: the words of the phrase were found`);
      for (const t of frameTimes(from+.05,to)) {
        assert.ok(gazeApart(pose(t),viewerMark(cut.person))<=.3,`${name} looks away at ${t.toFixed(2)}`);
      }
    }
  }
  assert.ok(phrases>=2,phrases+' phrases');
});

test('a speaker’s head never turns against a leap of the eyes', async () => {
  let leaps = 0;
  for (const { name, cut, pose } of await cornerCuts()) {
    // The head of a listener follows the one who speaks.
    if (cut.listening) continue;
    const step = .1;
    let last = -Infinity;
    for (const t of frameTimes(cut.start+step,cut.end)) {
      const travel = pose(t).gazeX-pose(t-step).gazeX;
      if (Math.abs(travel)<.3 || t-last<.3) continue;
      last = t;
      leaps++;
      const yaw = at => Math.sign(travel)*degrees(cut.body(at).yaw);
      const against = Math.max(...frameTimes(t,Math.min(cut.end,t+.6)).map(at => yaw(t-step)-yaw(at)));
      // The slow sway and the end of a stroke account for up to a degree.
      assert.ok(against<1,`${name}: the head turns ${against} degrees against the eyes at ${t.toFixed(2)}`);
    }
  }
  assert.ok(leaps>20,leaps+' leaps');
});

// The leaps of the eyes by more than `size`: when each one begins.
function largeLeaps({ cut, pose }, size) {
  const reach = 5/60, found = [];
  for (const t of frameTimes(cut.start,cut.end-reach)) {
    if (gazeApart(pose(t),pose(t+reach))>size && !(t-found.at(-1)<.3)) found.push(t);
  }
  return found;
}

// The moments at which the lids begin to close.
function blinkStarts({ cut, pose }) {
  const times = frameTimes(cut.start-1/60,cut.end);
  return times.filter((t,i) => i && pose(t).blink>.02 && pose(times[i-1]).blink<=.02);
}

test('nobody blinks on the first word, unless the eyes leave', async () => {
  for (const part of await everybody()) {
    const { name, cut, pose } = part;
    // Whoever stays through a cut has been looking at us for a while.
    if (cut.listening || cut.arrival) continue;
    const leaps = largeLeaps(part,.3);
    for (const t of frameTimes(cut.start,Math.min(cut.start+.6,cut.end))) {
      if (leaps.some(at => Math.abs(at-t)<.3)) continue;
      assert.ok(pose(t).blink<.2,`${name}: ${pose(t).blink} closed at ${t}`);
    }
  }
});

test('a short question keeps its look', async () => {
  const { cut, pose } = (await cornerCuts()).find(({ cut:{ lines } }) => lines[0]?.clip === 'arrival-dark-1');
  for (const t of frameTimes(cut.start,cut.end)) assert.equal(pose(t).blink,0,'Minho blinks at '+t);
});

function assertCalmBlinks(starts, take) {
  const waits = starts.slice(1).map((at,i) => at-starts[i]);
  const name = `${take}, blinks at ${starts.map(at => at.toFixed(2)).join(' ')}`;
  for (const at of starts) {
    assert.ok(starts.filter(other => other>=at && other<at+3.9).length<=3,`${name}: more than three within 4 s`);
  }
  // Two close together are one double blink. Nobody adds a third.
  waits.forEach((wait,i) => {
    if (wait<.7) assert.ok(!(waits[i-1]<1.35) && !(waits[i+1]<1.35),`${name}: a double blink has company`);
  });
  for (let i=2; i<waits.length; i++) {
    const run = waits.slice(i-2,i+1);
    assert.ok(Math.max(...run)>=1.35*Math.min(...run),`${name}: four at the same pace`);
  }
}

test('blinks never crowd and never tick like a clock', async () => {
  const { speakingEyes } = await import('../../js/voidbound/attention.mjs');
  for (const part of await everybody()) {
    const { name, cut } = part;
    assertCalmBlinks(blinkStarts(part),name);
    // The film shows one draw. The rule holds for others of the same take.
    if (cut.listening || cut.end-cut.start<9) continue;
    for (let i=0; i<12; i++) {
      const lines = cut.lines.map(line => ({ ...line, clip:line.clip+'#'+i }));
      const eyes = speakingEyes(cut.person,lines,t => lines[0].intent(t),cut.looks);
      assertCalmBlinks(blinkStarts({ cut, pose:eyes }),name+', draw '+i);
    }
  }
});

test('a look away takes one blink along, not two', async () => {
  let looks = 0;
  for (const part of await cornerCuts()) {
    const starts = blinkStarts(part);
    for (const { from, to } of part.cut.looks?.glances ?? []) {
      looks++;
      const near = at => starts.some(start => Math.abs(start-at)<.15);
      assert.ok(!(near(from) && near(to)),`${part.name} blinks at ${from} and at ${to}`);
    }
  }
  assert.ok(looks>5,looks+' looks away');
});

test('a face that stays through a cut may blink at once, a new one not', async () => {
  const { speakingEyes } = await import('../../js/voidbound/attention.mjs');
  const speaking = (await cornerCuts()).filter(({ cut }) => !cut.listening);
  for (const { name, cut } of speaking) assert.equal(cut.looks.appears,cut.arrival?.from ?? cut.start,name);
  const staying = speaking.filter(({ cut }) => cut.arrival);
  assert.ok(staying.length>0);
  for (const { name, cut } of staying) {
    assert.ok(cut.looks.appears<cut.start,name+' was there before');
    // The same take with other draws. Leave out blinks that go with a look.
    const early = appears => Array.from({ length:40 }).filter((_,i) => {
      const lines = cut.lines.map(line => ({ ...line, clip:line.clip+'#'+i }));
      const eyes = speakingEyes(cut.person,lines,t => lines[0].intent(t),{ appears, changes:[], written:[], glances:[] });
      return frameTimes(cut.start,cut.start+.5).some(t => eyes(t).blink>.1);
    }).length;
    assert.equal(early(cut.start),0,name+' as a new face');
    assert.ok(early(cut.start-2)>0,name+' as one that stays');
  }
});

test('a large look takes a blink along most of the time', async () => {
  let taken = 0, free = 0;
  for (const part of await cornerCuts()) {
    const { cut } = part, starts = blinkStarts(part);
    const words = cut.lines.flatMap(({ start, accents }) => accents.map(at => start+at));
    const leaps = largeLeaps(part,.6);
    for (const [i,leap] of leaps.entries()) {
      // The eyes stay open on a word that makes a point.
      if (cut.listening || words.some(at => leap>at-.4 && leap<at+.6)) continue;
      // Leaving and coming back share one blink.
      if (leap-leaps[i-1]<1.6) continue;
      const back = leaps[i+1]-leap<1.6 ? leaps[i+1] : leap;
      free++;
      if (starts.some(at => Math.abs(at-leap)<=.15 || Math.abs(at-back)<=.15)) taken++;
    }
  }
  assert.ok(free>6 && taken>=.5*free,`${taken} of ${free}`);
});

test('Sophia holds the memory of being a kid through “one night” before reconnecting', async () => {
  const { coverage, openingTracks, performanceAt } = await opening;
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const shot = (await story).prologue.find(s => s.id === 'lost');
  const [take] = coverage(shot,openingTracks(shot,bundle));
  const { start, clip } = take.lines[0];
  const words = openingPerformances[clip][1];
  const at = t => performanceAt(shot,take,start+t);
  const distance = (a,b) => Math.hypot(a.gazeX-b.gazeX,a.gazeY-b.gazeY);
  const lens = at(0), memory = at(words.kid/100+.15);
  assert.ok(distance(lens,memory) > .05, 'a small shift as she remembers');
  for (let t=words.kid/100+.15; t<=words.night/100; t+=1/60) {
    assert.ok(distance(memory,at(t)) < .05, 'no second dart during the same thought');
  }
  assert.ok(distance(lens,at(words.changed/100+.35)) < .05, 'return to the listener');
});

test('Sophia speaks on the left throughout all three right-hand introductions', async () => {
  const { portraitCuts, openingTracks } = await opening;
  const archive = require('../../assets/voidbound/opening-cutaways.json');
  const shot = (await story).prologue.find(s => s.id === 'preface');
  const cuts = portraitCuts(shot,openingTracks(shot,{...bundle,...archive}));
  const narrator = cuts.find(c => c.person === 'hana');
  assert.equal(narrator.placement,'left');
  for (const [i,person] of ['captain','pilot','engineer'].entries()) {
    const listener = cuts.find(c => c.person === person && c.listening);
    assert.equal(listener.placement,'right');
    const line = narrator.lines.find(l => l.clip === 'preface-'+i);
    assert.ok(line.track && listener.start >= line.start && listener.start < line.end && listener.end >= line.end,person);
  }
});

test('Minho softens at “my father” without mouthing Sophia’s introduction', async () => {
  const { coverage, performanceAt } = await opening;
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const shot = (await story).prologue.find(s => s.id === 'preface');
  const cut = coverage(shot).find(c => c.person === 'captain' && c.listening);
  const line = shot.lines.findIndex(l => l.words.includes('father'));
  const at = openingAudio.preface.starts[line] + openingPerformances['preface-'+line][1].father/100;
  const formal = performanceAt(shot,cut,at-.3);
  const personal = performanceAt(shot,cut,at+.65);
  assert.ok(personal.smile > formal.smile+.12 && personal.squint > formal.squint,
    'the smile reaches his eyes after she calls him her father');
  assert.equal(personal.jaw,0);
  assert.equal(personal.mandible,0);
});

test('each listener reacts to the belief Sophia describes after the introduction', async () => {
  const { coverage, performanceAt } = await opening;
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const shot = (await story).prologue.find(s => s.id === 'preface');
  const cuts = coverage(shot);
  function reaction(person, word) {
    const cut = cuts.find(c => c.person === person && c.listening);
    const line = shot.lines.findIndex(l => l.words.includes(word));
    const at = openingAudio.preface.starts[line] + openingPerformances['preface-'+line][1][word]/100;
    const sample = offset => performanceAt(shot, cut, at+offset);
    const after = sample(.58), before = sample(-.53);
    assert.deepEqual(sample(.58),after,person+' replays the beat after a rewind');
    assert.equal(after.jaw,0);
    return { before, after };
  }
  const pilot = reaction('pilot','shown');
  assert.ok(pilot.after.gazeY < pilot.before.gazeY-.14 && pilot.after.nod < pilot.before.nod,
    'Malik looks out toward the stars');
  const engineer = reaction('engineer','curious');
  assert.ok(engineer.after.smile > engineer.before.smile+.1 && engineer.after.brow > engineer.before.brow,
    'Mara is intrigued by the prospect of a meeting');
  const captain = reaction('captain','concerned');
  assert.ok(captain.after.smile < captain.before.smile-.1 && captain.after.inner > captain.before.inner,
    'Minho considers the stakes for his daughter');
});

test('somebody who listens presses the lips now and then', async () => {
  const { portraitCuts, openingTracks, performanceAt } = await opening;
  const shot = (await story).prologue.find(s => s.id === 'preface');
  const listening = portraitCuts(shot,openingTracks(shot,bundle)).filter(cut => cut.listening);
  assert.equal(listening.length,3);
  for (const cut of listening) {
    const still = { ...cut, lips:() => 0 };
    const press = frameTimes(cut.start,cut.end).map(t => performanceAt(shot,cut,t).press-performanceAt(shot,still,t).press);
    assert.ok(Math.max(...press) > .04 && Math.max(...press) < .1,`${cut.person} presses by ${Math.max(...press)}`);
    assert.ok(press.filter(by => by > .001).length < .3*press.length,cut.person+' keeps pressing');
  }
});

test('Sophia shifts fixation within the listener’s face while explaining the pattern', async () => {
  const { coverage, performanceAt } = await opening;
  const shot = (await story).prologue.find(s => s.id === 'lost');
  const [take] = coverage(shot);
  const index = shot.lines.findIndex(line => line.words.includes('patterns'));
  const { start, end } = take.lines.find(line => line.clip === 'lost-' + index);
  // She may look away to think. Watch her while she looks at the listener.
  const thinking = t => take.looks.glances.some(({ from, to }) => t>from-.05 && t<to+.15);
  const times = Array.from({ length: Math.floor((end-start-.4)*30) }, (_, i) => start+.2+i/30)
    .filter(t => !thinking(t));
  const points = times.map(t => performanceAt(shot, take, t));
  const horizontal = points.map(p => p.gazeX);
  const span = Math.max(...horizontal) - Math.min(...horizontal);
  assert.ok(span > .04 && span < .32, 'Sophia attends to the listener without staring or looking away');
  assert.deepEqual(performanceAt(shot, take, times[0]), points[0]);
});

test('Sophia holds eye contact on the discovery and the personal stakes', async () => {
  const { coverage, openingTracks, performanceAt } = await opening;
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  for (const [scene, word] of [['lost', 'prime'], ['preface', 'barrier']]) {
    const shot = (await story).prologue.find(s => s.id === scene);
    const cuts = coverage(shot, openingTracks(shot, bundle));
    const index = shot.lines.findIndex(line => line.words.includes(word));
    const cut = cuts.find(c => c.indices.includes(index));
    const { clip, start } = cut.lines[cut.indices.indexOf(index)];
    const onset = start + openingPerformances[clip][1][word]/100;
    for (const dt of [0, .06, .12, .18]) {
      assert.ok(performanceAt(shot,cut,onset+dt).blink < .2, 'blink across ' + word);
    }
  }
});

test('the chin carries through fast consonants without following every lip closure', async () => {
  const { articulation, solvedPose } = await import('../../js/voidbound/articulation.mjs');
  for (const clip of ['orders', 'drill', 'outage']) {
    const track = require('../../assets/voidbound/metahuman/' + clip + '.json');
    const frames = Array.from({ length:Math.floor(track.duration*60) }, (_, i) =>
      articulation(clip, i/60, .8, solvedPose(track,i/60), track.duration));
    const acceleration = key => Math.max(...frames.slice(2).map((pose,i) =>
      Math.abs(pose[key]-2*frames[i+1][key]+frames[i][key])));
    assert.ok(Math.max(...frames.map(p => p.mandible)) > .36, clip + ' jaw still opens');
    assert.ok(acceleration('mandible') < .31*acceleration('jaw'), clip + ' chin snaps with the lips');
  }
});

test('fast interview speech keeps distinct vowels without a quarter-aperture jump in one frame', async () => {
  const { articulation, solvedPose } = await import('../../js/voidbound/articulation.mjs');
  for (const clip of ['drill', 'collar', 'orders']) {
    const track = require('../../assets/voidbound/metahuman/' + clip + '.json');
    const frame = t => articulation(clip, t, .8, solvedPose(track, t), track.duration);
    let largest = 0, previous = frame(0).jaw, peak = 0, low = 1;
    for (let i = 1; i < track.duration*60; i++) {
      const { jaw } = frame(i/60);
      largest = Math.max(largest, Math.abs(jaw-previous));
      peak = Math.max(peak, jaw);
      low = Math.min(low, jaw);
      previous = jaw;
    }
    assert.ok(peak > .42 && low < .04, clip + ' needs open and closed lips');
    assert.ok(largest < .21, clip + ' changed by ' + largest);
  }
});

test('the same recording gives the same mouth, whoever speaks it', async () => {
  const { auditionLine } = await import('../../js/voidbound/delivery.mjs');
  const { portraitCuts, openingTracks, performanceAt } = await opening;
  const { cast } = await import('../../js/voidbound/crew-cast.mjs');
  const mouth = ['jaw','mandible','forward','lateral','raise','depress','wide','round','pucker',
    'funnel','dimple','compression','cheekPull','tongue','dental'];
  const recordings = ['drill', 'intro-0-captain', 'intent'].map(clip => {
    const track = require('../../assets/voidbound/metahuman/' + clip + '.json');
    return { name:clip, times:frameTimes(0,track.duration),
      spokenBy:person => auditionLine(person,clip,track.duration,track) };
  });
  // The film has its own way from a recording to a face.
  const shot = (await story).prologue.find(s => s.id === 'distress');
  const cut = portraitCuts(shot,openingTracks(shot,bundle)).find(c => !c.listening);
  recordings.push({ name:shot.id, times:frameTimes(cut.start,cut.end),
    spokenBy:person => t => performanceAt(shot,{ ...cut, person },t) });

  const [first,...others] = Object.keys(cast);
  for (const { name, times, spokenBy } of recordings) {
    const expected = times.map(spokenBy(first));
    for (const person of others) {
      for (const [i,face] of times.map(spokenBy(person)).entries()) {
        for (const key of mouth) {
          // The cheek has no value of its own while the face is at rest.
          const difference = Math.abs((face[key] ?? 0)-(expected[i][key] ?? 0));
          assert.ok(difference<=1e-9,`${name} at ${times[i]} s: ${key} of ${person} and ${first} differ by ${difference}`);
        }
      }
    }
  }
});

test('fast speech does not make a jaw rattle', async () => {
  const { portraitCuts, openingTracks, performanceAt } = await opening;
  const { prologue } = await story;
  // Only these lines have a limit. Lips that burst open after a P are
  // faster than this, and right.
  for (const [scene,person,line,limit] of [['distress','pilot',0,.07], ['air-loss','captain',3,.05]]) {
    const shot = prologue.find(s => s.id === scene);
    const cut = portraitCuts(shot,openingTracks(shot,bundle)).find(c => c.person === person && c.indices.includes(line));
    const jaw = frameTimes(cut.start,cut.end).map(t => performanceAt(shot,cut,t).jaw);
    const roughest = Math.max(...jaw.slice(2).map((value,i) => Math.abs(value-2*jaw[i+1]+jaw[i])));
    assert.ok(roughest<limit,`${scene}: the jaw of ${person} changes its speed by ${roughest} in one frame`);
  }
});

test('Mara narrows the opening for the S in “instances” without a full lip seal', async () => {
  const { articulation, solvedPose } = await import('../../js/voidbound/articulation.mjs');
  const { performances } = await import('../../js/voidbound/speech-cues.mjs');
  const track = require('../../assets/voidbound/metahuman/outage.json');
  const [phones, words] = performances.outage;
  const onset = phones.split(' ').find(p => p.endsWith('S') && parseInt(p,10) > words.instances);
  const at = t => articulation('outage', t, .8, solvedPose(track,t), track.duration);
  const vowel = at(words.instances/100+.06);
  const hiss = at(parseInt(onset,10)/100+.02);
  assert.ok(hiss.jaw > .06 && hiss.jaw < vowel.jaw-.08, 'the teeth approach but the lips stay open');
  assert.ok(hiss.wide > hiss.round, 'the lips remain spread');
});

test('Sophia prepares a vowel through a short hesitation and releases a longer pause gradually', async () => {
  const { coverage, performanceAt, openingTracks } = await opening;
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { prologue } = await story;
  function approach(scene, phrase, word, through = .1) {
    const shot = prologue.find(s => s.id === scene);
    const index = shot.lines.findIndex(l => l.words.includes(phrase));
    const take = coverage(shot,openingTracks(shot,bundle)).find(c => c.indices.includes(index));
    const line = take.lines[take.indices.indexOf(index)];
    const onset = line.start + openingPerformances[line.clip][1][word]/100;
    return Array.from({length:15+Math.ceil(60*through)}, (_,i) => performanceAt(shot,take,onset+(i-14)/60));
  }
  // “asked … who” has no closed-lip consonant. The corners have to
  // gather for the rounded vowel without first snapping to rest.
  const who = approach('shipyard','asked who','who');
  assert.ok(Math.min(...who.map(p => p.jaw)) > .025, 'false lip seal before “who”');
  assert.ok(Math.max(...who.map(p => p.round)) > .55);
  // The first syllable is an unstressed IH. Follow through the L to
  // the open EH, where the jaw reaches its full excursion.
  const eleven = approach('arrival-dark','Eleven. We','eleven',.36);
  assert.ok(eleven[20].jaw > .1, 'the first syllable is already visible');
  // The breath before the word may part the lips.
  assert.ok(eleven[0].jaw < .14 && Math.max(...eleven.map(p => p.jaw)) > .35);
  for (const [phrase, poses, key] of [['who',who,'round'],['eleven',eleven,'jaw']]) {
    const steps = poses.slice(1).map((p,i) => Math.abs(p[key]-poses[i][key]));
    assert.ok(Math.max(...steps) < .13, phrase+' moved too far in one frame');
  }
});

test('Sophia releases closed consonants without a one-frame snap into the vowel', async () => {
  const { portraitCuts, openingTracks, performanceAt } = await opening;
  const shot = (await story).prologue.find(s => s.id === 'lost');
  const cuts = portraitCuts(shot, openingTracks(shot, bundle)).filter(c => c.person === 'hana');
  assert.ok(cuts.some(c => c.lines.length), 'Sophia narrates the discovery');
  for (const cut of cuts) {
    for (const {clip,start,end} of cut.lines) {
      const frames = Array.from({length:Math.ceil((end-start)*60)},(_,i) =>
        performanceAt(shot,cut,start+i/60).jaw);
      assert.ok(Math.max(...frames) > .3,clip+' still articulates vowels');
      // Full opening is about 20 portrait pixels. A change of two
      // pixels per frame in speed reads as a jump at this camera size.
      for (let i=1;i<frames.length-1;i++) {
        const change = frames[i-1]+frames[i+1]-2*frames[i];
        assert.ok(Math.abs(change)<.1,clip+' at frame '+i);
      }
    }
  }
});

test('Sophia carries “one” into “night” with her tongue, keeping the lips parted for N', async () => {
  const { coverage, performanceAt, openingTracks } = await opening;
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const shot = (await story).prologue.find(s => s.id === 'lost');
  const [take] = coverage(shot, openingTracks(shot, bundle));
  const [phones, words] = openingPerformances['lost-0'];
  const syllables = phones.split(' ').filter(p => parseInt(p,10)>=words.one && parseInt(p,10)<words.that);
  const start = sound => parseInt(syllables.find(p => p.endsWith(sound)),10);
  const at = tick => performanceAt(shot, take, tick/100);
  // The two N sounds share one hold. Check the whole closure, including the word boundary.
  const left = start('N'), right = start('AY');
  assert.ok(left < words.night && words.night < right);
  const bridge = at(words.night);
  assert.ok(bridge.jaw < at(start('AH')).jaw && bridge.jaw < at(right+4).jaw,
    'the aperture narrows between vowels');
  for (let t=left; t<right; t+=1) {
    const pose = at(t);
    assert.ok(pose.jaw > .04, 'lips stay apart');
    assert.ok(pose.mandible > .15 && pose.tongue > .29, 'the tongue rises as the chin carries through');
  }
});

test('Sophia releases the stretched vowel into a sustained M in “prime numbers”', async () => {
  const { coverage, performanceAt, openingTracks } = await opening;
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const shot = (await story).prologue.find(s => s.id === 'lost');
  const index = shot.lines.findIndex(line => line.words.includes('prime numbers'));
  const take = coverage(shot, openingTracks(shot, bundle)).find(c => c.indices.includes(index));
  const { clip, start } = take.lines[take.indices.indexOf(index)];
  const [phones, words] = openingPerformances[clip];
  const onset = parseInt(phones.split(' ').find(p => p.endsWith('M') &&
    parseInt(p,10) >= words.prime && parseInt(p,10) < words.numbers), 10);
  const at = t => performanceAt(shot, take, start + t/100);
  const vowel = [];
  for (let t=words.prime; t<onset; t+=100/60) vowel.push(at(t));
  const spread = Math.max(...vowel.map(p => p.wide));
  assert.ok(Math.max(...vowel.map(p => p.jaw)) > .4, 'the vowel is clearly articulated');
  for (const t of [onset, onset+2]) {
    const m = at(t);
    assert.ok(m.jaw < .025 && m.mandible > .1, 'the lips meet while the jaw is still moving');
    assert.ok(m.wide < spread-.15, 'lip corners release the vowel before contact');
  }
});

test('Sophia loses her smile on the private channel and finds it again on arrival', async () => {
  const { coverage, openingTracks, performanceAt } = await opening;
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { prologue } = await story;
  function expression(clip, word) {
    const id = clip.slice(0,clip.lastIndexOf('-'));
    const shot = prologue.find(s => s.id === id);
    const take = coverage(shot,openingTracks(shot,bundle)).find(c => c.lines.some(l => l.clip === clip));
    const line = take.lines.find(l => l.clip === clip);
    const time = line.start + openingPerformances[clip][1][word]/100 + .46;
    return performanceAt(shot,take,time);
  }
  const memory = expression('distress-1','half');
  const unsure = expression('distress-1','what');
  const relief = expression('arrival-dark-5','here');
  const alarm = expression('arrival-dark-5','close');
  assert.ok(alarm.smile < 0 && alarm.press > relief.press, 'the smile fades as she realises the ship is too close');
  assert.ok(memory.smile > .12 && unsure.smile < 0, 'let the smile go for the admission');
  assert.ok(unsure.inner > memory.inner, 'concern in the inner brows');
  assert.ok(relief.smile > .2 && relief.squint > unsure.squint, 'a smile reaches the eyes on arrival');
});

test('the engineer shifts from checking a reading to admitting what she missed', async () => {
  const { createPerformance } = await import('../../js/voidbound/performance.mjs');
  const { performances } = await import('../../js/voidbound/speech-cues.mjs');
  const track = require('../../assets/voidbound/metahuman/drill.json');
  const play = createPerformance(null,null,new Map([['drill', track]]));
  const audio = { currentSrc:'drill.mp3', duration:track.duration, paused:false, ended:false };
  const poses = [];
  for (let i=0; i<track.duration*30; i++) {
    audio.currentTime = i/30;
    poses.push(play(i*1000/30,'engineer',audio));
  }
  const at = word => poses[Math.round((performances.drill[1][word]/100 + .56)*30)];
  const checking = at('second'), regret = at('never');
  assert.ok(regret.smile < checking.smile && regret.inner > checking.inner, 'regret replaces focus');
  assert.ok(regret.gazeY > .35 && regret.brow < checking.brow && regret.arch > checking.arch, 'lower the gaze and outer brow together');
});

const degrees = radians => radians*180/Math.PI;
const frameTimes = (from,to) => Array.from({length:Math.floor((to-from)*60)+1},(_,i)=>from+i/60);

// Every line somebody speaks into the camera, in the film and in the
// interviews: the whole pose, and the body track alone.
async function speakingParts() {
  const { portraitCuts, openingTracks, performanceAt } = await opening;
  const { auditionLine, planReply } = await import('../../js/voidbound/delivery.mjs');
  const { inPicture } = await import('../../js/voidbound/speaker-frame.mjs');
  const { recordings } = await import('../tools/voidbound-audition/catalog.mjs');
  const spoken = lines => {
    const phrases = lines.flatMap(line => line.phrases);
    return { from:phrases[0][0], to:phrases.at(-1)[1] };
  };
  const film = (await story).prologue.flatMap(shot =>
    portraitCuts(shot,openingTracks(shot,bundle)).filter(cut => !cut.listening).map(cut => ({
      name:shot.id+' '+cut.person, start:cut.start, end:cut.end, ...spoken(cut.lines), body:cut.body, lines:cut.lines, large:inPicture(shot,cut),
      pose:t => performanceAt(shot,cut,t),
    })));
  const interviews = require('../../assets/voidbound/metahuman/index.json').clips.map(clip => {
    const { person } = recordings.get(clip);
    const track = require('../../assets/voidbound/metahuman/'+clip+'.json');
    const { line, body } = planReply(person,clip,track.duration,track);
    return { name:clip, start:0, end:track.duration, ...spoken([line]), body,
      pose:auditionLine(person,clip,track.duration,track) };
  });
  return { film, interviews };
}

// Degrees per second of the direction the face points in, one per frame.
async function headSpeeds({ pose, from, to }) {
  const { headRadians } = await import('../../js/face-engine/pose-units.mjs');
  const poses = frameTimes(from,to).map(pose);
  return poses.slice(1).map((p,i) => 60*degrees(Math.hypot(
    (p.turn-poses[i].turn)*headRadians.turn,(p.nod-poses[i].nod)*headRadians.nod)));
}

// The fastest speed and the hardest start or stop of the whole head, with
// its sideways lean, in degrees per second and per second squared.
async function headForces({ pose, from, to }) {
  const { headRadians } = await import('../../js/face-engine/pose-units.mjs');
  const angles = frameTimes(from,to).map(pose)
    .map(p => ['turn','nod','incline'].map(axis => degrees(p[axis]*headRadians[axis])));
  // Per axis first: a head that turns back at full speed has the same speed.
  const changes = series => series.slice(1).map((now,i) => now.map((a,k) => 60*(a-series[i][k])));
  const speeds = changes(angles);
  const largest = series => Math.max(...series.map(v => Math.hypot(...v)));
  return { fastest:largest(speeds), hardest:largest(changes(speeds)) };
}

test('no speaker holds the head still', async () => {
  for (const parts of Object.values(await speakingParts())) {
    let still = 0, frames = 0;
    for (const part of parts) {
      const speeds = await headSpeeds(part);
      const resting = speeds.filter(v => v<.5).length;
      assert.ok(resting/speeds.length<=.3,part.name+' is still for '+resting/speeds.length);
      still += resting;
      frames += speeds.length;
    }
    assert.ok(still/frames<=.2,'still for '+still/frames+' of all speech');
  }
});

test('no speaker in the film snaps the head round', async () => {
  for (const part of (await speakingParts()).film) {
    const fastest = Math.max(...await headSpeeds(part));
    assert.ok(fastest<=30,part.name+' peaks at '+fastest+' deg/s');
  }
});

test('no speaker’s head in a corner portrait starts with a jerk', async () => {
  // The large figures move by their own rules.
  const corner = (await speakingParts()).film.filter(part => !part.large);
  const { bodyPose } = await import('../../js/voidbound/delivery.mjs');
  for (const { name, start, end, pose, body } of corner) {
    const { hardest } = await headForces({ pose, from:start, to:end });
    if (hardest<160) continue;
    // A look the score asks for may be harder. The body adds hardly anything.
    const { hardest:written } = await headForces({ from:start, to:end, pose:t => {
      const whole = pose(t), moved = bodyPose(body(t));
      return Object.fromEntries(['turn','nod','incline'].map(axis => [axis,whole[axis]-moved[axis]]));
    } });
    assert.ok(hardest<=1.05*written,`${name} starts with ${hardest} deg/s², ${written} of them written`);
  }
});

// Every way down of the chin by more than .6 degrees: when it ends and how
// long it takes.
function downstrokes({ start, end, body }) {
  const range = frameTimes(start,end), pitch = range.map(t => degrees(body(t).pitch));
  const found = [];
  let top = 0;
  for (let i=1; i<=pitch.length; i++) {
    if (pitch[i]>pitch[i-1]) continue;
    if (pitch[i-1]-pitch[top]>.6) found.push({ lowest:range[i-1], seconds:(i-1-top)/60 });
    top = i;
  }
  return found;
}

test('Sophia’s emphasis is not a stamp', async () => {
  const narrations = (await speakingParts()).film.filter(({ lines }) => lines[0].narration);
  assert.equal(narrations.length,3);
  for (const part of narrations) {
    const strokes = downstrokes(part), seconds = strokes.map(stroke => stroke.seconds);
    const shortest = Math.min(...seconds), longest = Math.max(...seconds);
    assert.ok(shortest>=.4,`${part.name}: the chin drops within ${shortest} s`);
    assert.ok(longest>=1.5*shortest,`${part.name}: every drop takes ${shortest} to ${longest} s`);
    const words = part.lines.flatMap(line => line.stresses.map(({ at }) => at));
    const dipped = words.filter(at => strokes.some(({ lowest }) => lowest>at-.1 && lowest<at+.3));
    assert.ok(dipped.length<.6*words.length,`${part.name}: ${dipped.length} of ${words.length} words lower the chin`);
  }
});

test('a speaker’s head stays inside the view the faces are fitted to', async () => {
  const { film, interviews } = await speakingParts();
  for (const { name, start, end, pose, body } of [...film,...interviews]) {
    let last;
    for (const t of frameTimes(start,end)) {
      const { turn, nod } = pose(t);
      assert.ok(Math.abs(turn)<=.65 && Math.abs(nod)<=.78,`${name} at ${t}: turn ${turn}, nod ${nod}`);
      const track = body(t);
      const [pitch,yaw,roll] = [track.pitch,track.yaw,track.roll].map(degrees);
      assert.ok(Math.abs(pitch)<=2.6 && Math.abs(yaw)<=2.6 && Math.abs(roll)<=1.5,
        `${name} at ${t}: pitch ${pitch}, yaw ${yaw}, roll ${roll}`);
      if (last) {
        const speed = 60*Math.hypot(pitch-last.pitch,yaw-last.yaw);
        assert.ok(speed<=20,`${name} at ${t}: the track alone moves ${speed} deg/s`);
      }
      last = { pitch, yaw };
    }
  }
});

test('the chest is full on the first word and sinks as the line begins', async () => {
  for (const { name, from, to, pose } of Object.values(await speakingParts()).flat()) {
    const later = frameTimes(from,Math.min(to,from+1)).map(t => pose(t).breath);
    const sinks = later[0]-Math.min(...later);
    // Somebody who pauses early breathes in again before the chest is down.
    assert.ok(sinks>.12,name+' sinks by '+sinks);
  }
});

test('the body leaves a word alone when the authored acting already marks it', async () => {
  const { speakerBody } = await import('../../js/voidbound/delivery.mjs');
  const line = { start:10, phrases:[[10,14]], accents:[], stresses:[] };
  const stressed = accents => speakerBody([{ ...line, accents, stresses:[{at:12,size:1}] }],2,{ period:4 });
  const plain = speakerBody([line],2,{ period:4 }), at = 12.05;
  assert.deepEqual(stressed([2.4])(at),plain(at),'one nod for one word');
  assert.deepEqual(stressed([1.6])(at),plain(at),'one nod for one word');
  assert.notDeepEqual(stressed([2.5])(at),plain(at),'the next word is a beat of its own');
});

test('an approved mark keeps its stroke, or its silence, when a word beside it moves', async () => {
  const { speakerBody } = await import('../../js/voidbound/delivery.mjs');
  const line = { start:10, phrases:[[10,14]], accents:[], stresses:[] }, at = 12.05;
  const marked = (mark, accents) => speakerBody([{ ...line, accents, stresses:[{ at:12, size:1, ...mark }] }],2,{ period:4 })(at);
  const plain = speakerBody([line],2,{ period:4 })(at);
  const struck = { draw:3, gesture:'brow' };
  assert.notDeepEqual(marked(struck,[2.5]),plain);
  assert.deepEqual(marked(struck,[1.6]),marked(struck,[2.5]),'the stroke stays when an accent comes near');
  assert.deepEqual(marked({ accented:true },[2.5]),plain,'an accented word gets no second stroke when they part');
});

test('a lean of the head leaves the eyebrows alone', async () => {
  const { portraitCuts, performanceAt } = await opening;
  const shot = (await story).prologue.find(s => s.id === 'your-watch');
  // A facial solve adds the recorded brow on top. Look at the acting alone.
  const cut = portraitCuts(shot).find(c => c.person === 'captain');
  assert.equal(cut.lines.length,1);
  const [line] = cut.lines;
  for (const t of frameTimes(line.start,line.end)) {
    const difference = performanceAt(shot,cut,t).tilt-cut.feeling(t,line.intent(t)).tilt;
    assert.ok(Math.abs(difference)<=1e-9,'tilt differs by '+difference+' at '+t);
  }
});

test('chest, brows and the sideways lean of the head join in the movement', async () => {
  const { portraitCuts, performanceAt } = await opening;
  const { auditionLine, planReply } = await import('../../js/voidbound/delivery.mjs');
  const { cast } = await import('../../js/voidbound/crew-cast.mjs');
  const { headRadians } = await import('../../js/face-engine/pose-units.mjs');
  const shot = (await story).prologue.find(s => s.id === 'your-watch');
  const cut = portraitCuts(shot).find(c => c.person === 'captain');
  const answer = planReply('engineer','drill',8);
  const { brow } = cast.engineer;
  const [spoken] = cut.lines;
  for (const { line, felt, body, pose, resting } of [
    { line:spoken, felt:t => cut.feeling(t,spoken.intent(t)), body:cut.body, pose:t => performanceAt(shot,cut,t), resting:0 },
    { line:answer.line, felt:t => answer.feeling(t,answer.line.intent(t)), body:answer.body, pose:auditionLine('engineer','drill',8), resting:brow },
  ]) {
    for (const t of frameTimes(line.start,line.end)) {
      const face = pose(t), authored = felt(t), moved = body(t);
      for (const [key,added] of [
        ['lean',moved.lean], ['brow',resting+moved.brow], ['incline',moved.roll/headRadians.incline],
      ]) {
        assert.ok(Math.abs(face[key]-authored[key]-added)<1e-9,`${line.clip} ${key} at ${t}`);
      }
      assert.equal(face.breath,moved.breath);
    }
  }
});

test('nobody jerks the head in an interview or bridge line', async () => {
  for (const { name, start, end, pose } of (await speakingParts()).interviews) {
    const fastest = Math.max(...await headSpeeds({ pose, from:start, to:end }));
    // A startled look may be quicker than speech.
    assert.ok(fastest<=35,name+' peaks at '+fastest+' deg/s');
  }
});

// Every face in a corner of the film, with the recordings the film plays:
// as it is shown, and with the feelings as the performance gives them.
async function filmFaces() {
  const { portraitCuts, openingTracks, performanceAt } = await opening;
  const { inPicture } = await import('../../js/voidbound/speaker-frame.mjs');
  const recordings = { ...require('../../assets/voidbound/opening-cutaways.json'), ...bundle };
  return (await story).prologue.flatMap(shot => portraitCuts(shot,openingTracks(shot,recordings))
    .filter(cut => !inPicture(shot,cut)).map(cut => {
      const authored = { ...cut, feeling:(t,pose) => pose };
      return { name:`${cut.person} ${cut.listening ? 'listening' : 'speaking'} in ${shot.id} from ${cut.start.toFixed(2)} s`,
        shot, cut, times:frameTimes(cut.start,cut.end),
        pose:t => performanceAt(shot,cut,t), authored:t => performanceAt(shot,authored,t) };
    }));
}

const spread = values => Math.max(...values)-Math.min(...values);

// In how many of all half seconds neither the smile nor the inner brows move.
function stillShare(faces) {
  const half = 30; // frames
  let still = 0, moments = 0;
  for (let i=0; i+half<faces.length; i++) {
    const moment = faces.slice(i,i+half+1);
    moments++;
    if (['smile','inner'].every(key => spread(moment.map(face => face[key]))<=.005)) still++;
  }
  return still/moments;
}

test('nobody holds a face like a photograph', async () => {
  const answers = (await replies()).map(({ name, cut, pose }) => ({ name, times:frameTimes(cut.start,cut.end), pose }));
  for (const { name, times, pose } of [...await filmFaces(),...answers]) {
    const faces = times.map(pose);
    const still = stillShare(faces);
    assert.ok(still<=.03,`${name}: smile and inner brows rest for ${(100*still).toFixed(1)} % of the half seconds`);
  }
});

test('a held feeling loses a third and comes back on the next important word', async () => {
  // “Curious and also scared by who might be able to dim a star, we built ...”
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { cut, pose } = (await filmFaces()).find(({ shot, cut:{ person } }) => shot.id === 'shipyard' && person === 'hana');
  const { clip, start } = cut.lines.find(line => line.clip === 'shipyard-3');
  const said = word => start+openingPerformances[clip][1][word]/100;
  const worry = t => pose(t).inner;
  const most = (from,to) => Math.max(...frameTimes(from,to).map(worry));
  const scared = most(said('scared'),said('who')), able = worry(said('dim')-.15);
  const dim = most(said('dim'),said('star')+.3), pause = worry(said('we')-.05);
  assert.ok(able>=.55*scared && able<=.8*scared,`the inner brows rise to ${scared} on “scared” and are at ${able} before “dim”`);
  assert.ok(dim>=able+.04,`${dim} on “dim a star”`);
  assert.ok(pause<=.8*scared,`still ${pause} at the end of the pause`);
});

test('a stressed word freshens a feeling that has been held for a while', async () => {
  const controls = ['brow','inner','arch','tilt','squint','smile','press'];
  // How much of what the performance asks for is on the face.
  const shown = (cut,line,t) => {
    const authored = line.intent(t), felt = cut.feeling(t,authored);
    const strong = controls.filter(key => Math.abs(authored[key])>=.1);
    return strong.reduce((sum,key) => sum+felt[key]*Math.sign(authored[key]),0)
      /strong.reduce((sum,key) => sum+Math.abs(authored[key]),0);
  };
  let words = 0;
  for (const { name, cut } of (await filmFaces()).filter(({ cut }) => !cut.listening)) {
    const changes = cut.lines.flatMap(line => line.changes);
    for (const line of cut.lines) for (const { at } of line.stresses) {
      // Nothing else brings the feeling back here: no look, accent or cue, and
      // no end that holds.
      if (changes.some(change => change>at-1.8 && change<at+.4) || at>cut.end-1.6) continue;
      words++;
      const [before,on] = [at-.2,at].map(t => shown(cut,line,t));
      assert.ok(on>before+.02,`${name}: ${before} of the feeling before the word at ${at}, ${on} on it`);
    }
  }
  assert.ok(words>1,'no stressed word stands alone');
});

test('the life of a held face never shows as a twitch', async () => {
  for (const { name, times, pose, authored } of await filmFaces()) {
    const shown = times.map(pose), plain = times.map(authored);
    for (const key of ['brow','inner','squint','smile']) {
      const biggest = faces => Math.max(...faces.slice(1).map((face,i) => Math.abs(face[key]-faces[i][key])));
      const [now,directed] = [biggest(shown),biggest(plain)];
      assert.ok(now<=1.15*directed+.012,`${name}: ${key} moves ${now} in one frame, ${directed} as directed`);
    }
  }
});

// The people Sophia introduces, who listen while she speaks.
async function listeningParts() {
  const { portraitCuts, performanceAt } = await opening;
  const shot = (await story).prologue.find(s => s.id === 'preface');
  const cuts = portraitCuts(shot);
  return cuts.filter(cut => cut.listening).map(cut => ({
    person:cut.person, from:cut.start, to:cut.end, body:cut.body,
    reaction:cut.reaction, thought:cut.thought,
    narrator:cuts.find(({ indices }) => indices.includes(cut.line)),
    pose:t => performanceAt(shot,cut,t),
    // The same person, to whom the later word means nothing.
    unanswered:t => performanceAt(shot,{ ...cut, echo:Infinity },t),
  }));
}

// When Sophia says a word about the people she introduces.
async function heard(word) {
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const line = [0,1,2].find(i => Object.hasOwn(openingPerformances['preface-'+i][1],word));
  return openingAudio.preface.starts[line]+openingPerformances['preface-'+line][1][word]/100;
}

test('Sophia follows the count', async () => {
  const { dims } = await import('../../js/voidbound/count.mjs');
  const { headRadians } = await import('../../js/face-engine/pose-units.mjs');
  const { shot, cut, pose } = (await filmFaces()).find(({ shot, cut:{ person } }) => shot.id === 'arrival-dark' && person === 'hana');
  const [before,after] = cut.lines.slice(-2);
  const counted = dims(shot).filter(at => at>before.end && at<after.start);
  assert.equal(counted.length,11);
  const times = frameTimes(18.3,23.1), faces = times.map(pose);
  const controls = ['squint','press','brow','inner','jaw','gazeX','gazeY'];
  for (let i=0; i+48<faces.length; i++) {
    const moment = faces.slice(i,i+49);
    assert.ok(controls.some(key => spread(moment.map(face => face[key]))>.01),'she stands still at '+times[i]);
  }
  const answered = counted.filter(at => {
    const seen = frameTimes(at,at+.3).map(pose);
    return ['squint','press'].some(key => spread(seen.map(face => face[key]))>.03)
      || degrees(spread(seen.map(face => face.nod))*headRadians.nod)>.2;
  });
  assert.ok(answered.length>=5,`she answers ${answered.length} dips`);
  assert.ok(pose(21).brow-pose(22.9).brow>=.06,`the brows go from ${pose(21).brow} to ${pose(22.9).brow}`);
  for (const t of frameTimes(23.1,after.start+.09)) assert.ok(pose(t).jaw>.04,`the lips are ${pose(t).jaw} apart at ${t}`);
  // She does not breathe over the last two dips.
  const chest = frameTimes(counted.at(-2),counted.at(-1)+.1).map(t => pose(t).breath);
  assert.ok(spread(chest)<1e-6,`her chest moves by ${spread(chest)}`);
  for (const t of frameTimes(21.5,23.2)) assert.ok(pose(t).blink<.02,'she blinks at '+t);
});

test('a listener’s reaction eases after it has landed', async () => {
  // Minho's smile gives way to worry, so his brows show the answer.
  const answers = { captain:'inner', pilot:'smile', engineer:'smile' };
  const { rollCall } = await import('../../js/voidbound/film-score.mjs');
  for (const { person, to, pose } of await listeningParts()) {
    const key = answers[person];
    // After this word nothing moves them any more.
    const word = await heard(rollCall.find(entry => entry.person === person).echo);
    const times = frameTimes(word+.25,to);
    const highest = times.reduce((best,t) => pose(t)[key]>pose(best)[key] ? t : best);
    const share = pose(highest+2.2)[key]/pose(highest)[key];
    assert.ok(share>=.5 && share<=.8,`${person}: ${share} of the ${key} is left`);
  }
});

test('a listener answers the word that is about them, and once more a little', async () => {
  const { rollCall } = await import('../../js/voidbound/film-score.mjs');
  const parts = await listeningParts();
  const minho = parts.find(({ person }) => person === 'captain');
  const concerned = await heard('concerned');
  const [early,late] = [.25,.9].map(delay => minho.pose(concerned+delay));
  assert.ok(late.smile<early.smile-.03 && late.inner>early.inner+.03,
    `Minho’s smile goes from ${early.smile} to ${late.smile}, his inner brows from ${early.inner} to ${late.inner}`);
  for (const { person, echo } of rollCall) {
    const { pose, unanswered } = parts.find(part => part.person === person);
    const word = await heard(echo);
    const [before,after] = [.25,.8].map(delay => pose(word+delay));
    const change = Math.max(...['smile','brow','inner'].map(key => Math.abs(after[key]-before[key])));
    assert.ok(change>.03 && change<.2,`${person} answers “${echo}” by ${change}`);
    // The word also freshens what they still feel. The answer adds to that.
    const added = delay => Math.max(...['smile','brow','inner'].map(key => Math.abs(pose(word+delay)[key]-unanswered(word+delay)[key])));
    assert.ok(added(.7)>.02,`${person} adds only ${added(.7)}`);
    assert.ok(added(0)<.005 && added(3)<.005,person+' answers for longer than a moment');
  }
});

test('two listeners never breathe in step', async () => {
  const parts = await listeningParts();
  const [captain,pilot] = ['captain','pilot'].map(person => parts.find(part => part.person === person));
  const apart = frameTimes(0,Math.min(captain.to-captain.from,pilot.to-pilot.from)).map(t =>
    Math.abs(captain.pose(captain.from+t).breath-pilot.pose(pilot.from+t).breath));
  // Two rhythms cross now and then. They must not run together.
  const average = apart.reduce((sum,d) => sum+d)/apart.length;
  assert.ok(average>.05,'the breaths differ by '+average);
});

test('a listener is not a statue', async () => {
  const parts = await listeningParts();
  assert.equal(parts.length,3);
  for (const part of parts) {
    const { person, from, to, pose, body } = part;
    const speeds = await headSpeeds(part);
    const still = speeds.filter(v => v<.5).length/speeds.length;
    assert.ok(still<=.3,person+' is still for '+still);
    const leans = frameTimes(from,to).map(t => pose(t).lean);
    assert.ok(Math.max(...leans)-Math.min(...leans)>.05,person+' never shifts the weight');
    const track = frameTimes(from,to).map(body);
    for (const [i,p] of track.entries()) {
      const at = person+' at '+(from+i/60);
      assert.ok(Math.abs(degrees(p.pitch))<=2.6,at+' pitch '+degrees(p.pitch));
      assert.ok(Math.abs(degrees(p.yaw))<=2.6,at+' yaw '+degrees(p.yaw));
      assert.ok(Math.abs(degrees(p.roll))<=1.5,at+' roll '+degrees(p.roll));
      const last = track[i-1] ?? p;
      const speed = 60*degrees(Math.hypot(p.pitch-last.pitch,p.yaw-last.yaw));
      assert.ok(speed<=30,at+' moves '+speed+' deg/s');
    }
  }
});

// How alike two series rise and fall, from -1 to 1.
function correlation(a,b) {
  const centred = series => {
    const mean = series.reduce((sum,x) => sum+x)/series.length;
    return series.map(x => x-mean);
  };
  const dot = (x,y) => x.reduce((sum,value,i) => sum+value*y[i],0);
  const [x,y] = [centred(a),centred(b)];
  return dot(x,y)/Math.sqrt(dot(x,x)*dot(y,y));
}

test('listeners turn with the narrator, a beat later', async () => {
  const parts = await listeningParts();
  const turning = (body,t) => body(t+1/60).yaw-body(t).yaw;
  const likeness = delay => correlation(
    parts.flatMap(({ from, to, body }) => frameTimes(from,to).map(t => turning(body,t))),
    parts.flatMap(({ from, to, narrator }) => frameTimes(from,to).map(t => turning(narrator.body,t-delay))));
  const later = Math.max(...[.4,.5,.6,.7,.8].map(likeness));
  assert.ok(later>.5 && likeness(0)<.5,`${later} a beat later, ${likeness(0)} at once`);
});

// The nods of each listener: how far each of the narrator's phrase ends in
// the cut lowers the chin, compared with the same person who never nods.
async function listenerNods() {
  const { createBodyTrack } = await import('../../js/face-engine/body-track.mjs');
  const { cast } = await import('../../js/voidbound/crew-cast.mjs');
  return (await listeningParts()).map((part,i) => {
    const { person, from, to, body, narrator } = part;
    const still = createBodyTrack({ seed:i+.37, period:cast[person].period, follow:narrator.body });
    const dip = t => degrees(body(t).pitch-still(t).pitch);
    const ends = narrator.lines.flatMap(line => line.phrases).map(([,end]) => end)
      .filter(end => end>=from && end<to);
    const nods = ends.filter(end => Math.max(...frameTimes(end,end+1).map(dip))>.7).map(end => {
      const range = frameTimes(end,end+1), depths = range.map(dip);
      return { begins:range.find(t => dip(t)>.05), deepest:range[depths.indexOf(Math.max(...depths))] };
    });
    return { ...part, ends, nods };
  });
}

test('listeners nod at some of the narrator’s phrase ends, not at all of them', async () => {
  const parts = await listenerNods();
  const count = key => parts.reduce((sum,part) => sum+part[key].length,0);
  assert.ok(count('nods')>0 && count('nods')<count('ends'),`${count('nods')} nods at ${count('ends')} phrase ends`);
});

test('a listener makes one gesture at a time and keeps the eyes open for a nod', async () => {
  for (const { person, nods, reaction, thought, to, pose } of await listenerNods()) {
    for (const { begins, deepest } of nods) {
      for (const acted of [reaction,thought]) {
        assert.ok(Math.abs(begins-acted)>=1.5,`${person} nods at ${begins}, beside the reaction at ${acted}`);
      }
      assert.ok(to-begins>=1,`${person} nods at ${begins}, just before the cut`);
      for (const t of frameTimes(begins,deepest)) {
        const { blink } = pose(t);
        assert.ok(blink<.2,`${person} blinks (${blink}) at ${t}, on the way down`);
      }
    }
  }
});

test('no listener’s head starts with a jerk', async () => {
  for (const { person, from, to, pose } of await listeningParts()) {
    const { fastest, hardest } = await headForces({ pose, from, to });
    assert.ok(fastest<13,`${person} moves ${fastest} deg/s`);
    assert.ok(hardest<160,`${person} starts with ${hardest} deg/s²`);
  }
});

test('both cameras see a listener make the same movement', async () => {
  const { coverage, portraitCuts, performanceAt } = await opening;
  const shot = (await story).prologue.find(s => s.id === 'preface');
  const [wide,close] = [coverage(shot),portraitCuts(shot)].map(cuts => cuts.filter(cut => cut.listening));
  for (const [i,cut] of wide.entries()) {
    const middle = (cut.start+cut.end)/2;
    assert.deepEqual(performanceAt(shot,cut,middle),performanceAt(shot,close[i],middle),cut.person);
  }
});

// An interview in which the student asks and the crew member answers.
async function interviewStage(person,clip) {
  const { createPerformance } = await import('../../js/voidbound/performance.mjs');
  const track = require('../../assets/voidbound/metahuman/'+clip+'.json');
  const audio = { paused:false, ended:false, hasAttribute:key => key === 'src' };
  const dataset = { person, reply:clip };
  const sample = createPerformance({ dataset,
    querySelector:selector => selector === '[data-stage-audio]' ? audio : null,
  },null,new Map([[clip,track]]));
  let frame = 0;
  const next = () => sample(1000*frame++/60);
  return {
    track,
    ask(seconds,duration) {
      dataset.speaking = 'student';
      Object.assign(audio,{ currentSrc:'ask-male-'+clip+'.mp3', currentTime:seconds, duration, ended:false, paused:false });
      return next();
    },
    // The recording stands still at another place.
    pauseAt(seconds) {
      delete dataset.speaking;
      Object.assign(audio,{ paused:true, currentTime:seconds });
      return next();
    },
    answer(seconds) {
      dataset.speaking = 'stakeholder';
      Object.assign(audio,{ currentSrc:clip+'.mp3', currentTime:seconds, duration:track.duration, ended:false });
      return next();
    },
    // Nobody speaks: a recording loads, or the last one is over.
    silence() {
      delete dataset.speaking;
      audio.ended = true;
      return next();
    },
  };
}

test('an interview listener leans and breathes on the same clock after a seek', async () => {
  const [through,sought] = await Promise.all([0,1].map(() => interviewStage('captain','intro-0-captain')));
  const heard = frameTimes(0,10).map(t => through.ask(t,12));
  const after = frameTimes(0,4).map(t => sought.ask(t,12));
  for (let i=0; i<30; i++) sought.pauseAt(1);
  after.push(...frameTimes(1,7).slice(1).map(t => sought.ask(t,12)));
  const leans = heard.map(face => face.lean);
  assert.ok(Math.max(...leans)-Math.min(...leans)>.05,'the listener shifts the weight');
  for (const { breath } of heard) {
    assert.ok(Math.abs(breath-.5)<=.2,'a quiet breath never reaches '+breath);
  }
  assert.equal(after.length,heard.length);
  for (const part of ['lean','breath']) {
    const apart = Math.max(...after.map((face,i) => Math.abs(face[part]-heard[i][part])));
    assert.ok(apart<1e-9,`the ${part} differs by ${apart}`);
  }
});

test('somebody who listens to a long question keeps looking around and has a living face', async () => {
  for (const { clip, person } of await interviewClips()) {
    const stage = await interviewStage(person,clip), question = 10;
    const faces = frameTimes(0,question).map(t => stage.ask(t,question));
    let from = 0, longest = 0;
    for (const [i,face] of faces.entries()) {
      if (gazeApart(face,faces[from])>.01) from = i;
      longest = Math.max(longest,(i-from)/60);
    }
    assert.ok(longest<=2.6,`${person} looks at one point for ${longest} s before ${clip}`);
    const still = stillShare(faces);
    assert.ok(still<=.03,`${person}’s face rests for ${(100*still).toFixed(1)} % of the question before ${clip}`);
  }
});

test('what a question stirs eases while the question goes on', async () => {
  // Minho thinks of his daughter from the middle of the question on.
  const stage = await interviewStage('captain','voice'), question = 12;
  const arch = frameTimes(0,question).map(t => stage.ask(t,question).arch);
  const most = Math.max(...arch), later = arch[Math.round(.65*question*60)];
  assert.ok(most>.12,'it shows, by '+most);
  assert.ok(later<=.88*most && later>=.5*most,`${later} is left of ${most}`);
});

test('nobody who waits for a question looks like a photograph', async () => {
  const { createPerformance } = await import('../../js/voidbound/performance.mjs');
  const { cast } = await import('../../js/voidbound/crew-cast.mjs');
  for (const person of Object.keys(cast)) {
    const sample = createPerformance(null,null,new Map());
    const still = stillShare(frameTimes(0,60).map(t => sample(1000*t,person)));
    assert.ok(still<=.05,`${person}’s face rests for ${(100*still).toFixed(1)} % of a minute`);
  }
});

// How far the chest and the head move from one frame to the next.
async function bodySteps(faces) {
  const { headRadians } = await import('../../js/face-engine/pose-units.mjs');
  return {
    breath:faces.slice(1).map((face,i) => Math.abs(face.breath-faces[i].breath)),
    head:faces.slice(1).map((face,i) => Math.hypot((face.turn-faces[i].turn)*headRadians.turn,
      (face.nod-faces[i].nod)*headRadians.nod)),
  };
}

async function interviewClips() {
  const { recordings } = await import('../tools/voidbound-audition/catalog.mjs');
  return require('../../assets/voidbound/metahuman/index.json').clips
    .map(clip => ({ clip, person:recordings.get(clip).person }));
}

test('neither the breath nor the head jumps between listening and answering', async () => {
  const question = 2.4, interruption = 3;
  for (const { clip, person } of await interviewClips()) {
    const stage = await interviewStage(person,clip);
    const asked = frameTimes(0,question).map(t => stage.ask(t,question));
    const answered = frameTimes(0,interruption).map(t => stage.answer(t));
    const askedAgain = frameTimes(0,1).map(t => stage.ask(t,question));
    for (const [name,before,after] of [['answer',asked,answered],['new question',answered,askedAgain]]) {
      const { breath, head } = await bodySteps([before.at(-1),...after.slice(0,60)]);
      // A stroke of the head reaches about 14 deg/s. The soft strokes of one
      // short answer are often slower, so they are no measure for the rest.
      const ratio = 60*degrees(Math.max(...head))/14;
      assert.ok(ratio<=1.5,`${clip}, ${name}: the head moves ${ratio} times as fast as a stroke`);
      // The chest lets the intake out faster than a quiet breath, but it
      // takes more than a second for all the air it can hold.
      const fastest = 60*Math.max(...breath);
      assert.ok(fastest<=.9,`${clip}, ${name}: the breath moves ${fastest} per second`);
    }
  }
});

test('a skip to the last word of a question does not make the chest jump', async () => {
  const stage = await interviewStage('captain','drill');
  const heard = frameTimes(0,1).map(t => stage.ask(t,3.2));
  const skipped = frameTimes(3.1,3.2).map(t => stage.ask(t,3.2));
  const { breath } = await bodySteps([heard.at(-1),...skipped]);
  // Even a gasp needs a quarter of a second to fill an empty chest.
  const fastest = 60*Math.max(...breath);
  assert.ok(fastest<=4,'the breath rises by '+fastest+' per second');
});

test('a crew member breathes in before the answer and speaks on the way out', async () => {
  for (const { clip, person } of await interviewClips()) {
    for (const [question,gap] of [[3.2,0],[1,0],[3.2,.3]]) {
      const name = `${clip} after ${question} s and a gap of ${gap} s`;
      const stage = await interviewStage(person,clip);
      const asked = frameTimes(0,question-1/60).map(t => stage.ask(t,question).breath);
      const loading = Array.from({length:Math.round(gap*60)},() => stage.silence().breath);
      const answered = frameTimes(0,1.5).map(t => stage.answer(t).breath);
      assert.ok(asked.at(-1)>=.85,`${name}: the breath is ${asked.at(-1)} when the question ends`);
      for (const breath of loading) assert.ok(breath>=.85,`${name}: the breath sinks to ${breath}`);
      // A recording that opens with a silence tops the chest up for its
      // first word. Nobody can see a fiftieth or so of a breath.
      let lowest = 1;
      for (const [i,breath] of answered.slice(0,31).entries()) {
        lowest = Math.min(lowest,breath);
        assert.ok(breath-lowest<.03,`${name}: the breath rises by ${breath-lowest} within ${i/60} s of the answer`);
      }
      assert.ok(Math.max(...asked,...loading,answered[0])>=Math.max(...answered),name+': fullest at the first word');
    }
  }
});

test('a breath for an answer that never comes is let out again', async () => {
  const stage = await interviewStage('captain','drill');
  const question = 2.4;
  const full = frameTimes(0,question-1/60).map(t => stage.ask(t,question).breath).at(-1);
  const after = frameTimes(0,3).map(() => stage.silence().breath);
  // A quiet breath never gets past two thirds.
  assert.ok(full>=.85 && after[18]>=.85 && after.at(-1)<.67,`${full}, ${after[18]}, ${after.at(-1)}`);
  const fastest = Math.max(...after.slice(1).map((breath,i) => 60*Math.abs(breath-after[i])));
  assert.ok(fastest<1,'the breath drops at '+fastest+' per second');
});

test('nobody turns to stone after an answer', async () => {
  for (const { clip, person } of await interviewClips()) {
    const stage = await interviewStage(person,clip);
    const answer = frameTimes(0,stage.track.duration).map(t => stage.answer(t));
    const after = frameTimes(0,1.5).map(() => stage.silence());
    const steps = await bodySteps([answer.at(-1),...after]);
    let still = 0, longest = 0;
    for (const [i,breath] of steps.breath.entries()) {
      // Per second: a hundredth of a full breath, a twentieth of a degree.
      still = 60*breath<.01 && 60*degrees(steps.head[i])<.05 ? still+1 : 0;
      longest = Math.max(longest,still);
    }
    assert.ok(longest<=6,`${clip}: nothing moves for ${longest/60} s`);
    // The expression is held for the thought behind the last word.
    assert.equal(after[30].smile,answer.at(-1).smile,clip);
    assert.equal(after[30].gazeX,answer.at(-1).gazeX,clip);
  }
});

test('a silent crew member moves the head slowly and never freezes', async () => {
  const { createPerformance } = await import('../../js/voidbound/performance.mjs');
  const { cast } = await import('../../js/voidbound/crew-cast.mjs');
  for (const person of Object.keys(cast)) {
    const sample = createPerformance(null,null,new Map());
    const speeds = await headSpeeds({ from:0, to:60, pose:t => sample(1000*t,person) });
    const fastest = Math.max(...speeds);
    assert.ok(fastest<=6,person+' peaks at '+fastest+' deg/s');
    const still = speeds.filter(v => v<.5).length/speeds.length;
    assert.ok(still<=.5,person+' is still for '+still);
  }
});

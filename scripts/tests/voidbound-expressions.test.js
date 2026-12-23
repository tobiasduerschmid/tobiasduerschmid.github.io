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

test('the pilot checks the instruments, looks up, then registers the antenna loss', async () => {
  const { coverage, openingTracks, performanceAt } = await opening;
  const shot = (await story).prologue.find(s => s.id === 'arrival-dark');
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const words = openingPerformances['arrival-dark-0'][1];
  for (const tracks of [new Map(), openingTracks(shot, bundle)]) {
    const take = coverage(shot, tracks).find(c => c.person === 'pilot');
    const at = (word, offset = 0) => performanceAt(shot, take, words[word] / 100 + offset);
    const drive = at('offline'), window = at('lost', -.24), loss = at('antenna', .28);
    assert.ok(drive.gazeY > window.gazeY + .3, 'look up from the console');
    assert.ok(drive.nod > window.nod + .12, 'the head also lifts');
    assert.ok(loss.inner > window.inner + .12, 'concern on “antenna”');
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

test('Sophia addresses the lens throughout her narration, with one glance at the count', async () => {
  const { coverage, openingTracks, performanceAt } = await opening;
  for (const shot of (await story).prologue) {
    for (const cut of coverage(shot, openingTracks(shot, bundle))) {
      for (const [i, line] of cut.lines.entries()) {
        if (!shot.lines[cut.indices[i]].narration) continue;
        // In the three-quarter portrait the lens is below and to the
        // left of the painted sightline. A scene mirror turns both together.
        let away = 0;
        for (let t=line.start; t<line.end; t+=1/30) {
          const p = performanceAt(shot, cut, t);
          // The eyes move over the listener's face within .3 of its middle.
          if (Math.hypot(p.gazeX+.6, p.gazeY-.49) > .3) away += 1/30;
        }
        const counting = shot.id === 'lost' && shot.lines[cut.indices[i]].words.includes('seven');
        assert.ok(away < (counting ? 1.45 : .08), line.clip + ' looked away for ' + away + 's');
      }
    }
  }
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
const gazeApart = (a,b) => Math.hypot(a.gazeX-b.gazeX,a.gazeY-b.gazeY);

test('nobody stares', async () => {
  for (const { name, cut, pose, watching } of await cornerCuts()) {
    let from = cut.start, rested = pose(from), longest = 0;
    for (const t of frameTimes(cut.start,cut.end)) {
      const now = pose(t);
      if (gazeApart(now,rested)>.01) [from,rested] = [t,now];
      longest = Math.max(longest,t-from);
    }
    assert.ok(longest<=(watching ? 3.5 : 2.6),`${name} looks at one point for ${longest} s`);
  }
});

test('a point is made eye to eye', async () => {
  for (const { name, cut, pose } of await cornerCuts()) {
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
  const captain = reaction('captain','danger');
  assert.ok(captain.after.smile < captain.before.smile-.1 && captain.after.inner > captain.before.inner,
    'Minho considers the stakes for his daughter');
});

test('Sophia shifts fixation within the listener’s face while explaining the pattern', async () => {
  const { coverage, performanceAt } = await opening;
  const shot = (await story).prologue.find(s => s.id === 'lost');
  const [take] = coverage(shot);
  const index = shot.lines.findIndex(line => line.words.includes('patterns'));
  const { start, end } = take.lines.find(line => line.clip === 'lost-' + index);
  const points = Array.from({ length: Math.floor((end-start-.4)*30) },
    (_, i) => performanceAt(shot, take, start+.2+i/30));
  const horizontal = points.map(p => p.gazeX);
  const span = Math.max(...horizontal) - Math.min(...horizontal);
  assert.ok(span > .04 && span < .32, 'Sophia attends to the listener without staring or looking away');
  assert.deepEqual(performanceAt(shot, take, start+.2), points[0]);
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
  assert.ok(eleven[0].jaw < .04 && Math.max(...eleven.map(p => p.jaw)) > .35);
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
  const { auditionLine, planLine, replyBody } = await import('../../js/voidbound/delivery.mjs');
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
    const line = planLine({ clip, track, end:track.duration });
    return { name:clip, start:0, end:track.duration, ...spoken([line]),
      body:replyBody(person,line),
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
    assert.ok(fastest<=25,part.name+' peaks at '+fastest+' deg/s');
  }
});

test('no speaker’s head in a corner portrait starts with a jerk', async () => {
  // The large figures move by their own rules.
  const corner = (await speakingParts()).film.filter(part => !part.large);
  const { bodyPose } = await import('../../js/voidbound/delivery.mjs');
  for (const { name, start, end, pose, body } of corner) {
    const { hardest } = await headForces({ pose, from:start, to:end });
    if (hardest<160) continue;
    // A look the score asks for may be harder. The body adds nothing to it.
    const { hardest:written } = await headForces({ from:start, to:end, pose:t => {
      const whole = pose(t), moved = bodyPose(body(t));
      return Object.fromEntries(['turn','nod','incline'].map(axis => [axis,whole[axis]-moved[axis]]));
    } });
    assert.ok(hardest<=written,`${name} starts with ${hardest} deg/s², ${written} of them written`);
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
      assert.ok(Math.abs(turn)<=.48 && Math.abs(nod)<=.45,`${name} at ${t}: turn ${turn}, nod ${nod}`);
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
  const stressed = accents => speakerBody([{ ...line, accents, stresses:[{at:12,size:1}] }],2,4);
  const plain = speakerBody([line],2,4), at = 12.05;
  assert.deepEqual(stressed([2.4])(at),plain(at),'one nod for one word');
  assert.deepEqual(stressed([1.6])(at),plain(at),'one nod for one word');
  assert.notDeepEqual(stressed([2.5])(at),plain(at),'the next word is a beat of its own');
});

test('a lean of the head leaves the eyebrows alone', async () => {
  const { portraitCuts, performanceAt } = await opening;
  const shot = (await story).prologue.find(s => s.id === 'your-watch');
  // A facial solve adds the recorded brow on top. Look at the acting alone.
  const cut = portraitCuts(shot).find(c => c.person === 'captain');
  assert.equal(cut.lines.length,1);
  const [line] = cut.lines;
  for (const t of frameTimes(line.start,line.end)) {
    const difference = performanceAt(shot,cut,t).tilt-line.intent(t).tilt;
    assert.ok(Math.abs(difference)<=1e-9,'tilt differs by '+difference+' at '+t);
  }
});

test('chest, brows and the sideways lean of the head join in the movement', async () => {
  const { portraitCuts, performanceAt } = await opening;
  const { auditionLine, planLine, replyBody } = await import('../../js/voidbound/delivery.mjs');
  const { cast } = await import('../../js/voidbound/crew-cast.mjs');
  const { headRadians } = await import('../../js/face-engine/pose-units.mjs');
  const shot = (await story).prologue.find(s => s.id === 'your-watch');
  const cut = portraitCuts(shot).find(c => c.person === 'captain');
  const answer = planLine({ clip:'drill', end:8 });
  const { brow } = cast.engineer;
  for (const { line, body, pose, resting } of [
    { line:cut.lines[0], body:cut.body, pose:t => performanceAt(shot,cut,t), resting:0 },
    { line:answer, body:replyBody('engineer',answer), pose:auditionLine('engineer','drill',8), resting:brow },
  ]) {
    for (const t of frameTimes(line.start,line.end)) {
      const face = pose(t), authored = line.intent(t), moved = body(t);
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
  }));
}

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

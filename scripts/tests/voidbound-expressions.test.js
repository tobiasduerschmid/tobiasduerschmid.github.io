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
          if (Math.hypot(p.gazeX+.6, p.gazeY-.49) > .2) away += 1/30;
        }
        const counting = shot.id === 'lost' && shot.lines[cut.indices[i]].words.includes('seven');
        assert.ok(away < (counting ? 1.45 : .08), line.clip + ' looked away for ' + away + 's');
      }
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

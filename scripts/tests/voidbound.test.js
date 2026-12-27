const assert = require('node:assert/strict');
const { test } = require('node:test');
const patches = import('../../js/voidbound/patch.mjs');

for (const [voice, charts, discovery, evidence] of [
  ['short', 'short', 'uses spare time for a repeat scan', /scan again|second scan|repeat.*scan/i],
  ['full', 'short', 'lets the captain hear rain on Sophia’s pod', /Sophia.*rain/i],
  ['short', 'full', 'identifies another candidate in the star charts', /charts.*second (world|planet|candidate)/i],
]) {
  test(`the crew confirms liquid water and ${discovery}`, async () => {
    const { ending } = await import('../../js/voidbound/voyage.mjs');
    const { dialogue } = ending({ scheduling: 'deadline', voice, charts }, 0);
    assert.match(dialogue, /\b(24|twenty-four)\b.*aboard/i, 'Both teams rejoin the original crew');
    assert.match(dialogue, /both samples/i);
    assert.match(dialogue, /liquid water/i);
    assert.match(dialogue, evidence);
  });
}

function strings(value, seen = new Set()) {
  if (typeof value === 'string') return [value];
  if (!value || typeof value !== 'object' || seen.has(value)) return [];
  seen.add(value);
  return Object.values(value).flatMap(item => strings(item, seen));
}

test('nothing the crew says or the log shows names the old cast or ship', async () => {
  const narrative = await import('../../js/voidbound/narrative.mjs');
  const voyage = await import('../../js/voidbound/voyage.mjs');
  const { crewScenario } = await import('../../js/voidbound/crew-dialogue.mjs');
  const endings = [0, 3].flatMap(recovered => ['short', 'full'].flatMap(voice => ['short', 'full'].map(charts =>
    voyage.ending({ scheduling: 'deadline', voice, charts }, recovered))));
  const scenarios = voyage.missions.map((_, index) => crewScenario(index));
  const text = strings([narrative, voyage, endings, scenarios]);
  assert.ok(text.length > 300, 'Collect the crew’s dialogue');
  // Internal keys such as the speaker id hana may stay. Player-facing text may not.
  const old = /\bHana\b|\bKim\b|Busan|Wanderer|[Ss]ister|[Pp]lanetary scientist/;
  assert.deepEqual(text.filter(item => old.test(item)), []);
  // The planet-building reveal belongs to a later part of the game.
  const later = /planet under construction|power plant|finished world|building a planet|builders/i;
  assert.deepEqual(text.filter(item => later.test(item)), []);
});

test('Sophia speaks in a voice of her own, never the player’s', async () => {
  const { execFileSync } = require('node:child_process');
  const path = require('node:path');
  const { studentVoices } = await import('../../js/voidbound/interviewer.mjs');
  const cast = JSON.parse(execFileSync('node', [path.join(__dirname, '../voidbound-cast.mjs')]));
  const sophia = [...cast.flatMap(line => line.cues ?? []).filter(cue => cue.person === 'hana').map(cue => cue.voice),
    ...cast.filter(line => /^record-(air|radio)$/.test(line.id)).map(line => line.voice)];
  assert.ok(sophia.length > 10);
  const voices = new Set(sophia);
  assert.equal(voices.size, 1, 'One voice for every line she speaks');
  const [voice] = voices;
  const others = Object.values(studentVoices).concat(cast.flatMap(line => line.cues ?? [])
    .filter(cue => cue.person !== 'hana').map(cue => cue.voice));
  assert.ok(!others.includes(voice), voice + ' is shared with another speaker');
});

test('the ship is the Stargazer everywhere the player reads or hears its name', async () => {
  const { readFileSync } = require('node:fs');
  const path = require('node:path');
  const narrative = await import('../../js/voidbound/narrative.mjs');
  const voyage = await import('../../js/voidbound/voyage.mjs');
  const { crewScenario } = await import('../../js/voidbound/crew-dialogue.mjs');
  const text = strings([narrative, voyage, voyage.missions.map((_, index) => crewScenario(index))]);
  const sources = ['js/voidbound/game.mjs', 'js/voidbound/bridge-view.mjs', 'js/voidbound/ship-log.mjs',
    'js/voidbound/interview-dialog.mjs', 'js/voidbound/film-transitions.mjs', 'js/voidbound/bridge-story.mjs',
    'js/voidbound/story-films.mjs', 'js/voidbound/studio.mjs',
    'js/voidbound/studio-model.mjs', 'games/stargazer/index.html', 'games/stargazer/interview/index.html']
    .map(file => readFileSync(path.join(__dirname, '../..', file), 'utf8'));
  assert.deepEqual([...text, ...sources].filter(item => /First Light/.test(item)), []);
  assert.ok(text.some(item => /Stargazer/.test(item)), 'The crew and captions name the Stargazer');
});

test('the pilot is Malik Wright everywhere the player reads or hears his name', async () => {
  const { readFileSync } = require('node:fs');
  const path = require('node:path');
  const narrative = await import('../../js/voidbound/narrative.mjs');
  const voyage = await import('../../js/voidbound/voyage.mjs');
  const { crewScenario } = await import('../../js/voidbound/crew-dialogue.mjs');
  const text = strings([narrative, voyage, voyage.missions.map((_, index) => crewScenario(index))]);
  // Lyra's coaching is composed in code, so read its strings from the source.
  const coaching = readFileSync(path.join(__dirname, '../../js/voidbound/library-coaching.mjs'), 'utf8')
    .match(/'(?:[^'\\]|\\.)*'/g);
  // Earlier names of the pilot.
  assert.deepEqual([...text, ...coaching].filter(item => /\bIris\b|\bIdris\b|\bBell\b/.test(item)), []);
  assert.equal(narrative.speakers.pilot, 'Malik Wright · Pilot');
  assert.ok(text.some(item => /\bMalik\b/.test(item)), 'Others call him by name');
});

// Kite's patch in an exercise's Guard step is shown as the change to the Python program the Studio generates.
test('Kite’s patch is shown as a change to the generated program, and an unchanged design shows none', async () => {
  const { pythonDiff } = await patches;
  const { loadEntry } = await import('../../js/voidbound/exercise-registry.mjs');
  const entry = await loadEntry('keep-watching');
  const [{ design, controls }] = entry.design.guardedDesigns();
  const patched = entry.design.kitePatch(design, controls).design;
  assert.match(await pythonDiff(design, patched), /^--- a\//m);
  assert.equal(await pythonDiff(design, design), '');
});

test('the player can animate every recorded crew reply with its own performance', async () => {
  const { readFile } = require('node:fs/promises');
  const path = require('node:path');
  const { performances } = await import('../../js/voidbound/speech-cues.mjs');
  const { preloadPerformances, facialControls } = await import('../../js/voidbound/meta-performance.mjs');
  const tracks = new Map();
  await preloadPerformances(tracks, async file => JSON.parse(await readFile(
    path.join(__dirname, '../../assets/voidbound/metahuman', file), 'utf8')));
  // A line whose face track is still to be painted (awaited-face-tracks.json) has none to animate yet.
  const { clips: awaited } = require('../../js/voidbound/awaited-face-tracks.json');
  assert.deepEqual([...tracks.keys()].sort(), Object.keys(performances).filter(clip => !awaited.includes(clip)).sort());
  for (const [name, track] of tracks) {
    const frames = track.channels.jawOpen.map((_, i) => facialControls(track, i / track.fps));
    assert.ok(frames.every(pose => Object.values(pose).every(Number.isFinite)), name + ' has an invalid pose');
    assert.ok(frames.some(pose => pose.jaw > 0), name + ' never opens the mouth');
    assert.ok(frames.some(pose => pose.arch || pose.tilt || pose.brow), name + ' has a frozen brow');
  }
});

// Three boundary samples isolate the interpolation and lip-seal cases.
function curveFixture(clip) {
  return {
    version: 1, clip, fps: 30, duration: 2 / 30,
    channels: { jawOpen: [0, 1, 1], mouthClose: [0, 0, 1], eyeBlink: [0, .5, 1] },
  };
}

test('facial controls interpolate at audio time and close the lips over a lowered jaw', async () => {
  const { facialControls } = await import('../../js/voidbound/meta-performance.mjs');
  const track = curveFixture('outage');
  const middle = facialControls(track, 1 / 60);
  assert.equal(middle.jaw, .5);
  assert.equal(middle.blink, .25);
  assert.equal(facialControls(track, 1 / 30).jaw, 1);
  const sealed = facialControls(track, 2 / 30);
  assert.equal(sealed.jaw, 0);
  assert.equal(sealed.mandible, 1, 'The chin stays down even as the lips meet');
  assert.equal(facialControls(track, 1).blink, 1, 'Hold the last key across audio padding');
});

test('facial motion between recorded keys never overshoots or breaks a lip closure', async () => {
  const { facialControls } = await import('../../js/voidbound/meta-performance.mjs');
  const keys = [0, .63, .65, .08, 0, 0, .52, .46, .46, .05];
  const track = { fps: 30, duration: (keys.length-1)/30, channels: { jawOpen: keys } };
  for (let i=0; i<keys.length-1; i++) {
    const a = keys[i], b = keys[i+1];
    for (let k=1; k<8; k++) {
      const pose = facialControls(track, (i+k/8)/track.fps);
      assert.ok(pose.jaw >= Math.min(a,b) && pose.jaw <= Math.max(a,b), 'Overshoot at key ' + i);
    }
  }
});

test('only complete, matching, animated crew tracks become available after an optional download', async () => {
  const { preloadPerformances } = await import('../../js/voidbound/meta-performance.mjs');
  const tracks = new Map();
  const files = {
    'index.json': { clips: ['outage', 'voice', 'orders', 'deck', 'budget', 'intent', 'sizes'] },
    'outage.json': curveFixture('outage'),
    'voice.json': curveFixture('orders'),
    'orders.json': curveFixture('orders'),
    'deck.json': curveFixture('deck'),
    'budget.json': curveFixture('budget'),
    'intent.json': curveFixture('intent'),
  };
  files['orders.json'].channels.eyeBlink.pop();
  files['deck.json'].channels.jawOpen.fill(.5);
  files['budget.json'].channels.jawOpen[1] = 1.01;
  files['intent.json'].version = 2;
  await preloadPerformances(tracks, async file => {
    if (!files[file]) throw new Error('offline');
    return files[file];
  });
  assert.deepEqual([...tracks.keys()], ['outage']);
});

test('Minho listens differently to a personal question and a deadline without mouthing either question', async () => {
  const { createPerformance } = await import('../../js/voidbound/performance.mjs');
  function listen(reply, voice) {
    const audio = { currentSrc: '/speech/ask-' + voice + '-' + reply + '.mp3',
      duration: 2, paused: false, ended: false };
    const stage = { dataset: { speaking: 'student', person: 'captain', reply },
      querySelector: selector => selector === '[data-stage-audio]' ? audio : null };
    const sample = createPerformance(stage, null);
    const frames = [];
    for (let i=0; i<=90; i++) {
      audio.currentTime = i/60;
      frames.push(sample(i*1000/60));
    }
    return frames;
  }
  for (const voice of ['male','female']) {
    const personal = listen('voice', voice);
    const deadline = listen('deadline', voice);
    assert.ok([...personal,...deadline].every(frame => frame.jaw === 0 && frame.tongue === 0));
    assert.ok(personal.at(-1).gazeY > deadline.at(-1).gazeY, 'Minho lowers his gaze at the mention of a voice channel');
  }
});

test('a late track waits for replay and the selected performance stays frozen on pause', async () => {
  const { createPerformance } = await import('../../js/voidbound/performance.mjs');
  const tracks = new Map();
  const play = createPerformance(null, null, tracks);
  const audio = {
    currentSrc: '/speech/outage.mp3?mix=4', paused: false, ended: false,
    currentTime: 0, duration: 2 / 30, hasAttribute: key => key === 'src',
  };
  play(0, 'engineer', audio);
  tracks.set('outage', curveFixture('outage'));
  audio.currentTime = 1 / 30;
  const local = createPerformance(null, null, new Map())(33, 'engineer', audio);
  assert.equal(play(33, 'engineer', audio).jaw, local.jaw, 'Keep the original phoneme timing');
  audio.ended = true;
  play(67, 'engineer', audio);
  audio.ended = false;
  const replay = play(100, 'engineer', audio);
  assert.equal(replay.jaw, 1);
  assert.equal(replay.round, local.round, 'Use local rounding when the take omits that curve');
  audio.paused = true;
  assert.deepEqual(play(1800, 'engineer', audio), replay);
  audio.paused = false;
  audio.currentTime = 2 / 30;
  assert.equal(play(1833, 'engineer', audio).jaw, 0, 'Resume on the audio clock');
});

test('a track for an older cut leaves the current recording’s phoneme gestures intact', async () => {
  const { createPerformance } = await import('../../js/voidbound/performance.mjs');
  const play = createPerformance(null, null, new Map([['outage', curveFixture('outage')]]));
  const local = createPerformance(null, null, new Map());
  const audio = { currentSrc: '/speech/outage.mp3', duration: 9.312 };
  for (const t of [.15, .5, 1.5]) {
    audio.currentTime = t;
    const actual = play(t * 1000, 'engineer', audio);
    const expected = local(t * 1000, 'engineer', audio);
    for (const key of ['jaw', 'wide', 'round', 'dental', 'tongue', 'blink']) {
      assert.equal(actual[key], expected[key], key + ' at ' + t + 's');
    }
  }
});

async function engineeringReply(clip) {
  const { createPerformance } = await import('../../js/voidbound/performance.mjs');
  const track = require('../../assets/voidbound/metahuman/' + clip + '.json');
  const sample = createPerformance(null, null, new Map([[clip, track]]));
  const audio = { currentSrc:'/speech/' + clip + '.mp3', duration:track.duration };
  return {
    duration:track.duration,
    at(seconds) {
      audio.currentTime = Math.min(seconds, track.duration);
      audio.ended = seconds >= track.duration;
      return sample(seconds*1000, 'engineer', audio);
    },
  };
}

test('Mara closes her lips on P, B and M without snapping her chin shut', async () => {
  // The consonants in “repair”, “number” and “primary” in the shipped recordings.
  for (const [clip, consonant, vowel] of [['cut', 3.30, 3.50], ['retry', 8.58, 8.71], ['drill', .97, 1.07]]) {
    const reply = await engineeringReply(clip);
    const contact = reply.at(consonant);
    assert.ok(contact.jaw < .04, clip + ' needs a lip seal');
    assert.ok(contact.mandible > .10, clip + ' should preserve jaw travel under the seal');
    assert.ok(reply.at(vowel).jaw > .10, clip + ' should reopen on the next vowel');
  }
});

test('Mara finds the failed rail with her eyes before turning her head to it', async () => {
  for (const fps of [30, 60]) {
    const reply = await engineeringReply('outage');
    const frames = Array.from({ length: 3*fps }, (_, i) => reply.at(i/fps));
    const at = time => frames[Math.round(time*fps)];
    const before = at(1.3), rail = at(1.65), tripped = at(2.4);
    assert.ok(rail.gazeX < before.gazeX-.3 && rail.gazeY > before.gazeY+.3, 'Look down and left on “rail A”');
    assert.ok(Math.abs(rail.turn-before.turn) < .05, 'The chin should still be facing the listener');
    assert.ok(tripped.turn < rail.turn-.09, 'The head follows the eyes');
    assert.ok(Math.abs(tripped.gazeY-rail.gazeY) < .07, 'Hold the indicator in view');
  }
});

test('a long explanation leaves the eyes open for the deadline and blinks elsewhere', async () => {
  const reply = await engineeringReply('collar');
  const frames = Array.from({length: 6*60}, (_, i) => reply.at(i/60));
  const word = frames.slice(5*60, Math.round(5.4*60));
  assert.ok(word.every(frame => frame.blink < .1), 'Keep eye contact through “four”');
  assert.ok(frames.some(frame => frame.blink > .9), 'Nobody stares for six seconds');
  assert.ok(frames.at(-1).blink < .05, 'Look up before the next phrase');
});

test('Mara rests her mouth between “tick four” and “one feeds our cabins”', async () => {
  const reply = await engineeringReply('collar');
  assert.ok(reply.at(5.21).round > .25, 'The lips round on “four”');
  for (const time of [5.63, 5.66, 5.68]) {
    const face = reply.at(time);
    for (const key of ['jaw', 'mandible', 'round', 'wide', 'tongue', 'dental']) {
      assert.ok(face[key] < .09, key + ' should relax in the recorded pause');
    }
  }
  assert.ok(reply.at(5.90).jaw > .20, '“One” should be fully articulated');
});

test('the warning about a failed power supply lingers briefly after Mara finishes speaking', async () => {
  const reply = await engineeringReply('drill');
  // Play through the last second, then give the listener time to respond.
  const frames = Array.from({ length:106 }, (_, i) => reply.at(reply.duration-1+i/30));
  const warning = frames[29], held = frames[54], idle = frames.at(-1);
  assert.ok(warning.brow < -.2, 'The warning should knit her brows');
  assert.ok(held.jaw < .03 && Math.abs(held.brow-warning.brow) < .08, 'Hold the reaction with the mouth at rest');
  assert.ok(idle.brow > held.brow+.14, 'Release the warning into the listening pose');
});

const openingBundle = require('../../assets/voidbound/opening-performances.json');

async function openingScene(id) {
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  return { shot: prologue.find(item => item.id === id), ...openingAudio[id] };
}

// Seconds on the scene's voice clock at which a recorded word or phone begins.
async function spoken(id, line, word) {
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { starts } = await openingScene(id);
  return starts[line] + openingPerformances[id + '-' + line][1][word] / 100;
}

async function phones(id, line, sound) {
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { starts } = await openingScene(id);
  return openingPerformances[id + '-' + line][0].split(' ')
    .filter(key => key.replace(/^\d+/, '') === sound)
    .map(key => starts[line] + parseInt(key, 10) / 100);
}

// Consecutive dims a single beat apart belong to one group.
async function countedGroups(id) {
  const { dims, beat } = await import('../../js/voidbound/count.mjs');
  const groups = [];
  let previous;
  for (const time of dims((await openingScene(id)).shot)) {
    if (previous === undefined || time - previous > beat + 1e-6) groups.push([]);
    groups.at(-1).push(time);
    previous = time;
  }
  return groups;
}

test('the star dims in groups of two, three and five as the narrator names them', async () => {
  const { beat, dimLength } = await import('../../js/voidbound/count.mjs');
  const { shot, duration } = await openingScene('lost');
  const { timing } = await import('../../js/voidbound/edit.mjs');
  const groups = await countedGroups('lost');
  assert.deepEqual(groups.slice(0, 3).map(group => group.length), [2, 3, 5]);
  assert.deepEqual(groups.map(group => group.length), shot.count.slice(0, groups.length),
    'Later groups continue the primes');
  for (const [i, line, word] of [[0, 3, 'twice'], [2, 4, 'five']]) {
    const delay = groups[i][0] - await spoken('lost', line, word);
    assert.ok(delay >= 0 && delay <= .5, `The group of ${shot.count[i]} starts ${delay.toFixed(2)} s after “${word}”`);
  }
  const three = await spoken('lost', 4, 'three');
  assert.ok(Math.abs(groups[1][1] - three) < .05, 'The middle dip falls on “three”');
  assert.ok(groups[2][0] - (groups[1].at(-1) + dimLength) >= 2*beat,
    'At least two beats of steady light separate the three dips from the five');
  for (const group of groups) {
    for (let i = 1; i < group.length; i++) assert.ok(Math.abs(group[i] - group[i - 1] - beat) < 1e-9);
  }
  const end = duration + timing('lost').tail / 1000;
  assert.ok(groups.flat().every(time => time + dimLength <= end), 'The scene’s end cuts off the count');
});

test('Sophia counts each group only after the bridge light has finished it', async () => {
  const { dimLength } = await import('../../js/voidbound/count.mjs');
  const { shot, starts } = await openingScene('arrival-dark');
  const groups = await countedGroups('arrival-dark');
  // The ship arrives mid-count. Sophia knows the next prime.
  assert.deepEqual(groups.map(group => group.length), [7, 11]);
  for (const [i, word] of ['seven', 'eleven'].entries()) {
    const line = shot.lines.findIndex(part => part.words.toLowerCase().startsWith(word));
    const first = i === 0 ? line - 1 : line;
    assert.ok(groups[i][0] >= starts[first] - shot.lines[first].pause, 'The previous report has finished');
    if (i === 0) {
      assert.equal(shot.lines[first].words, 'Could that be the Prime Star?');
      assert.ok(groups[i][0] < starts[first], 'She notices the light before asking');
      assert.ok(starts[line] - shot.lines[line].pause < groups[i].at(-1), 'She finishes before the seventh dip');
    }
    assert.ok(groups[i].at(-1) + dimLength < await spoken('arrival-dark', line, word),
      `The last dim ends before she says “${word}”`);
  }
});

test('the count is slower than three dims a second and uses no round beat', async () => {
  const { beat, dimLength, dims } = await import('../../js/voidbound/count.mjs');
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  assert.ok(1 / beat < 3);
  assert.ok(dimLength < beat, 'Full light returns between two dims');
  for (const round of [1, .5]) assert.notEqual(beat, round);
  for (const shot of prologue) {
    const times = dims(shot);
    for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] >= beat - 1e-9, shot.id);
  }
});

// Primes in order, as the star counts them, until it starts again after 8191.
function primes(limit) {
  const list = [];
  for (let n = 2; n <= limit; n++) if (list.every(p => n % p)) list.push(n);
  return list;
}

// Group sizes of the shutter between two times. Within a group the dims
// are one unit apart; a longer pause starts the next group.
function shutterGroups(shutter, from, to, unit) {
  const step = unit / 8;
  const groups = [];
  let dimmed = false, last = -Infinity;
  for (let t = from; t < to; t += step) {
    const now = shutter(t) > .05;
    if (now && !dimmed) {
      if (t - last > 1.5 * unit) groups.push(0);
      groups[groups.length - 1]++;
      last = t;
    }
    dimmed = now;
  }
  return groups;
}

test('during play the bridge carries on counting from the prime after the arrival, and starts again at two after the last prime Sophia names', async () => {
  const { orbitShutter } = await import('../../js/voidbound/scene-sun.mjs');
  const { beat, lastPrime } = await import('../../js/voidbound/count.mjs');
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const arrival = prologue.find(shot => shot.scene === 'bridge' && shot.count).count;
  // The narrator tells the viewer where the count turns back.
  assert.ok(prologue[0].lines.some(line => line.words.includes('until ' + lastPrime)));
  const list = primes(lastPrime);
  const next = list.slice(list.indexOf(arrival.at(-1)) + 1, list.indexOf(arrival.at(-1)) + 4);
  const unit = 3 * beat;
  const opening = shutterGroups(orbitShutter, 0, unit * (next.reduce((a, b) => a + b + 2, 0) + 1), unit);
  assert.deepEqual(opening.slice(0, 3), next, 'Play continues after the arrival’s last group');
  // The signal restarts at two once the count passes its last prime.
  const units = list.reduce((sum, p) => sum + p + 2, 0);
  const shown = list.slice(0, list.indexOf(arrival.at(-1)) + 1).reduce((sum, p) => sum + p + 2, 0) - 2;
  const wrap = (units - shown) * unit;
  const after = shutterGroups(orbitShutter, wrap - unit * 1.5, wrap + unit * 8.5, unit);
  assert.deepEqual(after, [2, 3], 'After the last prime the count starts again at two');
});

test('the count resumes exactly after a seek and never runs outside its two scenes', async () => {
  const { beat, dims, dimming, dimLength } = await import('../../js/voidbound/count.mjs');
  const { prologue, passages } = await import('../../js/voidbound/narrative.mjs');
  for (const id of ['lost', 'arrival-dark']) {
    const { shot } = await openingScene(id);
    const groups = await countedGroups(id);
    const times = Array.from({ length: 400 }, (_, i) => i * .07);
    const forward = times.map(time => dimming(shot, time));
    const seeking = [...times].reverse().map(time => dimming(shot, time)).reverse();
    assert.deepEqual(seeking, forward, 'The light depends only on the voice time');
    for (const start of dims(shot)) {
      assert.ok(dimming(shot, start + dimLength / 2) > .9, id + ' dims at ' + start);
      assert.equal(dimming(shot, start), 0);
    }
    for (let i = 1; i < groups.length; i++) {
      assert.equal(dimming(shot, (groups[i - 1].at(-1) + dimLength + groups[i][0]) / 2), 0, 'Full light between groups');
    }
    assert.equal(dimming(shot, groups[0][0] - .5), 0);
    assert.equal(dimming(shot, groups.at(-1).at(-1) + beat), 0, 'Full light before the next beat');
  }
  const uncounted = [...prologue.filter(shot => !shot.count), ...Object.values(passages), undefined];
  assert.ok(uncounted.length > 2);
  for (const shot of uncounted) {
    assert.deepEqual(dims(shot), []);
    for (let time = -1; time < 30; time += .05) assert.equal(dimming(shot, time), 0, shot?.id);
  }
});

test('every counted group has a sound caption for viewers who cannot hear the pulses', async () => {
  const { countCaptions } = await import('../../js/voidbound/foley.mjs');
  const { dimLength } = await import('../../js/voidbound/count.mjs');
  for (const [id, subject] of [['lost', /^Star dims/], ['arrival-dark', /^Light dims/]]) {
    const groups = await countedGroups(id);
    const captions = countCaptions[id];
    assert.equal(captions.length, groups.length, id);
    const { starts } = await openingScene(id);
    for (const [i, [start, end, label]] of captions.entries()) {
      assert.equal(start, groups[i][0]);
      // It lasts through the group, or until a spoken line takes over the caption.
      const speech = starts.find(at => at > start) ?? Infinity;
      assert.ok(end >= Math.min(groups[i].at(-1) + dimLength, speech), 'The caption lasts through the group');
      assert.ok(end <= speech, 'The caption never covers the next spoken line');
      assert.match(label, subject);
      const times = [, 'once', 'twice', 'three times', , 'five times', , 'seven times', , , , 'eleven times'][groups[i].length];
      assert.match(label, new RegExp(' ' + times + '$'));
    }
  }
});

test('the speaker is on camera for every line except where the picture is the point', async () => {
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { coverage, openingTracks } = await import('../../js/voidbound/opening-acting.mjs');
  const { faces } = await import('../../js/voidbound/crew-geometry.mjs');
  // The jump's count and the impact, and the roll call that shows each person named.
  const pictures = { crossing: [3, 4], preface: [0, 1, 2] };
  for (const shot of prologue) {
    const cuts = coverage(shot, openingTracks(shot, openingBundle));
    for (const [i, { person }] of shot.lines.entries()) {
      const shown = cuts.some(cut => cut.person === person && cut.indices.includes(i));
      const expected = !!faces[person] && !pictures[shot.id]?.includes(i);
      assert.equal(shown, expected, `${shot.id}-${i} (${person})`);
    }
  }
});

test('the roll call shows the captain, Malik and Mara, silent, each for the sentence about them', async () => {
  const { coverage, performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const { shot } = await openingScene('preface');
  const cuts = coverage(shot);
  const named = cuts.filter(cut => !cut.indices.length);
  assert.deepEqual(named.map(cut => cut.person), ['captain', 'pilot', 'engineer']);
  for (const [cut, [line, word]] of named.map((cut, i) => [cut, [[0, 'captain'], [1, 'malik'], [2, 'mara']][i]])) {
    assert.ok(Math.abs(cut.start - await spoken('preface', line, word)) < .3, cut.person + ' appears as Sophia names them');
    for (let time = cut.start; time < cut.end; time += .1) {
      const face = performanceAt(shot, cut, time);
      assert.ok(face.jaw === 0 && Number.isFinite(face.blink), cut.person + ' listens without speaking');
    }
  }
  for (let i = 1; i < named.length; i++) assert.ok(named[i].start >= named[i - 1].end - .01);
  const back = cuts.find(cut => cut.person === 'hana');
  assert.ok(back.indices.includes(3), 'The film returns to Sophia for “And all of this would not be possible without you”');
});

test('Sophia keeps the lower left corner from orbit until the ship is named', async () => {
  const { portraitCuts, openingTracks } = await import('../../js/voidbound/opening-acting.mjs');
  const { portraitWeight } = await import('../../js/voidbound/film-angles.mjs');
  const { memoryEnd } = await import('../../js/voidbound/discovery.mjs');
  for (const [id, from] of [['lost', memoryEnd + .2], ['shipyard', 0]]) {
    const { shot } = await openingScene(id);
    const cuts = portraitCuts(shot, openingTracks(shot)).filter(cut => cut.end > from);
    assert.deepEqual([...new Set(cuts.map(cut => cut.person + ' ' + cut.placement))], ['hana left'], id);
    for (let time = from; time < cuts.at(-1).end; time += .1) {
      assert.equal(portraitWeight(shot, time), 1, id + ' at ' + time.toFixed(1));
    }
  }
});

test('in scene 1 Sophia stands clear of the star and glances up at it during the run of numbers', async () => {
  const { coverage, performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const { shot } = await openingScene('lost');
  const [cut] = coverage(shot);
  assert.equal(cut.person, 'hana');
  assert.equal(cut.placement, 'left');
  const listener = performanceAt(shot, cut, await spoken('lost', 0, 'night'));
  const run = performanceAt(shot, cut, await spoken('lost', 4, 'seven'));
  assert.ok(run.gazeY < listener.gazeY - .25, 'She looks up at the star');
  const after = performanceAt(shot, cut, await spoken('lost', 6, 'counts') + .6);
  assert.ok(Math.abs(after.gazeY - listener.gazeY) < .12, 'She returns to the listener');
});

test('a narration caption shows one sentence at a time', async () => {
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { sentenceCues } = await import('../../js/voidbound/narration-cues.mjs');
  const word = text => text.split(/[\s-]+/)[0].toLowerCase().replace(/’/g, "'").replace(/[^a-z']/g, '');
  let split = 0;
  for (const shot of prologue) {
    const { starts } = openingAudio[shot.id];
    for (const [i, line] of shot.lines.entries()) {
      if (!line.narration) continue;
      const sentences = line.words.split(/(?<=[.!?]) /);
      const cues = sentenceCues(shot, i);
      assert.deepEqual(cues.map(cue => cue.words), sentences, shot.id + '-' + i);
      assert.equal(cues[0].start, starts[i]);
      const marks = openingPerformances[shot.id + '-' + i][1];
      for (let j = 1; j < cues.length; j++) {
        split++;
        const first = word(sentences[j]);
        const earlier = sentences.slice(0, j).join(' ').split(/[\s-]+/).map(word);
        const onset = starts[i] + marks[first] / 100;
        if (!earlier.includes(first)) {
          assert.ok(Math.abs(cues[j].start - onset) < .005, `“${sentences[j]}” starts on its first word`);
        } else {
          // The alignment keeps a repeated word's first onset only.
          assert.ok(cues[j].start > onset + .3, `“${sentences[j]}” does not start at an earlier “${first}”`);
        }
        assert.ok(cues[j].start > cues[j - 1].start);
      }
      const next = shot.lines[i + 1];
      const end = next ? starts[i + 1] : openingAudio[shot.id].duration;
      assert.ok(cues.at(-1).start < end);
    }
  }
  assert.ok(split >= 1, 'A narration line of several sentences is split into captions');
});

test('a repeated first word still starts its sentence at the recorded pause', async () => {
  const { sentenceCues } = await import('../../js/voidbound/narration-cues.mjs');
  const shot = { id: 'lost', lines: [{ words: 'Each group is the next prime number. The count climbs.' }] };
  // The alignment keeps only the first “the”, inside the first sentence.
  const marks = { each: 8, group: 34, is: 65, the: 86, next: 95, prime: 137, number: 172, count: 271, climbs: 310 };
  const paused = '0SIL 8IY 172N 220SIL 264DH 268AH 271K 310K 380SIL';
  const recording = phones => ({ starts: [10], performance: [phones, marks] });
  assert.deepEqual(sentenceCues(shot, 0, recording(paused)).map(cue => cue.start), [10, 12.64],
    'The sentence starts after the pause, not at the earlier “the”');
  const unbroken = '0SIL 8IY 172N 264DH 268AH 271K 310K 380SIL';
  assert.deepEqual(sentenceCues(shot, 0, recording(unbroken)).map(cue => cue.start), [10, 12.71],
    'Without a pause the sentence starts at its first new word');
});

// The script file is where the words are edited. Captions use typographic
// apostrophes; the file may use either.
function readScript() {
  const { readFileSync } = require('node:fs');
  const path = require('node:path');
  const text = readFileSync(path.join(__dirname, '../../docs/who-is-counting-opening-script.md'), 'utf8');
  const speakers = { Sophia: 'hana', Captain: 'captain', Mara: 'engineer', Malik: 'pilot', Kite: 'kite' };
  const scenes = [];
  for (const row of text.split('\n')) {
    const heading = row.match(/^## \d+\. (.+)$/);
    if (heading) scenes.push({ title: heading[1], location: '', lines: [] });
    const place = row.match(/^Place: (.+)$/);
    if (place) scenes.at(-1).location = place[1];
    const spoken = scenes.length && row.match(/^(Sophia|Captain|Mara|Malik|Kite)( \(narrating\))?: (.+)$/);
    if (spoken) scenes.at(-1).lines.push({ person: speakers[spoken[1]], narration: !!spoken[2], words: spoken[3] });
  }
  return scenes;
}

test('the game’s opening says exactly what the script file says', async () => {
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const plain = text => text.replace(/[’‘]/g, "'").replace(/\s*\/\s*/g, ' / ').trim();
  const script = readScript();
  assert.equal(script.length, 10);
  assert.deepEqual(prologue.map(shot => ({
    title: plain(shot.title), location: plain(shot.location),
    lines: shot.lines.map(({ person, narration, words }) => ({ person, narration: !!narration, words: plain(words) })),
  })), script.map(scene => ({
    title: plain(scene.title), location: plain(scene.location),
    lines: scene.lines.map(line => ({ ...line, words: plain(line.words) })),
  })));
});

test('the emergency report keeps the opening within two seconds of its original score timing', async () => {
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const { timing } = await import('../../js/voidbound/edit.mjs');
  const seconds = prologue.reduce((sum, { id }) => {
    const { lead, tail } = timing(id);
    return sum + lead / 1000 + openingAudio[id].duration + tail / 1000;
  }, 0);
  // Compare the same cue sheet on both sides of the edit. The splice
  // between the private answer and public order is unchanged.
  const original = 224.573;
  assert.ok(Math.abs(seconds - original) <= 2, seconds.toFixed(3) + ' s');
});

test('every on-screen prologue line moves its own mouth, and no stale solve is kept', async () => {
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { coverage, openingTracks, performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const visible = [];
  for (const shot of prologue) {
    const { starts, duration } = openingAudio[shot.id];
    const tracks = openingTracks(shot, openingBundle);
    const cuts = coverage(shot, tracks);
    for (const cut of cuts) {
      for (const i of cut.indices) {
        const id = shot.id + '-' + i;
        visible.push(id);
        assert.equal(cut.person, shot.lines[i].person, id);
        assert.ok(openingPerformances[id], id + ' needs its own phoneme timing');
        const end = i + 1 < starts.length ? starts[i + 1] - shot.lines[i + 1].pause : duration;
        const track = tracks.get(id);
        if (track) {
          // A solve covers exactly the spoken part of its line.
          assert.equal(track.clip, id);
          assert.ok(Math.abs(starts[i] + track.duration - end) < .002, id + ' includes the wrong amount of audio');
        }
        const frames = Array.from({ length: Math.ceil((end - starts[i]) * 30) },
          (_, frame) => performanceAt(shot, cut, starts[i] + frame / 30));
        assert.ok(frames.every(pose => [pose.jaw, pose.mandible, pose.blink, pose.nod, pose.turn].every(Number.isFinite)),
          id + ' has an invalid face pose');
        const gaps = frames.map(pose => pose.jaw);
        assert.ok(Math.max(...gaps) - Math.min(...gaps) > .1, id + ' has no visible speech');
      }
    }
  }
  const stale = Object.keys(openingBundle).filter(id => !visible.includes(id));
  assert.deepEqual(stale, [], 'The bundle holds solves for lines nobody sees');
  for (const id of Object.keys(openingBundle)) {
    const shot = prologue.find(item => id.startsWith(item.id + '-'));
    assert.ok(openingTracks(shot, openingBundle).has(id), id + ' no longer matches its recording');
  }
});

async function closeup(id, line, bundle = openingBundle) {
  const { coverage, openingTracks, performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const scene = await openingScene(id);
  const tracks = openingTracks(scene.shot, bundle);
  const cut = coverage(scene.shot, tracks).find(item => item.indices.includes(line));
  return { ...scene, cut, tracks, at: time => performanceAt(scene.shot, cut, time) };
}

test('Sophia stays in one continuous shot from her question through both counts, resting between lines', async () => {
  const { dims, dimLength } = await import('../../js/voidbound/count.mjs');
  const { cut, shot, starts, at } = await closeup('arrival-dark', 3);
  assert.equal(cut.person, 'hana');
  assert.deepEqual(cut.indices, [3, 4, 5]);
  const [vowel] = await phones('arrival-dark', 3, 'AY');
  assert.ok(at(vowel + .05).jaw > .1, 'She articulates “Prime”');
  for (const dim of dims(shot)) {
    const time = dim + dimLength / 2;
    if (time >= starts[3] && time < starts[4] - shot.lines[4].pause) continue;
    const watching = at(time);
    // Her lips may form a number while she counts. That is far from a word.
    assert.ok(watching.jaw < .25 && watching.mandible < .2, 'She watches the light without speaking');
  }
  for (const line of cut.indices.slice(1)) {
    const before = at(starts[line] - .001), after = at(starts[line] + .001);
    for (const key of ['nod', 'turn', 'jaw', 'mandible', 'blink']) {
      assert.ok(Math.abs(before[key] - after[key]) < .02, key + ' jumps at the start of line ' + line);
    }
  }
});

test('Sophia closes and reopens her lips on the M sounds in “my life” and “primes”', async () => {
  for (const [id, line, word] of [['distress', 1, 'my'], ['shipyard', 0, 'primes']]) {
    const { at } = await closeup(id, line);
    const onset = await spoken(id, line, word);
    const [stop] = (await phones(id, line, 'M')).filter(time => time >= onset);
    // Coarticulation leads the recorded sound slightly.
    const contact = at(stop + .01);
    assert.ok(contact.jaw < .04, `Lips meet for M in “${word}”`);
    assert.ok(contact.mandible > .1, 'The chin should not snap shut');
    assert.ok(at(stop + .13).jaw > .12, 'The following vowel remains audible on the lips');
  }
});

test('Sophia looks up toward the star and comes back to her father as she wonders what is waiting there', async () => {
  const { at } = await closeup('distress', 1);
  const star = at(await spoken('distress', 1, 'star') + .4);
  const father = at(await spoken('distress', 1, 'waiting') + .3);
  assert.ok(star.gazeY < father.gazeY - .25 && star.gazeX > father.gazeX + .4);
  assert.ok(star.blink < .2 && father.blink < .2, 'Her change of focus should be visible');
  assert.ok(star.turn > father.turn + .15, 'The head follows her eyes');
  assert.deepEqual(at(await spoken('distress', 1, 'star') + .4), star, 'The timing holds on replay');
});

test('Sophia rests after “an answer.” and brings her tongue forward only for the TH in “this”', async () => {
  const { at } = await closeup('distress', 1);
  const life = await spoken('distress', 1, 'answer');
  const next = await spoken('distress', 1, 'what');
  const [silence] = (await phones('distress', 1, 'SIL')).filter(time => time > life && time < next);
  // The pause may be short: the lips settle within it and the tongue stays back throughout.
  const pause = Array.from({ length: 11 }, (_, i) => at(silence + (next - silence) * i / 10));
  assert.ok(Math.min(...pause.map(face => face.jaw)) < .05, 'Relax in the recorded pause');
  assert.ok(pause.every(face => face.tongue < .1), 'The tongue stays back in the pause');
  const [th] = await phones('distress', 1, 'DH');
  // Coarticulation leads the recorded sound slightly.
  assert.ok(at(th).tongue > .8, 'The tongue tip reaches between the incisors');
  assert.ok(at(th + .1).tongue < .5, 'Withdraw the tip for the following vowel');
  const [m] = await phones('distress', 1, 'M');
  assert.ok(at(m + .03).tongue < .04, 'The tongue stays behind the seal on M');
});

test('Sophia leaves the beat between “Seven.” and “Wait.” silent', async () => {
  const { at } = await closeup('arrival-dark', 4);
  const seven = await spoken('arrival-dark', 4, 'seven');
  const wait = await spoken('arrival-dark', 4, 'wait');
  const [vowel] = await phones('arrival-dark', 4, 'EH');
  assert.ok(at(vowel + .03).jaw > .12, 'Open on “seven”');
  const [silence] = (await phones('arrival-dark', 4, 'SIL')).filter(time => time > seven && time < wait);
  for (const time of [silence + .15, (silence + wait) / 2, wait - .12]) {
    assert.ok(at(time).jaw < .04, 'Leave the pause after “seven” silent');
  }
  const [open] = await phones('arrival-dark', 4, 'EY');
  assert.ok(at(open + .05).jaw > .2, 'Open on “wait”');
});

test('the captain enters the jump looking at his daughter, without a partial blink from the preceding shot', async () => {
  const { cut, at } = await closeup('crossing', 0);
  assert.equal(cut.person, 'captain');
  for (const offset of [-.05, 0, .05]) {
    assert.ok(at(cut.start + offset).blink < .15, 'Eyes should stay open across the cut');
  }
});

test('Malik listens silently while Sophia names him, and seeking back restores her exact reaction', async () => {
  const { coverage, performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const { shot } = await openingScene('preface');
  const cut = coverage(shot).find(item => item.person === 'pilot' && !item.indices.length);
  const listening = (cut.start + cut.end) / 2;
  const reaction = performanceAt(shot, cut, listening);
  assert.ok(reaction.jaw === 0 && reaction.mandible === 0, 'Malik must not mouth Sophia’s words');
  performanceAt(shot, cut, cut.end - .05);
  performanceAt(shot, cut, cut.start);
  const replay = performanceAt(shot, cut, listening);
  for (const key of ['jaw', 'mandible', 'blink', 'nod', 'turn', 'gazeX', 'gazeY']) {
    assert.equal(replay[key], reaction[key], key + ' depends on playback order');
  }
});

test('Sophia turns from the window to her father on “We are finally here”, eyes before head', async () => {
  const { at } = await closeup('arrival-dark', 5);
  const dad = await spoken('arrival-dark', 5, 'we');
  const window = at(dad - .3);
  const shift = at(dad + .02);
  const facing = at(dad + .9);
  assert.ok(shift.gazeX < window.gazeX - .2, 'Eyes turn to her father first');
  assert.ok(Math.abs(shift.turn - window.turn) < Math.abs(facing.turn - window.turn) / 2, 'The head is still on its way');
  assert.ok(facing.turn < window.turn - .12, 'The head follows');
});

test('a damaged or mismatched prologue line uses phoneme timing without losing the other performance', async () => {
  const original = openingBundle['kite-1'];
  const { channels } = original;
  const local = await closeup('kite', 0, {});
  const solved = await closeup('kite', 0);
  const speech = (scene, i) => [.25, .5, .75, 1].map(offset => scene.at(scene.starts[i] + offset).jaw);
  assert.deepEqual(solved.cut.indices, [0, 1]);
  for (const i of [0, 1]) {
    assert.notDeepEqual(speech(solved, i), speech(local, i), 'Mara uses her solved performance for kite-' + i);
  }
  for (const [fault, track] of [
    ['malformed', { ...original, channels: null }],
    ['truncated', { ...original, channels: { ...channels, eyeBlink: channels.eyeBlink.slice(1) } }],
    ['wrong clip', { ...original, clip: 'kite-0' }],
    ['wrong duration', { ...openingBundle['kite-0'], clip: 'kite-1' }],
  ]) {
    const scene = await closeup('kite', 0, { ...openingBundle, 'kite-1': track });
    assert.deepEqual([...scene.tracks.keys()], ['kite-0'], fault);
    assert.deepEqual(speech(scene, 0), speech(solved, 0), fault + ' should preserve the first take');
    assert.deepEqual(speech(scene, 1), speech(local, 1), fault + ' should use phonemes for the second take');
  }
});

test('the jump clock follows each spoken number and stops at twelve when the rock hits', async () => {
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { pilotCues, jumpSeconds } = await import('../../js/voidbound/flight-clock.mjs');
  const { lines } = prologue.find(shot => shot.id === 'crossing');
  const count = lines.flatMap(({ words }, index) => pilotCues(index, words) ?? []);
  assert.equal(count.map(cue => cue.words).join(' '), 'Ten seconds. Eleven. Twelve.');
  const words = ['Ten seconds.', 'Eleven.', 'Twelve.'];
  for (const [i, word] of words.entries()) {
    const cue = count.find(part => part.words === word);
    assert.ok(cue, word + ' has its own caption');
    assert.equal(Math.floor(jumpSeconds(cue.start - .05)), i + 9);
    assert.equal(Math.floor(jumpSeconds(cue.start)), i + 10);
  }
  // The jump does not overshoot: the clock holds at twelve through the impact.
  const { starts } = await openingScene('crossing');
  assert.equal(Math.floor(jumpSeconds(starts.at(-1) + 1)), 12);
  assert.equal(Math.floor(jumpSeconds(count[2].start + 4)), 12);
});

test('the ship computer recognizes a specific concept before a broader topic and carries it into follow-ups', async () => {
  const { ask } = await import('../../js/voidbound/library-dialogue.mjs');
  const { lessons } = await import('../../js/voidbound/library-lessons.mjs');
  const { concepts } = await import('../../js/voidbound/library-concepts.mjs');
  const start = { lesson: lessons[0] };
  for (const concept of concepts) {
    const response = ask('Could you explain ' + concept.term + '?', start);
    assert.equal(response.lesson.id, concept.lesson, concept.term);
    assert.equal(response.text, concept.answer, concept.term);
    const worked = ask('Show me an example', response);
    assert.match(worked.text, /\S/);
    assert.equal(worked.text, concept.example, concept.term);
    assert.equal(ask('What’s the tradeoff?', worked).text, concept.cost, concept.term);
  }
  const question = ask('How does an idempotent receiver handle repeated deliveries?', start);
  assert.match(question.text, /same intended effect/i);
  const example = ask('Show me an example.', question);
  assert.match(example.text, /reserv/i);
  assert.match(ask('What’s the risk?', example).text, /storage|space/);
  assert.match(ask('Explain a neutron star', question).text, /try a term/i);
  assert.match(ask('Can a style also be a tactic?', question).text, /rules.*measurable/);
  assert.match(ask('Compare a queue and publish-subscribe', question).text, /one worker.*all three/i);
});

test('each ship library prediction supports an explained retry and an unambiguous spoken choice', async () => {
  const { ask } = await import('../../js/voidbound/library-dialogue.mjs');
  const { lessons } = await import('../../js/voidbound/library-lessons.mjs');
  for (const lesson of lessons) {
    const check = ask('Quiz me!', { lesson });
    assert.equal(check.text, lesson.check.prompt);
    assert.equal(lesson.check.choices.filter(item => item.correct).length, 1);
    assert.equal(ask('2', check).kind, 'retry', 'A calculated number alone is ambiguous');
    for (const [i, choice] of lesson.check.choices.entries()) {
      const answer = ask(choice.label, check);
      assert.equal(answer.kind, choice.correct ? 'correct' : 'retry');
      assert.equal(answer.text, choice.feedback);
      assert.equal(ask('Option ' + (i + 1), check).text, choice.feedback);
    }
  }
});

test('the full camera gate, including offscreen portrait pixels, respects each GPU limit', async () => {
  const { renderBudget, filmWidth } = await import('../../js/voidbound/render-budget.mjs');
  const hardware = { texture: 8192, buffer: 4096, viewport: [8192, 8192] };
  for (const limits of [{ texture: 2048 }, { buffer: 1536 }, { viewport: [1280, 2048] }, { viewport: [8192, 720] }]) {
    const device = { ...hardware, ...limits };
    const budget = renderBudget(device);
    const width = filmWidth(budget, 1440, 900, 3);
    assert.equal(width % 16, 0);
    assert.ok(width >= 640 && width <= Math.min(device.texture, device.buffer, device.viewport[0]));
    assert.ok(width * 9 / 16 <= device.viewport[1]);
    assert.ok(budget.texture <= device.texture);
  }
  assert.equal(filmWidth(renderBudget(hardware), 1440, 900, 2), 3200);
  for (const hint of [{ mobile: true }, { memory: 2 }, { saveData: true }]) {
    const budget = renderBudget({ ...hardware, ...hint });
    assert.ok(filmWidth(budget, 390, 844, 3) <= 1920);
    assert.ok(budget.texture <= 2048);
  }
  assert.equal(renderBudget({ ...hardware, mobile: true, fixedWidth: 3840 }).width, 3840);
  assert.throws(() => renderBudget({ ...hardware, texture: 512 }), /Unsupported render target/);
});

test('preparing a conversation never downloads unrelated performances', async () => {
  const { preloadPerformances } = await import('../../js/voidbound/meta-performance.mjs');
  const tracks = new Map();
  const requests = [];
  await preloadPerformances(tracks, async name => {
    requests.push(name);
    return name === 'index.json' ? { clips: ['outage', 'retry', 'outage'] } : curveFixture('outage');
  }, clip => clip === 'outage');
  assert.deepEqual(requests, ['index.json', 'outage.json']);
  assert.ok(tracks.has('outage'));
});

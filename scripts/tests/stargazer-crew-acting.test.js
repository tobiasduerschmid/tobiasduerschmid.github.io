'use strict';

// How the crew's faces act on the board (js/voidbound/board-crew-acting.mjs, design section 39), sampled as the face
// is drawn: the mouth follows the line's own recording, a facial solve goes before it, and nobody listens to themselves.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const at = file => import('../../js/voidbound/' + file);

/** The crew's voice as the face reads it, on a clock of its own. */
function fakeVoice() {
  const audio = { currentSrc: '', currentTime: 0, duration: NaN, paused: true, ended: false, error: null, hasAttribute: () => Boolean(audio.currentSrc) };
  let line = null;
  return {
    audio, line: () => line, advances: true,
    says(next, duration) {
      line = next;
      Object.assign(audio, next.clip ? { currentSrc: `https://ship/speech/${next.clip}.mp3?v=1`, currentTime: 0, duration, paused: false, ended: false } : { currentSrc: '', paused: true });
    },
    ends() { Object.assign(audio, { ended: true, paused: true, currentTime: audio.duration }); },
  };
}

/** The face of `person` through `seconds`, thirty pictures a second, as `{ time, pose }`. */
async function faceOf(person, voice, { tracks = new Map() } = {}) {
  const { createCrewActing } = await at('board-crew-acting.mjs');
  const { createPerformance } = await at('performance.mjs');
  const acting = createCrewActing(voice);
  const perform = acting.perform(createPerformance, { dataset: { person } }, tracks);
  let ms = 1000;
  return { acting, watch(seconds) {
    const poses = [];
    for (let frame = 0; frame < seconds * 30; frame++) {
      ms += 1000 / 30;
      if (!voice.audio.paused && voice.advances !== undefined) voice.audio.currentTime += 1 / 30;
      poses.push(structuredClone(perform(ms)));
    }
    return poses;
  }, now: () => ms };
}
const most = (poses, key) => Math.max(...poses.map(pose => pose[key]));
const mean = (poses, key) => poses.reduce((sum, pose) => sum + pose[key], 0) / poses.length;

/** Every crew line of both exercises on a board, by its id. */
async function crewLines() {
  const { script } = await at('exercises/dead-air-board-script.mjs');
  const { LINES } = await at('exercises/new-instrument-board-script.mjs');
  const lines = new Map();
  (function walk(value) {
    if (!value || typeof value !== 'object') return;
    if (value.id && ['Captain', 'Mara', 'Malik'].includes(value.speaker)) lines.set(value.id, value);
    for (const item of Object.values(value)) walk(item);
  })(script);
  for (const line of Object.values(LINES)) if (['Captain', 'Mara', 'Malik', 'Sophia'].includes(line.speaker)) lines.set(line.id, line);
  return lines;
}
async function recordedLine() {
  const { crewClip } = await at('crew-clips.mjs');
  const { performances } = await at('speech-cues.mjs');
  const line = (await crewLines()).get('mara-pin-power');
  const clip = crewClip(line.text);
  return { line: { ...line, clip }, duration: Math.max(...Object.values(performances[clip][1])) / 100 + .6 };
}

test('every crew line of both exercises has its feeling, and every change of it stands on a word of the line', async () => {
  const { ACTING } = await at('board-crew-acting.mjs');
  const { createEmotionTrack } = await import('../../js/face-engine/emotions.mjs');
  const lines = await crewLines();
  assert.deepEqual([...lines.keys()].filter(id => !ACTING[id]), [], 'lines without a row');
  for (const [id, { feeling, mood, cues = [], looks }] of Object.entries(ACTING)) {
    assert.ok(feeling && looks.length, id);
    const words = lines.get(id).text.toLowerCase().replaceAll('’', '\'').match(/[a-z']+|\{\w+\}/g);
    const named = [...cues.map(cue => cue.at), ...looks.slice(1).map(look => look[0])].filter(word => typeof word === 'string');
    assert.deepEqual(named.filter(word => !words.includes(word)), [], `${id}: words that are not in the line`);
    assert.deepEqual(createEmotionTrack({ mood, cues, words: Object.fromEntries(words.map((word, index) => [word, index])) }).missing, [], id);
  }
});

test('the notes of a recorded line name words that its recording says', async () => {
  const { ACTING } = await at('board-crew-acting.mjs');
  const { crewClip, crewVoiced } = await at('crew-clips.mjs');
  const { performances } = await at('speech-cues.mjs');
  let checked = 0;
  for (const [id, { text }] of await crewLines()) {
    if (!crewVoiced(text)) continue;
    const { cues = [], looks } = ACTING[id];
    const named = [...cues.map(cue => cue.at), ...looks.slice(1).map(look => look[0])].filter(word => typeof word === 'string');
    assert.deepEqual(named.filter(word => !Object.hasOwn(performances[crewClip(text)][1], word)), [], id);
    checked += 1;
  }
  assert.ok(checked > 10, `${checked} recorded lines`);
});

test('a recorded line opens the mouth while it plays, and the mouth rests again after it', async () => {
  const voice = fakeVoice();
  const face = await faceOf('engineer', voice);
  assert.equal(most(face.watch(.5), 'jaw'), 0, 'at rest before the line');
  const { line, duration } = await recordedLine();
  voice.says(line, duration);
  assert.ok(most(face.watch(duration - .2), 'jaw') > .15, 'the mouth opens');
  voice.ends();
  face.watch(.6);
  assert.ok(most(face.watch(.5), 'jaw') < .02, 'and is closed after the line');
});

test('a line without a recording keeps the mouth closed and still shows its feeling', async () => {
  const voice = fakeVoice();
  const face = await faceOf('captain', voice);
  const before = mean(face.watch(1), 'inner');
  const line = (await crewLines()).get('cap-open-1');
  voice.says({ ...line, clip: null });
  const reading = face.watch(3);
  assert.equal(most(reading, 'jaw'), 0);
  assert.ok(mean(reading.slice(30), 'inner') > before + .1, 'the worry lifts the inner brows');
});

test('a facial solve brings the mouth, and the feeling of the line stays on the face', async () => {
  const { crewClip } = await at('crew-clips.mjs');
  const { readFileSync, existsSync } = require('node:fs');
  const path = require('node:path');
  const line = (await crewLines()).get('mara-a-never');
  const file = path.join(__dirname, '../../assets/voidbound/metahuman', crewClip(line.text) + '.json');
  if (!existsSync(file)) return; // Its words changed and the new recording has no solve yet.
  const track = JSON.parse(readFileSync(file, 'utf8'));
  const acted = async tracks => {
    const voice = fakeVoice();
    const face = await faceOf('engineer', voice, { tracks });
    face.watch(1);
    voice.says({ ...line, clip: track.clip }, track.duration);
    return face.watch(track.duration - .2);
  };
  const [solved, worded] = [await acted(new Map([[track.clip, track]])), await acted(new Map())];
  assert.ok(mean(solved, 'jaw') > 1.2 * mean(worded, 'jaw'), 'the solve opens the mouth further');
  assert.ok(mean(solved, 'brow') < -.5, `her brows stay down: ${mean(solved, 'brow').toFixed(2)}`);
  assert.ok(solved.some(pose => pose.blink > .9), 'and she blinks');
});

test('two faces on screen: only the one whose line it is moves its mouth', async () => {
  const { ownVoice } = await at('board-crew-face.mjs');
  const voice = fakeVoice();
  const { line, duration } = await recordedLine();
  const mara = await faceOf('engineer', ownVoice(voice, said => said.id === line.id));
  const captain = await faceOf('captain', ownVoice(voice, said => said.id === 'rec-warm-captain'));
  voice.says(line, duration);
  const [hers, his] = [[], []];
  for (let frame = 0; frame < 60; frame++) {
    voice.audio.currentTime = frame / 30;
    hers.push(...mara.watch(1 / 30));
    his.push(...captain.watch(1 / 30));
  }
  assert.ok(most(hers, 'jaw') > .15);
  assert.equal(most(his, 'jaw'), 0);
});

/** Every line with a recording, acted from start to end: `{ id, person, row, poses }`, a pose every thirtieth of a second. */
async function actedLines(ids) {
  const { crewClip, crewVoiced } = await at('crew-clips.mjs');
  const { performances } = await at('speech-cues.mjs');
  const { ACTING } = await at('board-crew-acting.mjs');
  const lines = await crewLines();
  // Sophia's marks are her fitted head's, 'hana' (crew-cast.mjs actorKey).
  const people = { Captain: 'captain', Mara: 'engineer', Malik: 'pilot', Sophia: 'hana' };
  const acted = [];
  for (const id of ids ?? lines.keys()) {
    const line = lines.get(id);
    if (!crewVoiced(line.text)) continue;
    const clip = crewClip(line.text);
    const voice = fakeVoice();
    const person = people[line.speaker];
    const face = await faceOf(person, voice);
    face.watch(1);
    const duration = Math.max(...Object.values(performances[clip][1])) / 100 + .6;
    voice.says({ ...line, clip }, duration);
    acted.push({ id, person, row: ACTING[id], poses: face.watch(duration - .1) });
  }
  return acted;
}

test('a line said to the student is said eye to eye: the look the film uses for the camera', async () => {
  const { marks } = await at('poses.mjs');
  const steady = (await actedLines()).filter(({ row }) => row.looks.length === 1 && row.looks[0].toward === 'lens');
  assert.ok(steady.length >= 8, `${steady.length} steady lines`);
  for (const { id, person, poses } of steady) {
    const { lens } = marks[person];
    const settled = poses.slice(20);
    const met = settled.filter(pose => Math.hypot(pose.gazeX - lens.gazeX, pose.gazeY - lens.gazeY) < .2).length / settled.length;
    // People look away for a moment as they think, and come back.
    assert.ok(met > .7, `${id}: the eyes meet the camera ${Math.round(met * 100)} % of the time`);
  }
});

test('the head only follows the look: a feeling or a nod never lowers the chin below the look at the camera, where the painted nose is pulled long', async () => {
  const { marks } = await at('poses.mjs');
  const { createPerformance } = await at('performance.mjs');
  const { crewClip } = await at('crew-clips.mjs');
  const { withinPainting } = await at('portrait-range.mjs');
  const lines = await crewLines();
  const over = [];
  for (const { id, person, row, poses } of await actedLines()) {
    if (row.looks.length > 1 || row.looks[0].toward !== 'lens') continue;
    // The same line as the shared code moves it by itself: the sway and the strokes of the head while speaking.
    const voice = fakeVoice();
    const plain = createPerformance({ dataset: { person, speaking: 'stakeholder', reply: '' }, querySelector: selector => (selector === '[data-stage-audio]' ? voice.audio : null) }, null, new Map());
    for (let frame = 0; frame < 30; frame++) plain(1000 + frame * 1000 / 30);
    voice.says({ id, clip: crewClip(lines.get(id).text) }, poses.length / 30 + .1);
    const { lens } = marks[person];
    let [frames, down, aside] = [0, 0, 0];
    poses.forEach((pose, frame) => {
      voice.audio.currentTime += 1 / 30;
      const own = plain(2000 + frame * 1000 / 30);
      if (frame < 20) return;
      frames += 1;
      if (pose.nod - own.nod - lens.nod > .04) down += 1;
      // Aside is measured against where the painting lets the head go (portrait-range.mjs): a head held back by it, short
      // of the look and its sway, is no turn away.
      const carried = withinPainting({ ...pose, turn: own.turn + lens.turn }, person).turn;
      if (Math.abs(pose.turn - carried) > .04) aside += 1;
    });
    // A glance that comes a moment sooner or later than in the plain line is no further turn: it is over in half a second.
    if (down / frames > .05 || aside / frames > .15) over.push(`${id}: further down in ${down} of ${frames} pictures, further aside in ${aside}`);
  }
  assert.deepEqual(over, []);
});

test('a strong feeling is on the face as strongly as a still picture needs, and a calm line stays calm', async () => {
  // How far the brows, lids and mouth corners are from the face at rest, together, at their strongest half second.
  const strength = ({ poses }) => Math.max(...poses.map((_, at) => poses.slice(at, at + 15)).filter(part => part.length === 15)
    .map(part => ['brow', 'inner', 'arch', 'squint', 'smile', 'press'].reduce((sum, key) => sum + Math.abs(mean(part, key)), 0)));
  const [bitter, afraid, relieved, calm] = (await actedLines(['mara-a-never', 'cap-a-never', 'd-captain', 'mara-reserve'])).map(strength);
  for (const [name, felt] of Object.entries({ bitter, afraid, relieved })) {
    assert.ok(felt > 2, `${name}: ${felt.toFixed(2)}`);
    assert.ok(felt > 2.2 * calm, `${name} ${felt.toFixed(2)} against calm ${calm.toFixed(2)}`);
  }
});

test('a facial solve of the clip is acted when there is one', async () => {
  const { line, duration } = await recordedLine();
  const count = Math.ceil(duration * 30) + 1;
  // Two stand-in solves, one that keeps the mouth nearly shut and one that opens it wide: only an acted solve differs.
  const solve = open => ({ version: 1, clip: line.clip, fps: 30, duration, channels: { jawOpen: Array.from({ length: count }, (_, frame) => open - (frame % 2 ? .01 : 0)) } });
  const { playable } = await at('meta-performance.mjs');
  const opening = async open => {
    const track = solve(open);
    assert.ok(playable(track, line.clip), 'the stand-in is a solve the game would take');
    const voice = fakeVoice();
    const face = await faceOf('engineer', voice, { tracks: new Map([[line.clip, track]]) });
    voice.says(line, duration);
    return mean(face.watch(duration - .2), 'jaw');
  };
  const [shut, wide] = [await opening(.02), await opening(.7)];
  assert.ok(wide > shut + .15, `wide ${wide.toFixed(3)}, shut ${shut.toFixed(3)}`);
});

test('nobody listens to their own line; the face listens once the student has said something', async () => {
  const attention = async moves => {
    const voice = fakeVoice();
    const face = await faceOf('captain', voice);
    face.watch(1);
    moves({ voice, acting: face.acting });
    return mean(face.watch(1.2), 'press');
  };
  const rest = await attention(() => {});
  const own = await attention(({ voice }) => voice.says({ id: 'no-such-line', text: 'A line.', clip: null }));
  const heard = await attention(({ acting }) => acting.hear());
  assert.ok(Math.abs(own - rest) < .03, 'a line of their own changes nothing about their attention');
  assert.ok(heard > rest + .05, 'the student’s words do');
});

test('a reaction is one small movement of about a second, and none comes while a line is spoken', async () => {
  const voice = fakeVoice();
  const face = await faceOf('engineer', voice);
  const calm = mean(face.watch(1), 'squint');
  const over = face.acting.react('air-stopped', 'engineer', face.now());
  assert.ok(most(face.watch(.9), 'squint') > calm + .2, 'Mara winces');
  face.watch(.6);
  assert.ok(Math.abs(mean(face.watch(1), 'squint') - calm) < .06, 'and is calm again');
  assert.equal(await over, true);
  const { line, duration } = await recordedLine();
  voice.says(line, duration);
  assert.equal(await face.acting.react('air-stopped', 'engineer', face.now()), false);
  assert.equal(await face.acting.react('nothing-failed', 'engineer'), false, 'only those it means something to');
});

test('under reduced motion the face holds the feeling of the line, with a closed mouth', async () => {
  const { createCrewActing } = await at('board-crew-acting.mjs');
  const voice = fakeVoice();
  const acting = createCrewActing(voice);
  const calm = acting.still('captain');
  voice.says({ ...(await crewLines()).get('d-captain'), clip: null });
  const warm = acting.still('captain');
  assert.ok(warm.smile > calm.smile + .2);
  assert.equal(warm.jaw, 0);
});

test('what a run means to the crew: her power pin first, then the air, then a takeover for nothing, then all is well', async () => {
  const { runEvent } = await at('exercises/dead-air-board-play.mjs');
  const drill = (ticks, more = {}) => ({ ticks, within: ticks <= 10, wrongSuspicions: 0, ...more });
  const limits = [{ kind: 'at-most', holds: true }];
  assert.deepEqual(runEvent({ drills: [drill(24)], limits: [{ kind: 'at-most', holds: false }] }), { event: 'over-power', speaker: 'Mara' });
  assert.deepEqual(runEvent({ drills: [drill(2), drill(24)], limits }), { event: 'air-stopped', speaker: 'Captain' });
  assert.deepEqual(runEvent({ drills: [drill(2, { wrongSuspicions: 1 })], limits }), { event: 'nothing-failed', speaker: 'Malik' });
  assert.deepEqual(runEvent({ drills: [drill(8), drill(2)], limits }), { event: 'all-pass', speaker: 'Captain' });
});

test('Malik, whom this exercise’s interview does not cast, is lent his face, and the student’s interview stays as it is', async () => {
  const { sessionWith } = await at('board-crew-face.mjs');
  const { crewScenario } = await at('crew-dialogue.mjs');
  const session = { scenario: crewScenario(0), heard: new Set(['coast']), choices() { return this.heard.size; } };
  assert.equal(sessionWith(session, 'captain'), session);
  const lent = sessionWith(session, 'pilot');
  assert.ok(lent.scenario.stakeholders.some(person => person.id === 'pilot'));
  assert.equal(lent.choices(), 1);
  assert.ok(!session.scenario.stakeholders.some(person => person.id === 'pilot'));
  assert.equal(sessionWith(session, 'nobody'), null);
});

test('the head sets out softly when the look changes, and arrives', async () => {
  const voice = fakeVoice();
  const face = await faceOf('engineer', voice);
  face.watch(1);
  // A run starts: her head turns from the student to the diagram.
  face.acting.watch(5000, face.now());
  const turns = face.watch(1.5).map(pose => pose.turn);
  const steps = turns.slice(1).map((turn, index) => Math.abs(turn - turns[index]));
  assert.ok(Math.abs(turns.at(-1) - turns[0]) > .3, 'she turns');
  assert.ok(steps[0] < Math.max(...steps) / 2, `first step ${steps[0]}, fastest ${Math.max(...steps)}`);
});

test('a call opens on the painting itself, the eyes turn to the student first, then the head, softly, and both have landed when it is answered', async () => {
  const { marks } = await at('poses.mjs');
  for (const person of ['captain', 'engineer', 'pilot']) {
    const voice = fakeVoice();
    const face = await faceOf(person, voice);
    const looked = ['gazeX', 'gazeY', 'turn', 'nod', 'incline'];
    face.acting.callComing();
    const painted = face.watch(1);
    for (const pose of painted) for (const key of looked) assert.ok(Math.abs(pose[key]) < 1e-6, `${person}: ${key} ${pose[key]} in the painting`);
    face.acting.answer(face.now());
    const opening = [painted.at(-1), ...face.watch(1.2)];
    const { lens } = marks[person];
    const when = (key, share) => opening.findIndex(pose => Math.abs(pose[key] - lens[key]) < (1 - share) * Math.abs(lens[key]));
    assert.ok(when('gazeY', .5) >= 0 && when('gazeY', .5) < when('nod', .5), `${person}: eyes ${when('gazeY', .5)}, head ${when('nod', .5)}`);
    const last = opening.at(-1);
    assert.ok(Math.hypot(last.gazeX - lens.gazeX, last.gazeY - lens.gazeY) < .2, `${person}: the eyes have landed`);
    assert.ok(Math.abs(last.turn - lens.turn) < .1 && Math.abs(last.nod - lens.nod) < .1, `${person}: the head has landed`);
    // The head never leaps, at thirty pictures a second.
    for (const key of ['turn', 'nod', 'incline']) {
      const steps = opening.slice(1).map((pose, index) => Math.abs(pose[key] - opening[index][key]));
      assert.ok(Math.max(...steps) < .2 * Math.max(.4, Math.abs(lens[key])), `${person}: ${key} leaps ${Math.max(...steps)}`);
    }
  }
});

test('the turn of a call is one smooth human movement: one hump of speed without a step, within a second, a blink on the way, then a held look', async () => {
  const { createCrewActing } = await at('board-crew-acting.mjs');
  const { createPerformance } = await at('performance.mjs');
  for (const person of ['captain', 'engineer', 'pilot']) {
    const acting = createCrewActing(fakeVoice());
    const face = acting.perform(createPerformance, { dataset: { person } }, new Map());
    let ms = 1000;
    const next = () => structuredClone(face(ms += 1000 / 60));
    acting.callComing();
    let before = next();
    for (let picture = 0; picture < 60; picture++) before = next();
    acting.answer(ms);
    const poses = Array.from({ length: 72 }, next);
    const speed = poses.map((pose, index) => { const last = poses[index - 1] ?? before; return Math.hypot(pose.turn - last.turn, pose.nod - last.nod) * 60; });
    const top = Math.max(...speed);
    // Breathing alone moves a head a little all the time.
    const slow = Math.max(.1 * top, .12);
    const humps = speed.filter((now, index) => index && now > slow && now > speed[index - 1] && now >= (speed[index + 1] ?? 0));
    assert.equal(humps.length, 1, `${person}: ${humps.length} humps`);
    const step = Math.max(...speed.slice(1).map((now, index) => Math.abs(now - speed[index])));
    assert.ok(step < .2 * top, `${person}: the speed steps by ${(100 * step / top).toFixed(0)} % of its peak`);
    const moving = speed.flatMap((now, index) => (now > slow ? [index] : []));
    const seconds = (moving.at(-1) - moving[0] + 1) / 60;
    assert.ok(seconds > .4 && seconds < .9, `${person}: turns for ${seconds.toFixed(2)} s`);
    assert.ok(speed.slice(54).every(now => now < slow), `${person}: the look is held before the first word`);
    assert.ok(Math.max(...poses.slice(moving[0], moving.at(-1)).map(pose => pose.blink)) > .9, `${person}: blinks on the way`);
    assert.ok(poses.slice(48).every(pose => pose.blink < .1), `${person}: the eyes are open for the look`);
  }
});

test('the face lives in a frame with a clock of its own: a call, a look at the diagram and a reaction start by that clock', async t => {
  const { createCrewActing } = await at('board-crew-acting.mjs');
  const { createPerformance } = await at('performance.mjs');
  const { marks } = await at('poses.mjs');
  const acting = createCrewActing(fakeVoice());
  const face = acting.perform(createPerformance, { dataset: { person: 'captain' } }, new Map());
  // The frame loaded long after the page did.
  let ms = 50;
  const { now } = performance;
  performance.now = () => now.call(performance) + 100000;
  t.after(() => { performance.now = now; });
  const watch = seconds => Array.from({ length: seconds * 30 }, () => structuredClone(face(ms += 1000 / 30)));
  acting.callComing();
  watch(1);
  acting.answer();
  assert.ok(Math.abs(watch(1.2).at(-1).turn - marks.captain.lens.turn) < .1, 'he turns to the student');
  acting.watch(2000);
  assert.ok(watch(1).at(-1).turn > marks.captain.lens.turn + .3, 'he looks at the diagram');
  assert.ok(Math.abs(watch(2.5).at(-1).turn - marks.captain.lens.turn) < .1, 'and back');
  const calm = watch(.1).at(-1);
  acting.react('air-stopped', 'captain');
  assert.ok(watch(.6).at(-1).inner > calm.inner + .2, 'the news is on his face');
});

test('exercise 2: every crew line has its acting, and none names a word its line does not say', async () => {
  const { ACTING } = await at('board-crew-acting.mjs');
  const { LINES } = await at('exercises/new-instrument-board-script.mjs');
  const crew = Object.values(LINES).filter(line => ['Captain', 'Mara', 'Malik', 'Sophia'].includes(line.speaker));
  assert.ok(crew.length > 50);
  assert.deepEqual(crew.filter(line => !ACTING[line.id]).map(line => line.id), []);
  for (const line of crew) {
    const words = line.text.toLowerCase().replaceAll('’', '\'').match(/[a-z']+|\{\w+\}/g);
    const { cues = [], looks } = ACTING[line.id];
    const named = [...cues.map(cue => cue.at), ...looks.slice(1).map(look => look[0])].filter(word => typeof word === 'string');
    assert.deepEqual(named.filter(word => !words.includes(word)), [], line.id);
  }
});

test('Sophia acts on the board as the others do: her face, from the shared marks, follows her line without an error', async () => {
  const voice = fakeVoice();
  const face = await faceOf('sophia', voice);
  voice.says({ id: 'd-g3-sophia', speaker: 'Sophia', text: 'Whether a plate moves when it closes: its distance during the dim, against just before.', clip: null }, 3);
  const poses = face.watch(2);
  assert.ok(poses.every(pose => pose && Number.isFinite(pose.gazeX)));
  assert.ok(face.acting.still('sophia'));
});

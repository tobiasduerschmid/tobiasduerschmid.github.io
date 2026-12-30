// Every line a character speaks in Stargazer has a recording: a non-empty file,
// the take record that ties it to that file, and, for a face on screen, mouth timing.
//
// The lines come from the game's own modules, not from the cast that records
// them, so a line the cast forgets fails here. A source scan guards against
// a line spoken from a place this test does not read: every module that plays
// or shows a character's line must be listed in `readers` below.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createHash } = require('node:crypto');
const { readFileSync, readdirSync, existsSync, statSync } = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '../..');
const media = path.join(root, 'assets/voidbound/speech');
const load = file => import(path.join(root, 'js/voidbound', file));

// Speakers whose face moves with their words. Everyone else is heard without a face:
// Kite is the ship's software, flight control is a radio voice, the student is never
// shown, and Sophia's station recordings are audio logs. In an interview Sophia is on
// camera too.
const faces = new Set(['engineer', 'captain', 'pilot']);
const sophia = new Set(['hana', 'sophia']);

// Lines that are meant to be shown without a recording, each with its reason.
// An unrecorded line that is not listed here fails.
const silent = new Map();

async function spokenLines() {
  const { prologue, laterShots } = await load('narrative.mjs');
  const { missions, stations, ending } = await load('voyage.mjs');
  const { crewScenario } = await load('crew-dialogue.mjs');
  const { questions, questionClip, studentVoices } = await load('interviewer.mjs');
  const { proposals, corrections } = await load('kite-lines.mjs');
  const { kiteClip, checkInClip, payoffClip, guardLines, kiteRecorded } = await load('kite-clips.mjs');
  const exerciseModules = await Promise.all(readdirSync(path.join(root, 'js/voidbound/exercises'))
    .filter(file => file.endsWith('.mjs')).map(file => load('exercises/' + file)));
  const exports = exerciseModules.flatMap(module => Object.entries(module));
  const { exercises } = await load('exercise-registry.mjs');

  const lines = [];
  for (const { id, lines: script } of [...prologue, ...laterShots]) {
    script.forEach(({ person, words }, index) => lines.push({ scene: id, index, clip: id, person, words }));
  }
  missions.forEach((mission, index) => lines.push({ clip: 'bridge-' + index, person: mission.speaker.portrait, words: mission.dialogue }));
  // An exercise's own bridge scene replaces its mission's recorded line (bridge-story.mjs sceneAt).
  for (const { content } of exercises) {
    const { bridge } = content;
    if (bridge) lines.push({ clip: bridge.clip ?? 'bridge-' + content.id, person: bridge.speaker.portrait, words: bridge.dialogue });
  }
  for (const voice of [undefined, 'full']) {
    for (const charts of [undefined, 'full']) {
      const result = ending({ voice, charts }, Object.keys(stations).length);
      lines.push({ clip: result.clip, person: result.speaker.portrait, words: result.dialogue });
    }
  }
  for (const [id, station] of Object.entries(stations)) {
    lines.push({ clip: 'record-' + id, person: id === 'command' ? 'tower' : 'hana', words: station.message });
  }
  // Each exercise's interview extends the old mission it replaces (none for an exercise beyond the old missions), and
  // the game plays it at the exercise's mission index (voyage-session.mjs). A person or turn marked `unrecorded` is
  // on-screen text until it is recorded, and so is the student's question for it.
  const scenarioLines = (scenario, index) => {
    for (const person of scenario.stakeholders) {
      const intro = 'intro-' + index + '-' + person.id;
      const face = faces.has(person.id) || sophia.has(person.id);
      if (person.unrecorded) silent.set(intro, 'marked unrecorded in its exercise');
      lines.push({ clip: intro, person: person.id, words: person.intro, face });
      for (const turn of person.turns) {
        if (turn.unrecorded || person.unrecorded) {
          silent.set(turn.id, 'marked unrecorded in its exercise');
          for (const name of Object.keys(studentVoices)) silent.set(questionClip(name, turn.id), 'the student’s question for an unrecorded turn');
        }
        lines.push({ clip: turn.id, person: person.id, words: turn.reply, face });
      }
    }
    for (const [id, words] of questions(scenario)) {
      for (const name of Object.keys(studentVoices)) lines.push({ clip: questionClip(name, id), person: 'student', words });
    }
  };
  // An exercise's interview may reword a mission's opening under the same recording, so it is read first; a mission
  // without an exercise keeps its own.
  for (const { content, scenario } of exercises) {
    const index = content.missionIndex;
    scenarioLines(scenario(missions[index] ? crewScenario(index) : null), index);
  }
  missions.forEach((_, index) => {
    if (!exercises.some(({ content }) => content.missionIndex === index)) scenarioLines(crewScenario(index), index);
  });
  proposals.forEach((words, index) => lines.push({ clip: 'patch-' + index, person: 'kite', words }));
  corrections.forEach((words, index) => lines.push({ clip: 'verified-' + index, person: 'kite', words }));
  for (const exercise of exercises) {
    if (!exercise.content.guard?.patchText) continue;
    const { entry } = await exercise.load();
    // Dead Air's correction names the student's own wait, which the heartbeat timeout dial moves: every wording the
    // dial can give is recorded.
    for (const { kind, words } of guardLines(entry)) {
      const clip = kiteClip(words);
      // An exercise whose Guard lines are new marks its guard `unrecorded`: Kite's patch and correction are on-screen
      // text until the story script is recorded. His check question keeps a recording it may share with Dead Air;
      // a question of its own is new too (kite-clips.mjs kiteRecorded, which the Guard step reads as well).
      if (!kiteRecorded(exercise.content.guard, kind, words)) silent.set(clip, 'new in exercises 2 to 5: Kite’s Guard line, recorded with the story script');
      lines.push({ clip, person: 'kite', words });
    }
  }
  // Kite's console reveals (design section 22), in the coach panel and again on the console page: Dead Air's are
  // recorded, the later exercises' wait for their rewrite.
  for (const [, content] of exports) {
    for (const reveal of content?.console?.reveals ?? []) {
      const clip = kiteClip(reveal.kite);
      if (content.id !== 'dead-air') silent.set(clip, 'Kite’s console reveal: on screen as text, not recorded while the exercises are rewritten');
      lines.push({ clip, person: 'kite', words: reveal.kite });
    }
  }
  // Kite's guide beside an exercise (guide.mjs, guide-view.mjs): in Dead Air every line he says is recorded
  // (kite-clips.mjs spokenGuidePath); names, links and the student's own choices and questions are text.
  const { guideLines } = await load('guide.mjs');
  const { spokenGuidePath } = await load('kite-clips.mjs');
  for (const { content } of exercises) {
    for (const { path: where, text } of guideLines(content.guide)) {
      const clip = kiteClip(text);
      if (!spokenGuidePath(where)) silent.set(clip, 'a name, a link or the student’s own words in Kite’s guide: text, not speech');
      else if (content.id !== 'dead-air') silent.set(clip, 'new in Kite’s guide: on screen as text until this exercise is rebuilt');
      lines.push({ clip, person: 'kite', words: text });
    }
  }
  // Kite on a board (board-model.mjs, board-kite.mjs): his words at every stop, "Why?", the backgrounds and the follow-up
  // answers. A line plays where a recording exists for its exact words (kite-clips.mjs kiteVoiced); the rest is new,
  // on screen as text until the board's wording is settled and recorded. A stop whose words depend on a run is read
  // with the runs the ledger reads.
  const { boardLines } = await load('board-model.mjs');
  const { kiteVoiced } = await load('kite-clips.mjs');
  const { kitePlan } = await load('kite-join.mjs');
  const { loadEntry } = await load('exercise-registry.mjs');
  for (const { content } of exercises) {
    if (!content.board) continue;
    const src = await (await (await loadEntry(content.id)).loadLedger()).sources();
    const kite = content.board.kite;
    const texts = [
      ...boardLines(content.board, src.facts).map(line => line.text),
      ...Object.values(kite.concepts).flatMap(concept => [concept.text, concept.check.prompt, ...concept.check.choices.map(item => item.feedback)]),
      ...Object.values(kite.followUps).map(item => item.answer).filter(Boolean),
    ];
    for (const text of texts) {
      const clip = kiteClip(text);
      if (!kiteVoiced(text) && kitePlan(text)) silent.set(clip, 'joined at runtime from recorded pieces (kite-join.mjs), checked by stargazer-kite-board-recordings.test.js');
      else if (!kiteVoiced(text)) silent.set(clip, 'new on the board: on screen as text until its wording is settled and recorded');
      lines.push({ clip, person: 'kite', words: text });
    }
  }
  // The crew on a board (crew-clips.mjs, recorded by scripts/render_board_crew.py): the captain's, Mara's and Malik's lines
  // in Dead Air's phases 2 and 3, each with a face, so each needs mouth timing.
  const { boardCrewLines } = await load('crew-clips.mjs');
  for (const { clip, person, text } of boardCrewLines) lines.push({ clip, person, words: text, face: true });
  // A crew member's check-in framing (shared plan S8), named by its words (check-in-view.mjs), a quote without a face.
  for (const { content } of exercises) {
    const person = content.checkIns?.askedBy;
    for (const words of Object.values(content.checkIns?.framing ?? {})) {
      const clip = checkInClip(words);
      silent.set(clip, 'a crew check-in framing: on screen as text, not recorded while the exercises are rewritten');
      lines.push({ clip, person, words, face: false });
    }
  }
  // An exercise's payoff, said by the crew member it names (step-design.mjs), a quote without a face.
  const crew = Object.values(await load('voyage.mjs')).filter(value => value?.portrait && value?.name);
  for (const { content } of exercises) {
    const { payoff } = content;
    if (!payoff) continue;
    const clip = payoffClip(payoff.text);
    if (payoff.unrecorded) silent.set(clip, 'marked unrecorded in its exercise');
    const speaker = crew.find(member => member.name === payoff.speaker);
    lines.push({ clip, person: speaker?.portrait ?? payoff.speaker, words: payoff.text, face: false });
  }
  const seen = new Set();
  return lines.filter(line => {
    const key = line.clip + (line.scene ? '-' + line.index : '');
    return !seen.has(key) && seen.add(key);
  });
}

test('every line a character speaks has a recording, its take record and, for a face, mouth timing', async () => {
  const takes = JSON.parse(readFileSync(path.join(media, 'takes.json'), 'utf8'));
  const { openingAudio } = await load('opening-cues.mjs');
  const { performances, openingPerformances } = await load('speech-cues.mjs');
  const sha = file => createHash('sha256').update(readFileSync(file)).digest('hex');
  const problems = [];
  for (const line of await spokenLines()) {
    const name = line.scene ? `${line.scene} line ${line.index + 1}` : line.clip;
    if (silent.has(line.clip)) continue;
    const file = path.join(media, line.clip + '.mp3');
    const missing = [];
    if (!existsSync(file) || statSync(file).size === 0) missing.push('recording');
    else if (takes[line.clip]?.recording !== sha(file)) missing.push('take record for this recording');
    if (line.scene) {
      if (!(openingAudio[line.scene]?.starts.length > line.index)) missing.push('cue');
      if (!['kite', 'tower'].includes(line.person) && !openingPerformances[`${line.scene}-${line.index}`]) missing.push('mouth timing');
    } else if ((line.face ?? faces.has(line.person)) && !performances[line.clip]) {
      missing.push('mouth timing');
    }
    if (missing.length) problems.push(`${name} (${line.person}: “${line.words}”) has no ${missing.join(', ')}`);
  }
  assert.deepEqual(problems, []);
});

// Each module that plays or shows a character's line, and where above its lines are read.
const readers = {
  'check-in-view.mjs': 'crew check-in framings, through the exercises’ checkIns',
  'console-page.mjs': 'Kite’s console explanations, shown again, through the exercises’ console reveals',
  'crew-dialogue.mjs': 'interview turns and intros',
  'voyage-session.mjs': 'exercise scenarios, through the exercises’ …Scenario exports',
  'exercises/dead-air-ledger.mjs': 'interview turns through listenScenario',
  'exercises/keep-watching-ledger.mjs': 'interview turns through keepWatchingScenario',
  'bridge-view.mjs': 'bridge lines, endings and station recordings',
  'first-word/first-word-film.mjs': 'the captions of the film The First Word, which has a recording of its own',
  'guide-view.mjs': 'Kite’s guide lines, through the exercises’ guide',
  'board-kite.mjs': 'Kite’s lines on a board, through the exercises’ board',
  'board-crew-face.mjs': 'lends a face from another exercise’s cast; the crew’s lines on a board are read through crew-clips.mjs',
  'interview-frame.mjs': 'interview turns, intros and student questions',
  'interview-place.mjs': 'interview turns, intros and talk scripts, face to face in a place, through the exercises’ places',
  'interviews.mjs': 'interview turns',
  'kite-voice.mjs': 'plays Kite’s guide lines, read above through the exercises’ guide',
  'kite-reveal.mjs': 'Kite’s console explanations, through the exercises’ console reveals',
  'narrative.mjs': 'the opening and its passages',
  'notebook.mjs': 'shows heard interview quotes, through the exercises’ …Scenario exports',
  'panels/breaker-panel.mjs': 'Kite’s Guard correction, through the exercises’ guard',
  'panels/patch-review.mjs': 'Kite’s Guard patch line, through the exercises’ guard',
  'place-talk.mjs': 'interview turns, intros and talk scripts, through the exercises’ places',
  'story-reel.mjs': 'the captions of the films, from narrative.mjs',
  'sound.mjs': 'plays the clips named above',
  'step-decide.mjs': 'shows pinned interview quotes',
  'step-design.mjs': 'exercise payoffs, through the exercises’ payoff',
  'step-guard.mjs': 'Kite’s Guard lines, through the exercises’ guard',
  'step-listen.mjs': 'shows pinned interview quotes',
};

test('every module that plays or shows a character’s line is one this test reads', () => {
  const dir = path.join(root, 'js/voidbound');
  const files = readdirSync(dir, { recursive: true }).filter(file => file.endsWith('.mjs') && !/(speech|opening)-cues\.mjs$/.test(file));
  // Playing a clip, a crew scenario, Kite's channel, or a speaker's name label.
  const speaking = /cueVoice\(|[^.\w]speech\(|crewScenario\(|mountInterview\(|kite-channel|Coding agent|\bspeakers\[/;
  // Each exercise's ledger walks its interview turns, which are read above through the exercise's …Scenario wrapper.
  const ledger = file => /^exercises\/[a-z-]+-ledger\.mjs$/.test(file);
  const unread = files.filter(file => speaking.test(readFileSync(path.join(dir, file), 'utf8')) && !readers[file] && !ledger(file));
  assert.deepEqual(unread, []);
});

test('every take record belongs to a recording on disk', () => {
  // A record outlives its clip when a wording is retired and only the file is deleted; the renderers would then take
  // a stale record for a current one. No record is kept on purpose without its file.
  const takes = JSON.parse(readFileSync(path.join(media, 'takes.json'), 'utf8'));
  const orphans = Object.keys(takes).filter(clip => !existsSync(path.join(media, clip + '.mp3')));
  assert.deepEqual(orphans, []);
});

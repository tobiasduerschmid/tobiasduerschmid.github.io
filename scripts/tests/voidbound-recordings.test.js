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
// shown, and Sophia's station recordings are audio logs.
const faces = new Set(['engineer', 'captain', 'pilot']);

// Lines that are meant to be shown without a recording, each with its reason.
// An unrecorded line that is not listed here fails.
const silent = new Map();

async function spokenLines() {
  const { prologue, passages } = await load('narrative.mjs');
  const { missions, stations, ending } = await load('voyage.mjs');
  const { crewScenario } = await load('crew-dialogue.mjs');
  const { questions, questionClip, studentVoices } = await load('interviewer.mjs');
  const { proposals, corrections } = await load('kite-lines.mjs');
  const { kiteClip, guardLines } = await load('kite-clips.mjs');
  const exerciseModules = await Promise.all(readdirSync(path.join(root, 'js/voidbound/exercises'))
    .filter(file => file.endsWith('.mjs')).map(file => load('exercises/' + file)));
  const exports = exerciseModules.flatMap(module => Object.entries(module));
  // An exercise passes the crew its own scenario through an export named …Scenario.
  const wrappers = exports.filter(([name, value]) => /Scenario$/.test(name) && typeof value === 'function').map(([, value]) => value);
  const guards = exports.map(([, value]) => value?.guard).filter(guard => guard?.patchText);

  const lines = [];
  for (const { id, lines: script } of [...prologue, ...Object.values(passages)]) {
    script.forEach(({ person, words }, index) => lines.push({ scene: id, index, clip: id, person, words }));
  }
  missions.forEach((mission, index) => lines.push({ clip: 'bridge-' + index, person: mission.speaker.portrait, words: mission.dialogue }));
  for (const voice of [undefined, 'full']) {
    for (const charts of [undefined, 'full']) {
      const result = ending({ voice, charts }, Object.keys(stations).length);
      lines.push({ clip: result.clip, person: result.speaker.portrait, words: result.dialogue });
    }
  }
  for (const [id, station] of Object.entries(stations)) {
    lines.push({ clip: 'record-' + id, person: id === 'command' ? 'tower' : 'hana', words: station.message });
  }
  missions.forEach((_, index) => {
    for (const scenario of [crewScenario(index), ...wrappers.map(wrap => wrap(crewScenario(index)))]) {
      for (const person of scenario.stakeholders) {
        lines.push({ clip: 'intro-' + index + '-' + person.id, person: person.id, words: person.intro });
        for (const turn of person.turns) lines.push({ clip: turn.id, person: person.id, words: turn.reply });
      }
      for (const [id, words] of questions(scenario)) {
        for (const name of Object.keys(studentVoices)) lines.push({ clip: questionClip(name, id), person: 'student', words });
      }
    }
  });
  proposals.forEach((words, index) => lines.push({ clip: 'patch-' + index, person: 'kite', words }));
  corrections.forEach((words, index) => lines.push({ clip: 'verified-' + index, person: 'kite', words }));
  for (const guard of guards) {
    for (const { words } of guardLines(guard)) lines.push({ clip: kiteClip(words), person: 'kite', words });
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
    } else if (faces.has(line.person) && !performances[line.clip]) {
      missing.push('mouth timing');
    }
    if (missing.length) problems.push(`${name} (${line.person}: “${line.words}”) has no ${missing.join(', ')}`);
  }
  assert.deepEqual(problems, []);
});

// Each module that plays or shows a character's line, and where above its lines are read.
const readers = {
  'crew-dialogue.mjs': 'interview turns and intros',
  'exercise-flow.mjs': 'exercise scenarios, through the exercises’ …Scenario exports',
  'game.mjs': 'bridge lines, endings and station recordings',
  'interview-frame.mjs': 'interview turns, intros and student questions',
  'interviews.mjs': 'interview turns',
  'narrative.mjs': 'the opening and its passages',
  'prologue.mjs': 'the opening',
  'review.mjs': 'Kite’s proposals and corrections',
  'sound.mjs': 'plays the clips named above',
  'step-decide.mjs': 'shows pinned interview quotes',
  'step-guard.mjs': 'Kite’s Guard lines, through the exercises’ guard',
  'step-listen.mjs': 'shows pinned interview quotes',
};

test('every module that plays or shows a character’s line is one this test reads', () => {
  const dir = path.join(root, 'js/voidbound');
  const files = readdirSync(dir, { recursive: true }).filter(file => file.endsWith('.mjs') && !/(speech|opening)-cues\.mjs$/.test(file));
  // Playing a clip, a crew scenario, Kite's channel, or a speaker's name label.
  const speaking = /cueVoice\(|[^.\w]speech\(|crewScenario\(|mountInterview\(|kite-channel|Coding agent|\bspeakers\[/;
  const unread = files.filter(file => speaking.test(readFileSync(path.join(dir, file), 'utf8')) && !readers[file]);
  assert.deepEqual(unread, []);
});

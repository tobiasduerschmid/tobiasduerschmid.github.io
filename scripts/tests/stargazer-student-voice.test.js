'use strict';

// The student's own lines on a board (js/voidbound/board-student-voice.mjs, design section 43): found by the words on
// the key that was pressed, in the voice the student chose for every interview of the site.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../..');
const load = file => import('../../js/voidbound/' + file);

test('a key’s words find the student’s line in either voice, with or without its full stop; other keys find none', async () => {
  const { studentClip } = await load('board-student-voice.mjs');
  assert.equal(studentClip('What would you build?', 'drama3-female6'), 'ask-female-dead-air-mara-q-build');
  assert.equal(studentClip('What would you build?', 'drama3-male-a'), 'ask-male-dead-air-mara-q-build');
  assert.equal(studentClip('That’s all for now', 'drama3-male-a'), 'ask-male-dead-air-talk-done');
  assert.equal(studentClip(' Show me the log ', 'drama3-female6'), 'ask-female-dead-air-malik-log');
  for (const words of ['Go on', 'Skip', '', 'What would you build', undefined]) assert.equal(studentClip(words, 'drama3-female6'), null, String(words));
  assert.equal(studentClip('What would you build?', 'someone-else'), null);
});

test('every student line of the board is recorded in both voices', async () => {
  const { boardStudentLines } = await load('student-clips.mjs');
  const missing = boardStudentLines.flatMap(line => [line.female.clip, line.male.clip]).filter(clip => !existsSync(path.join(root, 'assets/voidbound/speech', clip + '.mp3')));
  assert.deepEqual(missing, []);
  assert.ok(boardStudentLines.length >= 9);
});

test('the voices offered are those of every other interview, under the same names and in the same order', async () => {
  const { voiceChoices } = await load('board-student-voice.mjs');
  const offered = readFileSync(path.join(root, '_data/interview_student_voices.yml'), 'utf8').matchAll(/- id: (\S+)\s+label: (\S+)/g);
  assert.deepEqual(voiceChoices, [...offered].map(([, id, label]) => ({ id, label })));
});

test('everything the script has the student say is a recorded line', async () => {
  const { script } = await load('exercises/dead-air-board-script.mjs');
  const { studentLine } = await load('board-student-voice.mjs');
  const said = [];
  (function walk(value) {
    if (!value || typeof value !== 'object') return;
    if (value.speaker === 'Student' && value.text) said.push(value.text);
    Object.values(value).forEach(walk);
  })(script);
  assert.ok(said.length >= 12, `${said.length} lines`);
  assert.deepEqual(said.filter(text => !studentLine(text)), []);
});

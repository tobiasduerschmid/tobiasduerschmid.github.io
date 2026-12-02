const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const yaml = require('js-yaml');

const cues = import('../../js/stakeholder-interview/expression-cues.mjs');
const model = import('../../js/stakeholder-interview/scenario.mjs');

const text = 'Ugh. Okay. I waited. And then, nothing. Never sent it.';
const directed = {
  emotion: 'warm',
  delivery: 'sheepish, groaning, bracing himself',
  phrasing: {
    'And then, nothing.': '[long pause] [hurt, voice dropping] And then, <slow>nothing</slow>.',
    'Never sent it.': '[small laugh] [wry] Never <stress>sent</stress> it.',
  },
};
// [caption offset, start, end] for each word, with a long silence before “And” and a short one before “Never”.
const marks = [[0, .2, .5], [5, .8, 1.2], [11, 1.5, 1.6], [13, 1.6, 2.1], [21, 3.6, 3.8], [25, 3.8, 4.1], [31, 4.3, 5],
  [40, 5.7, 6.1], [46, 6.1, 6.5], [51, 6.5, 6.7]];

test('a direction puts on the first feeling it names, and a neutral face when it names only a manner', async () => {
  const { feelingOf } = await cues;
  assert.equal(feelingOf('sheepish, groaning, bracing himself'), 'sheepish');
  assert.equal(feelingOf('matter-of-fact, weary'), 'weary');
  assert.equal(feelingOf('wry, weary, matter-of-fact'), 'wry');
  assert.equal(feelingOf('matter-of-fact, patient, teacherly'), 'neutral');
  assert.equal(feelingOf('voice dropping'), undefined);
  assert.equal(feelingOf(undefined), undefined);
});

test('every feeling a direction can name has a face to wear', async () => {
  const { expressionFaces } = await cues;
  const { interviewEmotions } = await model;
  for (const face of [...expressionFaces, 'laughing', 'sighing']) assert.ok(interviewEmotions[face], face);
});

test('directions become cues where their words stand in the caption', async () => {
  const { expressionCues } = await cues;
  assert.deepEqual(expressionCues(text, directed), [
    { at: 0, face: 'sheepish' },
    { at: 21, sound: 'pause', size: 1 },
    { at: 21, face: 'hurt' },
    { at: 40, sound: 'laugh', size: .6 },
    { at: 40, face: 'wry' },
    { at: 46, accent: 1, length: 4 },
  ]);
  assert.deepEqual(expressionCues(text, { emotion: 'concerned' }), [{ at: 0, face: 'concerned' }], 'an undirected reply keeps its one emotion');
});

test('the face turns with each sentence, a laugh fills the silence before its words, and a stressed word pulls', async () => {
  const { expressionCues, expressionTrack, expressionAt } = await cues;
  const track = expressionTrack(expressionCues(text, directed), { marks, duration: 7.2, length: text.length });
  const at = time => expressionAt(track, time);
  assert.equal(at(.3).face, 'sheepish');
  assert.equal(at(1.9).face, 'sheepish');
  // The pause lasts from the end of “waited” (2.1 s) to “And” (3.6 s). The face falls early in it.
  assert.equal(at(2.6).face, 'hurt');
  assert.equal(at(2.9).sound.kind, 'pause');
  assert.equal(at(4.5).face, 'hurt');
  assert.equal(at(4.5).sound, null);
  // The laugh sits in the 0.7 s before “Never” (5.7 s) and takes the face over, then the wry face follows.
  assert.equal(at(5.45).sound.kind, 'laugh');
  assert.ok(at(5.45).sound.level > .4);
  assert.equal(at(5.45).face, 'laughing');
  assert.equal(at(5.45).feeling.face, 'hurt', 'the feeling under the laugh is still the one before it');
  assert.equal(at(5.8).feeling.face, 'wry', 'the next feeling begins with its words');
  assert.equal(at(6).face, 'wry', 'and shows once the laugh has died away');
  assert.equal(at(2.9).face, 'hurt', 'a pause keeps the feeling on the face');
  assert.equal(at(1).stress, 0);
  assert.ok(at(6.25).stress > .8, 'the brow follows “sent”');
  assert.equal(at(7.1).face, 'wry', 'the last feeling stays on the face');
});

test('a direction can turn a feeling down, and the face shows it more faintly', async () => {
  const { expressionCues, expressionTrack, expressionAt, feelingAt, faceWhileReading } = await cues;
  const reply = 'Tell him it got here. But that is where it stops. Anyway.';
  const authored = expressionCues(reply, { delivery: 'warm, generous',
    phrasing: { 'But that is where it stops.': '[a little firm, kind] But that is where it stops.', 'Anyway.': '[firm] Anyway.' } });
  assert.deepEqual(authored, [{ at: 0, face: 'warm' }, { at: 22, face: 'firm', strength: .55 }, { at: 50, face: 'firm' }]);
  assert.deepEqual(feelingAt(authored, 30), { face: 'firm', strength: .55 });
  assert.deepEqual(faceWhileReading(authored, 50, 57), { face: 'firm', strength: 1 });
  const track = expressionTrack(authored, { sentences: [[22, 0], [50, 2], [reply.length, 5]], duration: 6, length: reply.length });
  assert.equal(expressionAt(track, 1).strength, 1);
  assert.equal(expressionAt(track, 3).strength, .55);
  assert.equal(expressionAt(track, 5.5).strength, 1);
  assert.equal(expressionCues(reply, { delivery: 'a little dismayed, dry' })[0].strength, .55, 'a delivery can be turned down too');
});

test('a laugh before the first word is acted while that word is still to come', async () => {
  const { expressionCues, expressionTrack, expressionAt } = await cues;
  const reply = 'Oh, all the time. Noor never minds.';
  const authored = expressionCues(reply, { delivery: 'amused', phrasing: { 'Oh, all the time.': '[laughs] Oh, all the time.' } });
  // The recording spends 1.3 s on “Oh,” because the laugh comes first. Its other words take 0.06 s a letter.
  const heard = [[0, 0, 1.3], [4, 1.6, 1.84], [8, 1.84, 2.08], [12, 2.08, 2.44], [18, 2.9, 3.2], [23, 3.2, 3.56], [29, 3.56, 3.92]];
  const track = expressionTrack(authored, { marks: heard, duration: 4.2, length: reply.length });
  const [laugh] = track.sounds;
  assert.equal(laugh.start, 0);
  assert.ok(Math.abs(laugh.end - 1.06) < .01, 'the laugh ends where “Oh,” would begin at this voice’s pace: ' + laugh.end);
  assert.equal(expressionAt(track, .5).face, 'laughing');
  assert.equal(expressionAt(track, 1.6).face, 'amused');
  // A first word spoken at the usual pace hides no sound.
  const plain = expressionTrack(authored, { marks: [[0, 0, .24], ...heard.slice(1)], duration: 4.2, length: reply.length });
  assert.ok(plain.sounds[0].end - plain.sounds[0].start < .01);
});

test('a silent reader sees the face of the phrase on screen', async () => {
  const { expressionCues, faceWhileReading, feelingAt } = await cues;
  const authored = expressionCues(text, directed);
  assert.equal(feelingAt(authored, 0).face, 'sheepish', 'the reply opens on the feeling its delivery names');
  // “Okay. I waited.” has no direction of its own, so the opening feeling carries on.
  assert.equal(faceWhileReading(authored, 5, 20).face, 'sheepish');
  assert.equal(faceWhileReading(authored, 21, 39).face, 'hurt', 'the phrase that begins with a direction wears its feeling');
  assert.equal(faceWhileReading(authored, 40, 54).face, 'laughing', 'a laugh in the phrase shows, with no recording to time it');
  // Captions can start a character early or late around a space. The phrase still wears its own feeling.
  assert.equal(faceWhileReading(authored, 20, 38).face, 'hurt');
  assert.equal(faceWhileReading(authored, 4, 19).face, 'sheepish');
  assert.equal(faceWhileReading(expressionCues(text, { emotion: 'concerned' }), 21, 39).face, 'concerned');
});

test('without word times the cues follow the sentence starts', async () => {
  const { expressionCues, expressionTrack, expressionAt } = await cues;
  const sentences = [[4, .2], [10, .8], [20, 1.5], [39, 3.6], [text.length, 5.7]];
  const track = expressionTrack(expressionCues(text, directed), { sentences, duration: 7.2, length: text.length });
  assert.equal(expressionAt(track, 1).face, 'sheepish');
  assert.equal(expressionAt(track, 4).face, 'hurt');
  assert.equal(expressionAt(track, 6.5).face, 'wry');
});

test('a direction that names no feeling is refused, so a face never stays behind the voice', async () => {
  const { Interview } = await import('../../js/stakeholder-interview/conversation.mjs');
  const scenario = { id: 'lab', title: 'Lab', brief: 'A lost sample.', stakeholders: [{ id: 'nurse', name: 'Lea', role: 'Nurse',
    cast: 'pm', voice: 'sample', intro: 'Hello.', turns: [{ id: 'incident', kind: 'Open', label: 'What happened?',
      reply: 'It was gone. I looked everywhere.', delivery: 'worried, talking fast',
      phrasing: { 'I looked everywhere.': '[sighs] [in a rush] I looked everywhere.' } }] }] };
  assert.throws(() => new Interview(scenario), /incident: direction names no feeling: \[in a rush\]/);
  scenario.stakeholders[0].turns[0].phrasing = { 'I looked everywhere.': '[sighs] [frustrated] I looked everywhere.' };
  assert.doesNotThrow(() => new Interview(scenario));
});

test('every direction in the Mars interview gives the portrait a face or a sound', async () => {
  const { directionProblems } = await cues;
  const scenario = yaml.load(readFileSync('_data/stakeholder_interviews/mars-friends.yml', 'utf8'));
  for (const person of scenario.stakeholders) {
    assert.deepEqual(directionProblems({ delivery: person.introDelivery, phrasing: person.introPhrasing }, person.intro), [], person.id);
    for (const turn of person.turns) assert.deepEqual(directionProblems(turn, turn.reply), [], turn.id);
  }
});

'use strict';

// The story clips between two exercises (js/voidbound/story-films.mjs), and what film-in-words.mjs makes of them for those who
// read: captions and the scene in words.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { fileURLToPath } = require('node:url');
const load = name => import(`../../js/voidbound/${name}.mjs`);
const films = async () => Object.entries((await load('story-films')).storyFilms);

const mara = { name: 'Mara Chawla' }, captain = { name: 'Minho Ko', role: 'Captain' };
const small = {
  title: 'Small', scenes: [{ at: 0, title: 'One', picture: 'A hull.' }, { at: 60, title: 'Two', picture: 'A door.' }],
  lines: [
    { at: 1.5, until: 3, speaker: mara, words: 'Look.' },
    { at: 58, until: 59.5, speaker: captain, words: 'Whose is it?' },
    { at: 59.5, until: 61, speaker: mara, words: 'Nobody’s. It’s a door!' },
    { at: 61, until: 62, speaker: mara, words: 'A blue one.' },
    { at: 62.4, until: 63.25, speaker: captain, words: 'Open it.' },
  ],
};

test('a film follows an exercise that another one comes after, and its files are on the site', async () => {
  const { nextExercise } = await load('exercise-registry');
  for (const [id, film] of await films()) {
    // The opening comes before the first one.
    if (id !== 'opening') assert.ok(nextExercise(id), id + ' leads into an exercise');
    for (const address of [film.sound, film.music, film.effects, ...film.scenes.map(({ still }) => still)].filter(Boolean)) assert.ok(existsSync(fileURLToPath(address)), address);
  }
});

test('scenes and lines are in the order of the film, within its length, and nobody speaks over somebody else', async () => {
  for (const [id, { scenes, lines, length }] of await films()) {
    assert.equal(scenes[0].at, 0, id + ' is described from its beginning');
    for (const [index, { at }] of scenes.entries()) assert.ok(!index || at > scenes[index-1].at, `${id}: scene at ${at}`);
    for (const [index, { at, until, words }] of lines.entries()) {
      assert.ok(until > at && until <= length, words);
      assert.ok(!index || at >= lines[index-1].until, `${words} begins before the last line ends`);
    }
  }
});

// The captions come from story-films.mjs, the lips from cold-plates-lines.mjs. Both say when somebody speaks.
const american = words => words.replace('kilometre', 'kilometer');
test('in "Cold Plates" the lips say what the captions say, while one can read it, and both know how long the clip is', async () => {
  const { lines } = await load('cold-plates-lines'), clock = await load('cold-plates-clock'), { lineAt } = await load('film-in-words');
  const [, film] = (await films()).find(([, { title }]) => title === 'Cold Plates'), inOrder = lines.toSorted((a, b) => a.begins-b.begins);
  assert.equal(film.lines.map(({ words }) => words).join(' '), american(inOrder.map(({ words }) => words).join(' ')));
  for (const { begins, lasts, words } of inOrder) {
    assert.ok(american(words).startsWith(lineAt(film, begins+.02).words), words);
    assert.ok(american(words).endsWith(lineAt(film, begins+lasts-.02).words), words);
  }
  assert.equal(clock.length, film.length);
});

// "They're mirrors!" is a discovery. Whoever reads must not know it seconds before Sophia says it.
test('in "Cold Plates" each caption comes with its own first word, and stays long enough to be read', async () => {
  const { lines } = await load('cold-plates-lines'), [, film] = (await films()).find(([, { title }]) => title === 'Cold Plates');
  const { readSounds } = await import('../../js/face-engine/spoken-mouth.mjs');
  const sentences = lines.flatMap(({ n, begins, words, at, cue }) => {
    const starts = [...at];
    // Malik laughs before “You” and Minho sighs before “No”. The caption
    // introduces the speaker as soon as we hear him, including that sound.
    if (n === 8 || n === 44) {
      const first = readSounds(cue[2]).find(s => s.sound !== 'SIL');
      assert.equal(first.sound, n === 8 ? 'HA' : 'OUT');
      assert.ok(first.at < starts[0]);
      starts[0] = first.at;
    }
    return words.split(' ').map((word, i, all) => ({ time:begins+starts[i], word, first:!i || /[.!?]$/.test(all[i-1]) })).filter(s => s.first);
  });
  for (const { at, until, words } of film.lines) {
    assert.ok(until-at >= 1, `${words} stays ${(until-at).toFixed(2)} s`);
    assert.ok(sentences.some(({ time, word }) => word === words.split(' ')[0] && Math.abs(time-at) < .15), `${words} comes at ${at}`);
  }
  const { lineAt } = await load('film-in-words'), mirrors = sentences.find(({ word }) => word === 'They’re').time;
  assert.doesNotMatch(lineAt(film, mirrors-.1).words, /mirrors/);
  assert.match(lineAt(film, mirrors+.1).words, /mirrors/);
});

test('the scene in words holds each line once and whole, under the scene in which it begins', async () => {
  const { transcriptOf } = await load('film-in-words');
  const spoken = transcriptOf(small).map(({ title, time, lines }) => [title, time, lines.map(({ words }) => words)]);
  assert.deepEqual(spoken, [['One', '0:00', ['Look.', 'Whose is it?', 'Nobody’s. It’s a door! A blue one.']], ['Two', '1:00', ['Open it.']]]);
});

test('the scene on screen changes exactly when the next one begins', async () => {
  const { sceneAt } = await load('film-in-words');
  assert.equal(sceneAt(small, 0).title, 'One');
  assert.equal(sceneAt(small, 59.99).title, 'One');
  assert.equal(sceneAt(small, 60).title, 'Two');
  assert.equal(sceneAt(small, 900).title, 'Two');
});

// Reference times in the two finished mixes. Allow one frame either side
// of an accent. The text and still should change when the new shot wins
// the screen, even though both shots can be moving for several frames.
test('the opening and Eyes on the Star hand off the moving picture and the still on the same beat', async () => {
  const { opening, openingReel } = await load('opening-film');
  const { deadAir, deadAirReel } = await load('dead-air-film');
  const { sceneAt } = await load('film-in-words');
  const { cutAt } = await load('story-reel');
  const { timing } = await load('edit');
  const { dissolve } = await load('clip-pictures');
  for (const [film, reel, accents] of [
    [opening, openingReel, [67.47, 104.68, 146.67, 175.47, 182.37, 198.28, 212.98]],
    [deadAir, deadAirReel, [16.618, 26.218, 45.418, 70.618, 106.618, 129.418, 143.818, 158.218]],
  ]) {
    for (const at of accents) {
      const before = at-1/30, after = at+1/30, next = cutAt(reel, after);
      const previous = t => t < next.from ? 1 : dissolve(next, t-next.from, timing(next.shot.id).dissolve/1000, false).previous;
      assert.ok(previous(before) > .5 && previous(after) < .5, 'picture at '+at);
      assert.notEqual(sceneAt(film, before).title, next.shot.title, 'still before '+at);
      assert.equal(sceneAt(film, after).title, next.shot.title, 'still after '+at);
    }
  }
});

test('the engine bay clears before Mara speaks over the core, without showing her twice', async () => {
  const { opening, openingReel } = await load('opening-film');
  const { cutAt } = await load('story-reel');
  const { timing } = await load('edit');
  const { dissolve } = await load('clip-pictures');
  const firstWord = opening.lines.find(line => line.words.startsWith('I can reset')).at;
  const shot = cutAt(openingReel, firstWord);
  assert.equal(shot.shot.id, 'kite');
  const duration = timing(shot.shot.id).dissolve/1000;
  for (let time=shot.from; time<shot.from+duration; time+=1/60) {
    const { previous, portrait } = dissolve(shot, time-shot.from, duration, false);
    assert.equal(previous*portrait, 0, 'two Maras at '+time);
  }
  assert.equal(dissolve(shot, firstWord-shot.from, duration, false).portrait, 1);
});

test('a line can be read exactly while it is spoken', async () => {
  const { lineAt } = await load('film-in-words');
  assert.equal(lineAt(small, 1.4), undefined);
  assert.equal(lineAt(small, 1.5).words, 'Look.');
  assert.equal(lineAt(small, 3), undefined);
  assert.equal(lineAt(small, 59.6).words, 'Nobody’s. It’s a door!');
  assert.equal(lineAt(small, 61).words, 'A blue one.');
  assert.equal(lineAt(small, 62.4).words, 'Open it.');
});

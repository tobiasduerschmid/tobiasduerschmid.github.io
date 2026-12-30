// The clip after Keep Watching the Star, as far as it can be checked without drawing it.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { gunzipSync } = require('node:zlib');

const load = name => import('../../js/voidbound/'+name+'.mjs');
const firstWord = async () => (await load('first-word/first-word-film')).firstWord;

test('one reads who speaks in the glass library, and what they say', async () => {
  const film = await firstWord(), { lineAt } = await load('film-in-words');
  for (const [time, name, words] of [
    [443, 'Malik', /Hold still/], [447, 'Sophia', /light through the plate/], [450.4, 'Malik', /it’s all of them/],
  ]) {
    const line = lineAt(film, time);
    assert.match(line.speaker.name, new RegExp(name), `at ${time}`);
    assert.match(line.words, words);
  }
});

test('the picture that is held for a scene comes from that scene', async () => {
  const { scenes, length } = await firstWord();
  for (const [index, { at, held, title }] of scenes.entries()) {
    assert.ok(held >= at && held < (scenes[index+1]?.at ?? length), `${title}: ${held}`);
  }
});

test('whoever reads the clip hears of every part of the glass library without a long gap', async () => {
  const { scenes } = await firstWord(), { archive } = await load('first-word/glass-scenes');
  const inside = scenes.filter(({ at }) => at >= archive.from && at < archive.to).map(({ at }) => at);
  for (const [index, at] of [archive.from, ...inside].entries()) assert.ok((inside[index] ?? archive.to)-at < 21, `after ${at}`);
});

test('the heads that the clip reads from files are those that the crew has everywhere else', async () => {
  const { faces } = await load('crew-geometry'), { unpackHead } = await load('first-word/crew-heads-file');
  for (const name of ['captain', 'engineer', 'hana', 'pilot']) {
    const file = gunzipSync(await readFile(join(__dirname, `../../assets/voidbound/film/crew-head-${name}.bin`)));
    const bytes = file.buffer.slice(file.byteOffset, file.byteOffset+file.length);
    for (const compact of [false, true]) {
      assert.deepEqual(unpackHead(bytes, compact), faces[name].model.geometry(compact), `${name}: without this file the clip works the head out by itself`);
    }
  }
});

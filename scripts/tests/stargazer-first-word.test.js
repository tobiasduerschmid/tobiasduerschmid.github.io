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

test('the heads of the two swimmers of light close the neck of the builder that the game loads', async () => {
  const T = await import('../../js/vendor/three/0.185.1/three.module.min.js'), { withHeads } = await load('first-word/archive-echo-heads');
  const assets = join(__dirname, '../../assets/voidbound'), whole = data => data.buffer.slice(data.byteOffset, data.byteOffset+data.length);
  const model = join(assets, 'other-astronomers/models/builder'), { meshes } = JSON.parse(await readFile(model+'.json'));
  const bytes = whole(await readFile(model+'.bin')), { attributes, index } = meshes.find(({ name }) => name === 'near1');
  const arrays = { float32:Float32Array, int8:Int8Array, uint8:Uint8Array, uint16:Uint16Array }, body = new T.BufferGeometry();
  for (const [name, { type, offset, count, size }] of Object.entries(attributes)) body.setAttribute(name, new T.BufferAttribute(new arrays[type](bytes, offset, count*size), size, type !== 'float32'));
  body.setIndex(new T.BufferAttribute(new arrays[index.type](bytes, index.offset, index.count), 1));
  // An edge with skin on one side only is the border of a hole. Corners at the same place count as one.
  const holes = ({ attributes:{ position }, index }) => {
    const at = i => [0, 1, 2].map(k => position.getComponent(i, k).toFixed(6)).join(' '), sides = new Map();
    for (let i = 0; i < index.count; i++) {
      const ends = [index.getX(i), index.getX(i%3 === 2 ? i-2 : i+1)];
      // The fins are open where they grow out of the head. Look only where the body takes part.
      if (Math.min(...ends) >= attributes.position.count) continue;
      const edge = ends.map(at).sort().join(' | ');
      sides.set(edge, (sides.get(edge) ?? 0)+1);
    }
    return new Set([...sides].filter(([, count]) => count === 1).map(([edge]) => edge));
  };
  const before = holes(body);
  for (const [who, shape] of Object.entries(withHeads(body, whole(gunzipSync(await readFile(join(assets, 'film/first-word-swimmer-head.bin'))))))) {
    assert.deepEqual([...holes(shape)].filter(edge => !before.has(edge)), [], who);
  }
});

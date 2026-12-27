const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { fileURLToPath } = require('node:url');
const path = require('node:path');
const schedule = require('../stargazer-english.json');

const filmIds = { opening:'opening', 'dead-air':'dead-air', 'cold-plates':'new-instrument' };
const voices = {
  'Sophia Ko':'drama3-sophia', 'Minho Ko':'drama3-jules', 'Mara Chawla':'drama3-mara',
  'Malik Wright':'drama3-pilot', Kite:'drama3-ren',
};
const ms = seconds => Math.round(seconds * 1000);

test('the opening keeps the final syllables of “forever” and “again” captioned', async () => {
  const { storyFilms } = await import('../../js/voidbound/story-films.mjs');
  const { lineAt } = await import('../../js/voidbound/film-in-words.mjs');
  const { opening } = storyFilms;
  assert.match(lineAt(opening, 5.38).words, /forever/);
  assert.match(lineAt(opening, 13.28).words, /again/);
  assert.equal(lineAt(opening, 5.60), undefined, 'the gap before the next line remains quiet');
  assert.match(lineAt(opening, 5.69).words, /^During that night/);
});

// The Captain's private reply runs over the previous picture, so the two
// cuts for that recording share one set of starts.
function reelStarts(reel, audio) {
  return reel.cuts.filter(cut => !cut.runsOn).flatMap(({ shot, voice }) =>
    audio[shot.id].starts.map(start => ms(voice + start)));
}

test('the English recordings cover every turn at the time the actors begin it', async () => {
  const { openingReel } = await import('../../js/voidbound/opening-film.mjs');
  const { deadAirReel } = await import('../../js/voidbound/dead-air-film.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const { lines } = await import('../../js/voidbound/cold-plates-lines.mjs');
  const starts = takes => takes.map(take => ms(take.start));
  assert.deepEqual(starts(schedule.opening), reelStarts(openingReel, openingAudio));
  assert.deepEqual(starts(schedule['dead-air']), reelStarts(deadAirReel, openingAudio));
  assert.deepEqual(starts(schedule['cold-plates']), lines.map(line => ms(line.begins)));
});

// Ignore acting directions and bracketed sound captions when comparing dialogue.
function words(text) {
  return text.replace(/\[[^\]]*\]|<[^>]*>/g, ' ').toLowerCase()
    .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/\b157\b/g, 'one hundred and fifty seven').replace(/\bminho\b/g, 'min ho')
    .replace(/\bkilometer\b/g, 'kilometre');
}

for (const [name, id] of Object.entries(filmIds)) {
  const takes = schedule[name];

  test(`${name} gives each performance its own direction and emphasis`, () => {
    for (const { clip, direction, focus, weight, prompt } of takes) {
      for (const text of [direction, focus, prompt]) assert.ok(text?.trim(), clip);
      assert.ok([1, 2, 3].includes(weight), clip);
    }
  });

  test(`${name} plays the current English master under its own cache key`, async () => {
    const { storyFilms } = await import('../../js/voidbound/story-films.mjs');
    const { recordings } = await import('../../js/voidbound/film-recordings.mjs');
    const sound = new URL(storyFilms[id].sound);
    const master = path.resolve(__dirname, '../../assets/voidbound/film', name + '-voices.m4a');
    assert.equal(fileURLToPath(sound), master);
    const digest = createHash('sha256').update(readFileSync(master)).digest('hex');
    assert.equal(recordings[name], digest, 'refresh the recording digest after editing dialogue');
    assert.equal(sound.searchParams.get('take'), digest.slice(0, 16));
  });

  test(`${name} gives every English take room to finish before the next one`, async () => {
    const { storyFilms } = await import('../../js/voidbound/story-films.mjs');
    for (const [index, { clip, start, seconds }] of takes.entries()) {
      const next = takes[index + 1]?.start ?? storyFilms[id].length;
      assert.ok(start >= 0 && seconds > 0, clip + ' needs an audible interval');
      assert.ok(ms(start + seconds) <= ms(next), clip + ' runs past ' + next);
    }
  });

  test(`${name} matches captions to the right voice and words, spelling Malik as Maleek only in prompts`, async () => {
    const { storyFilms } = await import('../../js/voidbound/story-films.mjs');
    const captions = storyFilms[id].lines.filter(line => line.speaker);
    const covered = [];
    for (const { clip, start, seconds, voice, prompt } of takes) {
      const parts = captions.filter(({ at }) => ms(at) >= ms(start) && ms(at) < ms(start + seconds));
      assert.ok(parts.length, clip + ' has no captions');
      for (const { speaker } of parts) assert.equal(voice, voices[speaker.name], clip + ' for ' + speaker.name);
      const caption = parts.map(part => part.words).join(' ');
      assert.doesNotMatch(caption, /\bMaleek\b/i, clip + ' needs the written name Malik');
      assert.equal(words(prompt), words(caption).replace(/\bmalik\b/g, 'maleek'), clip);
      covered.push(...parts);
    }
    assert.deepEqual(covered, captions, 'each spoken caption belongs to exactly one take, in order');
  });
}

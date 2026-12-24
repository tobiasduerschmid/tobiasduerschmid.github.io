const assert = require('node:assert/strict');
const { test } = require('node:test');

// What a screen reader says besides the voices: the hidden place and title of
// each shot, and the descriptions of the picture. The clips between the exercises
// go on where the opening ends.
const film = async () => {
  const { prologue, interludes } = await import('../../js/voidbound/narrative.mjs');
  return [...prologue, ...Object.values(interludes).flat()];
};

test('the hidden name of a shot fits it and answers nothing that the crew still asks', async () => {
  const named = Object.fromEntries((await film()).map(({ id, location, title }) => [id, `${location} ${title}`]));
  assert.match(named.charter, /\bvent\b.*\bfans\b/, 'The picture is the fan of an air vent');
  // The captain is about to ask "Where are we?"
  assert.doesNotMatch(named['arrival-dark'], /light-year|orbit|\bstar\b|\bsun\b|planet/i);
  // The film opens on the ground, and the reserve air is the captain's last word.
  assert.doesNotMatch(named.lost, /orbit/i);
  assert.doesNotMatch(named['air-loss'], /reserve|breaker|oxygen/i);
});

test('every shot is described, in the order of the story and while it is on screen', async () => {
  const { descriptions } = await import('../../js/voidbound/descriptions.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const { timing } = await import('../../js/voidbound/edit.mjs');
  const shots = (await film()).map(({ id }) => id);
  assert.deepEqual(Object.keys(descriptions), shots);
  for (const id of shots) {
    const { lead, tail } = timing(id);
    const times = descriptions[id].map(([at]) => at);
    assert.ok(times.length, id);
    assert.deepEqual(times, [...times].sort((a, b) => a - b), id);
    assert.ok(times[0] >= -lead / 1000 && times.at(-1) < openingAudio[id].duration + tail / 1000, id);
  }
});

test('a description names nobody and nothing before the film does', async () => {
  const { descriptions } = await import('../../js/voidbound/descriptions.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  let heard = '';
  for (const { id, lines } of await film()) {
    for (const [at, words] of descriptions[id]) {
      const before = heard + lines.filter((_, i) => openingAudio[id].starts[i] < at).map(line => line.words).join(' ');
      for (const [name] of words.matchAll(/Stargazer|Minho|Malik|Mara|Sophia|Kite|Prime Star/g)) {
        assert.ok(before.includes(name), `${id}: ${name}`);
      }
      // The people who listen count along. The words must not count ahead.
      assert.doesNotMatch(words, /\d|prime/i, id);
    }
    heard += lines.map(line => line.words).join(' ');
  }
});

const { test } = require('node:test');
const assert = require('node:assert/strict');

const speech = import('../../js/stakeholder-interview/portrait-speech.mjs');

async function recording(text, marks, rhythm) {
  const { voiceTrack, lipTrack, recordedLips } = await speech;
  const voice = voiceTrack(rhythm);
  const keys = lipTrack(text, marks, voice);
  return time => recordedLips(keys, voice, time);
}

test('the lips meet briefly on M, B and P even when the adjacent vowels run together', async () => {
  for (const word of ['me', 'be', 'pea']) {
    const at = await recording('a ' + word, [[0, 0, .3], [2, .3, .44]], 'j'.repeat(12));
    const contact = Array.from({ length: 9 }, (_, i) => at(.28 + i * .01).open);
    assert.ok(contact.filter(open => open < .01).length >= 2, word + ' has visible contact');
    assert.ok(at(.2).open > .2, 'previous vowel stays visible');
    assert.ok(at(.4).open > .2, 'a fast ' + word + ' still has a vowel');
    assert.ok(at(.4).width > 1, 'the lips spread for the ee sound');
  }
});

test('the lips shape the vowel before sealing at the end of a word', async () => {
  const at = await recording('room', [[0, 0, .5]], 'k'.repeat(14));
  assert.ok(at(.24).open > .2 && at(.24).width < .9);
  assert.ok(Math.min(at(.44).open, at(.46).open, at(.48).open) < .01);
});

test('two closely spaced stops leave room for the vowel between them', async () => {
  const at = await recording('pop', [[0, .2, .28]], 'w'.repeat(12));
  assert.ok(at(.24).open > .15);
});

test('a rounded vowel stays rounded under the recorded peak after an initial pause', async () => {
  const at = await recording('you see', [[0, 0, .65], [4, .65, .9]], '000000000000______zzzz000');
  assert.equal(at(.18).open, 0);
  const rounded = at(.53);
  assert.ok(rounded.width < .9);
  assert.ok(at(.76).width > 1);
  assert.deepEqual(at(.53), rounded, 'seeking back restores the same vowel');
});

test('a bad word mark cannot close the mouth across a sustained recording', async () => {
  const at = await recording('M', [[0, 0, 1]], 'u'.repeat(25));
  const frames = Array.from({ length: 80 }, (_, i) => at(.1 + i * .01));
  assert.ok(frames.filter(frame => frame.open > .2).length > 60);
});

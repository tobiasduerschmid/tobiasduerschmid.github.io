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

test('a compound with one shared timestamp still shapes both words in order', async () => {
  const at = await recording('twenty-four', [[0, .1, .6], [7, .1, .6]], 'k'.repeat(17));
  assert.ok(at(.35).width > 1, 'spread at the end of twenty');
  assert.ok(at(.53).width < .92, 'round for four');
});

test('a rushed W flows into the following vowel without a one-frame jump', async () => {
  const at = await recording('we', [[0, .2, .26]], 'k'.repeat(9));
  const widths = Array.from({length:10}, (_, i) => at(.15 + i/60).width);
  assert.ok(Math.min(...widths) < .96 && widths.at(-1) > .99, 'rounds then releases');
  // A jump of .05 in width would move through a fifth of the entire
  // range from a rounded to a spread vowel in one frame.
  for (let i = 1; i < widths.length; i++) assert.ok(Math.abs(widths[i] - widths[i-1]) < .05);
});

test('two close M sounds leave a smooth vowel peak between distinct closures', async () => {
  const at = await recording('memorize', [[0, .2, .6]], 'k'.repeat(17));
  const openings = Array.from({length:10}, (_, i) => at(.21 + i/60).open);
  assert.equal(openings[0], 0);
  assert.equal(openings.at(-1), 0);
  assert.ok(Math.max(...openings) > .2);
  for (let i = 1; i < openings.length - 1; i++) {
    const change = openings[i+1] - 2*openings[i] + openings[i-1];
    assert.ok(Math.abs(change) < .16, 'the jaw slows before reversing direction');
  }
});

test('the chin moves less than the lips through a voiced M and rests in silence', async () => {
  const at = await recording('a me', [[0, .13, .3], [2, .3, .44]], '0000_______00000000000');
  const vowel = at(.22), contact = at(.31);
  assert.equal(at(0).jaw, 0);
  assert.equal(contact.open, 0);
  assert.ok(contact.jaw > 0 && contact.jaw < vowel.jaw);
  assert.ok(vowel.jaw - contact.jaw < vowel.open - contact.open);
  assert.ok(at(.39).open > 0, 'the lips release into the next vowel');
  assert.equal(at(.6).jaw, 0);
  assert.deepEqual(at(.31), contact, 'seeking restores the same jaw position');
});

test('the jaw follows a vowel through a brief dip in volume but comes to rest in a pause', async () => {
  const {recordedLips,voiceTrack} = await speech;
  const voice = voiceTrack('______000______0000000000');
  const at = time => recordedLips([],voice,time);
  const dip = at(.27);
  assert.ok(dip.jaw > dip.open && dip.jaw < at(.16).jaw);
  assert.equal(at(.8).jaw,0);
  assert.deepEqual(at(.27),dip);
});

test('a laugh between words opens the jaw on the voiced beats and rests between them', async () => {
  const {voiceTrack, recordedLips} = await speech;
  const voice = voiceTrack('000_______0000000000________00');
  const at = (time, laugh) => recordedLips([], voice, time, laugh);
  for (const time of [.23,.94]) {
    const ordinary = at(time,0), chuckle = at(time,.5), laugh = at(time,1);
    for (const movement of ['open','jaw']) {
      assert.ok(ordinary[movement] < chuckle[movement] && chuckle[movement] < laugh[movement]);
    }
  }
  assert.equal(at(.6,1).jaw, 0);
  assert.equal(at(.6,1).open, 0);
});

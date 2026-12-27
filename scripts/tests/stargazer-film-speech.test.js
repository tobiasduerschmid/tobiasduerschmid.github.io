const { test } = require('node:test');
const assert = require('node:assert/strict');

const acting = import('../../js/voidbound/cold-plates-acting.mjs');

async function portrait(clip) {
  const { prologue, interludes } = await import('../../js/voidbound/narrative.mjs');
  const { openingTracks, portraitCuts, performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const shot = [...prologue,...interludes['dead-air']].find(({ id }) => id === clip.slice(0,clip.lastIndexOf('-')));
  const bundle = prologue.includes(shot) ? require('../../assets/voidbound/opening-performances.json')
    : require('../../assets/voidbound/opening-cutaways.json');
  const cuts = portraitCuts(shot,openingTracks(shot,bundle));
  const cut = cuts.find(c => c.lines.some(line => line.clip === clip));
  const { start } = cut.lines.find(line => line.clip === clip);
  return seconds => performanceAt(shot,cut,start+seconds);
}

test('Cold Plates keeps vowels open until the lips meet for P, B or M', async () => {
  const { actingAt } = await acting;
  const { lines } = await import('../../js/voidbound/cold-plates-lines.mjs');
  const { readSounds } = await import('../../js/face-engine/spoken-mouth.mjs');
  const halfFrame = 1/60;
  for (const { n, who, begins, lasts, cue } of lines) {
    const sounds = readSounds(cue[2], begins, begins+lasts);
    for (const [i, { at, end, sound }] of sounds.entries()) {
      if (!['P.', 'B.', 'M'].includes(sound)) continue;
      const where = who+' at '+at.toFixed(3)+' s on '+sound;
      assert.ok(actingAt(n, (at+end)/2).jaw < .02, 'missing lip contact for '+where);
      const before = sounds[i-1];
      if (before && /^[AEIOU][A-Z]$/.test(before.sound) && before.sound !== 'IN' && at-before.at >= .045) {
        assert.ok(actingAt(n, at-halfFrame).jaw > .04, 'closed during '+before.sound+' before '+where);
      }
    }
  }
});

test('Cold Plates builds and releases lip pressure without a one-frame pinch', async () => {
  const { actingAt } = await acting;
  const { lines } = await import('../../js/voidbound/cold-plates-lines.mjs');
  const { readSounds } = await import('../../js/face-engine/spoken-mouth.mjs');
  for (const { n, who, begins, lasts, cue } of lines) {
    for (const { at, end, sound } of readSounds(cue[2],begins,begins+lasts)) {
      if (!['P.', 'B.', 'M'].includes(sound)) continue;
      assert.ok(actingAt(n,(at+end)/2).compression > .9, 'no pressure on '+sound+' at '+at);
      let previous = actingAt(n,at-.1).compression;
      for (let t = at-.1+1/60; t < end+.1; t += 1/60) {
        const pressure = actingAt(n,t).compression;
        assert.ok(Math.abs(pressure-previous) < .25, who+' pinches on '+sound+' at '+t.toFixed(3));
        previous = pressure;
      }
    }
  }
});

test('the Captain prepares the TH behind closed lips in “keep the light”', async () => {
  const { actingAt } = await acting;
  assert.ok(actingAt(33,213.19).jaw < .02, 'P is sealed');
  const th = actingAt(33,213.25);
  assert.ok(th.jaw > .08 && th.tongue > .75, 'the tongue is between the teeth on release');
  assert.ok(actingAt(33,213.35).tongue < .67, 'the tongue has withdrawn behind the teeth');
});

test('Sophia ends “come” quietly and opens for the recorded breath after “them”', async () => {
  const { actingAt } = await acting;
  // Final M of “come” ends at 106.210. There is no following syllable.
  for (let frame = 0; frame <= 12; frame++) {
    const time = 106.210+frame/60;
    assert.ok(actingAt(14, time).jaw < .07, 'mouth opens again at '+time.toFixed(3));
  }
  assert.ok(actingAt(27, 186.89).jaw < .07, 'lips rest before the intake');
  assert.ok(actingAt(27, 186.99).jaw > .14, 'lips part on the intake');
});

test('Sophia takes a small breath after “Nearly all of them?” and a deep one after laughing', async () => {
  const { actingAt } = await acting;
  assert.ok(actingAt(18,120.575).jaw < .02, 'lips stay closed on the M');
  const intake = actingAt(18,120.69).jaw;
  assert.ok(intake > .15 && intake < .5, 'the breath does not read as another vowel');
  assert.ok(actingAt(42,154.15).jaw > .6, 'the open laugh still leads to a deep breath');
});

test('Sophia rounds the W of “we” before spreading her lips for the vowel', async () => {
  const { actingAt } = await acting;
  const w = actingAt(32, 208.13), vowel = actingAt(32, 208.21);
  assert.ok(w.round > .45 && w.jaw < .25, 'small ring on W');
  assert.ok(vowel.wide > vowel.round && vowel.jaw > w.jaw+.15, 'release into ee');
});

test('the P at the end of “ship” opens briefly, then settles before “to”', async () => {
  const { auditionLine } = await import('../../js/voidbound/delivery.mjs');
  const track = require('../../assets/voidbound/opening-performances.json')['shipyard-3'];
  const at = auditionLine('hana', 'shipyard-3', track.duration, track);
  assert.ok(at(6.74).jaw < .02, 'lips meet before the burst');
  assert.ok(at(6.83).jaw > .06, 'the air escapes');
  assert.ok(at(6.91).jaw < .07, 'no extra syllable in the gap');
  assert.ok(at(7.09).jaw > .15, 'ready to say “to”');
});

test('the P of “power” releases air before the vowel in Dead Air', async () => {
  const at = await portrait('two-cameras-3');
  // The release is at 1.02 s and voicing begins at 1.17 s in this take.
  assert.ok(at(.99).jaw < .02 && at(.99).compression > .9, 'closed before the burst');
  assert.ok(at(1.07).jaw > .1, 'parted for the escaping air');
  assert.ok(at(1.19).jaw > .35, 'open on the vowel');
});

test('Mara releases the P and B sounds in Dead Air as the air escapes', async () => {
  const theory = await portrait('theories-1');
  const camera = await portrait('buoy-away-0');
  // These are the bursts in the recordings. The following vowel or liquid
  // starts later, after a brief rush of air through the open lips.
  for (const [word, at, burst] of [
    ['power', theory, 1.350], ['planet', theory, 1.975],
    ['plugged', theory, 3.660], ['brand-new', camera, 2.635],
  ]) {
    const held = at(burst-.03);
    assert.ok(held.jaw < .02 && held.compression > .9, 'lips meet on '+word);
    assert.ok(at(burst+.04).jaw > .10, 'lips still closed after the burst in '+word);
  }
});

test('Mara keeps one lip seal through consecutive consonants in all three films', async () => {
  const { actingAt } = await acting;
  for (const [word, at, contact, burst] of [
    ['jump', await portrait('air-loss-0'), .46, .530],
    ['I’m bringing', await portrait('kite-1'), .21, .295],
    ['somebody', await portrait('theories-1'), .28, .335],
    ['soap bubble', t => actingAt(7,t), 58.46, 58.582],
    ['somebody did', t => actingAt(9,t), 65.74, 65.844],
  ]) {
    for (let t = contact; t < burst; t += 1/60) {
      assert.ok(at(t).jaw < .02, 'extra opening in '+word+' at '+t.toFixed(3));
    }
    const released = at(burst+.04);
    assert.ok(released.jaw > .04 && released.compression < .55, 'late release in '+word);
  }
});

test('Mara takes the recorded breaths between phrases in her report', async () => {
  const report = await portrait('air-loss-0');
  const answer = await portrait('air-loss-2');
  for (const [word, at, rest, intake] of [
    ['breaker', report, 1.67, 1.81], ['No', answer, .68, .85], ['yesterday', answer, 2.46, 2.60],
  ]) {
    assert.ok(at(rest).jaw < .04, 'missing rest after '+word);
    const breath = at(intake);
    assert.ok(breath.jaw > .08 && breath.jaw < .18 && breath.mandible > .035,
      'expected a small opening on the breath after '+word);
  }
  assert.ok(report(2.06).round > .5, 'the lips gather for “we”');
  assert.ok(answer(2.925).jaw > .25, 'the vowel of “I” opens further than the breath');
});

test('Malik releases both ends of “probe” before the pause in “Probe away”', async () => {
  const at = await portrait('buoy-away-1');
  // Audible bursts at .070 and .605 s. The second comes well before
  // the silence marker at .900 s, with a short voiced tail.
  assert.ok(at(.04).jaw < .02 && at(.11).jaw > .1, 'release the initial P into R');
  assert.ok(at(.575).jaw < .02 && at(.575).compression > .9, 'seal the B');
  assert.ok(at(.665).jaw > .08 && at(.665).compression < .3, 'let the B escape');
  assert.ok(at(.80).jaw < .06 && at(.80).compression < .2, 'rest without pressing the lips together again');
  assert.ok(at(1.16).round > .6, 'round the W of “away”');
});

test('Malik holds lip contact until each recorded P or B bursts', async () => {
  const { actingAt } = await acting;
  const theory = await portrait('theories-2');
  for (const [word, at, burst] of [
    ['jumping', await portrait('crossing-2'), 2.450],
    ['parking', await portrait('arrival-dark-2'), 1.500],
    ['complete', await portrait('cabins-open-1'), .685],
    ['but', await portrait('all-clear-1'), 1.405],
    ['repaired', await portrait('far-from-home-1'), 1.295],
    ['plates', await portrait('plates-1'), .585],
    ['primes', theory, 1.685], ['somebody', theory, 2.895],
    ['soap bubbles', t => actingAt(8,t), 64.270],
  ]) {
    const held = at(burst-.03), released = at(burst+.04);
    assert.ok(held.jaw < .02 && held.compression > .85, 'missing seal in '+word);
    assert.ok(released.jaw > .10 && released.compression < .55, 'late release in '+word);
  }
});

test('Malik inhales quietly after “them” and “identical” while reporting the plates', async () => {
  const at = await portrait('plates-1');
  assert.ok(at(3.01).jaw < .02, 'the M still closes');
  for (const [peak, vowel] of [[3.12,3.38],[4.21,4.52]]) {
    const gap = at(peak).jaw;
    assert.ok(gap > .06 && gap < .13, 'a small breath at '+peak);
    assert.ok(at(vowel).jaw > gap+.15, 'the next syllable opens further');
  }
});

test('the Captain releases “jump” before closing again for “Malik”', async () => {
  const at = await portrait('crossing-1');
  assert.ok(at(1.625).jaw < .02, 'M and P share a seal');
  assert.ok(at(1.70).jaw > .045, 'air escapes after the P');
  assert.ok(at(1.90).jaw < .03, 'the M stays closed until just before the vowel');
  assert.ok(at(1.965).jaw > .15, 'the vowel opens the mouth');
});

test('Sophia and the Captain each release the B of “probe” with the recording', async () => {
  const sophia = await portrait('two-cameras-0');
  assert.ok(sophia(1.465).jaw < .02 && sophia(1.52).jaw > .035, 'B before the pause');
  assert.ok(sophia(1.64).jaw < .06, 'lips settle into silence');
  const captain = await portrait('past-the-rings-1');
  assert.ok(captain(.86).jaw < .02 && captain(.94).jaw > .10, 'initial P');
  assert.ok(captain(1.36).jaw < .02 && captain(1.42).jaw > .045, 'B before “is”');
});

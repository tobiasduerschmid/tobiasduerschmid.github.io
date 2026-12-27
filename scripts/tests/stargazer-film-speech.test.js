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

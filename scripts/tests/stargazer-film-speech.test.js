const { test } = require('node:test');
const assert = require('node:assert/strict');

const lipSeals = new Set(['P.', 'B.', 'M']);

test('a breath that extends into the gap after a line keeps its timing', async () => {
  const { readSounds } = await import('../../js/face-engine/spoken-mouth.mjs');
  const sheet = '0AO 450SIL 490IN 720SIL';
  for (const [lineEnd, silenceEnd] of [[10.5, 10.72], [10.72, 10.72], [10.9, 10.9]]) {
    const [, , breath, silence] = readSounds(sheet, 10, lineEnd);
    assert.equal(breath.end, 10.72);
    assert.equal(silence.at, breath.end);
    assert.equal(silence.end, silenceEnd);
  }
});

async function audition(clip) {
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

async function loadFilms() {
  const { actingAt } = await import('../../js/voidbound/cold-plates-acting.mjs');
  const { lines } = await import('../../js/voidbound/cold-plates-lines.mjs');
  const { readSounds } = await import('../../js/face-engine/spoken-mouth.mjs');
  const films = new Map();

  // Word marks round to centiseconds, sound marks to milliseconds. Restrict
  // each lookup to its word so a missing cue cannot silently match a later one.
  // The interval before the first word contains the initial breath or laugh.
  function add(name, [, words, sheet], start, end, pose) {
    const sounds = readSounds(sheet,start,end);
    const starts = Object.values(words).sort((a,b) => a-b);
    function mark(word, code) {
      const from = word === null ? -Infinity : words[word];
      const until = starts.find(t => t > from) ?? Infinity;
      const found = sounds.find(({ at, sound }) => {
        const time = Math.round((at-start)*1000);
        return code === sound && time >= from*10-5 && time < until*10-5;
      });
      assert.ok(found, name+' missing '+code+' at '+(word ?? 'the start'));
      return found;
    }
    function sample(word, code, fraction = .5) {
      const { at, end } = mark(word,code);
      return pose(at+(end-at)*fraction);
    }
    films.set(name,{ name, words, sounds, pose, mark, sample });
  }

  for (const { n, begins, lasts, spokenFor = lasts, cue } of lines) {
    add(n,cue,begins,begins+spokenFor,t => actingAt(n,t));
  }

  const { prologue, interludes } = await import('../../js/voidbound/narrative.mjs');
  const { filmPortraits, performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const { readings } = await import('../../js/voidbound/film-readings.mjs');
  for (const shot of [...prologue,...interludes['dead-air']]) {
    for (const cut of filmPortraits(shot)) {
      for (const { clip, start, end } of cut.lines) {
        add(clip,readings[clip],start,end,t => performanceAt(shot,cut,t));
      }
    }
  }
  return films;
}

const films = loadFilms();

async function take(id) {
  const line = (await films).get(id);
  assert.ok(line, 'missing on-screen take for '+id);
  return line;
}

test('lips meet for every recorded P, B or M without swallowing the preceding vowel', async () => {
  for (const { name, sounds, pose } of (await films).values()) {
    for (const [i, { at, end, sound }] of sounds.entries()) {
      if (!lipSeals.has(sound)) continue;
      const where = name+' at '+at.toFixed(3)+' s on '+sound;
      assert.ok(pose((at+end)/2).jaw < .02, 'missing lip contact for '+where);
      const before = sounds[i-1];
      if (before && /^[AEIOU][A-Z]$/.test(before.sound) && before.sound !== 'IN' && at-before.at >= .045) {
        // A sub-frame P in “Captain” starts closing early. Consecutive
        // sounds such as the two Ms in “same moment” share a longer seal.
        const brief = end-at < 1/30 && !lipSeals.has(sounds[i+1]?.sound);
        const lead = brief ? 1/30 : 1/60;
        assert.ok(pose(at-lead).jaw > .04, 'closed during '+before.sound+' before '+where);
      }
    }
  }
});

test('all three films build and release lip pressure without a one-frame pinch', async () => {
  for (const { name, sounds, pose } of (await films).values()) {
    for (const { at, end, sound } of sounds) {
      if (!lipSeals.has(sound)) continue;
      assert.ok(pose((at+end)/2).compression > .9, name+' has no pressure on '+sound+' at '+at);
      let previous = pose(at-.1).compression;
      for (let t = at-.1+1/60; t < end+.1; t += 1/60) {
        const pressure = pose(t).compression;
        assert.ok(Math.abs(pressure-previous) < .25, name+' pinches on '+sound+' at '+t.toFixed(3));
        previous = pressure;
      }
    }
  }
});

test('the Captain prepares the TH behind closed lips in “keep the light”', async () => {
  const { sample } = await take(33);
  assert.ok(sample('keep','P.').jaw < .02, 'P is sealed');
  const th = sample('the','DH');
  assert.ok(th.jaw > .08 && th.tongue > .75, 'the tongue is between the teeth on release');
  assert.ok(sample('light','L').tongue < .67, 'the tongue has withdrawn behind the teeth');
});

test('Sophia ends “come” quietly and releases “them” only once into “and look”', async () => {
  const come = await take(14), them = await take(27);
  const end = come.mark('come','M').end;
  for (let frame = 0; frame <= 12; frame++) {
    const time = end+frame/60;
    assert.ok(come.pose(time).jaw < .07, 'mouth opens again at '+time.toFixed(3));
  }
  const m = them.mark('them','M'), and = them.mark('and','AE');
  let open = false;
  for (let t = m.at; t < and.at; t += 1/60) {
    const jaw = them.pose(t).jaw;
    if (t < and.at-.30) assert.ok(jaw < .07, 'lips rest after the M at '+t.toFixed(3));
    if (open) assert.ok(jaw > .07, 'lips close again before “and”');
    if (jaw > .12) open = true;
  }
  assert.ok(open && them.sample('and','AE').jaw > .25, 'the lips part for “and”');
  assert.ok(them.sample('look','IN').jaw > .14, 'lips stay apart on the breath after “look”');
});

test('Sophia exhales softly after “Nearly all of them?”', async () => {
  const { sample } = await take(18);
  assert.ok(sample('them','M').jaw < .02, 'lips stay closed on the M');
  const exhale = sample('them','OUT').jaw;
  assert.ok(exhale > .15 && exhale < .5, 'the breath does not read as another vowel');
});

test('Sophia and Malik smile through each laugh and draw breath before speaking again', async () => {
  const sophia = await take(42), malik = await take(8);
  for (const [line, word, count] of [[sophia,'me',4], [malik,null,2]]) {
    const laughs = line.sounds.filter(({ sound }) => sound === 'HA');
    assert.equal(laughs.length,count,'recorded laughs in line '+line.name);
    for (const { at, end } of laughs) {
      const smile = line.pose((at+end)/2);
      assert.ok(smile.wide > .6 && smile.jaw > .45, 'smiling laugh at '+at);
    }
    assert.ok(line.sample(word,'IN').jaw > .6, 'deep breath after laughing in line '+line.name);
  }
  assert.ok(sophia.sample('not','AA').jaw > .6, 'open vowel of “Not”');
  const you = malik.sample('you','Y');
  assert.ok(you.round > .6 && you.jaw < .3, 'a small rounded opening for “You”');
});

test('the Captain sighs before rounding “No” in Cold Plates', async () => {
  const { sample } = await take(44);
  const sigh = sample(null,'OUT');
  assert.ok(sigh.jaw > .08 && sigh.jaw < .2 && sigh.round < .1, 'relaxed lips during the sigh');
  assert.ok(sample('no','OW',.2).jaw > .5, 'open vowel');
  const ending = sample('no','OW',.7);
  assert.ok(ending.round > .75 && ending.jaw < .4, 'the lips gather at the end of “No”');
});

test('Sophia rounds the W of “we” before spreading her lips for the vowel', async () => {
  const { sample } = await take(32);
  const w = sample('we','W'), vowel = sample('we','IY');
  assert.ok(w.round > .45 && w.jaw < .25, 'small ring on W');
  assert.ok(vowel.wide > vowel.round && vowel.jaw > w.jaw+.15, 'release into ee');
});

test('Sophia releases the P of “ship” directly into “to” in the opening film', async () => {
  const { sample, pose, mark } = await take('shipyard-3');
  const seal = sample('ship','P.');
  assert.ok(seal.jaw < .02 && seal.compression > .9, 'lips meet before the burst');
  const burst = mark('ship','P').at;
  assert.ok(pose(burst+.03).jaw > .1, 'the air escapes');
  // Only the first “to” has a word mark. This one follows “ship”.
  assert.ok(mark('ship','AH').at-burst < .15 && sample('ship','AH').jaw > .35, 'no pause before “to”');
});

test('in the original audition the P of “ship” opens briefly, then settles before “to”', async () => {
  const { auditionLine } = await import('../../js/voidbound/delivery.mjs');
  const track = require('../../assets/voidbound/opening-performances.json')['shipyard-3'];
  const at = auditionLine('hana', 'shipyard-3', track.duration, track);
  assert.ok(at(6.74).jaw < .02, 'lips meet before the burst');
  assert.ok(at(6.83).jaw > .06, 'the air escapes');
  assert.ok(at(6.91).jaw < .07, 'no extra syllable in the gap');
  assert.ok(at(7.09).jaw > .15, 'ready to say “to”');
});

test('the P of “power” releases air before the vowel in Dead Air', async () => {
  const { sample } = await take('two-cameras-3');
  const held = sample('power','P.');
  assert.ok(held.jaw < .02 && held.compression > .9, 'closed before the burst');
  assert.ok(sample('power','P').jaw > .1, 'parted for the escaping air');
  assert.ok(sample('power','AW').jaw > .35, 'open on the vowel');
});

test('Mara releases the P and B sounds in Dead Air as the air escapes', async () => {
  const theory = await take('theories-1'), camera = await take('buoy-away-0');
  for (const [word, line, sound] of [
    ['power', theory, 'P'], ['planet', theory, 'P'],
    ['plugged', theory, 'P'], ['brand', camera, 'B'],
  ]) {
    const burst = line.mark(word,sound).at;
    const held = line.pose(burst-.03);
    assert.ok(held.jaw < .02 && held.compression > .9, 'lips meet on '+word);
    assert.ok(line.pose(burst+.04).jaw > .10, 'lips still closed after the burst in '+word);
  }
});

test('Mara keeps one lip seal through consecutive consonants in all three films', async () => {
  for (const [id, word, first, nextWord, last] of [
    ['air-loss-0', 'jump', 'M', 'jump', 'P'],
    ['kite-1', "i'm", 'M', 'bringing', 'B'],
    ['theories-1', 'somebody', 'M', 'somebody', 'B'],
    [7, 'soap', 'P.', 'bubble', 'B'],
    [9, 'somebody', 'M', 'somebody', 'B'],
  ]) {
    const { pose, mark } = await take(id);
    const contact = mark(word, first).at, burst = mark(nextWord, last).at;
    assert.ok(burst > contact, 'missing consecutive contacts in '+id);
    for (let t = contact; t < burst; t += 1/60) {
      assert.ok(pose(t).jaw < .02, 'extra opening in '+word+' at '+t.toFixed(3));
    }
    const released = pose(burst+.04);
    assert.ok(released.jaw > .04 && released.compression < .55, 'late release in '+word);
  }
});

test('Mara exhales and draws breath between phrases in her report', async () => {
  const report = await take('air-loss-0'), answer = await take('air-loss-2');
  for (const [word, line] of [['breaker', report], ['no', answer]]) {
    const exhale = line.sample(word,'OUT').jaw, breath = line.sample(word,'IN');
    assert.ok(exhale > .1 && exhale < .25, 'small opening after '+word);
    assert.ok(breath.jaw > exhale+.09 && breath.jaw < .43 && breath.mandible > .2,
      'deeper intake after '+word);
  }
  assert.ok(report.pose(report.mark('we','W').at-.03).round > .65, 'the lips gather for “we”');
  // The shorter break after “yesterday” has an intake but no audible exhale.
  const rest = answer.sample('yesterday','SIL'), breath = answer.sample('yesterday','IN');
  assert.ok(breath.jaw > rest.jaw+.09 && breath.mandible > .2, 'inhale after “yesterday”');
  const vowel = answer.sample('i','AY',0);
  assert.ok(vowel.jaw > breath.jaw+.1 && vowel.jaw > .5, 'open further into “I”');
});

test('Mara rests before taking the smaller breaths in the original audition', async () => {
  const report = await audition('air-loss-0');
  const answer = await audition('air-loss-2');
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

test('Malik connects the final B of “probe” to “away” in Dead Air', async () => {
  const { sample, mark, pose } = await take('buoy-away-1');
  assert.ok(sample('probe','P.').jaw < .02 && sample('probe','P').jaw > .1, 'release the initial P into R');
  const b = sample('probe','B.');
  assert.ok(b.jaw < .02 && b.compression > .9, 'seal the B');
  const release = mark('probe','B').at, w = mark('away','W');
  assert.ok(w.at-release < .2,'no pause before “away”');
  const opening = pose(release+.05);
  assert.ok(opening.jaw > .08 && opening.compression < .3, 'let the B escape');
  for (let t = release+.06; t < w.end; t += 1/60) {
    assert.ok(pose(t).jaw > .08 && pose(t).compression < .2, 'no second seal at '+t);
  }
  assert.ok(sample('away','W').round > .8, 'round the W of “away”');
  assert.ok(sample('away','EY',.25).jaw > .6, 'release into the stressed vowel');
});

test('Malik releases both ends of “probe” before the pause in the original audition', async () => {
  const at = await audition('buoy-away-1');
  // Audible bursts at .070 and .605 s. The second comes well before
  // the silence marker at .900 s, with a short voiced tail.
  assert.ok(at(.04).jaw < .02 && at(.11).jaw > .1, 'release the initial P into R');
  assert.ok(at(.575).jaw < .02 && at(.575).compression > .9, 'seal the B');
  assert.ok(at(.665).jaw > .08 && at(.665).compression < .3, 'let the B escape');
  assert.ok(at(.80).jaw < .06 && at(.80).compression < .2, 'rest without pressing the lips together again');
  assert.ok(at(1.16).round > .6, 'round the W of “away”');
});

test('Malik holds lip contact until each recorded P or B bursts', async () => {
  for (const [id, word, sound] of [
    ['crossing-2', 'jumping', 'P'],
    ['arrival-dark-2', 'parking', 'P'],
    ['cabins-open-1', 'complete', 'P'],
    ['all-clear-1', 'but', 'B'],
    ['far-from-home-1', 'repaired', 'P'],
    ['plates-1', 'plates', 'P'],
    ['theories-2', 'primes', 'P'],
    ['theories-2', 'somebody', 'B'],
    [8, 'bubbles', 'B'],
  ]) {
    const { pose, mark } = await take(id);
    const burst = mark(word,sound).at;
    const held = pose(burst-.03), released = pose(burst+.04);
    assert.ok(held.jaw < .02 && held.compression > .85, 'missing seal in '+word);
    assert.ok(released.jaw > .10 && released.compression < .55, 'late release in '+word);
  }
});

test('Malik inhales between “them”, “identical” and “all”', async () => {
  const { sample } = await take('plates-1');
  assert.ok(sample('them','M').jaw < .02, 'the M still closes');
  const gap = sample('them','SIL').jaw;
  assert.ok(gap > .06 && gap < .13, 'a small opening after the M');
  for (const [word, next, sound] of [['them','identical','AY'], ['identical','all','AO']]) {
    const intake = sample(word,'IN'), vowel = sample(next,sound,.25);
    assert.ok(intake.jaw > .15 && intake.jaw < .4, 'small intake after '+word);
    assert.ok(vowel.jaw > intake.jaw+.15, 'vowel opens further on '+next);
  }
  assert.ok(sample('all','AO',.25).round > .6, 'rounded vowel of “all”');
});

test('Malik inhales quietly after “them” and “identical” in the original audition', async () => {
  const at = await audition('plates-1');
  assert.ok(at(3.01).jaw < .02, 'the M still closes');
  for (const [peak, vowel] of [[3.12,3.38],[4.21,4.52]]) {
    const gap = at(peak).jaw;
    assert.ok(gap > .06 && gap < .13, 'a small breath at '+peak);
    assert.ok(at(vowel).jaw > gap+.15, 'the next syllable opens further');
  }
});

test('the Captain releases “jump” before closing again for “Malik”', async () => {
  const { sample, pose, mark } = await take('crossing-1');
  const burst = mark('jump','P').at;
  for (let t = mark('jump','M').at; t < burst; t += 1/60) {
    assert.ok(pose(t).jaw < .02, 'M and P share a seal');
  }
  assert.ok(pose(burst+.04).jaw > .045, 'air escapes after the P');
  assert.ok(sample('malik','M').jaw < .03, 'the M stays closed until just before the vowel');
  assert.ok(sample('malik','AH').jaw > .15, 'the vowel opens the mouth');
});

test('Sophia and the Captain hold the long “ee” every time they say “Malik”', async () => {
  const mentions = [...(await films).values()].filter(line => Object.hasOwn(line.words,'malik'));
  assert.equal(mentions.length,5,'three mentions in the opening and two in Cold Plates');
  for (const { name:id, sample, mark, pose } of mentions) {
    assert.ok(sample('malik','M').jaw < .02, 'missing M in '+id);
    const { at, end } = mark('malik','IY');
    assert.ok(end-at >= .12, 'shortened ee in '+id);
    for (let t = at+.025; t <= end-.025; t += 1/60) {
      const vowel = pose(t);
      assert.ok(vowel.wide > .55 && vowel.round < .1 && vowel.jaw > .3, 'lost ee in '+id+' at '+t.toFixed(3));
    }
  }
});

test('Sophia and the Captain each release the B of “probe” with the recording', async () => {
  const sophia = await take('two-cameras-0'), captain = await take('past-the-rings-1');
  for (const line of [sophia,captain]) {
    const burst = line.mark('probe','B').at;
    assert.ok(line.sample('probe','B.').jaw < .02 && line.pose(burst+.04).jaw > .045, 'B in '+line.name);
  }
  const pause = sophia.sample('probe','SIL').jaw;
  assert.ok(pause > .1 && pause < .3, 'small gap before “it”');
  assert.ok(sophia.sample('it','IH').jaw > pause+.15, 'wider on the following vowel');
  assert.ok(captain.sample('probe','P.').jaw < .02 && captain.sample('probe','P').jaw > .10, 'initial P');
});

test('in the original auditions Sophia pauses after “probe” and the Captain continues', async () => {
  const sophia = await audition('two-cameras-0');
  assert.ok(sophia(1.465).jaw < .02 && sophia(1.52).jaw > .035, 'B before the pause');
  assert.ok(sophia(1.64).jaw < .06, 'lips settle into silence');
  const captain = await audition('past-the-rings-1');
  assert.ok(captain(.86).jaw < .02 && captain(.94).jaw > .10, 'initial P');
  assert.ok(captain(1.36).jaw < .02 && captain(1.42).jaw > .045, 'B before “is”');
});

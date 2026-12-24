// What a mouth does for each sound, in every line that somebody says on camera
// and in every interview, after acting, smile and breath are on the face.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const bundle = {
  ...require('../../assets/voidbound/opening-cutaways.json'),
  ...require('../../assets/voidbound/opening-performances.json'),
};

// Recorded crew lines whose face track is still to be painted: their sounds are checked once their track exists.
const { clips: awaited } = require('../../js/voidbound/awaited-face-tracks.json');
const trackOf = clip => require('node:path').join(__dirname, '../../assets/voidbound/metahuman', clip + '.json');

const vowel = /^[AEIOU]/;
const closing = new Set(['P','B','M']);
// Air has to leave between the lips. The tongue stops it in T, D, N, K, G and NG.
const airy = sound => vowel.test(sound) || /^(S|Z|SH|ZH|F|V|TH|DH|HH|L|R|W|Y)$/.test(sound);
const picture = 1/60;

function soundsOf(track, end) {
  const phones = track.split(' ').map(key => ({ at:parseInt(key,10)/100, sound:key.replace(/^\d+/,'') }));
  return phones.map((phone,i) => ({ ...phone, end:Math.min(end,phones[i+1]?.at ?? end),
    before:phones[i-1]?.sound ?? 'SIL', after:phones[i+1]?.sound ?? 'SIL' }))
    .filter(({ at, end:until, sound }) => until > at && !/^S(IL|P)$/.test(sound));
}

// Every recording as { clip, face, sounds, at(seconds) => pose }, where `face` is the
// profile of whoever speaks.
let recordings;
async function everyLine() {
  if (recordings) return recordings;
  const { auditionLine } = await import('../../js/voidbound/delivery.mjs');
  const { portraitCuts, openingTracks, performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const { prologue, laterShots } = await import('../../js/voidbound/narrative.mjs');
  const { faces } = await import('../../js/voidbound/crew-geometry.mjs');
  const { actorKey } = await import('../../js/voidbound/crew-cast.mjs');
  const cues = await import('../../js/voidbound/speech-cues.mjs');
  const { recordings:catalog } = await import('../tools/voidbound-audition/catalog.mjs');
  const lines = [];
  const add = (clip, person, track, end, at) => lines.push({ clip, face:faces[actorKey(person)], at, sounds:soundsOf(track,end) });
  for (const [clip,[track]] of Object.entries(cues.performances)) {
    if (awaited.includes(clip)) continue;
    const take = require('../../assets/voidbound/metahuman/'+clip+'.json');
    add(clip,catalog.get(clip).person,track,take.duration,auditionLine(catalog.get(clip).person,clip,take.duration,take));
  }
  for (const shot of [...prologue,...laterShots].filter(({ lines }) => lines)) {
    for (const cut of portraitCuts(shot,openingTracks(shot,bundle))) {
      for (const line of cut.lines ?? []) {
        add(line.clip,cut.person,cues.openingPerformances[line.clip][0],line.end-line.start,t => performanceAt(shot,cut,line.start+t));
      }
    }
  }
  assert.ok(lines.length > 90,'only '+lines.length+' recordings');
  return recordings = lines;
}

// The list of awaited tracks says the truth: every recorded crew line has its track or is listed, a listed line has no
// track yet, and only recorded lines are listed.
test('every recorded crew line has its face track or is listed as awaiting one, and the list holds nothing else', async () => {
  const { existsSync } = require('node:fs');
  const { performances } = await import('../../js/voidbound/speech-cues.mjs');
  const recorded = Object.keys(performances);
  const problems = [
    ...recorded.filter(clip => !existsSync(trackOf(clip)) && !awaited.includes(clip))
      .map(clip => `${clip} has no face track and is not in js/voidbound/awaited-face-tracks.json`),
    ...awaited.filter(clip => existsSync(trackOf(clip)))
      .map(clip => `${clip} has its face track now: remove it from js/voidbound/awaited-face-tracks.json`),
    ...awaited.filter(clip => !recorded.includes(clip))
      .map(clip => `${clip} is listed as awaiting a face track but is not a recorded crew line`),
  ];
  assert.deepEqual(problems, []);
});

// Where a rule is broken, as readable places.
async function broken(applies, holds) {
  const places = [];
  let checked = 0;
  for (const { clip, sounds, at } of await everyLine()) {
    for (const sound of sounds) {
      if (!applies(sound)) continue;
      checked++;
      if (!holds(sound,at)) places.push(`${sound.sound} in ${clip} at ${sound.at}`);
    }
  }
  assert.ok(checked > 50,'only '+checked+' sounds');
  return places;
}

// The distance between the lips in the middle of the mouth, in millimetres, as the vertex shader opens it.
const ramp = (from, to, x) => { const u = Math.min(1,Math.max(0,(x-from)/(to-from))); return u*u*(3-2*u); };
const scales = new Map();
function lipDistance(face, { jaw, round, depress, dental, funnel, compression }) {
  if (!scales.has(face)) scales.set(face,Math.hypot(...face.model.geometry(true).axes.slice(0,3)));
  const sealing = compression*(1-ramp(.04,.34,jaw));
  const units = face.clearance*jaw*(1+face.separation*(1-jaw)*(1-sealing))
    +2.3*depress*(1-dental)*ramp(.02,.33,jaw)+4.9*round*ramp(.01,.39,jaw)+2.3*funnel*jaw;
  return units*(1-.26*dental)/scales.get(face);
}

const together = face => face.jaw < .045;
const middle = ({ at, end }) => (at+end)/2;
const during = ({ at, end }, face, key) => {
  let most = 0;
  for (let t = at; t <= end; t += picture/2) most = Math.max(most,face(t)[key]);
  return most;
};

test('the lips touch on every P, B and M that is spoken, long enough to see', async () => {
  const short = [];
  for (const { clip, face, sounds, at } of await everyLine()) {
    for (const { sound, at:from, end } of sounds) {
      if (!closing.has(sound)) continue;
      let longest = 0, run = 0;
      for (let t = from-.06; t <= end+.04; t += picture/4) {
        run = lipDistance(face,at(t)) <= .25 ? run+picture/4 : 0;
        longest = Math.max(longest,run);
      }
      if (longest < 2*picture-1e-9) short.push(`${sound} in ${clip} at ${from}`);
    }
  }
  assert.deepEqual(short,[]);
});

test('nothing that needs air is said with closed lips', async () => {
  // In less than .05 s a mouth only shows a hint of the sound.
  assert.deepEqual(await broken(({ sound, at, end }) => airy(sound) && end-at >= .05,
    (sound,face) => !together(face(middle(sound)))),[]);
});

test('Malik and Mara open their mouths as far as their lines are loud', async () => {
  const lines = await everyLine();
  const { faces } = await import('../../js/voidbound/crew-geometry.mjs');
  const middleOf = values => values.toSorted((a,b) => a-b)[values.length>>1];
  // How far apart the lips get on the open vowels of some lines, in millimetres.
  const opening = chosen => middleOf(lines.filter(chosen).flatMap(({ face, sounds, at }) =>
    sounds.filter(({ sound, at:from, end }) => /^(AA|AE|AH|AO|AW|AY|EH|ER|EY)$/.test(sound) && end-from >= .06)
      .map(({ at:from, end }) => {
        let widest = 0;
        for (let t = from; t <= end; t += picture/2) widest = Math.max(widest,lipDistance(face,at(t)));
        return widest;
      })));
  const told = opening(({ clip, face }) => face === faces.hana && /^(lost|shipyard|preface)-/.test(clip));
  // The same distance shows less between full lips, so Malik needs more of it than
  // Sophia. An emergency is called out louder than a report from a calm bridge.
  for (const [clip,share] of [['distress-0',1.4],['crossing-2',1.4],['arrival-dark-2',1.6],['arrival-dark-0',1.75],
    ['charter-0',1.4],['kite-0',1.15],['kite-1',1.4]]) {
    const wide = opening(line => line.clip === clip);
    assert.ok(wide >= share*told,`${clip}: the lips part by ${wide.toFixed(1)} mm, Sophia’s by ${told.toFixed(1)} mm`);
    assert.ok(wide <= 13,`${clip}: the mouth gapes by ${wide.toFixed(1)} mm`);
  }
});

test('W and UW purse the lips, whatever vowel comes next', async () => {
  // A quick “you” is hardly more than a hint.
  assert.deepEqual(await broken(({ sound, at, end }) => /^(W|UW)$/.test(sound) && end-at >= .06,
    (sound,face) => during(sound,face,'round') >= .5 && face(sound.at+.02).jaw < .4),[]);
});

test('the tongue is up behind the teeth for T, D, N and L', async () => {
  assert.deepEqual(await broken(({ sound, at, end, before, after }) => /^[TDNL]$/.test(sound) && end-at >= .05
    && !closing.has(before) && !closing.has(after),
    // Behind lips that close for a later sound nobody sees it.
    (sound,face) => during(sound,face,'tongue') > .4 || together(face(sound.end))),[]);
});

test('the teeth come together for SH, CH and JH', async () => {
  assert.deepEqual(await broken(({ sound, at, end }) => /^(SH|ZH|CH|JH)$/.test(sound) && end-at >= .05,
    (sound,face) => face(middle(sound)).jaw < .35),[]);
});

test('after a silence the mouth opens with the voice, not before it', async () => {
  // The silences come from the sounds themselves, whatever the script calls them.
  const early = [];
  let checked = 0;
  for (const { clip, face, sounds, at } of await everyLine()) {
    for (const [i,sound] of sounds.entries()) {
      const last = sounds[i-1];
      if (!last || sound.at-last.end < .08 || !vowel.test(sound.sound)) continue;
      checked++;
      const before = lipDistance(face,at(sound.at-.04));
      let widest = 0;
      for (let t = sound.at; t <= sound.end; t += picture/2) widest = Math.max(widest,lipDistance(face,at(t)));
      if (before > Math.max(4,.85*widest)) early.push(`${sound.sound} in ${clip} at ${sound.at}: ${before.toFixed(1)} mm before, ${widest.toFixed(1)} mm in the vowel`);
    }
  }
  assert.ok(checked > 40,'only '+checked+' vowels after a silence');
  assert.deepEqual(early,[]);
});

test('“Malik” is said the way the crew says it', async () => {
  const { performances, openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const named = Object.entries({ ...performances, ...openingPerformances }).filter(([,[,words]]) => 'malik' in words);
  assert.ok(named.length > 2);
  for (const [clip,[track,words]] of named) {
    const sounds = track.split(' '), first = sounds.findIndex(key => parseInt(key,10) === words.malik);
    assert.equal(sounds.slice(first,first+5).map(key => key.replace(/^\d+/,'')).join(' '),'M AH L IY K',clip);
  }
});

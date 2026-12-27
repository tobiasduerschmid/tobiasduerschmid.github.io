const { test } = require('node:test');
const assert = require('node:assert/strict');

async function line(person, clip, solved=true) {
  const { auditionLine } = await import('../../js/voidbound/delivery.mjs');
  const track = require('../../assets/voidbound/metahuman/'+clip+'.json');
  return auditionLine(person, clip, track.duration, solved ? track : null);
}

test('a short vowel keeps the lips apart until the next stop', async () => {
  const { performances } = await import('../../js/voidbound/speech-cues.mjs');
  for (const solved of [true, false]) {
    for (const [clip, word] of [['bridge-0','made'], ['timings','beacon']]) {
      const at = await line('engineer', clip, solved);
      const stop = performances[clip][1][word]/100;
      const vowel = [ .03, .04, .05, .06 ].map(dt => at(stop-dt).jaw);
      assert.ok(Math.max(...vowel) > .11, clip+' vowel before '+word);
      assert.ok(at(stop).jaw < .03, clip+' seal on '+word);
    }
  }
});

test('Mara’s concentration shifts to concern for the people in the collar', async () => {
  const { performances } = await import('../../js/voidbound/speech-cues.mjs');
  const clip = 'intro-3-engineer';
  const words = performances[clip][1];
  for (const solved of [true, false]) {
    const at = await line('engineer', clip, solved);
    const counting = at(words.processor/100+.25);
    const worried = at(words.everyone/100+.25);
    assert.ok(worried.inner > counting.inner+.25, 'lift the inner brows on “everyone”');
    assert.ok(worried.smile < 0, 'the appeal stays serious');
  }
});

test('the chin enters the first vowel without jolting from rest', async () => {
  const at = await line('engineer', 'archive');
  const frames = Array.from({length:14}, (_,i) => at(i/60));
  assert.equal(frames[0].mandible, 0);
  assert.ok(frames[7].jaw > .35 && frames[7].mandible > .3, 'open on “our”');
  for (const key of ['mandible', 'forward']) {
    for (let i=1; i<frames.length; i++) {
      assert.ok(Math.abs(frames[i][key]-frames[i-1][key]) < .13, key+' snapped at frame '+i);
    }
  }
});

test('Sophia and Mara build pressure through lip contact without a one-frame pinch', async () => {
  const { auditionLine } = await import('../../js/voidbound/delivery.mjs');
  const discovery = require('../../assets/voidbound/opening-performances.json')['lost-2'];
  const drill = require('../../assets/voidbound/metahuman/drill.json');
  for (const [speaker,clip,track] of [['hana','lost-2',discovery],['engineer','drill',drill]]) {
    const at = auditionLine(speaker,clip,track.duration,track);
    let previous = at(0), contact = false, peak = 0;
    for (let n=1; n<track.duration*60; n++) {
      const face = at(n/60);
      contact ||= face.compression>.94 && face.jaw<.001 && face.mandible>.1;
      peak = Math.max(peak,Math.abs(face.compression-previous.compression));
      previous = face;
    }
    assert.ok(contact,clip+' still seals over a lowered jaw');
    assert.ok(peak<.25,clip+' traversed a quarter of the pressure range in one frame');
  }
});

test('Sophia keeps jaw travel for the vowel after the P in “patterns”', async () => {
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { auditionLine } = await import('../../js/voidbound/delivery.mjs');
  const clip = 'lost-2';
  const track = require('../../assets/voidbound/opening-performances.json')[clip];
  const [phones, words] = openingPerformances[clip];
  const at = auditionLine('hana', clip, track.duration, track);
  const vowel = parseInt(phones.split(' ').find(key => key.endsWith('AE') && parseInt(key,10)>words.patterns),10)/100;
  // The aspirated P in this take bursts at 2.665 s. The aligner counts the
  // next 165 ms of audible air as part of the P, before the voiced vowel.
  const held = at(words.patterns/100);
  assert.ok(held.jaw < .04 && held.compression > .9, 'P closes the lips');
  assert.ok(held.mandible > .12 && held.mandible < .4, 'no full jaw drop during the seal');
  assert.ok(at(2.72).jaw > .12, 'the lips have parted for the air after the burst');
  const released = at(vowel+.02);
  assert.ok(released.jaw > .4 && released.mandible > held.mandible+.06, 'jaw follows the opening');
});

test('a student question takes over the eyeline without snapping the head out of the previous answer', async () => {
  const { createPerformance } = await import('../../js/voidbound/performance.mjs');
  const track = require('../../assets/voidbound/metahuman/outage.json');
  const audio = { currentSrc:'/speech/outage.mp3', duration:track.duration, currentTime:2.4 };
  const dataset = { person:'engineer', speaking:'stakeholder', reply:'outage' };
  const sample = createPerformance({
    dataset, querySelector:key => key==='[data-stage-audio]' ? audio : null,
  }, null, new Map([['outage',track]]));
  const from = sample(0);
  dataset.speaking = 'student';
  dataset.reply = 'drill';
  audio.currentSrc = '/speech/question.mp3';
  audio.currentTime = 0;
  const first = sample(16);
  assert.equal(first.jaw,0);
  for (const key of ['turn', 'brow', 'nod', 'incline']) {
    assert.ok(Math.abs(first[key]-from[key]) < .05, key+' snapped');
  }
  let last;
  for (let i=2; i<=20; i++) {
    audio.currentTime = .016*i;
    last = sample(i*16);
  }
  assert.ok(Math.abs(last.gazeX-from.gazeX) > .25, 'she turns to the listener');
});

// Every speaking turn of the film with its silences: {from,to,next}, `next` the
// first sound after it, and `counting` if the person follows a count in it. `voice` is the mouth without anything between phrases.
async function silences() {
  const { portraitCuts, openingTracks, performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const { speakCloseup } = await import('../../js/voidbound/delivery.mjs');
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const bundle = { ...require('../../assets/voidbound/opening-cutaways.json'),
    ...require('../../assets/voidbound/opening-performances.json') };
  return prologue.flatMap(shot => portraitCuts(shot,openingTracks(shot,bundle)).filter(cut => !cut.listening).flatMap(cut => {
    const phrases = cut.lines.flatMap(({ clip, start, phrases, follows }) => {
      const sounds = openingPerformances[clip][0].split(' ').map(key => [start+parseInt(key,10)/100,key.replace(/^\d+/,'')]);
      return phrases.map(([from,to],i) => ({ from, to, counting:!i && !!follows, sound:sounds.find(([at,name]) => at>from-.005 && name !== 'SIL')[1] }));
    });
    const pose = t => performanceAt(shot,cut,t);
    const voice = t => speakCloseup(cut.lines.findLast(({ start }) => t>=start-.09) ?? cut.lines[0],t,{});
    return phrases.map(({ to },i) => ({ name:`${shot.id} ${to.toFixed(2)}`, pose, voice, from:to,
      to:phrases[i+1]?.from ?? Infinity, next:phrases[i+1]?.sound,
      counting:phrases[i+1]?.counting }));
  }));
}
const seals = ['M','B','P'];

test('a breath before a sentence parts the lips', async () => {
  const pauses = (await silences()).filter(({ from, to, next }) => next && to-from>=.4 && !seals.includes(next));
  assert.ok(pauses.length>15);
  const open = pauses.filter(({ name, to, pose, voice }) => {
    const { jaw } = pose(to-.12);
    // The first sound may already open the lips further than the breath.
    assert.ok(jaw<=Math.hypot(.14,voice(to-.12).jaw),`${name}: the mouth stands open by ${jaw}`);
    return jaw>=.03;
  });
  assert.ok(open.length/pauses.length>=2/3,`only ${open.length} of ${pauses.length} breaths part the lips`);
  assert.ok(open.length<pauses.length,'every breath does the same');
  // After five silent seconds she breathes before “Eleven”.
  assert.ok(open.some(({ name }) => name.startsWith('arrival-dark 18.')),'the longest silence ends without a breath');
});

test('lips sealed for M, B and P stay sealed after a breath', async () => {
  const pauses = (await silences()).filter(({ from, to, next }) => to-from>=.36 && seals.includes(next));
  assert.ok(pauses.length>3);
  for (const { name, to, pose, voice } of pauses) {
    const contact = Array.from({ length:13 },(_,i) => pose(to-.04+i/120));
    assert.ok(contact.some(({ jaw, compression }) => jaw<.001 && compression>.9),name+' does not close');
    for (let t = to-.12; t<to; t += 1/60) assert.ok(pose(t).jaw<=voice(t).jaw+1e-9,`${name} opens at ${t}`);
  }
});

test('the corners let go after the lips', async () => {
  // Ends of phrases at which the whole mouth used to be switched off.
  const ends = (await silences()).filter(({ name, from, to }) =>
    /^(charter|kite|your-watch) /.test(name) && to-from>=.36 || /^preface 3[36]\./.test(name));
  assert.ok(ends.length>8);
  for (const { name, from, pose } of ends) {
    const frames = Array.from({ length:41 },(_,i) => from-.25+i/60);
    const shut = frames.find(t => t>from-.06 && pose(t).jaw<.05);
    // Whichever way the corners went for the last sound, they are still on
    // their way back.
    const corners = face => Math.max(face.wide,face.round);
    const last = Math.max(...frames.filter(t => t<shut).slice(-9).map(t => corners(pose(t))));
    assert.ok(corners(pose(shut+.15))>.25*last,`${name}: ${corners(pose(shut+.15))} is left of ${last}`);
  }
});

test('a mouth at rest is not switched off', async () => {
  const pauses = (await silences()).filter(({ from, to }) => to-from>=.8);
  assert.ok(pauses.length>10);
  for (const { name, from, to, pose, counting } of pauses) {
    const rest = [];
    // From the end of the last sound to the breath before the next.
    for (let t = from+.45; t<Math.min(to-.32,from+3); t += 1/60) rest.push(pose(t).jaw+pose(t).compression);
    assert.ok(Math.max(...rest)>.015,name+' is switched off');
    // Whoever counts forms some of the numbers.
    const most = counting ? .27 : .1;
    assert.ok(Math.max(...rest)<most,`${name} says something: ${Math.max(...rest)}`);
  }
});

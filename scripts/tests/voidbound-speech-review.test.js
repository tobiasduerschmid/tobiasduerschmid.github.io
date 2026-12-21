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
  const held = at(vowel-.07);
  assert.ok(held.jaw < .04 && held.compression > .9, 'P closes the lips');
  assert.ok(held.mandible > .12 && held.mandible < .4, 'no full jaw drop during the seal');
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

'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

// Drive the three media clocks directly so that neither the speed of the
// test computer nor its audio hardware determines when a picture arrives.
async function player(t) {
  const { createFilmSound } = await import('../../js/voidbound/film-sound.mjs');
  const previous = global.window;
  global.window = {};
  t.after(() => { if (previous === undefined) delete global.window; else global.window = previous; });
  const track = () => Object.assign(new EventTarget(), {
    ownerDocument:{ defaultView:window }, currentTime:0, paused:false, duration:60,
    hasAttribute(name) { return !!this[name]; },
    pause() { this.paused = true; },
    async play() { if (this.ended) this.currentTime = 0; this.paused = false; },
  });
  const voice = track(), score = track(), effects = track();
  const sound = createFilmSound(voice, score, effects, () => {});
  sound.load({ sound:'speech', music:'music', effects:'effects' });
  sound.connect({ voices:true, music:true });
  return { voice, score, effects, sound };
}

for (const fps of [12,60,120]) test('the score and effects recover from drift within a second at '+fps+' fps', async t => {
  const { voice, score, effects, sound } = await player(t);
  score.currentTime = .2;
  voice.currentTime = .1;
  for (let frame=1; frame<=fps; frame++) {
    for (const track of [voice, score, effects]) track.currentTime += 1/fps;
    sound.keepTogether();
    if (frame/fps <= .4) assert.ok(score.currentTime > voice.currentTime && effects.currentTime < voice.currentTime);
  }
  assert.equal(score.currentTime, voice.currentTime);
  assert.equal(effects.currentTime, voice.currentTime);
});

test('two stale clock readings across a blocked draw do not interrupt the soundtrack', async t => {
  const { voice, score, effects, sound } = await player(t);
  for (const [time, ahead] of [[2, .71], [2.76, .21], [2.99, 0]]) {
    voice.currentTime = time;
    effects.currentTime = score.currentTime = time+ahead;
    sound.keepTogether();
    assert.equal(score.currentTime, time+ahead);
    assert.equal(effects.currentTime, time+ahead);
  }
});

test('drift has to persist in the same direction before seeking', async t => {
  const { voice, score, effects, sound } = await player(t);
  for (let frame=0; frame<60; frame++) {
    voice.currentTime = effects.currentTime = 1+frame/60;
    const reading = voice.currentTime+(frame<30 ? .1 : -.1);
    score.currentTime = reading;
    sound.keepTogether();
    assert.equal(score.currentTime, reading);
  }
});

test('a seek starts a fresh observation even if a media clock is briefly late on both sides', async t => {
  const { voice, score, effects, sound } = await player(t);
  for (const start of [1,30]) {
    sound.time = start;
    for (let frame=0; frame<=30; frame++) {
      effects.currentTime = voice.currentTime = start+frame/60;
      score.currentTime = voice.currentTime-.15;
      sound.keepTogether();
      assert.ok(score.currentTime < voice.currentTime);
    }
  }
});

test('when dialogue buffers the music and effects wait for it even if their own data is ready', async t => {
  const { voice, score, effects, sound } = await player(t);
  voice.dispatchEvent(new Event('waiting'));
  for (const track of [score, effects]) track.dispatchEvent(new Event('canplay'));
  sound.keepTogether();
  assert.ok(score.paused && effects.paused);
  voice.dispatchEvent(new Event('playing'));
  assert.ok(!score.paused && !effects.paused);
});

test('a score that ends before the voices stays silent through the tail', async t => {
  const { voice, score, effects, sound } = await player(t);
  score.currentTime = score.duration = 58;
  score.ended = score.paused = true;
  voice.currentTime = 57.97;
  voice.dispatchEvent(new Event('playing'));
  assert.ok(score.paused, 'a slight clock difference must not restart an ended score');
  for (let frame=0; frame<120; frame++) {
    effects.currentTime = voice.currentTime = 58+frame/60;
    sound.keepTogether();
  }
  assert.ok(score.paused);
  assert.equal(score.currentTime, score.duration);
});

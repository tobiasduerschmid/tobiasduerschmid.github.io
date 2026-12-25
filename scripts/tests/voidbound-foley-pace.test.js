const { test } = require('node:test');
const assert = require('node:assert/strict');

// The effects of the film run beside its picture on a clock of their own.
async function follow({ behind, seconds, step = .05 }) {
  const { keepPace } = await import('../../js/voidbound/foley.mjs');
  let sound = 10-behind, jumps = 0, picture = 10;
  const stem = {
    playbackRate:1, seeking:false,
    get currentTime() { return sound; },
    set currentTime(value) { sound = value; jumps++; },
  };
  const rates = [];
  for (let passed = 0; passed < seconds; passed += step) {
    keepPace(stem, picture);
    rates.push(stem.playbackRate);
    picture += step;
    sound += step*stem.playbackRate;
  }
  return { off:picture-sound, jumps, rates, stem };
}

test('effects that are a little off find back to the picture without a jump', async () => {
  for (const behind of [.18, -.18]) {
    const { off, jumps, rates, stem } = await follow({ behind, seconds:11 });
    assert.equal(jumps, 0);
    assert.ok(Math.abs(off) < .05, `${off.toFixed(3)} s off`);
    assert.ok(rates.every(rate => Math.abs(rate-1) < .05), 'nobody hears that they run faster or slower');
    assert.equal(stem.playbackRate, 1);
  }
});

test('effects in step with the picture are left alone', async () => {
  const { jumps, rates } = await follow({ behind:.04, seconds:3 });
  assert.equal(jumps, 0);
  assert.ok(rates.every(rate => rate === 1));
});

test('after a leap of the picture the effects are there at once', async () => {
  const { off, jumps } = await follow({ behind:5, seconds:.5 });
  assert.equal(jumps, 1);
  assert.ok(Math.abs(off) < .01);
});

const { test } = require('node:test');
const assert = require('node:assert/strict');

const camera = import('../../js/voidbound/render-budget.mjs');

test('a stable 30 Hz display and isolated stalls keep full camera detail', async () => {
  const { lightingScale } = await camera;
  const sample = lightingScale();
  for (let i = 0; i < 300; i++) {
    const elapsed = i % 48 === 0 ? 85 : 1000/30 + Math.sin(i);
    assert.equal(sample('lost', elapsed, 1000/60), 1);
  }
});

test('overload is local to the shot and detail recovers despite occasional missed frames', async () => {
  const { lightingScale } = await camera;
  const sample = lightingScale();
  let detail = 1;
  const slow = () => detail = sample('bridge', 20 + 45*detail*detail, 1000/30);
  for (let i = 0; i < 64; i++) slow();
  const reduced = slow();
  assert.ok(reduced > 0 && reduced < 1);
  assert.equal(sample('jump', 0, 1000/60), 1);
  assert.equal(sample('bridge', 0, 1000/30), reduced);
  let scale;
  for (let i = 0; i < 240; i++) {
    scale = sample('bridge', i % 32 === 0 ? 58 : 1000/30, 1000/30);
  }
  assert.equal(scale, 1);
});

// A machine whose pictures take the time `cost` gives for a fineness.
function play(sample, scene, seconds, cost) {
  const scales = [];
  let elapsed = 0;
  for (let now = 0; now < 1000*seconds; now += elapsed) {
    scales.push(sample(scene, elapsed, 1000/60));
    elapsed = cost(scales.at(-1));
  }
  return scales;
}

async function sixtyHertz() {
  const { lightingScale } = await camera;
  const sample = lightingScale();
  for (let i = 0; i < 10; i++) sample.refresh(i*1000/60);
  return sample;
}

test('detail that buys no time is given back', async () => {
  // A face in front takes the time, not the scenery behind it.
  const scales = play(await sixtyHertz(), 'departure', 30, () => 25);
  assert.equal(scales.at(-1), 1);
  const soft = scales.filter(scale => scale < 1).length*25;
  assert.ok(soft < 1500, `the picture was soft for ${soft} ms of 30 s`);
});

test('scenery that holds up the film gives up detail until it is in time', async () => {
  const cost = scale => 6+30*scale*scale;
  const scales = play(await sixtyHertz(), 'jump', 20, cost);
  assert.ok(cost(scales.at(-1)) < 1000/60+6, `still ${cost(scales.at(-1)).toFixed(1)} ms a picture`);
  assert.ok(scales.at(-1) > .5, 'no more detail than necessary is lost');
});

test('a screen that shows a picture for one or two refreshes still gets in time', async () => {
  const refresh = 1000/60;
  const cost = scale => refresh*Math.ceil((4+26*scale*scale)/refresh);
  const scales = play(await sixtyHertz(), 'yard', 20, cost);
  assert.ok(cost(scales.at(-1)) < 1.5*refresh);
});

test('it tries again once the film runs much slower than before', async () => {
  const sample = await sixtyHertz();
  assert.equal(play(sample, 'departure', 10, () => 25).at(-1), 1);
  const cost = scale => 10+50*scale*scale;
  assert.ok(play(sample, 'departure', 10, cost).at(-1) < .75);
});

test('a scene that must stay fine gets no coarser than it may, however late the film is', async () => {
  const { lightingScale } = await camera;
  const sample = lightingScale();
  let least = 1;
  for (let i = 0; i < 600; i++) least = Math.min(least, sample('launch', 60 + 60*least, 1000/60, .82));
  assert.equal(least, .82);
});

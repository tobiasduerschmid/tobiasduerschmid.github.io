const { test } = require('node:test');
const assert = require('node:assert/strict');

// The runabout crosses the Sun over the yard, a fiftieth of a real second apart.
async function crossing() {
  const { sceneTime } = await import('../../js/voidbound/edit.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const { sunBehindShuttle } = await import('../../js/voidbound/yard-shuttle.mjs');
  const samples = [];
  for (let time=0; time<openingAudio.shipyard.duration; time+=.02)
    samples.push({ time, ...sunBehindShuttle(sceneTime('shipyard',time)) ?? { rays:1, glow:1 } });
  return samples;
}

test('the Sun fades once behind the runabout and its wide glow less than its rays', async () => {
  const samples = await crossing();
  for (const part of ['rays','glow']) {
    const lowest = samples.reduce((low,sample) => sample[part] < low[part] ? sample : low);
    const turn = samples.indexOf(lowest);
    for (let i=1; i<samples.length; i++) {
      const change = samples[i][part]-samples[i-1][part];
      assert.ok(i <= turn ? change <= 1e-9 : change >= -1e-9,`${part} at ${samples[i].time.toFixed(2)} s`);
    }
  }
  assert.ok(Math.min(...samples.map(({ rays }) => rays)) < .01,'the rays come from the disc alone');
  const glow = Math.min(...samples.map(sample => sample.glow));
  assert.ok(glow > .5 && glow < .8,`${glow.toFixed(2)} of the glow is left`);
});

test('its light comes back over a third of a second, without a switch', async () => {
  const samples = await crossing();
  const dark = samples.findLastIndex(({ rays }) => rays < .01), full = samples.findIndex(({ rays },i) => i > dark && rays > .99);
  const lasted = samples[full].time-samples[dark].time;
  assert.ok(lasted > .27 && lasted < .42,`${lasted.toFixed(2)} s`);
  assert.ok(Math.max(...samples.slice(1).map(({ rays },i) => Math.abs(rays-samples[i].rays))) < .1);
});

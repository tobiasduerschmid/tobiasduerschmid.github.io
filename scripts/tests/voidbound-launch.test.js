const { test } = require('node:test');
const assert = require('node:assert/strict');

const module$ = name => import('../../js/voidbound/' + name + '.mjs');

// Sophia's portrait at the lower left of a wide film.
const frame = { width:1600, height:900, inset:90, size:330, anchor:720, mirrored:false };
const brightness = colour => Math.max(...colour);

async function film() {
  const { portraitLight } = await module$('portrait-light');
  const { prologue } = await module$('narrative');
  const { timing } = await module$('edit');
  const { openingAudio } = await module$('opening-cues');
  const shot = id => prologue.find(s => s.id === id);
  const lastWord = openingAudio.shipyard.duration + timing('shipyard').tail/1000;
  // Seconds after the cut.
  return s => s < 0 ? portraitLight(shot('shipyard'),lastWord+s,frame)
    : portraitLight(shot('preface'),s-timing('preface').lead/1000,frame);
}

test('the warm light on Sophia goes with the Sun and returns with the sunrise', async () => {
  const light = await film();
  const dock = brightness(light(-4).key);
  assert.ok(dock > .5);
  assert.ok(brightness(light(-.5).key) < .02*dock, 'the hull covers the Sun');
  assert.ok(brightness(light(1.5).key) < .02*dock, 'she still flies in the shadow of Earth');
  assert.ok(brightness(light(8).key) > .5, 'the Sun is up');
});

test('the light on Sophia never jumps between the dock and the orbit', async () => {
  const light = await film();
  const step = 1/60;
  for (let s = -5; s < 8; s += step) {
    const [a,b] = [light(s),light(s+step)];
    for (const part of ['direction','key','fill']) for (const [i,value] of a[part].entries()) {
      assert.ok(Math.abs(value-b[part][i]) < .08, part + ' at ' + s.toFixed(2) + ' s');
    }
  }
});

test('the light on Sophia goes over with the picture when Earth becomes a photograph', async () => {
  const { portraitLight } = await module$('portrait-light');
  const { prologue } = await module$('narrative');
  const { timing } = await module$('edit');
  const { openingAudio } = await module$('opening-cues');
  const [orbit,papers] = ['lost','shipyard'].map(id => prologue.find(s => s.id === id));
  const end = openingAudio.lost.duration + timing('lost').tail/1000, lead = timing('shipyard').lead/1000;
  // Seconds after the cut, played without a break.
  const light = s => s < 0 ? portraitLight(orbit,end+s,frame) : portraitLight(papers,s-lead,frame,true);
  const step = 1/60;
  for (let s = -.5; s < 4; s += step) {
    const [a,b] = [light(s),light(s+step)];
    for (const part of ['direction','key','fill']) for (const [i,value] of a[part].entries()) {
      assert.ok(Math.abs(value-b[part][i]) < .03, part + ' at ' + s.toFixed(2) + ' s');
    }
    assert.ok(Math.abs(Math.hypot(...a.direction)-1) < 1e-9);
  }
  // Earth still fills the picture behind her for a moment, then the paper does.
  assert.deepEqual(light(.2),light(-.1));
  assert.deepEqual(light(2.5),portraitLight(papers,2.5-lead,frame));
  // Whoever starts at the papers never saw her in orbit.
  assert.deepEqual(portraitLight(papers,-lead,frame),portraitLight(papers,2.5-lead,frame));
});

test('when the star dims, the faces on the bridge keep about half of their light', async () => {
  const { portraitLight } = await module$('portrait-light');
  const { prologue } = await module$('narrative');
  const { dimming } = await module$('count');
  const shot = prologue.find(s => s.id === 'arrival-dark');
  const times = Array.from({ length:600 },(_,i) => 12+i/60);
  const darkest = times.reduce((a,b) => dimming(shot,b) > dimming(shot,a) ? b : a);
  const brightest = times.find(t => dimming(shot,t) === 0);
  assert.ok(dimming(shot,darkest) > .95);
  // The fill is a factor on the colours of the painting, which are encoded.
  const light = t => brightness(portraitLight(shot,t,frame).fill)**2.2;
  const kept = light(darkest)/light(brightest);
  assert.ok(kept > .42 && kept < .6, 'the face keeps '+kept.toFixed(2)+' of its light');
});

test('when the star before the bridge dims, the world outside darkens further than the faces, and the light returns more slowly than it goes', async () => {
  const [{ prologue }, { dims, dimming, lightLoss }, { sunlight }] = await Promise.all(['narrative', 'count', 'scene-sun'].map(module$));
  const [near, afar] = ['arrival-dark', 'lost'].map(id => prologue.find(shot => shot.id === id));
  const [start] = dims(near), curve = Array.from({ length:430 }, (_, i) => dimming(near, start+i/1000));
  const deepest = curve.indexOf(Math.max(...curve)), half = curve.map((v, i) => v > .5 ? i : -1).filter(i => i >= 0);
  assert.ok(half.at(-1)-deepest > 1.5*(deepest-half[0]), 'fast down, slowly up');
  assert.ok(sunlight(lightLoss(near, start+deepest/1000)) < .4, 'the planet lives from this star alone');
  const [far] = dims(afar);
  assert.ok(sunlight(lightLoss(afar, far+.12)) >= .5, 'over Earth another sun shines');
});

test('the welding arms let go before the ship moves', async () => {
  const { launchAt, armReleased } = await module$('launch');
  const { dockStop, sceneTime } = await module$('edit');
  let free, rising;
  for (let elapsed = 20; sceneTime('shipyard',elapsed) < dockStop; elapsed += .02) {
    const seconds = sceneTime('shipyard',elapsed);
    if ([0,1,2].every(arm => armReleased(arm,seconds) === 1)) free ??= elapsed;
    const { climb, gain } = launchAt('yard',seconds);
    // A hull of 1657 units. Three of them are the first the eye can see.
    if (climb+gain > 3) rising ??= elapsed;
  }
  assert.ok(rising-free > .7, 'visible pause of ' + (rising-free).toFixed(2) + ' s');
});

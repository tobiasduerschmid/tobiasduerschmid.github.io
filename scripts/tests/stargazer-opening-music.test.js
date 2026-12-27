const { test } = require('node:test');
const assert = require('node:assert/strict');
const moduleOf = name => import('../../js/voidbound/' + name + '.mjs');

// The reference times below are accents measured in first-contact.mp3.
// Sample through the reel so that moving a camera or a voice independently
// cannot silently move the visual away from the music.
async function shot(id) {
  const [{ openingReel }, { sceneTime }] = await Promise.all(['opening-film', 'edit'].map(moduleOf));
  const cut = openingReel.cuts.find(c => c.shot.id === id && !c.runsOn);
  return { voice:t => t-cut.voice, camera:t => sceneTime(id,t-cut.camera) };
}

test('the eye gives way to the star on the same accent in motion and in stills', async () => {
  const { memoryExposure, memoryStill } = await moduleOf('discovery');
  const { voice } = await shot('lost');
  assert.equal(memoryStill(voice(14.64)).shot, 'eyes');
  assert.ok(Math.abs(memoryExposure(voice(14.68))-.5) < .025);
  assert.equal(memoryStill(voice(14.72)), undefined);
});

test('the photograph holds until the pickup, then the desk and the yard arrive on downbeats', async () => {
  const { pullBack, reactionStill } = await moduleOf('reaction-cues');
  const { voice } = await shot('shipyard');
  assert.equal(pullBack(voice(36.87)), 0);
  assert.ok(Math.abs(pullBack(voice(37.78))-.5) < .025);
  assert.equal(pullBack(voice(38.69)), 1);
  const picture = t => reactionStill(voice(t))?.shot;
  assert.equal(picture(43.44), 'question');
  assert.equal(picture(43.52), 'study');
  assert.equal(picture(53.03), 'telescope');
  assert.equal(picture(53.11), undefined);
});

test('the ship and exposure match throughout the launch dissolve, including before camera zero', async () => {
  const { launchAt, takeOver } = await moduleOf('launch');
  const yard = await shot('shipyard'), orbit = await shot('preface');
  let dock;
  for (let frame = 0; frame <= 36; frame++) {
    const t = 67.17+frame/60, s = orbit.camera(t);
    const before = launchAt('yard',yard.camera(t));
    dock = takeOver(before,s,dock);
    const after = launchAt('departure',s,{ dock });
    for (const field of ['crane','trim','gain','aperture']) {
      assert.ok(Math.abs(before[field]-after[field]) < .001, field+' at '+t);
    }
    assert.ok(after.turn < .001, 'orbit turns while dock is still visible at '+t);
  }
  const view = t => launchAt('departure',orbit.camera(t));
  const peak = view(67.47).aperture;
  assert.ok(peak > view(67.42).aperture && peak > view(67.52).aperture);
  assert.ok(Math.abs(view(72.27).sunrise-.5) < .01);
  assert.ok(view(76.77).turn < 1 && view(77.08).turn === 1);
});

test('the passage tightens on two attacks without pulsing backwards before the collapse', async () => {
  const { filmAt, passageTension } = await moduleOf('jump-drive');
  const { voice } = await shot('crossing');
  const tension = t => passageTension(filmAt(voice(t)));
  const change = t => tension(t+.1)-tension(t-.1);
  for (const t of [131.67,137.07]) {
    assert.ok(change(t) > .01 && change(t) > change(t-.5) && change(t) > change(t+.5), 'rise at '+t);
  }
  assert.equal(tension(129.42), 0);
  for (let t = 129.42; t < 141.22; t += 1/60) assert.ok(tension(t) <= tension(t+1/60));
  assert.equal(tension(141.22), 1);
});

test('the emergency lamps keep the beat through the last crest', async () => {
  const { alarm } = await moduleOf('bay-light');
  const { camera } = await shot('air-loss');
  for (const t of [182.67,186.27,189.87,193.47,197.07]) {
    assert.ok(alarm(camera(t)) > .99 && alarm(camera(t-.65)) < .05, 'lamp crest at '+t);
  }
});

test('Kite turns to Mara after its name and settles before speaking', async () => {
  const { coreAt } = await moduleOf('core-light');
  const { voice } = await shot('kite');
  const attention = t => coreAt(voice(t)).attention;
  assert.ok(attention(205.78) < .1 && attention(206.08) > .99);
  assert.ok(attention(207.28) > .99 && attention(207.88) < .01);
});

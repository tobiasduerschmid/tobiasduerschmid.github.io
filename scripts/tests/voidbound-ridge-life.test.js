const { test } = require('node:test');
const assert = require('node:assert/strict');

const life = import('../../js/voidbound/ridge-life.mjs');
const acting = import('../../js/voidbound/ridge-acting.mjs');
const film = import('../../js/voidbound/discovery.mjs');

const degrees = 180/Math.PI;
const step = 1/120;
const moments = (from,to) => Array.from({ length:Math.round((to-from)/step)+1 },(_,i) => from+i*step);
const range = values => Math.max(...values)-Math.min(...values);

// The shot of her face: from the cut until the orbit has replaced her.
async function closeUp() {
  const { observerLife } = await life;
  const { closeUpStart, memoryEnd } = await film;
  return moments(closeUpStart,memoryEnd).map(time => ({ time, ...observerLife(time) }));
}

test('her head is never still while the picture is hers, and never quick', async () => {
  // Then she comes to rest for the dissolve.
  const poses = (await closeUp()).filter(({ time }) => time < 12.9);
  const head = poses.map(({ pitch,yaw }) => [pitch*degrees,yaw*degrees]);
  const travel = Math.hypot(range(head.map(([pitch]) => pitch)),range(head.map(([,yaw]) => yaw)));
  assert.ok(travel > 1 && travel < 3,'the head travels '+travel+' degrees');
  const second = Math.round(1/step);
  for (let i = 1; i < head.length; i++) {
    const speed = Math.hypot(head[i][0]-head[i-1][0],head[i][1]-head[i-1][1])/step;
    assert.ok(speed < 6,`${speed} degrees per second at ${poses[i].time}`);
    if (i < second) continue;
    const last = head.slice(i-second,i);
    const drift = Math.max(range(last.map(([pitch]) => pitch)),range(last.map(([,yaw]) => yaw)));
    assert.ok(drift > .05,'the head stands still for the second before '+poses[i].time);
  }
});

test('at the telescope her weight shifts, slowly', async () => {
  const { observerLife } = await life;
  const { closeUpStart } = await film;
  const hips = moments(0,closeUpStart).map(time => observerLife(time).sway);
  assert.ok(range(hips) > 2 && range(hips) < 6,'the hips travel '+range(hips)+' px');
  for (let i = 1; i < hips.length; i++) assert.ok(Math.abs(hips[i]-hips[i-1])/step < 8);
});

// Largest change of speed, per second squared.
function sharpest(values) {
  let most = 0;
  for (let i = 2; i < values.length; i++)
    most = Math.max(most,Math.abs(values[i]-2*values[i-1]+values[i-2])/step**2);
  return most;
}
const speeds = values => values.slice(1).map((v,i) => (v-values[i])/step);

test('authored and small movements add up to one unhurried person', async () => {
  const { observerLife } = await life, { bodyAt } = await acting;
  const { closeUpStart } = await film;
  const near = moments(closeUpStart+step,14.4);
  const chin = near.map(t => (bodyAt(t).head-observerLife(t).pitch)*degrees);
  assert.ok(sharpest(chin) <= 10,'the head speeds up by '+sharpest(chin)+' degrees per second squared');
  // The stance carries her hips 6 px one way and 3 px back, see farPose.
  const hips = moments(step,closeUpStart).map(t => {
    const { lift,find } = bodyAt(t);
    return 6*lift-3*find+observerLife(t).sway;
  });
  assert.ok(sharpest(hips) <= 11,'the hips speed up by '+sharpest(hips)+' px per second squared');

  // Eyes first, then the head, then the shoulders with the breath.
  const head = speeds(chin), chest = speeds(near.map(t => bodyAt(t).breath));
  near.slice(1).forEach((t,i) => { if (t < 9.4) assert.ok(Math.abs(head[i]) < 1,'the head hurries at '+t); });
  const headStarts = near[1+head.findIndex(v => v > 1.5)], chestStarts = near[1+chest.findIndex(v => v > .1)];
  assert.ok(headStarts > 9.4 && headStarts < 10,'the head rises at '+headStarts);
  assert.ok(chestStarts > near[1+head.findIndex((v,i) => near[i] > 9.3 && v > .8)],'the shoulders start before the head');
});

test('both views keep the picture that the cut was framed for', async () => {
  const { observerLife } = await life;
  const { closeUpStart } = await film;
  for (const value of Object.values(observerLife(closeUpStart))) assert.ok(Math.abs(value) < 1e-9);
});

test('she has come to rest before the dissolve lays the star on her eye', async () => {
  const { memoryExposure } = await film;
  const covered = (await closeUp()).filter(({ time }) => memoryExposure(time) < 1);
  for (const { time,...pose } of covered) for (const [name,value] of Object.entries(pose)) assert.equal(value,covered[0][name],`${name} changes at ${time}`);
});

test('a seek gives the same girl', async () => {
  const { observerLife } = await life;
  const times = [13.7,2.1,12.69,9.4,0,14.9];
  const first = times.map(observerLife);
  assert.deepEqual(times.toReversed().map(observerLife),first.toReversed());
});

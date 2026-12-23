const { test } = require('node:test');
const assert = require('node:assert/strict');

const life = import('../../js/voidbound/ridge-life.mjs');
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

test('she blinks once more while she watches, and never on top of the authored blink', async () => {
  const poses = await closeUp();
  const closings = poses.filter(({ blink },i) => blink > .5 && !(poses[i-1]?.blink > .5));
  assert.equal(closings.length,1);
  assert.ok(Math.abs(closings[0].time-12.66) < .05,'she blinks as her smile lands, not at '+closings[0].time);
  assert.ok(poses.some(({ blink }) => blink === 1),'her eyes never quite close');
  for (const { time,blink } of poses) if (time > 9.2 && time < 9.7) assert.equal(blink,0);
});

test('her head is never still while the picture is hers, and never quick', async () => {
  const { memoryExposure } = await film;
  // Later the orbit covers more than half of her.
  const poses = (await closeUp()).filter(({ time }) => memoryExposure(time) > .5);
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

test('her eyes make small jumps now and then and come to rest between them', async () => {
  const poses = await closeUp();
  // A jump is quick. The slow return at the end is none.
  const moving = poses.map(({ glance:[x,y] },i) => i && Math.hypot(x-poses[i-1].glance[0],y-poses[i-1].glance[1])/step > 3);
  const starts = poses.filter((_,i) => moving[i] && !moving[i-1]).map(({ time }) => time);
  assert.ok(starts.length >= 3,'the eyes jump at '+starts);
  starts.forEach((time,i) => {
    if (i) assert.ok(time-starts[i-1] > .75 && time-starts[i-1] < 2.45,'the eyes jump at '+starts);
  });
  for (const { glance:[x,y] } of poses) assert.ok(Math.hypot(x,y) <= 1.2,'the eyes leave the star');
});

test('both views keep the picture that the cut was framed for', async () => {
  const { observerLife } = await life;
  const { closeUpStart } = await film;
  const { pitch,yaw,sway,blink,glance } = observerLife(closeUpStart);
  for (const value of [pitch,yaw,sway,blink,...glance]) assert.ok(Math.abs(value) < 1e-9);
});

test('she has come to rest when the dissolve lays the star on her eye', async () => {
  const { memoryExposure } = await film;
  for (const { time,pitch,yaw,sway,glance } of await closeUp()) {
    if (memoryExposure(time) > .3) continue;
    assert.ok(Math.hypot(pitch,yaw)*degrees < .03,'her head still moves at '+time);
    assert.ok(Math.hypot(sway,...glance) < .15,'she still moves at '+time);
  }
});

test('a seek gives the same girl', async () => {
  const { observerLife } = await life;
  const times = [13.7,2.1,12.69,9.4,0,14.9];
  const first = times.map(observerLife);
  assert.deepEqual(times.toReversed().map(observerLife),first.toReversed());
});

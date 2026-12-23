const { test } = require('node:test');
const assert = require('node:assert/strict');

const counting = import('../../js/voidbound/count.mjs');
const acting = import('../../js/voidbound/ridge-acting.mjs');
const life = import('../../js/voidbound/ridge-life.mjs');
const lost = import('../../js/voidbound/narrative.mjs').then(({ prologue }) => prologue.find(({ id }) => id === 'lost'));

// The deepest moments of a light between two times, in groups. Less than half
// a second lies between two dims of a group.
function groupsOf(light, from, to) {
  const step = 1/200, groups = [];
  let last = -Infinity;
  for (let time = from; time < to; time += step) {
    const now = light(time);
    if (now < .5 || now < light(time-step) || now <= light(time+step)) continue;
    if (time-last > .5) groups.push([]);
    groups.at(-1).push(time);
    last = time;
  }
  return groups;
}

test('the star counts primes from the first second of the film until the narrator tells of them', async () => {
  const { dimming, dims } = await counting, shot = await lost;
  const groups = groupsOf(time => dimming(shot,time),-.41,dims(shot)[0]);
  assert.deepEqual(groups.map(group => group.length),[2,3,5,7,11]);
  assert.ok(groups[0][0] < 1.2,'the first dim comes at '+groups[0][0]);
  groups.slice(1).forEach((group,i) => {
    for (let time = groups[i].at(-1)+.13; time < group[0]-.13; time += .01) assert.equal(dimming(shot,time),0,'no full light at '+time);
    assert.ok(group[0]-groups[i].at(-1) > 1,'two groups run into each other at '+group[0]);
  });
});

test('where nobody interrupts it, the star counts all primes to 157 and starts again at two', async () => {
  const { primeCount } = await counting;
  const sizes = groupsOf(primeCount,-1,1400).map(group => group.length), again = sizes.indexOf(2,1);
  const primes = Array.from({ length:156 },(_,i) => i+2).filter(n => { for (let d = 2; d*d <= n; d++) if (n%d === 0) return false; return true; });
  assert.deepEqual(sizes.slice(0,again),primes);
  assert.deepEqual(sizes.slice(again,again+3),[2,3,5]);
});

test('whoever presses play during the count sees its group end on a prime, a rest, and the groups of the film', async () => {
  const { carryOver, primeCount, dimming } = await counting, shot = await lost;
  for (let pressed = .05; pressed < 90; pressed += .37) {
    const light = carryOver(pressed,shot,-.41), before = groupsOf(primeCount,0,pressed).at(-1)?.filter(time => pressed-time < 14) ?? [];
    assert.ok(Math.abs(light(-.41)-primeCount(pressed)) < 1e-6,'the light jumps at '+pressed);
    // The whole light, before and after the press, on the clock of the film.
    const whole = time => time < -.41 ? primeCount(pressed+.41+time) : light(time);
    const groups = groupsOf(whole,-.41-Math.min(pressed,14),15.6).slice(before.length ? 0 : undefined);
    const complete = pressed < 14 ? groups : groups.slice(1);
    for (const { length } of complete) assert.ok([2,3,5,7,11,13,17,19,23,29,31].includes(length),`a group of ${length} after a press at ${pressed}`);
    groups.slice(1).forEach((group,i) => assert.ok(group[0]-groups[i].at(-1) > .73,'no clear rest after a press at '+pressed));
    for (let time = 7.4; time < 16; time += .05) assert.equal(light(time),dimming(shot,time));
  }
});

test('she comes to rest without a jerk before the dissolve, holds her smile, and still breathes', async () => {
  const { faceAt, bodyAt } = await acting, { observerLife } = await life;
  const times = Array.from({ length:97 },(_,i) => 13.3+i/60), range = values => Math.max(...values)-Math.min(...values);
  for (const name of ['pitch','yaw','sway']) assert.ok(range(times.map(time => observerLife(time)[name])) < 1e-9,name+' changes');
  assert.ok(range(times.map(time => bodyAt(time).head)) < 1e-9,'her head moves');
  assert.ok(range(times.flatMap(time => faceAt(time).gaze)) < 1e-9,'her eyes jump');
  // Fractions of a pixel: her chest rises by up to 5 for a full breath.
  const breath = range(times.map(time => bodyAt(time).breath)), lids = 57.3*range(times.map(time => faceAt(time).lidTurn[1]));
  assert.ok(breath > .05 && breath < .25,'breath '+breath);
  assert.ok(lids > .1 && lids < .9,'lids '+lids+' degrees');
  assert.ok(faceAt(14).act.smileNear > .8);
  for (const time of times.concat(13,13.1,13.2)) assert.equal(faceAt(time).blink,0,'she blinks at '+time);
  // Head and breath: the change of speed stays small all the way to the rest.
  for (const value of [t => 57.3*(bodyAt(t).head-observerLife(t).pitch), t => 5*bodyAt(t).breath]) for (let t = 12; t < 13.6; t += .01)
    assert.ok(Math.abs(value(t+.01)-2*value(t)+value(t-.01))/1e-4 < 12,'a jerk at '+t);
});

test('the lens moves on without a surge and lands on the star before the dissolve', async () => {
  const { aimAt, lightAt } = await import('../../js/voidbound/ridge-aim.mjs');
  const { closeUpStart, starPlace } = await import('../../js/voidbound/discovery.mjs');
  const { sceneTime, timing } = await import('../../js/voidbound/edit.mjs');
  const clock = time => sceneTime('lost',timing('lost').lead/1000+time);
  const speed = time => {
    const [a,b] = [time-.02,time+.02].map(t => aimAt(t,clock(t)));
    return Math.hypot(b[0]-a[0],b[1]-a[1])/.04;
  };
  // Pixels of the painting per second, and how much that changes from one picture
  // to the next.
  for (let time = closeUpStart+.05; time < 14.8; time += 1/60) {
    assert.ok(speed(time) < 160,'the lens rushes at '+time);
    assert.ok(Math.abs(speed(time+1/60)-speed(time)) < 5,'the lens jerks at '+time);
  }
  for (let time = 13.35; time <= 14.9; time += 1/60) {
    const [x,y] = lightAt(time,clock(time)), [u,v] = starPlace(clock(time));
    assert.ok(Math.hypot(x-u,y-v) < 1e-9,'apart at '+time);
    assert.ok(speed(time) < 2,'the lens still moves at '+time);
  }
});

const { test } = require('node:test');
const assert = require('node:assert/strict');

const acting = import('../../js/voidbound/ridge-acting.mjs');
const film = import('../../js/voidbound/discovery.mjs');

const step = 1/240;
const moments = (from,to) => Array.from({ length:Math.round((to-from)/step)+1 },(_,i) => from+i*step);
async function closeUp() {
  const { closeUpStart, memoryEnd } = await film, { faceAt } = await acting;
  return moments(closeUpStart,memoryEnd).map(time => ({ time, ...faceAt(time) }));
}
// Moments at which her lids touch, start to close and have opened again.
async function blinksOf() {
  const poses = await closeUp(), found = [];
  let start;
  poses.forEach(({ time,blink },i) => {
    const before = poses[i-1]?.blink ?? 0;
    if (blink > 0 && !before) start = time;
    if (!blink && before) found.push({ start, end:time, poses:poses.filter(p => p.time >= start && p.time < time) });
  });
  return found;
}

test('she blinks twice, and each time her lids meet', async () => {
  const blinks = await blinksOf();
  assert.equal(blinks.length,2);
  for (const { poses } of blinks) assert.equal(Math.max(...poses.map(({ blink }) => blink)),1);
});

// Down in 75 to 100 ms, shut for 10 to 50 ms, up again clearly slower:
// Evinger 1991, Ousler 2014.
test('her lids fall faster than they rise, as human lids do', async () => {
  for (const { start,end,poses } of await blinksOf()) {
    const shut = poses.filter(({ blink }) => blink > .999).map(({ time }) => time);
    const down = shut[0]-start, stays = shut.at(-1)-shut[0], up = end-shut.at(-1);
    assert.ok(down > .07 && down < .11,'down in '+down);
    assert.ok(stays > .01 && stays < .06,'shut for '+stays);
    assert.ok(up > 1.7*down && up < .4,'up in '+up);
  }
});

test('the second blink comes as her smile lands', async () => {
  const poses = await closeUp(), [,second] = await blinksOf();
  const full = Math.max(...poses.map(({ act }) => act.smileNear));
  const lands = poses.find(({ act }) => act.smileNear > .95*full).time;
  assert.ok(second.start > lands && second.start < lands+.45,`the smile lands at ${lands}, the blink starts at ${second.start}`);
});

test('as the smile settles, the lips ease first and the cheeks stay lifted', async () => {
  const { faceAt, restsAt } = await acting, [,second] = await blinksOf();
  const peak = faceAt(second.start+.16).act, easing = faceAt(restsAt).act, rest = faceAt(restsAt+.8).act;
  for (const side of ['Near','Far']) {
    const corner = 'smile'+side, cheek = 'cheek'+side;
    assert.ok(peak[corner]-easing[corner] > .06,side+' lip corner is still held at the peak');
    assert.ok(easing[cheek] > rest[cheek]+.05,side+' cheek should settle after the mouth');
    assert.ok(rest[corner] > .55 && rest[cheek] > .55,side+' loses the smile before the dissolve');
  }
});

test('no muscle of her face jumps', async () => {
  const poses = await closeUp(), blinks = await blinksOf();
  const calm = time => blinks.every(({ start,end }) => time < start-.02 || time > end+.02);
  for (const name of Object.keys(poses[0].act)) {
    const values = poses.map(({ act }) => act[name]), size = Math.max(...values)-Math.min(...values);
    for (let i = 2; i < values.length; i++) {
      const speed = Math.abs(values[i]-values[i-1])/step, change = Math.abs(values[i]-2*values[i-1]+values[i-2])/step;
      assert.ok(speed <= 12*size && change <= 2.5*size,`${name} jumps at ${poses[i].time}`);
    }
  }
  for (const eye of [0,1]) for (let i = 1; i < poses.length; i++) if (calm(poses[i].time))
    assert.ok(Math.abs(poses[i].lidTurn[eye]-poses[i-1].lidTurn[eye]) < .003,'a lid jumps at '+poses[i].time);
});

test('her eyes jump to places close by, rest between, and come back to the star', async () => {
  const poses = await closeUp();
  const moves = poses.map(({ gaze:[x,y] },i) => i > 0 && Math.hypot(x-poses[i-1].gaze[0],y-poses[i-1].gaze[1]) > .002);
  const starts = poses.filter((_,i) => moves[i] && !moves[i-1]).map(({ time }) => time);
  assert.ok(starts.length >= 4,'the eyes jump at '+starts);
  starts.forEach((time,i) => { if (i) assert.ok(time-starts[i-1] > .25,'the eyes jump at '+starts); });
  for (const { gaze } of poses) assert.ok(Math.hypot(...gaze) <= 1.5,'the eyes leave the star');
  assert.ok(Math.hypot(...poses.at(-1).gaze) < 1e-9);
});

test('a seek gives the same face', async () => {
  const { faceAt, bodyAt } = await acting;
  const times = [13.7,9.4,12.69,8.7,11.2];
  const pose = time => [faceAt(time),bodyAt(time)], first = times.map(pose);
  assert.deepEqual(times.toReversed().map(pose),first.toReversed());
});

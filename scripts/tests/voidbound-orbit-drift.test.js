const { test } = require('node:test');
const assert = require('node:assert/strict');

const load = () => import('../../js/voidbound/orbit-drift.mjs');
const apart = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const horizon = Math.acos(6371/6771);
const directions = [-.5,-.2,0,.3,.6];

test('the ground in the captain’s window starts as it was painted', async () => {
  const { groundPoint, groundBefore, groundNet } = await load();
  for (const knot of groundNet().knots) {
    const { place, light } = groundBefore(...knot,0);
    assert.ok(apart(place,groundPoint(...knot)) < 1e-6);
    assert.ok(Math.abs(light-1) < 1e-9);
  }
});

test('the whole cabin window tracks each point and its sunlight exactly, even after a backward seek', async () => {
  const { groundBefore, groundNet } = await load();
  const { knots, writePast } = groundNet();
  const past = new Float32Array(3*knots.length);
  for (const seconds of [0, 1/60, 16, 23.75, 3.5, 0]) {
    const expected = knots.flatMap(([angle, direction]) => {
      const { place, light } = groundBefore(angle, direction, seconds);
      return [...place, light];
    });
    writePast(past, seconds);
    assert.deepEqual(past, new Float32Array(expected), `window at ${seconds} s`);
  }
});

test('the edge of the Earth keeps its place while the ground passes', async () => {
  const { groundPoint, groundBefore } = await load();
  const edge = Array.from({ length:2400 },(_,i) => groundPoint(horizon,-1.2+i*.001));
  for (const direction of directions) for (const seconds of [3,9,15]) {
    const { place } = groundBefore(horizon,direction,seconds);
    assert.ok(Math.min(...edge.map(point => apart(point,place))) < 2,`${seconds} s at ${direction}`);
  }
});

test('the ground comes from the sunrise as fast as an orbit 400 km up passes it', async () => {
  const { groundPoint, groundBefore, paintedSun } = await load();
  const seconds = 10, turned = 7.67*seconds/6771;
  for (const angle of [.12,.2,.28]) {
    const { place, light } = groundBefore(angle,0,seconds);
    assert.ok(apart(place,groundPoint(angle+turned,0)) < .1,'the arc that the ship flew');
    assert.ok(Math.abs(place[0]-paintedSun[0]) < 3,'straight under the sun, whose track on the water stays');
    assert.ok(light < 1,'and leaves its light behind');
  }
  // The ground near the frame moves about as fast as before the windows of the bridge.
  const [x,y] = groundPoint(.115,0), [fromX,fromY] = groundBefore(.115,0,seconds).place;
  const speed = Math.hypot(x-fromX,y-fromY)/seconds;
  assert.ok(speed > 2 && speed < 6,`${speed.toFixed(1)} pixels of the painting per second`);
});

test('the window follows real time in the film and rests before the painting gets too soft', async () => {
  const { flown } = await load();
  const { timing } = await import('../../js/voidbound/edit.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const shot = (timing('distress').lead+timing('distress').tail+timing('distress').dissolve)/1000+openingAudio.distress.duration;
  assert.equal(flown(shot),shot);
  for (let t=0; t<120; t+=.1) {
    const step = flown(t+.1)-flown(t);
    assert.ok(step >= 0 && step < .1001,`no jump at ${t.toFixed(1)} s`);
  }
  assert.ok(flown(3600) < 25);
});

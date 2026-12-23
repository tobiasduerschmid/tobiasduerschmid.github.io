const { test } = require('node:test');
const assert = require('node:assert/strict');

// The strip in the mouth of the vent, as the film shows it. Times are seconds
// of the voice. The first picture is a second and a half before it.
async function vent() {
  const { impeller } = await import('../../js/voidbound/air-vent.mjs');
  const { soundCaptions } = await import('../../js/voidbound/foley.mjs');
  const { clasp, ventStrip } = await import('../../js/voidbound/vent-strip.mjs');
  const [[start,stop]] = soundCaptions.charter, speed = time => impeller(time).speed;
  const strip = ventStrip(speed,stop);
  const points = time => Array.from({ length:strip(time).length/3 },(_,i) => [...strip(time).slice(3*i,3*i+3)]);
  // Degrees from hanging down, positive away from the wall.
  const lift = time => {
    const [x,y,z] = points(time).at(-1).map((v,k) => v-clasp[k]);
    return Math.atan2(Math.sign(z)*Math.hypot(x,z),y)*180/Math.PI;
  };
  // The gusts move it to and fro. This is what is left without them.
  const held = time => Array.from({ length:9 },(_,i) => lift(time+(i-4)*.034)).reduce((sum,v) => sum+v)/9;
  return { start, stop, speed, points, lift, held };
}

test('while the fan runs, its air holds the strip out into the room and never at rest', async () => {
  const { start, lift, held } = await vent();
  assert.ok(held(start-.1) > 50,`${held(start-.1).toFixed(0)} degrees`);
  const seen = Array.from({ length:12 },(_,i) => lift(start-.12+i*.02));
  assert.ok(Math.max(...seen)-Math.min(...seen) > 2,'it flutters');
});

test('the strip sinks with the speed of the air', async () => {
  const { start, stop, speed, held } = await vent();
  const times = Array.from({ length:8 },(_,i) => start+(stop-start)*(i+.5)/8);
  const lifts = times.map(held);
  for (let i=1; i<lifts.length; i++) assert.ok(lifts[i] < lifts[i-1]+2,`${lifts.map(v => v.toFixed(0))} degrees`);
  // The weight of the tape against the push of the air on its face.
  for (const [i,time] of times.entries()) {
    const angle = lifts[i]*Math.PI/180, push = 4*speed(time)**2;
    let rest = 0;
    while (Math.sin(rest) < push*Math.cos(rest)**2) rest += .01;
    assert.ok(Math.abs(angle-rest) < .3,`${lifts[i].toFixed(0)} degrees in ${speed(time).toFixed(2)} of the wind`);
  }
});

test('without wind it swings through, comes to rest and hangs down', async () => {
  const { stop, lift } = await vent();
  const swing = Array.from({ length:60 },(_,i) => lift(stop+i*.02));
  assert.ok(Math.min(...swing) < -2 && Math.max(...swing.slice(20)) > 1,'past the vertical and back');
  for (let time=stop+3; time<stop+8; time+=.1) assert.ok(Math.abs(lift(time)) < 1,`${lift(time).toFixed(1)} degrees`);
});

test('the tape keeps its length, its clasp and its side of the bars', async () => {
  const { stop, points } = await vent();
  for (let time=stop-1.6; time<stop+4; time+=.05) {
    const tape = points(time);
    const length = tape.slice(1).reduce((sum,p,i) => sum+Math.hypot(...p.map((v,k) => v-tape[i][k])),0);
    assert.ok(Math.abs(length/186-1) < .02,`${length.toFixed(0)} at ${time.toFixed(2)} s`);
    assert.deepEqual(tape[0],points(stop)[0]);
    assert.ok(tape.every(([,,z]) => z > 62));
  }
});

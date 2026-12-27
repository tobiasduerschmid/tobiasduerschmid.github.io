'use strict';

// The shell of mirrors around the star in the clip "Cold plates": it is what the crew says about it. And the long camera flights in it, around it and across the rings: they may not jump, and touch nothing.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const load = name => import(pathToFileURL(path.join(__dirname, '../../js/voidbound', name)).href);
const dot = (a, b) => a.reduce((sum, v, i) => sum+v*b[i], 0), minus = (a, b) => a.map((v, i) => v-b[i]), long = a => Math.hypot(...a);
const earthWide = 12742, lightSpeed = 299792, starRadius = .75*696000; // kilometres, and kilometres a second

const least = list => list.reduce((a, b) => Math.min(a, b));
/** The sides of all mirrors, in kilometres, and how far their edges are from their axles, which run through their middles. */
async function mirrorSizes() {
  const { mirrors, starSize } = await load('cathedral-shape.mjs'), free = .985, length = free*starRadius/starSize, sides = [], arms = [], areas = []; // a mirror is a little smaller than its mesh, see mirrorVertex in cathedral-shaders.mjs
  for (let i = 0; i < mirrors.length; i += 10) {
    const [tip, one, two] = [0, 3, 6].map(k => [...mirrors.subarray(i+k, i+k+3)]), across = [minus(tip, one), minus(tip, two), minus(one, two)].map(v => long(v)*length), axle = minus(two, one).map(v => v*length/across[2]);
    sides.push(...across);
    const rises = minus(tip, one).map(v => v*length), aside = Math.sqrt(long(rises)**2-dot(rises, axle)**2);
    arms.push(2/3*aside);
    areas.push(across[2]*aside/2);
  }
  return { sides, arms, areas };
}

test('every plate is wider than Earth, as Malik says', async () => {
  assert.ok(least((await mirrorSizes()).sides) > earthWide);
});

test('all continents of Earth would fit on one plate, as Malik says', async () => {
  const continents = 149e6, smallest = least((await mirrorSizes()).areas); // square kilometres
  assert.ok(smallest > continents, `${(smallest/1e6).toFixed(0)} million square kilometres`);
});

test('light crosses the shell in seven seconds, as Sophia says', async () => {
  const { starSize } = await load('cathedral-shape.mjs');
  assert.equal(Math.round(2*starRadius/starSize/lightSpeed), 7);
});

test('in a dim the plates move at almost light speed, as Sophia says, and never faster than light', async () => {
  const [{ bursts, countAt, dim, phrases }, { shutAt }] = await Promise.all(['cold-plates-clock.mjs', 'dome-outside.mjs'].map(load)), arm = -least((await mirrorSizes()).arms.map(v => -v)), step = 1/2000;
  let fastest = 0;
  for (const [at, from, to] of [[countAt, bursts[0].at, bursts[0].at+dim.lasts], [shutAt, phrases.shell, phrases.doubt]]) for (let t = from; t < to; t += step) fastest = Math.max(fastest, Math.PI/2*Math.abs(at(t+step)-at(t))/step*arm);
  assert.ok(fastest > .9*lightSpeed && fastest < lightSpeed, `${(fastest/lightSpeed).toFixed(2)} times the speed of light`);
});

test('with reduced flicker the star still makes every dim of its count, but none of them takes more than a third of its light', async t => {
  const [{ bursts, closes, countAt, shutAt }, { setGentle }] = await Promise.all(['cold-plates-clock.mjs', 'gentle-light.mjs'].map(load));
  setGentle(true);
  t.after(() => setGentle(false));
  for (const { size, at, step } of bursts) {
    let dims = 0;
    for (let k = 1, tick = step/40; k < size*40; k++) {
      const [before, now, after] = [-1, 0, 1].map(i => countAt(at+(k+i)*tick));
      if (now > before && now >= after && now > .1) dims++;
      assert.ok(now < 1/3, `${now} at ${at+k*tick}`);
      if (at+k*tick < closes) assert.ok(shutAt(at+k*tick) < 1/3);
    }
    assert.equal(dims, size, `the group at ${at} s`);
  }
});

/** The flights by the clock of the film: where the camera is and where it looks, in lengths of its own scene. */
async function flights() {
  const [{ insideAt, inside }, { outsideAt }, ring, { phrases }] = await Promise.all(['dome-inside.mjs', 'dome-outside.mjs', 'ring-flight-path.mjs', 'cold-plates-clock.mjs'].map(load));
  const inShell = at => t => { const { eye, look, shut } = at(t); return { eye, ahead:look[2], dark:shut }; };
  return [
    { name:'inside the shell', at:inShell(insideAt), from:inside.from, to:inside.to },
    { name:'over the mirrors', at:inShell(outsideAt), from:70.5, to:phrases.doubt },
    { name:'across the rings', at:t => { const { from, look } = ring.cameraAt(t-phrases.setsOut); return { eye:from, ahead:look.slice(6) }; }, from:phrases.setsOut, to:phrases.setsOut+ring.lasts-.02 },
  ];
}

// While all mirrors are shut and the picture is dark the view may turn a little faster.
test('the camera glides: neither its place nor its direction ever jumps', async () => {
  const step = 1/60;
  for (const { name, at, from, to } of await flights()) {
    let before;
    for (let time = from; time <= to; time += step) {
      const { eye, ahead, dark = 0 } = at(time), moved = before && minus(eye, before.eye);
      if (before) assert.ok(Math.acos(Math.min(1, dot(ahead, before.ahead)/long(ahead)/long(before.ahead))) < step*(dark > .99 ? 70 : 60)*Math.PI/180, `${name}: the view turns too fast at ${time.toFixed(2)} s`);
      // From one picture to the next the way changes by far less than the way itself. From far away the same change is smaller in the picture.
      if (before?.moved) assert.ok(long(minus(moved, before.moved)) < .25*long(moved)+(name === 'across the rings' ? 4e-5 : Math.max(2e-5, 2.5e-4*(long(eye)-1))), `${name}: a jolt at ${time.toFixed(2)} s`);
      before = { eye, ahead, moved };
    }
  }
});

test('the camera stays on its side of the mirrors, and out of the star', async () => {
  const [{ starSize }, { plain }, [inner, outer]] = await Promise.all([load('cathedral-shape.mjs'), load('dome-places.mjs'), flights()]), away = ({ eye }) => long(eye);
  for (let t = inner.from; t < inner.to; t += 1/12) assert.ok(away(inner.at(t)) < 1 && away(inner.at(t)) > starSize, `inside at ${t.toFixed(2)} s: ${away(inner.at(t)).toFixed(4)}`);
  // The frames of the shell are flat, so their middles lie a little lower than the ball.
  for (let t = outer.from; t < outer.to; t += 1/12) assert.ok(away(outer.at(t)) > 1 && dot(outer.at(t).eye, plain.middle) > plain.high, `outside at ${t.toFixed(2)} s: ${away(outer.at(t)).toFixed(4)}`);
});

test('the camera flies between the arches and girders and touches none', async () => {
  const [{ templates, parts, cornerSize }, { outsideAt }] = await Promise.all(['cathedral-shape.mjs', 'dome-outside.mjs'].map(load)), steps = templates(), aMirror = .0198;
  let step;
  while (!(step = steps.next()).done);
  const all = Object.entries(parts).flatMap(([name, list]) => list.map(one => ({ one, shape:step.value[name][1] })));
  const { phrases } = await load('cold-plates-clock.mjs');
  for (let t = 68.4; t < phrases.doubt; t += .1) {
    const { eye } = outsideAt(t);
    for (const { one:{ place:p, middle, reach }, shape } of all) {
      if (long(minus(middle, eye)) > reach+aMirror) continue;
      for (let k = 0; k < shape.length; k += cornerSize) {
        const at = [0, 1, 2].map(i => shape[k+i]+shape[k+3+i]), there = [0, 1, 2].map(i => p[i]+p[3+i]*at[0]+p[6+i]*at[1]+p[9+i]*at[2]);
        assert.ok(long(minus(there, eye)) > .7*aMirror, `at ${t.toFixed(1)} s`);
      }
    }
  }
});

test('the Stargazer comes nearer to the moon all the time, and never turns back', async () => {
  const { lasts, moon, shipAt } = await load('ring-flight-path.mjs');
  let before = Infinity;
  for (let t = 0; t <= lasts; t += 1/30) {
    const far = long(minus(shipAt(t), moon.at));
    assert.ok(far < before, `at ${t.toFixed(2)} s`);
    before = far;
  }
});

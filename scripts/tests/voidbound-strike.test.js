const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { loadHull } = require('./helpers/voidbound-ship');

const load = async (...names) => Object.assign({}, ...await Promise.all(names.map(name => import(`../../js/voidbound/${name}.mjs`))));
const every = (from, to, step = 1/60) => Array.from({ length: Math.round((to-from)/step) }, (_, i) => from+i*step);

test('the clock counts to twelve, then names the emergency until the picture fades', async () => {
  const { clockReading, collapseStart, fieldOff, openingAudio } = await load('flight-clock', 'opening-cues');
  assert.match(clockReading(collapseStart).words, /^JUMP +\+00:12$/, 'twelve can be read on “Twelve.”');
  for (const time of every(fieldOff, openingAudio.crossing.duration)) {
    assert.deepEqual(clockReading(time), { words: 'EMERGENCY EXIT', turned: 1 }, `at ${time}`);
  }
});

test('the clock changes its words once and softly', async () => {
  const { clockReading, jumpStart, openingAudio } = await load('flight-clock', 'opening-cues');
  let before = 0;
  for (const time of every(jumpStart, openingAudio.crossing.duration)) {
    const { turned } = clockReading(time);
    assert.ok(turned >= before && turned-before < .1, `at ${time}`);
    before = turned;
  }
});

test('the blow turns and pushes the ship the way the rock was flying', async () => {
  const { strikePoint, drift, tumble } = await load('hull-strike');
  // Along the keel to the bow, down, out to starboard. The rock comes from
  // ahead, below and starboard.
  assert.ok(drift.every(v => v < 0), 'aft, up and to port');
  // The struck place itself moves away from the rock, on top of the drift.
  const [x, y, z] = strikePoint, [a, b, c] = tumble;
  assert.ok(a*y-b*x < 0 && c*x-a*z < 0, 'the struck side swings away');
  // Slowly: a great ship takes many seconds for a turn.
  assert.ok(Math.hypot(...tumble) > .03 && Math.hypot(...tumble) < .35);
});

test('the boulder strikes on its leading face while its centre remains outside', async () => {
  const { strikePoint, rockCentre, rockVelocity, rockRadius } = await load('hull-strike');
  // A tumbling stone can touch off-axis. The first point of contact must
  // be on the advancing half of the stone, within its irregular relief.
  const rim = strikePoint.map((v,i) => v-rockCentre[i]);
  // This ridge projects almost a full radius in the hull-normal direction.
  // Merely setting the centre a radius back along its oblique course would
  // put the stone about 14 m through the side.
  assert.ok(Math.abs(-rim[2]-rockRadius) < .1*rockRadius, 'centre clear of the side');
  assert.ok(rim.reduce((sum,v,i) => sum+v*rockVelocity[i],0) > 0, 'advancing face');
  assert.ok(Math.abs(Math.hypot(...rim)-rockRadius) < .2*rockRadius, 'contact on the rim');
});

test('the entire tumbling rock clears the shuttle bay on its way to the hull', async () => {
  const { rockCentre, rockVelocity, rockRadius, mouth } = await load('hull-strike','wanderer-fit');
  // Include the bevels and lighting along the outer collar.
  const aftEdge = mouth.along[0]-21, outerFace = mouth.face+2;
  const [x,,z] = rockCentre, [vx,,vz] = rockVelocity;
  // Seen from above, project the nearest corner of the hangar onto the
  // normal to the flight path. This bounds the gap along the whole line,
  // including between frames, even if the rock is level with the door.
  const gap = ((x-aftEdge)*vz+(outerFace-z)*vx)/Math.hypot(vx,vz);
  // Allow 60% above the nominal radius for the uneven silhouette, old
  // crater rims and surface relief, regardless of the spin at contact.
  assert.ok(gap > 1.6*rockRadius, `only ${gap} m from the centreline to the collar`);
});

test('solid starboard plating surrounds the strike through the return to the bay', async () => {
  const { Ray, Vector3 } = await import('../../js/vendor/three/0.185.1/three.module.min.js');
  const { strikePoint, rockRadius, keelPoint, buildShip, closeDesign } =
    await load('hull-strike','wanderer-frame','wanderer-geometry','wanderer-detail');
  const direction = new Vector3(0,0,-1);
  const hit = new Vector3();
  for (const view of ['compact','full','boarding']) {
    const { points, resting } = view === 'boarding' ? buildShip(closeDesign,{ openBay:true }) : await loadHull(view);
    // Look straight into the starboard plating at contact and eight
    // surrounding points. A hole reveals the far wall.
    const offsets = [-8,0,8];
    const probes = offsets.flatMap(x => offsets.map(y => {
      const origin = new Vector3(...strikePoint).add(new Vector3(x,y,rockRadius));
      return { x, y, ray:new Ray(origin,direction), distance:Infinity };
    }));
    const corner = i => new Vector3(...keelPoint(points.subarray(i,i+3)));
    for (let i=0; i<6*resting; i+=18) {
      if (Math.max(points[i+2],points[i+8],points[i+14]) <= 0) continue;
      const a = corner(i), b = corner(i+6), c = corner(i+12);
      for (const probe of probes) {
        if (probe.ray.intersectTriangle(a,b,c,false,hit)) {
          probe.distance = Math.min(probe.distance,probe.ray.origin.distanceTo(hit));
        }
      }
    }
    for (const { x, y, distance } of probes) {
      // The stepped armor around the impact is deeper than the flat centre.
      assert.ok(Math.abs(distance-rockRadius) < (x || y ? 12 : 1),
        `${view} hull at (${x},${y}) is ${distance-rockRadius} m behind the impact plane`);
    }
  }
});

test('what flies keeps its speed on the screen through the hit', async () => {
  const { hullStrike, jumpTime, openingAudio, sceneTime, timing } = await load('flight-clock', 'flight-time', 'opening-cues', 'edit');
  const film = voice => jumpTime(sceneTime('crossing', timing('crossing').lead/1000+voice));
  const rate = voice => (film(voice+.05)-film(voice))/.05;
  const before = rate(hullStrike-.1);
  for (const time of every(hullStrike, openingAudio.crossing.duration, .1)) {
    assert.ok(Math.abs(rate(time)/before-1) < .02, `at ${time}`);
  }
});

test('the core stands by until Mara calls it online, and is awake before Kite speaks', async () => {
  const { coreAt, openingAudio, openingPerformances } = await load('core-light', 'opening-cues', 'speech-cues');
  const { starts } = openingAudio.kite, online = starts[1]+openingPerformances['kite-1'][1].online/100;
  for (const time of every(-.3, online)) {
    const { inner, eye, rings, hall } = coreAt(time);
    assert.deepEqual([inner, eye, rings, hall], [0, 0, 0, 0], `at ${time}`);
  }
  const first = part => every(online, starts[2]).find(time => coreAt(time)[part] > .5);
  const order = ['inner', 'eye', 'rings', 'hall'].map(first);
  assert.deepEqual(order, [...order].sort((a, b) => a-b), 'the light spreads from the inside');
  const { inner, eye, rings, hall } = coreAt(starts[2]-.5);
  assert.deepEqual([inner, eye, rings, hall], [1, 1, 1, 1]);
});

test('the core answers its name, and speaks only while Kite does', async () => {
  const { coreAt, openingAudio, openingPerformances } = await load('core-light', 'opening-cues', 'speech-cues');
  const { starts, duration } = openingAudio.kite, name = starts[1]+openingPerformances['kite-1'][1].kite/100;
  assert.equal(coreAt(name).attention, 0);
  assert.ok(coreAt(name+.8).attention > .9);
  assert.ok(every(-.3, starts[2]).every(time => coreAt(time).speech === 0));
  assert.ok(every(starts[2], duration).filter(time => coreAt(time).speech > .5).length > 60);
  assert.ok(coreAt(duration+.6).speech < .05, 'then it rests');
});

test('without voices the core comes on by itself', async () => {
  const { coreAt } = await load('core-light');
  assert.equal(coreAt(undefined, 0).eye, 0);
  assert.deepEqual(coreAt(undefined, 4), { inner: 1, eye: 1, rings: 1, hall: 1, speech: 0, attention: 0 });
});

test('the log light follows each of the Captain’s entries and rests between them', async () => {
  const { loudnessAt, line, ends } = await load('log-loudness', 'cold-plates-people');
  let previousEnd = 0;
  for (const n of [0, 1, 40]) {
    const { begins } = line(n);
    assert.equal(loudnessAt((previousEnd+begins)/2), 0, `before entry ${n}`);
    const levels = every(begins, ends(n)).map(loudnessAt);
    assert.ok(levels.every(level => level >= 0 && level <= 1), `range during entry ${n}`);
    assert.ok(Math.max(...levels)-Math.min(...levels) > .5, `speech during entry ${n}`);
    previousEnd = ends(n);
  }
  assert.equal(loudnessAt(previousEnd+.5), 0);
});

for (const [film, light] of [['opening', 'kite-loudness'], ['new-instrument', 'log-loudness']]) {
  test(`${light} was measured on the voice track played in ${film}`, async () => {
    const { measuredFrom, storyFilms } = await load(light, 'story-films');
    const recording = readFileSync(new URL(storyFilms[film].sound));
    assert.equal(measuredFrom, createHash('sha256').update(recording).digest('hex'),
      'run uv run scripts/measure_kite_voice.py');
  });
}

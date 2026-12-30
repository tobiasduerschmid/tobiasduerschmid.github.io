// Check the moving scene in metres and film seconds, independent of a GPU.
const { before, test } = require('node:test');
const assert = require('node:assert/strict');

const load = name => import('../../js/voidbound/first-word/'+name+'.mjs');
let stagedAt, when, onReturn, begins, archive, cameraAt, cargo, transfers, inCarrier, stackOf, loadsAt;
let bones, carrier, record, cross, dot, inFrame, long, plus, unit;
before(async () => {
  ({ stagedAt } = await load('archive-staging'));
  ({ begins, when, onReturn, archive } = await load('glass-scenes'));
  ({ cameraAt } = await load('archive-path'));
  ({ cargo, transfers } = await load('glass-gather'));
  ({ inCarrier, stackOf } = await load('glass-way-up'));
  ({ loadsAt } = await load('glass-half-hour'));
  ({ carrier, record } = await load('glass-measures'));
  ({ bones } = await load('glass-suit-kinds'));
  ({ cross, dot, inFrame, long, plus, unit } = await load('glass-vectors'));
});

const distance = (p, q) => long(plus(p, q, -1));
const poses = after => stagedAt(after).people.map(({ pose }) => pose);
const loads = after => loadsAt(after, poses(after));
const clock = after => (after+begins).toFixed(3)+' s';
const joint = (points, at) => points.slice(at, at+3);

function armAt(pose, side) {
  const start = 12*(side ? bones.rightHand : bones.leftHand);
  const [shoulder, elbow, wrist] = [0, 3, 6].map(i => joint(pose.sleeves, 12*side+i));
  const upper = unit(plus(elbow, shoulder, -1)), fore = unit(plus(wrist, elbow, -1));
  const back = unit(joint(pose.bones, start+3)), fingers = unit(joint(pose.bones, start+6));
  return { wrist, upper, fore, back, fingers };
}

test('the wipe follows the fingertips across the cut and releases the snow between sweeps', async () => {
  const { handPrint, strokesOf, clearance } = await load('archive-dust-strokes');
  const hand = t => poses(t)[0];
  const sweep = strokesOf(hand, archive.from-begins, when.door);
  const tip = ({ x, z, dx, dz, lift }) => [x+.2*dx, lift, z+.2*dz];
  assert.ok(sweep.some(p => p.lift > .02), 'glove comes well clear of loose snow');
  for (const time of [when.found-.05, when.found+.05]) {
    assert.ok(handPrint(hand(time)).lift < .001, 'glove stays on glass at '+clock(time));
  }
  // A sweep keeps clearing the same strip until the glove is raised.
  // Moving sideways between passes must happen above the snow bank.
  const strokes = [];
  let touching, lifted = true;
  for (const p of sweep) {
    if (p.lift >= clearance) lifted = true;
    if (p.lift >= .001) { touching = null; continue; }
    if (!touching) {
      assert.ok(lifted, 'glove dragged through the snow on the return at '+clock(p.time));
      touching = { from:p.x, to:p.x, travel:0 };
      strokes.push(touching);
      lifted = false;
    }
    touching.travel += Math.abs(touching.to-p.x);
    touching.to = p.x;
  }
  assert.equal(strokes.length, 3);
  for (const [i, { from, to, travel }] of strokes.entries()) {
    const clears = i < 2 ? from-to : to-from;
    assert.ok(clears > .20 && travel-clears < .01, 'short or reversing stroke '+(i+1));
  }
  assert.ok(lifted, 'glove leaves the last ridge intact');
  for (let i = 1; i < sweep.length; i++) {
    const a = sweep[i-1], b = sweep[i];
    assert.ok(a.time < b.time);
    if (Math.min(a.lift, b.lift) >= clearance) continue;
    assert.ok(distance(tip(a), tip(b)) < .003, 'gap under a moving finger at '+clock(b.time));
  }
});

test('Sophia listens to all of Kite’s instruction, then guides the real lamp beam to the mark', async () => {
  const { ends, said } = await load('first-word-times');
  const { doorAt, doorPlaces, doorTimes } = await load('glass-door');
  const lamp = t => poses(t-begins)[0].lamp;
  const start = said('The manual is'), finished = ends('meets the mark');
  const rest = lamp(start), { mark } = doorPlaces;
  let hit = false;
  for (let t = start; t < doorTimes().sinks; t += 1/60) {
    const { at, aim } = lamp(t), pane = doorAt(t);
    const entry = plus(at, aim, -at[1]/aim[1]);
    assert.ok(distance(entry, pane.enters) < .001, 'detached beam at '+t);
    const x = entry[0] - mark[1]*pane.goes;
    const error = Math.hypot(x-mark[0], entry[2]-mark[2]);
    if (t <= finished+.1) {
      assert.ok(distance(at, rest.at) < .002 && dot(aim, rest.aim) > .9999, 'early tilt at '+t);
      assert.ok(error > .02 && !pane.met && !pane.runs, 'early response at '+t);
    }
    if (pane.met > .99 && pane.runs > 0) {
      assert.ok(error < .001, 'the lit mark misses the refracted ray at '+t);
      hit = true;
    }
  }
  assert.ok(hit, 'the door must respond');
});

test('six transfers, one cut to the second loaded carrier, and the same twelve plates in the case', async () => {
  const { inSlot, slots } = await load('glass-lift');
  const { farewellMoments } = await load('glass-farewell');
  const { held } = stagedAt(when.gathers-.01);
  assert.equal(slots.many, 12);
  assert.equal(carrier.capacity, 6);
  assert.equal(cargo.length, slots.many);
  assert.deepEqual(new Set(cargo.map(p => p.id)), new Set(Array.from({length:12}, (_, i) => i)));
  assert.equal(transfers.length, carrier.capacity);
  assert.equal(transfers[0].id, held.n, 'the first plate is already in Sophia’s hand');
  const occupied = [new Set(), new Set()];
  for (const { wearer, slot } of cargo) occupied[wearer].add(slot);
  for (const used of occupied) assert.deepEqual(used, new Set([0,1,2,3,4,5]));
  const leaving = stagedAt(when.crosses-.01);
  assert.deepEqual(new Set(transfers.map(({ id }) => id)),
    new Set(cargo.filter(entry => entry.wearer === 1).map(entry => entry.id)));
  for (const { id, loader, wearer, slot, from, to } of transfers) {
    assert.equal(loader, 0, 'Sophia fills Malik’s carrier in the one passage at the shelf');
    assert.deepEqual(cargo.find(page => page.id === id), { id, wearer, slot });
    const start = stagedAt(from).panes[id][3];
    const end = stagedAt(to);
    const seat = inCarrier(stackOf(end.people[wearer].pose), slot);
    assert.equal(wearer, 1-loader);
    assert.ok(distance(start, seat[3]) > record.tall, 'plate '+id+' must actually travel');
    assert.ok(distance(end.panes[id][3], seat[3]) < .001, 'plate '+id+' must seat');
    const rack = stackOf(leaving.people[wearer].pose);
    assert.ok(distance(leaving.panes[id][3], inCarrier(rack, slot)[3]) < .001);
  }
  for (const after of [when.gathers, transfers[3].to, when.crosses-.01, when.home]) {
    assert.ok(loads(after).every(load => !load.there), 'no duplicate cargo at '+clock(after));
  }
  for (const after of [when.crosses, when.writes, when.opensAgain, when.home-.01]) {
    assert.ok(loads(after).every(load => load.there), 'both loads at '+clock(after));
  }
  const first = stagedAt(when.home).packs.records;
  const last = stagedAt(farewellMoments.placed).packs.records;
  assert.equal(first.length, 12);
  assert.equal(last.length, 12);
  first.forEach((frame, i) => assert.equal(distance(frame[3], inSlot(i)) > .001, i === held.n));
  last.forEach((frame, i) => assert.ok(distance(frame[3], inSlot(i)) < .001, 'case slot '+i));
});

// A rotating plate can clear its neighbour's centre while its corner cuts
// through it. Check all face normals and edge cross products for separation.
function separate(a, b) {
  const half = [record.tall/2, record.tall/2, carrier.glass/2];
  const radius = (f, axis) => half.reduce((sum, d, k) => sum+d*Math.abs(dot(f[k], axis)), 0);
  const x = a.slice(0,3), y = b.slice(0,3), delta = plus(a[3], b[3], -1);
  const axes = [...x, ...y, ...x.flatMap(i => y.map(j => cross(i, j)))];
  return axes.filter(v => long(v) > 1e-7).map(unit).some(axis =>
    Math.abs(dot(axis, delta)) > radius(a, axis)+radius(b, axis));
}

function inView({ from, look, focal }, point) {
  const delta = plus(point, from, -1), z = dot(look.slice(6), delta);
  return z > 0 && Math.abs(dot(look, delta))*focal < 800*z &&
    Math.abs(dot(look.slice(3), delta))*focal < 450*z;
}

function projectedRims(t, who) {
  const rack = stackOf(poses(t)[who]);
  const { from, look, focal } = cameraAt(t);
  return Array.from({ length:carrier.capacity }, (_, i) => {
    const [right, up, , at] = inCarrier(rack, i);
    return [-1, 1].map(side => {
      const point = plus(plus(at, up, record.tall/2), right, side*record.tall/2);
      assert.ok(inView({ from, look, focal }, point), 'rim out of view at '+clock(t));
      const delta = plus(point, from, -1);
      const scale = focal/dot(look.slice(6), delta);
      return [scale*dot(look, delta), scale*dot(look.slice(3), delta), 0];
    });
  }).flat();
}

test('all six top edges line up across the time cut from his carrier to hers', () => {
  const next = Math.ceil((when.crosses+begins)*30)/30-begins;
  const before = projectedRims(next-1/30, 1), after = projectedRims(next, 0);
  before.forEach((p, i) => assert.ok(distance(p, after[i]) < .02*1600, 'rim '+Math.floor(i/2)));
});

test('the moonlit wide shot holds across the whole sentence and the quiet on either side', async () => {
  const { ends, said } = await load('first-word-times');
  const { onDescent, cameraCuts } = await load('glass-scenes');
  const phrase = 'They wanted somebody';
  const from = onDescent.hall, to = onDescent.light;
  assert.ok(begins+from <= said(phrase)-1 && begins+to >= ends(phrase)+1);
  assert.ok(!cameraCuts.some(cut => cut > begins+from && cut < begins+to));
  for (let t = from; t < to; t += .1) {
    const camera = cameraAt(t);
    for (const pose of poses(t)) {
      const head = joint(pose.trunk, 6);
      assert.ok(inView(camera, head) && distance(head, camera.from) > 6, 'wide view at '+clock(t));
    }
    assert.ok(inView(camera, [0, -1.65, 0]), 'round window at '+clock(t));
  }
});

test('we see down through Sophia’s visor after the question and up through it on the way home', async () => {
  const { ends, said } = await load('first-word-times');
  const { onDescent:{ depth, reports } } = await load('glass-scenes');
  const { inside, free } = onReturn;
  assert.ok(begins+depth >= ends('Sophia, what do you see'));
  assert.ok(begins+depth < said('It goes down') && begins+reports >= ends('every wall'));
  const vertical = t => cameraAt(t).look[7];
  assert.ok(vertical(when.speaks+.3) < -.9, 'her glove leads into the shaft');
  assert.ok(vertical(reports-.1) > -.6, 'she turns to the shelves');
  assert.ok(free-inside > 7, 'room to breathe twice on the return');
  assert.ok(vertical(free-.01) > vertical(inside)+.25, 'her view opens upward');
  for (const [start, end] of [[depth, reports], [inside, free]]) {
    assert.ok(!cameraAt(start-.01).visor && !cameraAt(end+.01).visor);
    for (let t = start; t < end; t += 1/30) {
      const { from, look, visor, focal } = cameraAt(t);
      const { trunk, head } = poses(t)[0], forward = head.frame[2];
      const offset = plus(from, joint(trunk, 6), -1);
      assert.ok(visor && focal < 800, 'wide visor at '+clock(t));
      assert.ok(long(offset) < .11 && dot(offset, forward) > .04, 'eye point at '+clock(t));
      assert.ok(dot(look.slice(6), forward) > .93, 'gaze at '+clock(t));
    }
  }
});

test('looking down inside her helmet never opens a hole in a sleeve', async () => {
  const { archiveCameraAt } = await load('archive-set');
  const { there } = await load('archive-staging');
  const { sleeveRadius, sleeveFrame, limbOf } = await load('glass-suit-sleeves');
  const { onDescent } = await load('glass-scenes');
  const shots = [[onDescent.depth, onDescent.reports], [onReturn.inside, onReturn.free]];
  for (const [from, to] of shots) {
    for (let t = from; t < to; t += 1/30) {
      const eye = archiveCameraAt(t), sophia = poses(t)[0];
      // In camera space the near plane is a rectangle. A point of
      // the sleeve could enter it even when the elbow itself is clear.
      const height = eye.near/eye.projectionMatrix.elements[5];
      for (const arm of [0, 1]) {
        const points = limbOf(sophia, arm);
        for (let i = 0; i <= 24; ++i) {
          const { middle } = sleeveFrame(points, sophia.size, i/24, 0, false);
          const { x, y, z } = there(middle).applyMatrix4(eye.matrixWorldInverse);
          const gap = Math.hypot(Math.max(0, Math.abs(x)-height*eye.aspect),
            Math.max(0, Math.abs(y)-height), z+eye.near);
          assert.ok(gap > sleeveRadius(i/24, false)*sophia.size, 'clipped arm '+arm+' at '+clock(t));
        }
      }
    }
  }
});

test('exposure and scattering stay continuous as Sophia starts to answer inside the helmet', async () => {
  const { apertureAt, gasAt } = await load('archive-light');
  const { onDescent:{ depth, reports } } = await load('glass-scenes');
  for (let t = depth+1/30; t < reports; t += 1/30) {
    for (const read of [apertureAt, time => gasAt(time).haze]) {
      assert.ok(Math.abs(read(t)/read(t-1/30)-1) < .05, 'brightness step at '+clock(t));
    }
  }
});

test('the score, arms and camera agree on the same phase of the climb after seeking', async () => {
  const { riseBeat, riseTime, cross, inFilm, inTake } = await load('glass-edit');
  const pastLock = inFilm(469.45);
  const first = riseBeat(cross), last = riseBeat(pastLock);
  for (let i = 0; i <= 1000; i++) {
    const beat = first+(last-first)*i/1000;
    const time = riseTime(beat);
    assert.ok(riseTime(beat-.001) < time, 'must keep swimming forward');
    assert.ok(Math.abs(riseBeat(time)-beat) < 1e-7);
  }
  assert.ok(Math.abs(inTake(pastLock)-469.45) < 1e-7, 'back on the original solve at the case');
});

test('each pack gives brief assists in free flight and the swimmers coast between them', async () => {
  const { glideAt } = await load('glass-glide');
  for (const person of [0, 1]) {
    let burning = 0, jets = 0, coasting = 0;
    for (let frame = 0; frame < when.end*60; frame++) {
      const t = frame/60, { open, lead } = glideAt(t, person);
      assert.ok(lead >= 0 && lead < .06, 'small advance at '+clock(t));
      if (t < when.flies || (t >= when.atShelf && t < when.crosses) || t >= when.home) {
        assert.equal(open+lead, 0, 'stationary pack at '+clock(t));
      }
      burning = open > 0 ? burning+1 : 0;
      assert.ok(burning <= 36, 'long burn at '+clock(t));
      if (t < when.crosses || t >= when.home) continue;
      if (burning) jets++;
      else if (lead > .01) coasting++;
    }
    assert.ok(jets > 0 && jets < .1*60*(when.home-when.crosses));
    assert.ok(coasting > jets);
  }
});

test('the camera keeps each moving pane in frame and the glove holds its rim until release', () => {
  const half = record.tall/2;
  for (const { id, loader, from, to, release } of transfers) {
    let grip;
    for (let n = 0; n <= Math.ceil((to-from)*60); n++) {
      const t = Math.min(to, from+n/60);
      const { panes, people } = stagedAt(t), pane = panes[id];
      const [right, up, , centre] = pane, camera = cameraAt(t);
      for (const x of [-half, half]) for (const y of [-half, half]) {
        const corner = plus(plus(centre, right, x), up, y);
        assert.ok(inView(camera, corner), 'cropped glass at '+clock(t));
      }
      for (const [other, frame] of panes.entries()) if (other !== id) {
        assert.ok(separate(pane, frame), 'plates '+id+' and '+other+' at '+clock(t));
      }
      if (t > release) continue;
      const wrist = people[loader].pose.palms.slice(6,9);
      const local = inFrame(pane, plus(wrist, centre, -1));
      grip ??= local;
      assert.ok(distance(local, grip) < .002, 'sliding grip at '+clock(t));
      assert.ok(distance(local, [half, local[1], 0]) < .13 && Math.abs(local[1]) < half,
        'the wrist must be within reach of the rim at '+clock(t));
    }
  }
});

// Check the physical path between rendered frames too. An instantaneous
// start or stop in the light animation used to kick the glove sideways.
function smoothReach(from, to, person, side, speed, acceleration, rate = 60) {
  let last, velocity;
  for (let n = 0; from+n/rate < to; n++) {
    const t = from+n/rate, { wrist } = armAt(poses(t)[person], side);
    if (last) {
      const v = plus(wrist, last, -1).map(x => x*rate);
      assert.ok(long(v) < speed, 'wrist speed at '+clock(t));
      if (velocity) assert.ok(distance(v, velocity)*rate < acceleration, 'wrist jolt at '+clock(t));
      velocity = v;
    }
    last = wrist;
  }
}

test('the glove slows to a stop on the rail and each returning reach is controlled', async () => {
  const { doorTimes } = await load('glass-door');
  const { moments } = await load('glass-light-steps');
  const opening = doorTimes().sinks-begins;
  smoothReach(opening-.2, when.lock, 0, 1, 1.3, 17);
  const landed = armAt(poses(opening+1)[0], 1).wrist;
  for (let t = opening+1; t < when.lock; t += 1/60) {
    assert.ok(distance(landed, armAt(poses(t)[0], 1).wrist) < .001, 'slipping on the rail');
  }
  smoothReach(when.glove-.75, when.half+.2, 0, 0, 2, 17);
  smoothReach(when.glove, when.half+.2, 0, 1, 2, 17);
  smoothReach(moments.shifts, moments.onHim, 0, 0, 1.4, 15, 120);
  smoothReach(when.gathers, when.crosses, transfers[0].loader, 1, 2.4, 29);
  for (const side of [0, 1]) smoothReach(when.home, when.end, 0, side, 1.5, 14);
});

test('both grips overlap before the lower glove lets go and the upper one stays on the same rim', async () => {
  const { takes } = await load('glass-shelf');
  const grip = [];
  for (let t = when.glove+.25; t < when.gathers; t += 1/60) {
    const { held, people } = stagedAt(t);
    const local = v => inFrame(held.frame, v);
    for (const side of [0, 1]) {
      if (side ? t < takes-.12 : t > takes) continue;
      const { wrist, back, fingers } = armAt(people[0].pose, side);
      const at = local(plus(wrist, held.frame[3], -1));
      grip[side] ??= { at, back:local(back), fingers:local(fingers) };
      const first = grip[side];
      assert.ok(distance(at, first.at) < .002, 'sliding along the edge at '+clock(t));
      assert.ok(dot(first.back, local(back)) > .999 && dot(first.fingers, local(fingers)) > .999,
        'rolling inside a closed grip at '+clock(t));
    }
    if (t >= takes-.12 && t <= takes+.2) {
      const camera = cameraAt(t);
      const depth = dot(plus(held.frame[3], camera.from, -1), camera.look.slice(6));
      assert.ok(Math.abs(depth-camera.focus) < .08, 'lost focus on the transfer at '+clock(t));
    }
  }
  const [{ at:lower }, { at:upper }] = grip;
  assert.ok(lower[1] < 0 && upper[1] > 0 && distance(lower, upper) > .115, 'space for two gloves');
  for (const [x, y, z] of [upper, lower]) {
    assert.ok(Math.abs(y) < record.tall/2 && Math.hypot(x-record.tall/2, z) < .12, 'beyond the rim');
  }
});

function chestAxes(pose) {
  return [0, 3, 6].map(i => unit(joint(pose.bones, 12*bones.chest+i)));
}

test('sleeves clear the chest and the work lights stay attached as she lifts the plate', async () => {
  const { glassAhead } = await load('glass-suit-hands');
  for (let t = when.atShelf; t < when.gathers; t += 1/60) {
    for (const pose of poses(t)) {
      const axes = chestAxes(pose), chest = joint(pose.bones, 12*bones.chest+9);
      const local = p => inFrame(axes, plus(p, chest, -1));
      const grip = joint(pose.bones, 12*bones.lamp+9);
      const [x, y, z] = local(grip);
      assert.ok(x < 0 && y > .22 && y < .36 && z > .12 && z < .23, 'lamp off strap at '+clock(t));
      const lens = joint(pose.bones, 12*bones.lamp+6);
      const bulb = plus(grip, lens, glassAhead-.025);
      for (const side of [0, 1]) {
        const { wrist } = armAt(pose, side), elbow = joint(pose.sleeves, 12*side+3);
        // Sample the padded forearm against the shell and belt. The rigid
        // chest is about 36 cm wide by 27 cm deep, plus the sleeve radius.
        const arm = plus(wrist, elbow, -1);
        for (let n = 0; n <= 20; n++) {
          const p = plus(elbow, arm, n/20);
          const [right, height, front] = local(p);
          if (height > .12 && height < .46) {
            assert.ok(Math.hypot(right/.23, front/.18) > 1, 'sleeve inside suit at '+clock(t));
          }
          assert.ok(distance(p, bulb) > .085, 'sleeve through lamp at '+clock(t));
        }
      }
    }
  }
});

test('the hands stay planted on the case and move with the shoulder during the recall', async () => {
  const { placed, comforts, closes } = (await load('glass-farewell')).farewellMoments;
  const [, malik] = poses(when.home);
  const lid = [0, 1].map(i => armAt(malik, i).wrist);
  const rail = armAt(poses(placed+1)[0], 0).wrist;
  let rests;
  for (let t = when.home; t < when.end; t += 1/60) {
    const [her, him] = poses(t);
    const right = armAt(him, 1).wrist;
    assert.ok(distance(armAt(him, 0).wrist, lid[0]) < .001, 'lost the lid at '+clock(t));
    if (t < comforts-.2 || t > closes+1.8) assert.ok(distance(right, lid[1]) < .001);
    if (t > placed+1 && t < closes+.7) assert.ok(distance(armAt(her, 0).wrist, rail) < .001);
    if (t > comforts+1.1 && t < closes+.3) {
      const offset = inFrame(chestAxes(her), plus(right, joint(her.sleeves, 0), -1));
      rests ??= offset;
      assert.ok(long(offset) < .18 && distance(offset, rests) < .002, 'slipping off the shoulder at '+clock(t));
    }
  }
});

// Each segment goes from the wrist to the far end of the glove.
// Its midpoint is inside the palm, so even at contact the centres stay apart.
function palmCentre({ palms }, side) {
  const start = 6*side;
  return [0, 1, 2].map(j => (palms[start+j]+palms[start+3+j])/2);
}

test('on the way down Malik can change hands and reach again without passing through Sophia’s glove', () => {
  for (let t = when.together-.5; t < when.parts; t += 1/60) {
    const [her, him] = poses(t), palm = palmCentre(her, 1);
    const gaps = [0, 1].map(side => distance(palm, palmCentre(him, side)));
    assert.ok(Math.min(...gaps) > .08, 'overlapping palms at '+clock(t));
    const since = t-when.together;
    if (Math.abs(since) < .1) assert.ok(gaps[0] < .12, 'first catch at '+clock(t));
    if (since > 1.1 && since < 1.4) assert.ok(gaps[1] < .12, 'handover at '+clock(t));
    if (since > 3 && since < 4) assert.ok(Math.min(...gaps) > .5, 'drift apart at '+clock(t));
    if (since > 6 && since < 8.5) assert.ok(gaps[1] < .12, 'second catch at '+clock(t));
  }
});

test('Sophia waits and they hold on as they rise before swimming apart', async () => {
  const { riseAt } = await load('glass-scenes');
  const centres = after => poses(after).map((pose, i) => palmCentre(pose, 1-i));
  const start = riseAt(5.5), end = riseAt(6.75);
  assert.ok(end-start > 1.25, 'linger on the grip');
  assert.ok(distance(...centres(riseAt(3.5))) > .5);
  const grip = distance(...centres(start));
  assert.ok(grip > .08 && grip < .12, 'room for two gloved palms');
  for (let t = start; t <= end; t += 1/60) {
    assert.ok(Math.abs(distance(...centres(t))-grip) < .002, 'slipping grip at '+clock(t));
  }
  for (const [i, hand] of centres(end).entries()) {
    assert.ok(hand[1]-centres(start)[i][1] > .4, 'the hands rise together');
  }
  assert.ok(distance(...centres(riseAt(8.25))) > .5);
});

test('Malik can see the light on her cheek when he tells her to hold still', async () => {
  const { said, ends } = await load('first-word-times');
  const { herWriting } = await load('archive-writing');
  const { toStar } = await load('archive-light');
  const { helmet, visor } = await load('glass-suit-shape');
  const { through } = await load('glass-vectors');
  for (let t = said('Hold still')-begins; t < ends('on your cheek')-begins; t += 1/60) {
    const { people, held, rises } = stagedAt(t);
    const [her, him] = people.map(({ pose }) => pose);
    const [, up, , centre] = held.frame;
    const mark = plus(centre, up, herWriting.at), ray = toStar(rises);
    // Follow the ray away from the star, from the mark to her cheek.
    // In helmet coordinates the swollen visor is a unit sphere.
    const middle = plus(her.head.origin, through(her.head.frame, helmet.middle), her.size);
    const local = v => inFrame(her.head.frame, v).map((x, k) => x/(1.04*her.size*helmet.radii[k]));
    const origin = local(plus(mark, middle, -1)), beam = unit(local(ray));
    const projection = dot(origin, beam), nearest = plus(origin, beam, -projection);
    assert.ok(projection > 1 && long(nearest) < 1, 'missed helmet at '+clock(t));
    const [x, y, z] = plus(nearest, beam, Math.sqrt(1-dot(nearest, nearest)));
    const across = Math.atan2(x, z)/visor.wide, upAngle = (Math.asin(y)-visor.tilt)/visor.tall;
    assert.ok(across**4+upAngle**4 < 1, 'light outside the visor at '+clock(t));
    const toward = unit(plus(joint(him.trunk, 6), joint(her.trunk, 6), -1));
    assert.ok(dot(toward, her.head.frame[2]) > .6, 'behind her visor at '+clock(t));
    assert.ok(dot(toward, him.head.frame[2]) < -.9, 'looking past her at '+clock(t));
  }
});

test('his pointing glove stays clear of her helmet in the picture', async () => {
  const { said, ends } = await load('first-word-times');
  const phrase = 'Sophia, it’s all of them';
  for (let t = said(phrase)-begins; t < ends(phrase)-begins; t += 1/60) {
    const [her, him] = poses(t), { from } = cameraAt(t);
    const head = plus(joint(her.trunk, 6), from, -1);
    const wrist = joint(him.palms, 6), reach = plus(joint(him.palms, 9), wrist, -1);
    // Project the helmet envelope into the plane of the glove at each
    // knuckle, so the test also catches overlap at different depths.
    for (const along of [0, .25, .5, .75, 1]) {
      const glove = plus(plus(wrist, reach, along), from, -1);
      const radius = .17*long(glove)/long(head);
      assert.ok(long(cross(unit(head), glove)) > radius+.074, 'overlap at '+clock(t));
    }
  }
});

test('the beam from the marked plate lands in her open palm, then on his visor', async () => {
  const { toStar } = await load('archive-light');
  const { herWriting } = await load('archive-writing');
  const { moments } = await load('glass-light-steps');
  for (let t = moments.inHerPalm; t < moments.sees; t += 1/60) {
    const { people, held, rises } = stagedAt(t);
    const [, up, , centre] = held.frame;
    const mark = plus(centre, up, herWriting.at), beam = toStar(rises);
    const helmet = people[1].pose.trunk.slice(6);
    const fromHelmet = plus(mark, helmet, -1);
    const local = inFrame(held.frame, plus(helmet, centre, -1));
    const gap = local.map((v, i) => Math.max(0, Math.abs(v)-(i === 2 ? carrier.glass : record.tall)/2));
    assert.ok(long(gap) > .20, 'plate inside helmet at '+clock(t));
    if (t <= moments.moves) {
      const { wrist, fore, back, fingers } = armAt(people[0].pose, 0);
      assert.ok(dot(fore, fingers) > Math.SQRT1_2, 'folded wrist at '+clock(t));
      assert.ok(dot(back, beam) < -.5, 'palm turned away at '+clock(t));
      const palm = plus(plus(wrist, fingers, .060), back, -.031);
      const toMark = plus(mark, palm, -1);
      assert.ok(dot(toMark, beam) > 0 && long(cross(beam, toMark)) < .025, 'missed palm at '+clock(t));
    } else if (t >= moments.onHim && t <= moments.onHim+.60) {
      assert.ok(dot(fromHelmet, beam) > 0 && long(cross(beam, fromHelmet)) < .10, 'missed visor at '+clock(t));
    }
  }
});

function checkArms(from, to) {
  const previous = new Map();
  for (let index = 0; ; index++) {
    const t = from+index/60;
    if (t >= to) break;
    for (const [person, pose] of poses(t).entries()) {
      for (const side of [0, 1]) {
        const id = 2*person+side;
        const where = 'arm '+id+' at '+clock(t);
        const { upper, fore, back, fingers } = armAt(pose, side);
        // With the thumb up, the back of a glove faces away from the
        // elbow's hinge plane. A reversed elbow can still hit both marks.
        const outside = unit(side ? cross(fore, upper) : cross(upper, fore));
        assert.ok(dot(outside, back) > 0, 'forearm rolled past a quarter turn on '+where);
        assert.ok(dot(upper, fore) < .99, 'straight elbow on '+where);
        assert.ok(dot(fore, fingers) > Math.SQRT1_2, 'folded wrist on '+where);
        if (previous.has(id)) {
          const last = previous.get(id);
          assert.ok(dot(last.back, back) > .98 && dot(last.fingers, fingers) > .98, 'glove snapped around on '+where);
        }
        previous.set(id, { back, fingers });
      }
    }
  }
}

test('the wrists and elbows stay within reach while sweeping the glass, bracing and tilting the lamp', () => {
  checkArms(archive.from-begins, when.door);
  checkArms(when.door, when.lock);
});

test('the lamp turn, descent, handholds and plate transfer keep a natural arm bend', () => {
  const beats = [when.lock, when.dark, when.herFace, when.leaves, when.swims, when.faces, when.gathers];
  for (let i = 1; i < beats.length; ++i) checkArms(beats[i-1], beats[i]);
});

test('they can set the plate down, brace on the glass and reach a shoulder without a wrist flip', () => {
  checkArms(when.home, when.end);
});

test('neither crew member folds a wrist or reverses an elbow loading glass and returning empty', () => {
  checkArms(when.gathers, when.crosses);
});

test('the elbows keep their bend and the gloves stay on the thumb side of the forearms as they catch and release', () => {
  checkArms(when.crosses, onReturn.beyond);
  checkArms(onReturn.beyond, when.home);
});

test('the lock opens before the returning swimmers and their loads reach its petals', async () => {
  const { lock, hangs, ring } = await load('glass-lock-measures');
  const { turnOfPetal } = await load('glass-lock');
  const petals = Array.from({length:lock.stems}, (_, n) => n);
  assert.ok(petals.every(n => turnOfPetal(when.crosses, n) === 0));
  let crossed = false;
  for (let t = when.opensAgain; t < when.home; t += 1/60) {
    const smallest = Math.min(...petals.map(n => turnOfPetal(t, n)));
    const opening = ring.inner*(1-Math.cos(smallest));
    const check = ([x, y, z], radius) => {
      if (y+radius < -hangs-ring.inner || y-radius > -hangs+ring.high) return;
      assert.ok(Math.hypot(x, z)+radius < opening, 'obstructed at '+clock(t));
      if (y > -hangs) crossed = true;
    };
    for (const pose of poses(t)) {
      check(pose.trunk.slice(6), .195);
      check(pose.chest, .218);
      for (const slot of [0, carrier.capacity-1]) {
        const [right, up, , centre] = inCarrier(stackOf(pose), slot);
        const half = record.tall/2;
        for (const x of [-half, half]) for (const y of [-half, half]) {
          check(plus(plus(centre, right, x), up, y), .025);
        }
      }
    }
  }
  assert.ok(crossed, 'show the crossing before the cut to the surface');
});

test('seeking back past the case restores the moving glass, pose and light', () => {
  const firstPass = transfers.map(({ from, release }) => {
    const t = (from+release)/2, { people, panes, gold } = stagedAt(t);
    return { t, frame:structuredClone({ people, panes, gold }) };
  });
  for (let t = when.home; t < when.end; t += .15) stagedAt(t);
  for (const { t, frame } of firstPass.reverse()) {
    const { people, panes, gold } = stagedAt(t);
    assert.deepEqual({ people, panes, gold }, frame, clock(t));
  }
});

test('a full-film exposure never borrows light across an archive camera cut', async () => {
  const { firstWord } = await load('first-word-film');
  const { cameraCuts, archive } = await load('glass-scenes');
  const { cutTimes } = await import('../stargazer-render/shutter.mjs');
  const cuts = cutTimes(firstWord);
  for (const at of [archive.from, ...cameraCuts, archive.to]) {
    assert.ok(cuts.some(cut => Math.abs(cut-at) < 1e-6), 'missing cut at '+at);
  }
});

test('the apparent travel of a fixed shelf is measured within a single shot even at a cut', async () => {
  const { shelfExposure, cameraCuts } = await load('glass-scenes');
  const shot = t => cameraCuts.findLast(cut => cut-begins <= t);
  const angle = onReturn.hands;
  for (const t of [when.atShelf, when.answers, angle-.001, angle, angle+.001, when.writes-.001]) {
    const other = shelfExposure(t);
    assert.ok(Math.abs(other-t) > 0 && Math.abs(other-t) <= 1/30, 'short exposure at '+clock(t));
    assert.equal(shot(other), shot(t), 'shelf jumps between angles at '+clock(t));
  }
  for (const t of [when.gathers, transfers.at(-1).to, when.writes, when.home]) {
    assert.equal(shelfExposure(t), undefined, 'no sweep at '+clock(t));
  }
});

test('a frame on a cut shows the same shot in the full film, the excerpt and a resumed render', async () => {
  const { frameTime } = await import('../stargazer-render/shutter.mjs');
  const { cameraCuts, archive } = await load('glass-scenes');
  for (const fps of [30, 60]) {
    for (const cut of cameraCuts) {
      const index = Math.ceil((cut-archive.from)*fps-1e-8);
      const first = frameTime(archive.from, index, fps);
      assert.ok(first >= cut && frameTime(archive.from, index-1, fps) < cut, 'camera cut at '+cut);
      assert.equal(first, frameTime(0, Math.round(archive.from*fps)+index, fps));
      const start = Math.floor(index/(6*fps))*6;
      assert.equal(first, frameTime(archive.from+start, index-start*fps, fps));
    }
  }
  assert.ok(Math.abs(frameTime(.015, 1, 30)-(.015+1/30)) < 1e-12, 'keep a fractional start');
});

test('the silent viewing and reading versions preserve the reveals and the Captain’s pause', async () => {
  const { firstWord } = await load('first-word-film');
  const { said } = await load('first-word-times');
  const { lineAt, sceneAt, transcriptOf } = await import('../../js/voidbound/film-in-words.mjs');
  const { englishCaptions } = firstWord;
  let end = 0;
  for (const { at, until } of englishCaptions) {
    assert.ok(at >= end && at < until && until <= firstWord.length, 'caption at '+at);
    end = until;
  }
  for (const phrase of ['Come back', 'Look, now']) {
    const time = said(phrase);
    assert.ok(!lineAt(firstWord, time-.1)?.words.includes(phrase));
    assert.ok(lineAt(firstWord, time).words.startsWith(phrase));
  }
  assert.doesNotMatch(sceneAt(firstWord, begins+onReturn.opens-.1).picture, /carving|long.tail/i);
  assert.match(sceneAt(firstWord, begins+onReturn.opens+4).picture, /larger.*smaller/);
  assert.match(sceneAt(firstWord, begins+onReturn.inside+1.4).picture, /breath.*glass/i);
  assert.match(sceneAt(firstWord, begins+onReturn.answers+1.36).picture, /fingers/i);
  const captioned = transcriptOf(firstWord).flatMap(scene => scene.lines);
  assert.ok(captioned.some(({ at, words }) => at >= begins+when.gathers &&
    at < begins+when.crosses && /click/i.test(words)));
});

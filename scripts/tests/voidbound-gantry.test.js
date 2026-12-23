'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

// The two inspectors are on screen from the end of the photographs until the
// yard dissolves into orbit. One unit is about a centimetre.
const first = 16.5, last = 30.5, step = 1 / 30;
const times = Array.from({ length: Math.round((last - first) / step) }, (_, i) => first + i * step);
const people = import('../../js/voidbound/yard-crew-pose.mjs');
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const world = ({ root, size }, p) => p.map((v, i) => root[i] + size * v);
const chest = person => world(person, person.bones[1].origin);
const face = person => world(person, person.bones[2].origin.map((v, i) => v - 20 * person.bones[2].frame[2][i]));
const hands = person => person.bones.slice(3, 5).map(hand => world(person, hand.origin));

test('both inspectors keep their boots planted on the deck', async () => {
  const { inspectors } = await people;
  const start = inspectors(first);
  for (const t of times) inspectors(t).forEach((person, who) => {
    person.bones.slice(5).forEach((foot, i) => {
      const before = start[who].bones[5 + i].origin;
      assert.ok(distance(foot.origin, before) < 1e-9, `A boot slides at ${t.toFixed(2)}`);
      // The sleeve of the leg ends in the boot, and the sole is 11 below it.
      assert.ok(distance(person.sleeves[2 + i].c, foot.origin) < .6, `A leg lets go of its boot at ${t.toFixed(2)}`);
      assert.ok(Math.abs(foot.origin[1] + 11) < 1e-9);
    });
  });
});

test('a hand holds the rail unless it points', async () => {
  const { inspectors, deckRail } = await people;
  const free = [[0, 0], [0, 0]];
  for (const t of times) inspectors(t).forEach((person, who) => {
    const away = hands(person).map(([, y, z]) => Math.hypot(y - deckRail.y, z - deckRail.z));
    away.forEach((d, i) => { if (d > 1.5) free[who][i] += step; });
    assert.ok(Math.min(...away) < 1.5, `Inspector ${who} lets go with both hands at ${t.toFixed(2)}`);
  });
  assert.ok(free[0][0] > 3 && free[0][0] < 6.5, 'One hand points out the tug and comes back');
  assert.deepEqual([free[0][1], ...free[1]], [0, 0, 0], 'The other three stay on the rail');
});

test('elbows and knees bend one way and limbs keep their length', async () => {
  const { inspectors, limbs } = await people;
  for (const t of times) for (const person of inspectors(t)) {
    person.sleeves.slice(0, 4).forEach(({ a, b, c }, i) => {
      const [upper, lower] = i < 2 ? [limbs.upperArm, limbs.forearm] : [limbs.thigh, limbs.shin];
      assert.ok(Math.abs(distance(a, b) - upper) < .01 && Math.abs(distance(b, c) - lower) < .01);
      if (i < 2) return;
      // The knee lies in front of the line from hip to ankle.
      const forward = person.bones[3 + i].frame[2].map(v => -v);
      const middle = a.map((v, k) => (v + c[k]) / 2);
      assert.ok(b.reduce((sum, v, k) => sum + (v - middle[k]) * forward[k], 0) > 0, `A knee bends backwards at ${t.toFixed(2)}`);
    });
  }
});

test('neither inspector ever freezes, jerks or keeps time with the other', async () => {
  const { inspectors } = await people;
  const tracks = [0, 1].map(who => times.map(t => chest(inspectors(t)[who])));
  const heads = [0, 1].map(who => times.map(t => face(inspectors(t)[who])));
  for (const track of [...tracks, ...heads]) {
    const span = Math.round(2 / step);
    for (let i = span; i < track.length; i += 5) {
      const window = track.slice(i - span, i);
      const travel = Math.max(...window.map(p => distance(p, window[0])));
      assert.ok(travel > .35, `Stands like a statue around ${times[i].toFixed(1)}`);
    }
    for (let i = 2; i < track.length; i++) {
      const change = track[i].map((v, k) => (v - 2 * track[i-1][k] + track[i-2][k]) / step ** 2);
      assert.ok(Math.hypot(...change) < 160, `Jerks at ${times[i].toFixed(2)}`);
    }
  }
  const speed = track => track.slice(1).map((p, i) => p[1] - track[i][1]);
  const [a, b] = tracks.map(speed);
  const mean = x => x.reduce((sum, v) => sum + v, 0) / x.length;
  const [ma, mb] = [mean(a), mean(b)];
  const shared = mean(a.map((v, i) => (v - ma) * (b[i] - mb)));
  const spread = Math.sqrt(mean(a.map(v => (v - ma) ** 2)) * mean(b.map(v => (v - mb) ** 2)));
  assert.ok(Math.abs(shared / spread) < .4, 'They breathe in step');
});

test('the inspectors watch the ship and the tug, away from the camera', async () => {
  const { inspectors } = await people;
  const looking = who => times.filter(t => {
    const [, , back] = inspectors(t)[who].bones[2].frame;
    return back[2] > .6 && back[0] > .1;   // ahead and to the left
  }).length / times.length;
  assert.ok(looking(0) > .75);
  assert.ok(looking(1) > .95);
});

test('every arm and leg casts a shadow along its whole length', async () => {
  const { inspectors } = await people;
  const { silhouette } = await import('../../js/voidbound/yard-crew.mjs');
  const away = (p, [a, b]) => {
    const along = b.map((v, i) => v - a[i]);
    const s = Math.min(1, Math.max(0, along.reduce((sum, v, i) => sum + v * (p[i] - a[i]), 0) / distance(a, b) ** 2));
    return distance(p, a.map((v, i) => v + s * along[i]));
  };
  for (const t of [first, 21.5, 28]) for (const person of inspectors(t)) {
    const casters = silhouette(person);
    person.sleeves.slice(0, 4).forEach(({ a, b, c }, limb) => {
      for (const p of [a, b, c]) {
        assert.ok(Math.min(...casters.map(caster => away(world(person, p), caster))) < 3, `Limb ${limb} has a gap in its shadow at ${t}`);
      }
    });
  }
});

test('the pointing hand shows its fingers beyond the palm from the camera', async () => {
  const { inspectors } = await people;
  // The camera looks along z from far behind the pair, so x and y are what it sees.
  const seen = p => p.slice(0, 2);
  for (const t of [20.6, 21.5, 22.5]) {
    const [person] = inspectors(t);
    // After both arms and legs come the digits of the left hand, thumb first.
    const wrist = seen(person.sleeves[0].c);
    const fingers = person.sleeves.slice(5, 9);
    assert.equal(fingers.length, 4);
    for (const { a, c } of fingers) {
      const palm = seen(a).map((v, i) => v - wrist[i]), size = Math.hypot(...palm);
      const beyond = seen(c).reduce((sum, v, i) => sum + (v - seen(a)[i]) * palm[i], 0) / size;
      assert.ok(beyond > 3, `A finger hangs or hides at ${t}: ${beyond.toFixed(1)}`);
    }
  }
});

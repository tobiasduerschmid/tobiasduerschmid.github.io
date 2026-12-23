const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

/**
 * The people of the greenhouse in the Mars briefing move as people do: within what joints can do, on bones that keep
 * their length, on feet that stay where they stand, with their hands on what they push or put right.
 */

const root = path.join(__dirname, '../..');
const people = '../../js/stakeholder-interview/living-painting/scenes/residents-cooperative/people';
const load = names => Promise.all(names.map(name => import(`${people}/${name}.mjs`)));

const DEGREES = 180 / Math.PI;
const minus = (a, b) => a.map((value, i) => value - b[i]);
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const apart = (a, b) => Math.hypot(...minus(a, b));
const cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];
const back = vector => vector.map(value => -value);
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) * DEGREES;
const within = (axes, vector) => axes.map(axis => dot(vector, axis));      // ahead, right, up

/** One man's walk, from the planters through the airlock. `paces` keeps his stride the same all the way. */
async function walkOf(name) {
  const [{ createGait }, { createWay }, { walkerPose, trolleyStance }, { MAN }, { [`${name}Man`]: man }] = await load(['gait', 'floor', 'pose', 'skeleton', name]);
  const { walk, trolley: { wheelbase }, build } = man;
  const way = createWay(walk.places);
  const gait = createGait({ ...walk, end: way.length, straight: MAN.thigh + MAN.shank, strideAt: () => walk.stride.level });
  return { walk, build, end: way.length, pose: rolled => walkerPose({ way, gait, wheelbase, build }, rolled), trolley: rolled => trolleyStance(way, rolled, wheelbase) };
}

/** How far every joint of a body is turned, in degrees. */
function jointsOf(bones) {
  const joints = {};
  for (const [side, sign] of [['R', 1], ['L', -1]]) {
    const [upper, fore, hand, thigh, shin, foot] = ['upper', 'fore', 'hand', 'thigh', 'shin', 'foot'].map(name => bones[`${name}${side}`].axes);
    const along = back(fore[2]), arrives = within(hand, along), hangs = within(bones.pelvis.axes, back(thigh[2])), leans = within(foot, shin[2]);
    joints[`elbow ${side}`] = angle(back(upper[2]), along);
    joints[`wrist ${side}, to the palm`] = Math.atan2(arrives[2], arrives[0]) * DEGREES;
    joints[`wrist ${side}, to its sides`] = Math.atan2(arrives[1] * sign, Math.hypot(arrives[0], arrives[2])) * DEGREES;
    // How the forearm is turned: the back of the hand against the hinge of the elbow. At 0 the thumb is up.
    const outward = minus(upper[1], along.map(value => value * dot(upper[1], along))).map(value => value * sign), over = cross(along, outward).map(value => value * sign);
    joints[`forearm ${side}`] = Math.atan2(dot(hand[2], over), dot(hand[2], outward)) * DEGREES;
    joints[`shoulder ${side}`] = angle(back(upper[2]), back(bones.chest.axes[2]));
    joints[`hip ${side}, ahead`] = Math.atan2(hangs[0], -hangs[2]) * DEGREES;
    joints[`hip ${side}, aside`] = Math.asin(hangs[1] * sign) * DEGREES;
    joints[`knee ${side}`] = angle(thigh[2], shin[2]);
    joints[`ankle ${side}`] = Math.atan2(leans[0], leans[2]) * DEGREES;
  }
  const [looks, ear] = [0, 1].map(axis => within(bones.chest.axes, bones.head.axes[axis])), [faces, shoulder] = [0, 1].map(axis => within(bones.pelvis.axes, bones.chest.axes[axis]));
  return {
    ...joints,
    'neck, aside': Math.atan2(looks[1], looks[0]) * DEGREES, 'neck, back': Math.asin(looks[2]) * DEGREES, 'neck, tilted': Math.asin(ear[2]) * DEGREES,
    'waist, aside': Math.atan2(faces[1], faces[0]) * DEGREES, 'waist, back': Math.asin(faces[2]) * DEGREES, 'waist, tilted': Math.asin(shoulder[2]) * DEGREES,
  };
}

/** What healthy adults can do, in degrees, from published ranges of motion. */
const REACH = {
  elbow: [0, 150], 'wrist, to the palm': [-70, 80], 'wrist, to its sides': [-35, 30], forearm: [-88, 90], shoulder: [0, 175],
  'hip, ahead': [-25, 120], 'hip, aside': [-30, 45], knee: [0, 140], ankle: [-50, 35],
  'neck, aside': [-80, 80], 'neck, back': [-60, 60], 'neck, tilted': [-40, 40], 'waist, aside': [-45, 45], 'waist, back': [-80, 30], 'waist, tilted': [-30, 30],
};

function assertHuman(bones, body, when) {
  for (const [joint, turned] of Object.entries(jointsOf(bones))) {
    const [least, most] = REACH[joint.replace(/ [RL]/, '')];
    assert.ok(turned >= least - .5 && turned <= most + .5, `${joint} is turned to ${turned.toFixed(0)} degrees ${when}`);
  }
  for (const side of ['R', 'L']) {
    for (const [from, to, length] of [['thigh', 'shin', body.thigh], ['shin', 'foot', body.shank], ['upper', 'fore', body.upperArm], ['fore', 'hand', body.foreArm]]) {
      const stretched = apart(bones[from + side].at, bones[to + side].at) - length;
      assert.ok(Math.abs(stretched) < .006, `${from} ${side} is ${(stretched * 1000).toFixed(0)} mm too long ${when}`);
    }
  }
}

test('nobody in the greenhouse turns a joint further than a person can, or stretches a bone', async () => {
  const [{ boardPose }, { ROUND }, { MAN, WOMAN }] = await load(['board-pose', 'board-acts', 'skeleton']);
  for (let time = 0; time < ROUND; time += .05) assertHuman(boardPose(time), WOMAN, `at the board after ${time.toFixed(2)} s`);
  for (const name of ['near', 'far']) {
    const { pose, end } = await walkOf(name);
    for (let rolled = 0; rolled < end; rolled += .02) assertHuman(pose(rolled).bones, MAN, `for the ${name} man after ${rolled.toFixed(2)} m`);
  }
});

test('the men push their loads at an easy pace, on a straight leg, leaning forward', async () => {
  for (const name of ['near', 'far']) {
    const { walk, pose } = await walkOf(name);
    const stepsAMinute = 60 * walk.speed / walk.stride.level;
    assert.ok(stepsAMinute > 62 && stepsAMinute < 125, `${stepsAMinute.toFixed(0)} steps a minute`);

    // The right leg all along one stride: its knee and ankle, and whether the foot is in the air.
    const stride = [];
    for (let rolled = 2; rolled < 2 + 4.2 * walk.stride.level; rolled += .01) {
      const { bones, feet } = pose(rolled), joints = jointsOf(bones);
      stride.push({ bend: joints['knee R'], ankle: joints['ankle R'], flies: feet.R.up > 0 });
      const push = minus(bones.handR.at, bones.pelvis.at), trunk = minus(bones.neck.at, bones.pelvis.at);
      assert.ok(push[0] * trunk[0] + push[2] * trunk[2] > 0, `leans back after ${rolled.toFixed(2)} m`);
    }
    // Slow walking, as measured: the knee is nearly straight as the foot lands, gives a little under the weight, and
    // stays nearly straight. It already bends before the foot leaves, and by about 50 degrees as the leg swings through.
    // The 60 degrees and more of brisk walking look like prancing at this pace.
    const lands = stride.findIndex(({ flies }, i) => i > 0 && !flies && stride[i - 1].flies);
    const leaves = stride.findIndex(({ flies }, i) => i > lands && flies);
    const again = stride.findIndex(({ flies }, i) => i > leaves && !flies);
    const part = (key, from, to) => stride.slice(from, to).map(moment => moment[key]);
    const stands = leaves - lands, share = stands / (again - lands);
    assert.ok(share > .6 && share < .7, `the foot stands for ${(100 * share).toFixed(0)} % of the stride`);
    assert.ok(stride[lands].bend < 14, `lands with a knee bent by ${stride[lands].bend.toFixed(0)} degrees`);
    const gives = Math.max(...part('bend', lands, lands + Math.round(stands * .4)));
    assert.ok(gives > 6 && gives < 20, `gives by ${gives.toFixed(0)} degrees`);
    assert.ok(Math.min(...part('bend', lands + Math.round(stands * .4), leaves)) < 12, 'stands on a straight leg');
    assert.ok(stride[leaves].bend > 24, `the foot is torn off a leg bent by only ${stride[leaves].bend.toFixed(0)} degrees`);
    const swings = Math.max(...part('bend', leaves, again));
    assert.ok(swings > 44 && swings < 58, `swings through with ${swings.toFixed(0)} degrees`);
    // A foot in the air hangs nearly square to its shin. Held level instead, it would seem to be stamped along.
    const hangs = Math.max(...part('ankle', leaves, again));
    assert.ok(hangs < 15, `the toes are pulled up by ${hangs.toFixed(0)} degrees as the leg swings through`);
  }
});

test('the men keep their feet where they put them and their hands on the bar, all the way through the airlock', async () => {
  for (const name of ['near', 'far']) {
    const { build, end, pose, trolley } = await walkOf(name);
    let before;
    for (let rolled = 0; rolled < end; rolled += .02) {
      const now = pose(rolled), stance = trolley(rolled);
      for (const side of ['R', 'L']) {
        const flat = moment => moment?.feet[side].up === 0 && Math.abs(moment.feet[side].pitch) < .001;
        if (flat(now) && flat(before)) {
          assert.ok(apart(now.bones[`foot${side}`].at, before.bones[`foot${side}`].at) < .002, `a foot slides after ${rolled.toFixed(2)} m`);
        }
        const wrist = apart(now.bones[`hand${side}`].at, stance.place(...build.grips[side]));
        assert.ok(wrist > .06 && wrist < .11, `a hand is ${(wrist * 100).toFixed(0)} cm from the bar after ${rolled.toFixed(2)} m`);
      }
      before = now;
    }
  }
});

test('the woman at the board stands on her feet: none slides, and her weight is over the one that stays down', async () => {
  const [{ boardPose }, { ROUND, STEPS }] = await load(['board-pose', 'board-acts']);
  const second = 60;
  let before = boardPose(0);
  for (let i = 1; i <= ROUND * second; i++) {
    const now = boardPose(i / second);
    for (const side of ['R', 'L']) {
      const [was, is] = [before, now].map(bones => bones[`toes${side}`].at);
      if (was[1] < .006 && is[1] < .006) assert.ok(apart(was, is) < .0012, `foot ${side} slides at ${(i / second).toFixed(2)} s`);
    }
    before = now;
  }
  for (const { side, lifts } of STEPS) {
    const { pelvis, [`foot${side === 'R' ? 'L' : 'R'}`]: stays, [`foot${side}`]: leaves } = boardPose(lifts);
    const from = foot => Math.hypot(pelvis.at[0] - foot.at[0], pelvis.at[2] - foot.at[2]);
    assert.ok(from(stays) < .16 && from(stays) < from(leaves), `she lifts foot ${side} at ${lifts} s before her weight is off it`);
  }
});

test('a photo only turns while a hand of hers is on it', async () => {
  const [{ boardPose, photosTurned }, { ROUND }, { seenThere, WALL }] = await load(['board-pose', 'board-acts', 'board-view']);
  // The photos in painting pixels, with the width of a finger around them.
  const papers = { friends: [3280, 828, 3464, 986], landscape: [3362, 1010, 3506, 1142] };
  const turned = new Set();
  for (let time = 0; time < ROUND; time += .05) {
    for (const [name, [left, top, right, bottom]] of Object.entries(papers)) {
      const speed = Math.abs(photosTurned(time + .05)[name] - photosTurned(time)[name]) * DEGREES / .05;
      if (speed < .5) continue;
      turned.add(name);
      const bones = boardPose(time);
      const holds = ['tipsR', 'tipsL'].some(tips => {
        const [x, y, z] = seenThere(bones[tips].at);
        return x > left && x < right && y > top && y < bottom && WALL - z < .07;
      });
      assert.ok(holds, `the ${name} photo turns by itself at ${time.toFixed(2)} s`);
    }
  }
  assert.deepEqual([...turned].sort(), ['friends', 'landscape'], 'she puts both photos right');
});

test('the woman at the board is busy, moves at a human pace, and comes round to where she began', async () => {
  const [{ boardPose }, { ROUND }] = await load(['board-pose', 'board-acts']);
  const [first, last] = [boardPose(0), boardPose(ROUND)];
  for (const [bone, { at }] of Object.entries(first)) assert.ok(apart(at, last[bone].at) < .002, `${bone} jumps as her round starts again`);

  const step = 1 / 30, still = { handR: 0, head: 0 };
  let before = first;
  for (let time = step; time < ROUND; time += step) {
    const now = boardPose(time);
    for (const [bone, most] of [['handR', 2], ['handL', 2], ['pelvis', .8], ['head', .9]]) {
      const speed = apart(now[bone].at, before[bone].at) / step;
      assert.ok(speed < most, `${bone} rushes at ${speed.toFixed(1)} m/s after ${time.toFixed(1)} s`);
      if (bone in still) {
        still[bone] = speed < .012 ? still[bone] + step : 0;
        assert.ok(still[bone] < 4, `${bone} has frozen for 4 s at ${time.toFixed(1)} s`);
      }
    }
    before = now;
  }
});

for (const [who, file, most] of [['the men', 'man.fig', 1.4], ['the woman at the board', 'woman.fig', 1.2]]) {
  test(`${who} wear cloth that moves with them and comes round without a jump`, async () => {
    const [{ readFigure }] = await load(['figure-data']);
    const packed = zlib.gunzipSync(fs.readFileSync(path.join(root, 'assets/stakeholder-interviews/scenes/living/residents-cooperative', file)));
    const { cloth, count, moments, shapes, triangles, folds, amounts, steps } = readFigure(packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.length));
    assert.ok(triangles.every(corner => corner < count), 'every triangle has its points');
    const layer = folds.places.length / shapes, places = moment => {
      const at = new Float32Array(cloth * 3);
      for (let k = 0; k < shapes; k++) {
        const amount = amounts[(moment % moments) * shapes + k] * steps[k] / 127;
        for (let i = 0; i < cloth; i++) for (let axis = 0; axis < 3; axis++) at[i * 3 + axis] += folds.places[k * layer + i * 4 + axis] * amount;
      }
      return at;
    };
    const seconds = who === 'the men' ? 1.54 / moments : .1;
    let before = places(0), moved = 0;
    for (let moment = 1; moment <= moments; moment++) {
      const now = places(moment);
      for (let i = 0; i < cloth * 3; i += 3) {
        const way = Math.hypot(now[i] - before[i], now[i + 1] - before[i + 1], now[i + 2] - before[i + 2]);
        moved = Math.max(moved, way);
        assert.ok(way / seconds < most, `the cloth jumps by ${(way * 100).toFixed(1)} cm at moment ${moment}`);
      }
      before = now;
    }
    assert.ok(moved > .004, 'the cloth folds as they move');
  });
}

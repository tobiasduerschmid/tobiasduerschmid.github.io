const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function cast() {
  const context = vm.createContext({ window: { SongKit: {}, matchMedia: () => ({ matches: false }) } });
  for (const file of ['timeline.js', 'figure-geometry.js', 'opera-cast.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../../js/song-video', file), 'utf8'), context);
  }
  return context.window.OperaCast;
}

function wrist(C, pose, side) {
  const [up, fore] = pose[side];
  const upper = C.rotate(C.ELBOW.map((v, i) => (v - C.SHOULDER[i]) * (1 - 0.32 * pose[`${side}Lift`])), -up);
  const lower = C.rotate(C.WRIST.map((v, i) => v - C.ELBOW[i]), -fore);
  return C.SHOULDER.map((v, i) => v + upper[i] + lower[i]);
}

for (const side of ['left', 'right']) {
  test(`temple taps keep the ${side} hand beside the temple instead of circling the elbow`, () => {
    const C = cast();
    const keys = C.MOVES.temple({ side, hold: 1.2 });
    const contact = wrist(C, C.poseAt(keys, 0.26, false), side);
    for (let t = 0.3; t < 1.15; t += 1 / 120) {
      const hand = wrist(C, C.poseAt(keys, t, false), side);
      assert.ok(Math.hypot(hand[0] - contact[0], hand[1] - contact[1]) < 10, `hand left the tapping area at ${t.toFixed(3)}s`);
    }
  });
}

test('gesture keyframes keep elbow flexion within a human range', () => {
  const C = cast();
  const restAngle = (from, to) => Math.atan2(to[1] - from[1], to[0] - from[0]) * 180 / Math.PI;
  const offset = restAngle(C.ELBOW, C.WRIST) - restAngle(C.SHOULDER, C.ELBOW);
  for (const [name, move] of Object.entries(C.MOVES)) {
    if (['point', 'present', 'arms'].includes(name)) continue; // Stage targets are covered in the player suite.
    for (const [at, , fields] of move({}, { side: () => 'right' })) {
      for (const side of ['left', 'right']) {
        if (!fields[side]) continue;
        const [upper, fore] = fields[side];
        assert.ok(Math.abs(upper - fore + offset) <= 150.01, `${name} ${side} at ${at}: elbow folded beyond 150°`);
      }
    }
  }
});

test('wrist turns ease inside their limits instead of hitting a hard stop early', () => {
  const C = cast();
  const keys = C.MOVES.arms({ right: { reach: [148, 128], shape: 'open', dir: 180 }, hold: 1 });
  for (let t = -0.2; t <= 1.5; t += 1 / 120) {
    const hand = C.poseAt(keys, t, false).rightHand;
    assert.ok(hand >= -55 && hand <= 65, `wrist outside its range at ${t.toFixed(3)}s: ${hand}`);
  }
});

test('a short repeated gesture finishes its taps before returning to rest', () => {
  const C = cast();
  for (const name of ['temple', 'chest', 'wag']) {
    const keys = C.MOVES[name]({ hold: 0.5 });
    assert.ok(keys.every(([at], i) => i === 0 || at >= keys[i - 1][0]), `${name} returns to rest before its last repetition`);
    const end = Math.max(...keys.map(([at, duration]) => at + duration)) + 0.01;
    const pose = C.poseAt(keys, end, false);
    for (const side of ['left', 'right']) assert.deepEqual(pose[side], C.REST[side], `${name} leaves ${side} raised`);
  }
});

test('an interrupted gesture starts from the pose at the interruption, not a moving old target', () => {
  const C = cast();
  const keys = [[0, 1, { right: [100, 100] }], [0.5, 1, { right: C.REST.right }]];
  const interrupted = C.poseAt(keys, 0.5, false).right;
  const halfwayBack = C.poseAt(keys, 1, false).right;
  for (let joint = 0; joint < 2; joint++) {
    assert.ok(Math.abs(halfwayBack[joint] - (interrupted[joint] + C.REST.right[joint]) / 2) < 1e-9);
  }
  // Seeking backwards must reproduce the same pose without playback history.
  C.poseAt(keys, 10, false);
  assert.deepEqual(C.poseAt(keys, 1, false).right, halfwayBack);
});

test('reduced motion holds each commanded pose without interpolating between cues', () => {
  const C = cast();
  const keys = C.MOVES.temple({ hold: 1.2 });
  assert.deepEqual(C.poseAt(keys, -0.19, true).right, C.poseAt(keys, 0.1, true).right);
  assert.deepEqual(C.poseAt(keys, 1.21, true).right, C.REST.right);
});

test('a chef’s kiss opens beside the face without circling down past the waist', () => {
  const C = cast();
  const keys = C.MOVES.kiss({ hold: 0.6 });
  for (let t = 0.25; t <= 0.85; t += 1 / 120) {
    const hand = wrist(C, C.poseAt(keys, t, false), 'right');
    assert.ok(hand[1] < C.SHOULDER[1], `kiss drops below the shoulder at ${t.toFixed(3)}s`);
  }
});

// Use the same joint geometry as the stage, including the shortening of
// the upper arm when a hand reaches toward the viewer.
async function interviewPose(C, { phase, gesture, face = 'excited', openSide }) {
  const { bodyTrack, armGesture } = await import('../../js/stakeholder-interview/portrait-body.mjs');
  const { performanceTrack } = await import('../../js/stakeholder-interview/portrait-expression.mjs');
  const cues = {
    faces:[{time:0, face, strength:1}], sounds:[],
    accents:[{time:1.85, lasts:.3, size:1}, {time:2.85, lasts:.3, size:1}],
  };
  const mood = performanceTrack(cues.faces);
  const pose = bodyTrack(C, cues, {
    words:[[1.85,2.15],[2.85,3.15]], duration:6, phase, seed:7, openSide,
    gesture:gesture && armGesture(C, gesture, true),
  });
  const still = {rise:0, shift:0, nod:0, tilt:0, sway:0};
  return t => pose(t, mood(t), {level:0}, still).fields;
}

test('an emphatic explanation opens a hand between hip and shoulder and shifts the torso with it', async () => {
  const C = cast();
  for (const phase of [1, 3]) {
    const at = await interviewPose(C, {phase});
    const peak = at(2);
    const side = ['left', 'right'].find(side => peak[side+'Shape'] === 'open');
    assert.ok(side, 'one palm turned to the listener');
    const hand = wrist(C, peak, side);
    assert.ok(hand[1] > C.SHOULDER[1] && hand[1] < wrist(C, C.REST, side)[1] - 20);
    assert.ok(peak.rise > at(5).rise && Math.abs(peak.incline) > Math.abs(at(5).incline));
    assert.deepEqual(at(5)[side], C.REST[side]);
    assert.deepEqual(at(2), peak, 'seeking back restores the entire gesture');
  }
});

test('a tight crop keeps the palm above the captions and on the open side of the shot', async () => {
  const C = cast();
  const wide = await interviewPose(C, {phase:3});
  const narrow = await interviewPose(C, {phase:3, openSide:'left'});
  assert.equal(narrow(2).leftShape, 'open');
  const raised = wrist(C, narrow(2), 'left')[1];
  assert.ok(raised < wrist(C, wide(2), 'right')[1] - 8 && raised > C.SHOULDER[1]);
});

test('a second spoken stress cannot pull a hand off the chest or snap it back to rest', async () => {
  const C = cast();
  const at = await interviewPose(C, {phase:1, gesture:'chest', face:'hurt'});
  const contact = wrist(C, at(2), 'left');
  assert.equal(at(2).leftShape, 'flat');
  assert.ok(contact[1] < wrist(C, C.REST, 'left')[1] - 30);
  assert.deepEqual(wrist(C, at(2.85), 'left'), contact);
  assert.equal(at(5).leftShape, 'rest');
  assert.deepEqual(at(5).left, C.REST.left);
});

test('interview reaches and releases stay within the elbow and wrist limits with no abrupt reversals', async () => {
  const C = cast();
  const { interviewGestures } = await import('../../js/stakeholder-interview/scenario.mjs');
  const angle = (a,b) => Math.atan2(b[1]-a[1], b[0]-a[0]) * 180 / Math.PI;
  const offset = angle(C.ELBOW,C.WRIST) - angle(C.SHOULDER,C.ELBOW);
  for (const gesture of [undefined, ...interviewGestures]) {
    const at = await interviewPose(C, {phase:3, gesture});
    let last = at(0);
    for (let frame = 1; frame <= 5*120; frame++) {
      const pose = at(frame/120);
      for (const side of ['left', 'right']) {
        const [upper, fore] = pose[side];
        const hand = pose[side+'Hand'];
        const label = (gesture ?? 'explanation') + ' ' + side + ' at frame ' + frame;
        assert.ok(Math.abs(upper - fore + offset) <= 150.01, label);
        assert.ok(hand >= -55 && hand <= 65, label);
        assert.ok(Math.abs(fore - last[side][1]) < 4.5, label);
        assert.ok(Math.abs(hand - last[side+'Hand']) < 2, label);
      }
      last = pose;
    }
  }
});

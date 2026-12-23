const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { armOf } = require('./helpers/portrait-arm');

function cast() {
  const context = vm.createContext({ window: { SongKit: {}, matchMedia: () => ({ matches: false }) } });
  for (const file of ['timeline.js', 'figure-geometry.js', 'opera-cast.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../../js/song-video', file), 'utf8'), context);
  }
  return context.window.OperaCast;
}

const wrist = (cast, pose, side) => armOf(cast, pose, side).wrist;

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

function elbowFlexion(C, [upper, fore]) {
  const restAngle = (from, to) => Math.atan2(to[1] - from[1], to[0] - from[0]) * 180 / Math.PI;
  const offset = restAngle(C.ELBOW, C.WRIST) - restAngle(C.SHOULDER, C.ELBOW);
  return Math.abs(upper - fore + offset);
}

test('gesture keyframes keep elbow flexion within a human range', () => {
  const C = cast();
  for (const [name, move] of Object.entries(C.MOVES)) {
    if (['point', 'present', 'arms'].includes(name)) continue; // Stage targets are covered in the player suite.
    for (const [at, , fields] of move({}, { side: () => 'right' })) {
      for (const side of ['left', 'right']) {
        if (!fields[side]) continue;
        assert.ok(elbowFlexion(C, fields[side]) <= 150.01, `${name} ${side} at ${at}: elbow folded beyond 150°`);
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

// A speaker's proportions say where a hand finds the temple or the heart: take the cast's default build.
async function speakerAnatomy() {
  const { castActors } = await import('../../js/stakeholder-interview/cast.mjs');
  const { anatomyOf } = await import('../../js/stakeholder-interview/portrait-build.mjs');
  const scenario = { id: 'take', stakeholders: [{ id: 'speaker', name: 'Speaker', role: 'Speaker', cast: 'casual-hoodie' }] };
  return anatomyOf(castActors(scenario, {}, {}).values().next().value);
}

// The stage tells a portrait where its picture has room: a side, or `auto` for a shallow frame
// with room on both (portrait.mjs reads it the same way).
const framing = room => ({ compact: Boolean(room), openSide: room === 'left' || room === 'right' ? room : undefined });

async function spokenGestures(line, {emotion = 'earnest', gesture, openSide} = {}) {
  const { expressionCues, expressionTrack } = await import('../../js/stakeholder-interview/expression-cues.mjs');
  const { phrasingTrack } = await import('../../js/stakeholder-interview/portrait-phrasing.mjs');
  const { armTrack } = await import('../../js/stakeholder-interview/portrait-arms.mjs');
  const C = cast();
  const text = line.replace(/<[^>]+>|\[[^\]]+\]\s*/g, '');
  const marks = Array.from(text.matchAll(/\S+/g), ({index}, i) => [index, 1+i*.7, 1.6+i*.7]);
  const duration = marks.at(-1)[2]+2;
  const cues = expressionCues(text, {emotion, phrasing:{[text]:line}});
  const track = expressionTrack(cues, {marks, duration, length:text.length});
  const { beats } = phrasingTrack(track, marks.map(([,start,end]) => [start,end]));
  const actions = armTrack(C, beats, {text, marks, duration, lead:'right', ...framing(openSide), gesture, anatomy:await speakerAnatomy()});
  return actions.map(action => {
    const mark = marks.find(([,start,end]) => action.at >= start && action.at <= end);
    return {...action, word:mark && text.slice(mark[0]).split(/\s+/)[0]};
  });
}

test('the same earnest voice opens a palm for a quantity and draws inward for a personal need', async () => {
  const [fact] = await spokenGestures('It takes <emphasis>five minutes</emphasis> to arrive.');
  const [need] = await spokenGestures('I need <emphasis>room</emphasis> to think.');
  assert.equal(fact.target.shape, 'open');
  assert.equal(need.target.shape, 'flat');
});

test('a stressed filler, a wince and a subdued factual aside can leave both hands at rest', async () => {
  assert.deepEqual(await spokenGestures('Well, <stress>okay</stress> then.', {emotion:'excited'}), []);
  assert.deepEqual(await spokenGestures('It took [wincing] <stress>three</stress> tries.'), []);
  assert.deepEqual(await spokenGestures('After <stress>three</stress> tries.', {emotion:'weary'}), []);
});

test('incidental words and a joke can carry vocal stress without a presenting hand', async () => {
  for (const line of ['The <emphasis>whole room</emphasis> lit up.', '<emphasis>Nothing</emphasis> arrived.',
    'I heard from <emphasis>one resident</emphasis>.']) {
    assert.deepEqual(await spokenGestures(line), [], line);
  }
  assert.deepEqual(await spokenGestures('The jokes were <stress>terrible</stress>.', {emotion:'amused'}), []);
});

test('a gesture can land on a later thought and leave the opening stress to the voice', async () => {
  const line = 'I waited <stress>two hours</stress> before I saw a place for me.';
  const gesture = {name:'chest',phrase:'place for me'};
  const actions = await spokenGestures(line, {gesture});
  assert.equal(actions.length,1);
  assert.equal(actions[0].target.touch,'heart');
  assert.equal(actions[0].word,'place');
  // A missing word mark can't redirect a gesture to the first number.
  const {armTrack} = await import('../../js/stakeholder-interview/portrait-arms.mjs');
  const text = 'Two hours later I saw a place for me.';
  const marks = [[0,1,1.3],[4,1.3,1.8],[text.indexOf('for'),4,4.2]];
  assert.deepEqual(armTrack(cast(),[{at:1,accent:true}],{text,marks,gesture,anatomy:await speakerAnatomy()}), []);
});

test('two directed thoughts have room for the hand to settle, even with a cue too close between them', async () => {
  const line = 'Welcome back. Thank you for coming. This means a lot to me.';
  const gesture = [
    {name:'bright', phrase:'Welcome'},
    {name:'offer', phrase:'back.'},
    {name:'chest', phrase:'means a lot to me.'},
  ];
  const actions = await spokenGestures(line, {gesture});
  assert.deepEqual(actions.map(action => action.word), ['Welcome', 'means']);
  const [greeting, thanks] = actions;
  assert.equal(greeting.target.shape, 'open');
  assert.ok(greeting.end < thanks.start);
  assert.equal(thanks.target.touch, 'heart');
});

test('a stronger point wins over a nearby count and a later contrast uses the other hand when room allows', async () => {
  const line = 'There are <emphasis>two</emphasis> groups of <stress>five</stress> people. ' +
    'The earlier group has plenty of space and can start right away. The <emphasis>last</emphasis> group waits.';
  const actions = await spokenGestures(line);
  assert.equal(actions.length, 2);
  assert.equal(actions[0].word, 'five', 'the hand arrives on the stronger count');
  assert.ok(actions[1].start > actions[0].end, 'the hand settles before the next thought');
  assert.notEqual(actions[0].sides[0], actions[1].sides[0]);
  const narrow = await spokenGestures(line, {openSide:'left'});
  assert.deepEqual(narrow.map(action => action.sides[0]), ['left', 'left']);
});

test('a directed chest contact takes precedence over another reach on a personal admission', async () => {
  const line = 'I need <stress>room</stress> to think. I want to be honest about how I feel. I felt <stress>alone</stress> that day.';
  const actions = await spokenGestures(line, {gesture:'chest', emotion:'sad'});
  assert.deepEqual(actions.map(action => action.name), ['chest']);
});

async function interviewPose(C, { phase, gesture, face = 'excited', openSide, style, text, marks, counts, duration = 6 }) {
  const { bodyTrack } = await import('../../js/stakeholder-interview/portrait-body.mjs');
  const { performanceTrack } = await import('../../js/stakeholder-interview/portrait-expression.mjs');
  const cues = {
    faces:[{time:0, face, strength:1}], sounds:[],
    accents:marks ? [] : [{time:1.85, lasts:.3, size:1}, {time:2.85, lasts:.3, size:1}],
  };
  const mood = performanceTrack(cues.faces);
  const pose = bodyTrack(C, cues, {
    words:marks?.map(([,a,b]) => [a,b]) ?? [[1.85,2.15],[2.85,3.15]], text, marks, counts,
    duration, phase, seed:7, ...framing(openSide), style, gesture, anatomy:await speakerAnatomy(),
  });
  const still = {rise:0, shift:0, nod:0, tilt:0, sway:0};
  return t => pose(t, mood(t), {level:0}, still).fields;
}

function checkCountingWrist(C, pose, side) {
  // The hand points down in its own frame. The forearm at rest runs
  // slightly outward, so straight is a few degrees off the vertical.
  const outward = Math.atan2(C.WRIST[0]-C.ELBOW[0], C.WRIST[1]-C.ELBOW[1]) * 180/Math.PI;
  const bend = Math.abs(pose[side+'Hand'] + outward);
  assert.ok(bend < 15, side + ' counting wrist bends ' + bend.toFixed(1) + '° away from the forearm');
}

test('a single raised hand adds a finger on the second spoken number, even after a seek', async () => {
  const C = cast();
  const text = 'I send it once. One time. I look at my phone maybe twice all morning.';
  const at = await interviewPose(C, {phase:1, text, duration:9, counts:{twice:2, 'One time':1},
    marks:[[text.indexOf('once'),1.82,2.44], [text.indexOf('One'),2.74,3.42],
      [text.indexOf('time'),3.42,3.8], [text.indexOf('twice'),5.88,6.44]]});
  const second = at(5.88);
  assert.equal(second.leftCount, 2);
  assert.equal(at(2.74).leftCount, 1);
  assert.equal(at(5.4).leftCount, 1);
  assert.ok(at(5.7).leftCount > 1 && at(5.7).leftCount < 2, 'the second finger unfolds');
  for (let t = 2.74; t <= 6.44; t += 1/60) {
    const pose = at(t);
    assert.equal(pose.leftShape, 'point');
    assert.equal(pose.rightShape, 'rest');
    const [x,y] = wrist(C,pose,'left');
    assert.ok(x > C.SHOULDER[0] && y < C.SHOULDER[1], 'beside the cheek and above the shoulder');
    assert.ok(Math.abs(C.aroundZero(180 - pose.left[1] + pose.leftHand)) < 15, 'fingers point up');
    checkCountingWrist(C, pose, 'left');
  }
  assert.deepEqual(at(5.88), second);
  assert.equal(at(8).leftShape, 'rest');
});

test('the little finger starts lower and ends near the last joint of the ring finger', async () => {
  const {handFrame} = await import('../../js/song-video/hand-rig.mjs');
  for (const shape of ['flat', 'open', 'point']) {
    const [little, ring, middle, index] = handFrame(shape, .06, 1, 4).fingers;
    assert.ok(little.height < ring.height && little.length < ring.length, shape);
    assert.ok(middle.tip[1] > Math.max(ring.tip[1], index.tip[1]), shape);
    // The last segment occupies roughly the last third of the visible finger.
    const gap = (ring.tip[1] - little.tip[1]) / ring.length;
    assert.ok(gap > .2 && gap < .42, shape + ' little fingertip relative to the ring finger');
  }
});

test('counting up unfolds one finger at a time without shortening the others or snapping open', async () => {
  const {handFrame} = await import('../../js/song-video/hand-rig.mjs');
  const text = 'One two three four';
  const words = text.split(' ');
  const at = await interviewPose(cast(), {phase:1, text, duration:8,
    counts:Object.fromEntries(words.map((word,i) => [word,i+1])),
    marks:words.map((word,i) => [text.indexOf(word),2+i,2.3+i])});
  const fingers = time => {
    const p = at(time);
    return handFrame(p.leftShape, p.leftGrip, p.leftRoll, p.leftCount).fingers;
  };
  for (let number = 2; number <= 4; number++) {
    const opening = 4-number;
    const before = fingers(number), after = fingers(number+1);
    const height = hand => hand[opening].tip[1];
    const travel = height(after)-height(before);
    assert.ok(travel > .5 * after[opening].length, 'one more finger is extended on ' + number);
    let last = height(before);
    for (let frame = 1; frame <= 60; frame++) {
      const hand = fingers(number+frame/60);
      const rise = height(hand)-last;
      assert.ok(rise >= -.01 && rise < travel/6, 'smooth extension on ' + number);
      for (let i = opening+1; i < hand.length; i++) {
        assert.ok(Math.abs(hand[i].length-before[i].length) < .03*before[i].length, 'raised fingers keep their length');
      }
      last = height(hand);
    }
  }
});

test('distant counts settle between words and the last number stays legible on a short tail', async () => {
  const C = cast();
  const text = 'I waited four months. I sent it twice.';
  const at = await interviewPose(C, {phase:1, openSide:'right', text, duration:32.6, counts:{'four months':4, twice:2},
    marks:[[text.indexOf('four'),16.06,16.58], [text.indexOf('months'),16.58,17.14], [text.indexOf('twice'),31.38,31.78]]});
  for (const [time,number] of [[16.06,4],[17.14,4],[31.38,2],[31.78,2]]) {
    const pose = at(time);
    assert.equal(pose.rightShape, 'point');
    assert.equal(pose.rightCount, number);
    assert.ok(wrist(C,pose,'right')[1] < C.SHOULDER[1]);
    checkCountingWrist(C, pose, 'right');
  }
  assert.equal(at(24).rightShape, 'rest');
  assert.equal(at(32.6).rightShape, 'rest');
  assert.equal(at(32.6).rightCount, 1);
});

test('a later count preserves the introductory gesture and ignores an unmarked number', async () => {
  const C = cast();
  const text = 'Maybe one thing. I sent a message twice.';
  const at = await interviewPose(C, {phase:1, gesture:'reassure', text, duration:16, counts:{twice:2},
    marks:[[text.indexOf('one'),1.2,1.58], [text.indexOf('twice'),10.44,10.88]]});
  // Both are the leading hand's: it makes the directed gesture, comes down, and counts later.
  assert.equal(at(1.4).leftShape, 'open');
  assert.equal(at(1.4).rightShape, 'rest');
  assert.equal(at(6).leftShape, 'rest');
  assert.equal(at(10.44).leftCount, 2);
});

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

test('on a stressed memory the eyes lead a smooth head turn and meet the listener again after a seek', async () => {
  const {bodyTrack} = await import('../../js/stakeholder-interview/portrait-body.mjs');
  const {performanceTrack} = await import('../../js/stakeholder-interview/portrait-expression.mjs');
  const track = {
    faces:[{time:0, face:'warm', strength:1}], sounds:[], accents:[{time:2, lasts:.45, size:1}],
    phrases:[{start:2, end:3.6, focus:'recall', face:'wistful', strength:1},
      {start:3.6, end:5, focus:'connect', face:'earnest', strength:1}],
  };
  const moodAt = performanceTrack(track.faces,'gentle',track);
  const bodyAt = bodyTrack(cast(),track,{duration:5, phase:3, seed:8, style:'gentle', moodAt,
    words:[[0,.9],[1.2,1.7],[2,2.45],[2.6,3.5],[3.6,4.7]], anatomy:await speakerAnatomy()});
  const sample = time => {
    const mood = moodAt(time);
    const {fields} = bodyAt(time,mood,{}, {rise:0,sway:0,shift:0});
    return {eyes:fields.down, turn:fields.turn + .4*mood.glance, tilt:fields.tilt + mood.tilt};
  };
  const frames = Array.from({length:181},(_,i) => sample(1.5+i/60));
  const look = frames.findIndex(p => p.eyes > .3);
  const turn = frames.findIndex(p => p.turn > .1);
  assert.ok(look >= 0 && turn > look,'the eyes get there first');
  assert.ok(Math.abs(frames.at(-1).eyes) < .1);
  // A brief eye movement must not jerk the skull back at the same speed.
  for (const [i, frame] of frames.entries()) {
    if (!i) continue;
    assert.ok(Math.abs(frame.turn - frames[i-1].turn) < .03, 'large turn at frame '+i);
    assert.ok(Math.abs(frame.tilt - frames[i-1].tilt) < .16, 'large tilt at frame '+i);
  }
  assert.deepEqual(sample(2.5),frames[60]);
  assert.deepEqual(sample(4.5),frames.at(-1));
});

test('a long answer in one feeling is not one held pose: the head and shoulders re-set between thoughts', async () => {
  const C = cast();
  // Six thoughts of four words in two seconds, with most of a second of silence between them.
  const said = Array.from({ length: 24 }, (_, i) => 'word' + i);
  const text = said.join(' ');
  const marks = said.map((word, i) => {
    const start = .4 + Math.floor(i / 4) * 2.8 + (i % 4) * .5;
    return [text.indexOf(word), start, start + .45];
  });
  const attitudes = async style => {
    const at = await interviewPose(C, { phase: 1, face: 'neutral', style, text, marks, duration: 18 });
    return Array.from({ length: 6 }, (_, k) => {
      // The head's lean through the middle of each thought, with its beats averaged out.
      const samples = Array.from({ length: 21 }, (_, i) => at(.4 + k * 2.8 + .5 + i * .05));
      const mean = key => samples.reduce((sum, pose) => sum + pose[key], 0) / samples.length;
      return { tilt: mean('tilt'), incline: mean('incline') };
    });
  };
  const spread = values => Math.max(...values) - Math.min(...values);
  const natural = await attitudes('natural');
  const changes = natural.slice(1).filter(({ tilt }, k) => Math.abs(tilt - natural[k].tilt) > .8).length;
  assert.ok(changes >= 3, 'the head leans differently for most new thoughts: ' + changes + ' of 5');
  assert.ok(spread(natural.map(a => a.tilt)) < 8, 'and stays within a head\'s range');
  // The shoulders go the same way as the head, less far.
  const [low, high] = [natural.reduce((a, b) => (a.tilt < b.tilt ? a : b)), natural.reduce((a, b) => (a.tilt > b.tilt ? a : b))];
  assert.ok(high.incline > low.incline && high.incline - low.incline < high.tilt - low.tilt);
  const tilts = async style => spread((await attitudes(style)).map(a => a.tilt));
  assert.ok(await tilts('composed') < await tilts('animated'), 'a composed speaker re-sets with less travel');
});

test('a tight crop keeps the palm above the captions and on the open side of the shot', async () => {
  const C = cast();
  const wide = await interviewPose(C, {phase:3});
  const narrow = await interviewPose(C, {phase:3, openSide:'left'});
  assert.equal(narrow(2).leftShape, 'open');
  const raised = wrist(C, narrow(2), 'left')[1];
  assert.ok(raised < wrist(C, wide(2), 'right')[1] - 8 && raised > C.SHOULDER[1]);
});

for (const face of ['excited', 'confident']) {
  test(`${face} speakers offer a palm without sweeping out beyond the gesture`, async () => {
    const C = cast();
    for (const [style, openSide] of [['natural'], ['natural', 'right'], ['composed', 'left']]) {
      const at = await interviewPose(C, {phase:1, face, style, openSide});
      const side = openSide ?? 'left';
      const peak = at(2);
      const [x] = wrist(C, peak, side);
      assert.equal(peak[side+'Shape'], 'open');
      assert.ok(x > 80 && x < C.SHOULDER[0], 'hand offered in front of the chest');
      const { bend } = armOf(C, peak, side);
      assert.ok(bend > 75 && bend < 127, `${style} ${side} arm should stay comfortably bent, got ${bend.toFixed(1)}°`);
      const [rest] = wrist(C, C.REST, side);
      for (let frame = 60; frame <= 240; frame++) {
        const [reach] = wrist(C, at(frame/60), side);
        assert.ok(reach <= rest, `${style} ${side} wrist swings wide at frame ${frame}`);
      }
    }
  });

  test(`${face} speakers finish turning a palm just after the accent`, async () => {
    const C = cast();
    const at = await interviewPose(C, {phase:3, face});
    const turn = t => at(t).rightRoll ?? 0;
    assert.ok(turn(1.75) > 0 && turn(1.75) < turn(2), 'turns on the way up');
    assert.ok(turn(2) > .35 && turn(2) < turn(2.1), 'finishes the offer through the vowel');
    assert.ok(turn(2.1) < .7, 'palm stays oblique to the listener');
    assert.ok(turn(2.8) > 0 && turn(2.8) < turn(2.1), 'untwists on the way down');
    assert.equal(turn(4), 0, 'returns to rest');
  });
}

test('a shrug opens both palms up and out to the sides, with the elbows by the waist', async () => {
  const C = cast();
  const at = await interviewPose(C, {phase:1, gesture:'shrug'});
  const peak = at(2);
  assert.ok(peak.rise > at(5).rise, 'the shoulders come up');
  for (const side of ['left','right']) {
    const {wrist: [x, y], elbow} = armOf(C, peak, side);
    assert.equal(peak[side+'Shape'], 'open', side);
    assert.ok(x > elbow[0] + 15, side + ' forearm opens to the side: wrist ' + x.toFixed(1) + ', elbow ' + elbow[0].toFixed(1));
    assert.ok(elbow[1] > C.ELBOW[1] - 6, side + ' elbow stays by the waist');
    assert.ok(y < elbow[1], side + ' hand rises a little above the elbow');
    assert.ok(peak[side+'Roll'] > .5 && peak[side+'Roll'] < .95, side + ' palm turns up, seen from above');
  }
  // Each beat or settle lowers the hands a little, never lifts them.
  const settled = armOf(C, at(2.9), 'right').wrist[1];
  assert.ok(settled >= armOf(C, at(2.3), 'right').wrist[1] - .3, 'the open hand settles down, not up');
});

test('a phone shrug brings both palms up in front of the torso, clear of the scenery and captions', async () => {
  const C = cast();
  const take = {phase:1, gesture:'shrug'};
  const wide = (await interviewPose(C,take))(2);
  for (const openSide of ['auto','left','right']) {
    const peak = (await interviewPose(C,{...take,openSide}))(2);
    for (const side of ['left','right']) {
      const [x,y] = wrist(C,peak,side);
      assert.equal(peak[side+'Shape'],'open');
      assert.ok(x > 80 && x < C.SHOULDER[0], 'on its own side of the chest');
      assert.ok(y < wrist(C,wide,side)[1], 'raised to clear the captions');
    }
  }
});

test('the two hands of a shrug stay apart as they rise and settle', async () => {
  const C = cast();
  const { handFrame, handScale } = await import('../../js/song-video/hand-rig.mjs');
  for (const openSide of [undefined, 'left', 'right']) {
    const at = await interviewPose(C, {phase:1, style:'composed', gesture:'shrug', openSide});
    for (let frame = 30; frame < 150; frame++) {
      const pose = at(frame / 30);
      for (const side of ['left', 'right']) {
        const { onHand } = armOf(C, pose, side);
        const hand = handFrame(pose[side+'Shape'], pose[side+'Grip'], pose[side+'Roll']);
        for (const { tip } of hand.fingers) {
          const [x] = onHand(tip.map(n => n * handScale));
          assert.ok(x > 80, `${side} fingertips cross the midline at frame ${frame}`);
        }
      }
    }
  }
});

test('a composed explanation in a tight crop keeps the open palm high and close to the speaker', async () => {
  const C = cast();
  const take = {phase:1, style:'composed', face:'confident'};
  const wide = (await interviewPose(C, take))(2);
  const narrow = (await interviewPose(C, {...take, openSide:'right'}))(2);
  assert.equal(wide.leftShape, 'open');
  assert.equal(narrow.rightShape, 'open');
  const [x, y] = wrist(C, wide, 'left');
  const [compactX, compactY] = wrist(C, narrow, 'right');
  assert.ok(compactX > x && compactX < C.SHOULDER[0], 'wrist comes closer to the shoulder from inside');
  assert.ok(compactY > C.SHOULDER[1] && compactY < y, 'wrist rises clear of the caption area');
});

test('interview fingers unfold for a spoken point, curl on the way down and settle independently', async () => {
  const C = cast();
  for (const phase of [1, 3]) {
    const at = await interviewPose(C, {phase});
    const peak = at(2);
    const side = peak.leftShape === 'open' ? 'left' : 'right';
    const other = side === 'left' ? 'right' : 'left';
    const grip = t => at(t)[side + 'Grip'];
    assert.ok(grip(1.1) > grip(1.6) && grip(1.6) > grip(2), 'unfurls during the reach');
    assert.ok(grip(2) > .1 && grip(2) < .3, 'the palm opens without locking the fingers straight');
    assert.ok(peak[other+'Grip'] > .35, 'the other hand stays relaxed');
    // A sustained point delays the return. Look for the curl during
    // the actual descent, not at a fixed instant after the vowel.
    const restY = wrist(C, C.REST, side)[1], highY = wrist(C,peak,side)[1];
    assert.ok(wrist(C,at(2.15),side)[1] < highY + .03*(restY-highY), 'lingers through the point');
    const descent = Array.from({length:60}, (_,i) => at(2+i/30)).filter(pose => {
      const y = wrist(C,pose,side)[1];
      return y > highY + .15*(restY-highY) && y < restY;
    });
    const curl = Math.max(...descent.map(pose => pose[side+'Grip']));
    assert.ok(curl > .75 && curl > grip(4), 'curls before settling');
    assert.deepEqual(at(2), peak, 'seeking back restores the same fingers');
  }
});

test('a second accent keeps the fingertips steady through a temple tap or chest contact', async () => {
  const C = cast();
  // The leading hand goes to its own temple. The hand across from the heart goes to the chest.
  for (const [gesture, phase, side] of [['temple',3,'right'], ['temple',1,'left'], ['chest',1,'left'], ['chest',3,'left']]) {
    const at = await interviewPose(C, {phase, gesture, face:'hurt'});
    for (const t of [2, 2.14, 2.28, 2.85]) {
      const grip = at(t)[side+'Grip'];
      if (gesture === 'temple') assert.equal(grip, 0, 'index finger reaches the temple');
      else assert.ok(grip > 0 && grip < .1, 'palm lies flat against the chest');
    }
    assert.ok(at(5)[side+'Grip'] > .35, 'releases after contact');
  }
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

test('high reaches shorten the forearm in flight and carry the wrist smoothly above the shoulder and back', async () => {
  const C = cast();
  const fps = 60, accent = 2 * fps;
  for (const gesture of ['temple', 'finger', 'reassure']) {
    const at = await interviewPose(C, {phase:3, gesture});
    const frames = Array.from({length:5 * fps + 1}, (_, i) => at(i / fps));
    const depth = frames.map(pose => pose.rightDepth);
    assert.ok(Math.max(...depth.slice(0, accent)) > depth[accent] + .2, gesture + ' reaches forward');
    assert.ok(Math.max(...depth.slice(accent)) > depth[accent] + .2, gesture + ' draws back toward the hip');
    const points = frames.map(pose => wrist(C, pose, 'right'));
    assert.ok(points[accent][1] < C.SHOULDER[1], gesture + ' reaches above the shoulder');
    assert.deepEqual(points.at(-1), wrist(C, C.REST, 'right'), gesture + ' returns to rest');
    let previousX = 0, previousY = 0;
    for (let i = 1; i < points.length; i++) {
      const dx = points[i][0] - points[i-1][0], dy = points[i][1] - points[i-1][1];
      assert.ok(Math.hypot(dx, dy) < C.HEAD.width / 8, `${gesture} wrist jumps at frame ${i}`);
      assert.ok(Math.hypot(dx - previousX, dy - previousY) < 1, `${gesture} wrist changes speed or direction abruptly at frame ${i}`);
      previousX = dx;
      previousY = dy;
    }
  }
});

test('interview reaches and releases stay within the elbow and wrist limits with no abrupt reversals', async () => {
  const C = cast();
  const { interviewGestures } = await import('../../js/stakeholder-interview/scenario.mjs');
  for (const gesture of [undefined, ...interviewGestures]) {
    const at = await interviewPose(C, {phase:3, gesture});
    let last = at(0);
    for (let frame = 1; frame <= 5*120; frame++) {
      const pose = at(frame/120);
      for (const side of ['left', 'right']) {
        const hand = pose[side+'Hand'];
        const label = (gesture ?? 'explanation') + ' ' + side + ' at frame ' + frame;
        assert.ok(armOf(C, pose, side).bend <= 126, label);
        assert.ok(hand >= -55 && hand <= 65, label);
        assert.ok(Math.abs(pose[side][1] - last[side][1]) < 4.5, label);
        assert.ok(Math.abs(hand - last[side+'Hand']) < 2, label);
        const grip = pose[side+'Grip'];
        assert.ok(grip >= 0 && grip <= 1, label + ' finger range');
        assert.ok(Math.abs(grip - last[side+'Grip']) < .04, label + ' finger continuity');
      }
      last = pose;
    }
  }
});

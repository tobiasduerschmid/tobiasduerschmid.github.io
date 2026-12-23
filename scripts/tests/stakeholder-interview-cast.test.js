const { test } = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const { armOf } = require('./helpers/portrait-arm');
const yaml = require('js-yaml');

const read = file => yaml.load(readFileSync(file, 'utf8'));
const sheets = Object.fromEntries(readdirSync('_data/stakeholder_cast').filter(name => name.endsWith('.yml'))
  .map(name => [path.basename(name, '.yml'), read(path.join('_data/stakeholder_cast', name))]));
const rigs = read('_data/stakeholder_lighting.yml');
const scenarios = readdirSync('_data/stakeholder_interviews').filter(name => name.endsWith('.yml'))
  .map(name => read(path.join('_data/stakeholder_interviews', name)));
const mars = scenarios.find(scenario => scenario.id === 'mars-friends');

const cast = import('../../js/stakeholder-interview/cast.mjs');
const build = import('../../js/stakeholder-interview/portrait-build.mjs');
const arms = import('../../js/stakeholder-interview/portrait-arms.mjs');
const gestures = import('../../js/stakeholder-interview/portrait-gestures.mjs');
const selection = import('../../js/stakeholder-interview/gesture-selection.mjs');
const personas = import('../../js/stakeholder-interview/persona.mjs');

// The measures the cast publishes for its arms (opera-cast.js), for planning gestures without a page.
const rig = {
  SHOULDER: [104.2, 94.6], ELBOW: [109, 138.4], WRIST: [110.6, 172.4],
  REST: { right: [4, -6], rightLift: 0, rightDepth: 0, rightHand: -8, rightShape: 'rest', rightCount: 1, rightGrip: .57,
    left: [4, -6], leftLift: 0, leftDepth: 0, leftHand: -8, leftShape: 'rest', leftCount: 1, leftGrip: .57 },
  raise: (rest, dir) => ((rest - dir + 540) % 360) - 180,
  aroundZero: angle => ((angle % 360) + 540) % 360 - 180,
};
const clone = value => JSON.parse(JSON.stringify(value));

test('every scenario finds its characters, their pictures and the light of each scene', async () => {
  const { castActors } = await cast;
  for (const scenario of scenarios) {
    const actors = castActors(scenario, sheets, rigs);
    assert.equal(actors.size, scenario.stakeholders.length, scenario.id);
    for (const [person, actor] of actors) {
      assert.equal(actor.key, person.id);
      assert.ok(actor.costume, person.id + ' wears a costume');
      for (const picture of [actor.thumbnail, actor.material?.image].filter(Boolean)) {
        assert.ok(existsSync(picture.slice(1)), person.id + ': ' + picture);
      }
      const scene = { ...scenario.scene, ...person.scene };
      if (typeof scene.lighting === 'string') assert.equal(actor.lighting.name, scene.lighting);
    }
  }
});

test('the Mars cast is drawn from character sheets, each with a painted close-up and a persona of its own', async () => {
  const { castActors } = await cast;
  const actors = [...castActors(mars, sheets, rigs).values()];
  assert.deepEqual(mars.stakeholders.map(person => person.character), ['ari', 'noor', 'val']);
  for (const actor of actors) {
    assert.ok(actor.closeUp && actor.material, actor.id);
    assert.equal(actor.material.lid.length, 12);
  }
  assert.deepEqual(actors.map(actor => actor.persona.style), ['animated', 'gentle', 'composed']);
  const [ari, , val] = actors;
  assert.ok(ari.persona.gestures > val.persona.gestures && ari.persona.energy > val.persona.energy);
  assert.ok(ari.lighting.face.length === 3 && val.lighting.rim, 'each scene brings its own light');
  assert.ok(val.palette.body.length === 3 && val.material.drape.hinge > val.material.chin);
});

test('an author is told what is wrong with a character sheet or a casting', async () => {
  const { castActors, characterSheet } = await cast;
  const { Interview } = await import('../../js/stakeholder-interview/conversation.mjs');
  const broken = change => {
    const sheet = clone(sheets.ari);
    change(sheet);
    return () => characterSheet('ari', sheet);
  };
  assert.throws(broken(sheet => { sheet.portrait.mouthline = sheet.portrait.eyeline - 5; }), /Character ari portrait: eyeline, mouthline and chin/);
  assert.throws(broken(sheet => { sheet.portrait.cheeks = [700, 900]; }), /cheeks and pupils must lie either side of the midline/);
  assert.throws(broken(sheet => { sheet.portrait.image = 'https://example.org/ari.webp'; }), /image must name a picture on this site/);
  assert.throws(broken(sheet => { sheet.build.heads = 3; }), /build\.heads must be between 6 and 8\.5/);
  assert.throws(broken(sheet => { sheet.persona = { style: 'animated', gestures: 9 }; }), /persona\.gestures must be between/);
  assert.throws(broken(sheet => { sheet.persona = { style: 'moody' }; }), /unknown expression style moody/);
  assert.throws(broken(sheet => { sheet.wardrobe = 'tuxedo'; }), /unknown entry wardrobe/);
  assert.throws(broken(sheet => { delete sheet.costume; }), /needs a costume/);

  const scenario = clone(mars);
  scenario.stakeholders[0].character = 'nobody';
  assert.throws(() => castActors(scenario, sheets, rigs), /ari: unknown character nobody/);
  scenario.stakeholders[0].character = 'ari';
  scenario.stakeholders[0].cast = 'tenor';
  assert.throws(() => new Interview(scenario), /ari: cast belongs in the character sheet for ari/);
  delete scenario.stakeholders[0].cast;
  scenario.stakeholders[0].scene.lighting = { face: [{ at: [0, 0], reach: [1, 1], color: 'red', strength: .2 }] };
  assert.throws(() => castActors(scenario, sheets, rigs), /ari lighting: face light 1 needs a colour/);
});

function gestureScenario() {
  return {id:'visit', title:'Visit', brief:'An interview.', stakeholders:[{
    id:'friend', name:'Lea', role:'Friend', character:'lea', voice:'friend', intro:'Welcome to my kitchen. Your visit means a lot.',
    turns:[{id:'story', label:'What happened?', kind:'Open', reply:'I waited. I came back.'}],
  }]};
}

test('a directed gesture needs one unambiguous phrase and cannot compete with a count', async () => {
  const {Interview} = await import('../../js/stakeholder-interview/conversation.mjs');
  const scenario = gestureScenario();
  const turn = scenario.stakeholders[0].turns[0];
  for (const phrase of ['I ', 'absent', '']) {
    turn.gesture = {name:'quiet', phrase};
    assert.throws(() => new Interview(scenario), /story: gesture phrase/);
  }
  turn.gesture = {name:'quiet', phrase:'came back'};
  assert.doesNotThrow(() => new Interview(scenario));
  turn.counts = {waited:1};
  assert.throws(() => new Interview(scenario), /story:.*gesture/);
});

test('a greeting can direct separate gestures in the order the speaker says the words', async () => {
  const {Interview} = await import('../../js/stakeholder-interview/conversation.mjs');
  const scenario = gestureScenario();
  const person = scenario.stakeholders[0];
  const first = {name:'bright', phrase:'Welcome'};
  const last = {name:'chest', phrase:'means a lot'};
  person.introGesture = [first, last];
  assert.doesNotThrow(() => new Interview(scenario));
  for (const cues of [[], [last, first], [first, first], [first, {...last, phrase:'missing'}]]) {
    person.introGesture = cues;
    assert.throws(() => new Interview(scenario), /gesture/);
  }
});

test('every head is the size its build asks for, and the same shot frames every speaker alike', async () => {
  const { castActors } = await cast;
  const { anatomyOf, shotFrame } = await build;
  const actors = [...castActors(mars, sheets, rigs).values()];
  const bodies = actors.map(anatomyOf);
  for (const [i, body] of bodies.entries()) {
    const { id, build: { heads, neck }, shot } = actors[i];
    // Floor to the pit of the neck is the cast's own 213 units: the rest of the height is neck and head.
    assert.ok(Math.abs(body.head * (heads - 1 - neck.length) - 213) < .01, id);
    assert.ok(Math.abs(body.chin - (81 - neck.length * body.head)) < .01, id + ' rests the chin a neck above the collar');
    assert.ok(Math.abs(body.eyes - (body.chin + body.crown) / 2) < .01, id + ' has the eyes halfway down the head');
    // A neck is narrower than the face it carries and far wider than a stalk.
    const neckWidth = body.neck.halfWidth * .34;
    assert.ok(neckWidth < body.halfWidth && neckWidth > .6 * body.halfWidth, id);
    // The shoulders (the cast's 66 units across) are two to three and a half faces wide.
    const faces = 66 / (2 * body.halfWidth);
    assert.ok(faces > 2.4 && faces < 3.6, id + ' shoulders are ' + faces.toFixed(2) + ' faces wide');
    const [x, y, width, height] = shotFrame(body, shot);
    assert.ok(Math.abs(body.head / height - shot.head) < .001, id);
    assert.ok(Math.abs(x + width / 2 - 80) < .01 && y < body.crown && y + height > body.chin + body.head, id + ' shows head and chest');
  }
  const sizes = bodies.map(body => body.head);
  assert.ok(Math.max(...sizes) / Math.min(...sizes) < 1.03, 'people of one build share one head height');
  // A larger, friendlier head is a matter of the build alone.
  const tall = clone(sheets.noor), short = clone(sheets.noor);
  tall.build.heads = 8;
  short.build.heads = 7;
  const head = sheet => anatomyOf(castActors({ ...mars, stakeholders: [{ ...mars.stakeholders[1], character: 'x' }] }, { x: sheet }, rigs).values().next().value).head;
  assert.ok(head(short) > head(sheets.noor) && head(sheets.noor) > head(tall));
});

test('every gesture is one an arm can make: the elbow bends within comfort, the forearm keeps its length and the hand arrives', async () => {
  const { castActors } = await cast;
  const { anatomyOf } = await build;
  const { armTrack, armsAt, COMFORTABLE_BEND } = await arms;
  const { gestureLibrary } = await gestures;
  const { indexTip } = await import('../../js/song-video/hand-rig.mjs');
  for (const actor of castActors(mars, sheets, rigs).values()) {
    const anatomy = anatomyOf(actor);
    for (const name of Object.keys(gestureLibrary)) for (const compact of [false, true]) for (const lead of ['right', 'left']) {
      const gesture = gestureLibrary[name];
      const actions = armTrack(rig, [{ at: 2, strength: 1, accent: true, hold: 1.2 }], { duration: 9, gesture: name === 'count' ? undefined : name,
        persona: { ...actor.persona, gestures: 0 }, lead, compact, text: 'three', marks: [[0, 2, 2.4]], counts: name === 'count' ? { three: 3 } : undefined, anatomy });
      assert.equal(actions.length, 1, name);
      const [{ start, at, end, sides }] = actions;
      const [side] = sides;
      const label = [actor.id, name, lead, compact ? 'in a shallow frame' : ''].join(' ').trim();
      // A shrug in a wide frame opens the forearms to the sides. Everything else folds them in.
      const opens = { ...gesture, ...(compact && gesture.near) }.arm?.[1] > 0;
      const frame = time => armsAt(rig, actions, time, { relaxed: .57 });
      for (const arm of ['right', 'left']) {
        assert.deepEqual(frame(start - .01)[arm], rig.REST[arm], label + ' starts from rest');
        assert.deepEqual(frame(end + .2)[arm], rig.REST[arm], label + ' returns to rest');
        assert.equal(frame(end + .2)[arm + 'Shape'], 'rest');
      }
      let previous = frame(start);
      for (let time = start; time <= end + .2; time += 1 / 240) {
        const pose = frame(time);
        for (const moving of sides) {
          const when = label + ' ' + moving + ' at ' + time.toFixed(3);
          const arm = armOf(rig, pose, moving);
          // Both arms are measured in the same local frame. On either side the
          // forearm must fold toward the midline throughout the lift and return.
          if (!opens) assert.ok(arm.wrist[0] <= arm.elbow[0], when + ' swings the forearm outward');
          assert.ok(arm.bend <= COMFORTABLE_BEND, when + ' bends the elbow ' + arm.bend.toFixed(1) + ' degrees');
          for (const joint of [0, 1]) assert.ok(Math.abs(pose[moving][joint] - previous[moving][joint]) < 4, when);
          assert.ok(pose[moving + 'Depth'] >= 0 && pose[moving + 'Depth'] <= .42 && pose[moving + 'Roll'] >= 0 && pose[moving + 'Roll'] <= 1, when);
          if (gesture.tip) {
            const [x, y] = arm.onHand(indexTip);
            if (y < anatomy.chin) assert.ok(x >= anatomy.touch.cheek[0] - 1, when + ' sweeps through the face');
          }
        }
        previous = pose;
      }
      const held = frame(at + .1);
      const arm = armOf(rig, held, side);
      assert.equal(held[side + 'Shape'], gesture.shape, label);
      assert.ok(held.raised[side] > .2, label + ' lifts the hand');
      if (['beat', 'offer', 'bright'].includes(name)) {
        assert.ok(arm.wrist[0] < rig.SHOULDER[0] && arm.wrist[1] < arm.elbow[1], label + ' brings the hand up in front of the torso');
      }
      assert.ok(arm.bend <= COMFORTABLE_BEND + .5, label + ' holds the elbow bent ' + arm.bend.toFixed(0) + ' degrees');
      // Only a shallow frame, which hides the elbow, brings the forearm at the listener.
      assert.ok(held[side + 'Depth'] <= (compact && gesture.near ? .32 : .16), label + ' holds the forearm at nearly its full length');
      assert.ok(arm.elbow[0] > 96, label + ' keeps the elbow out of the body, at ' + arm.elbow[0].toFixed(1));
      if (gesture.touch === 'temple') {
        const tip = arm.onHand(indexTip);
        assert.ok(Math.hypot(tip[0] - anatomy.touch.temple[0], tip[1] - anatomy.touch.temple[1]) < 1.5, label + ' puts the fingertip on the temple');
      } else {
        // Conversation stays between the collarbone and the waist, and off the face.
        assert.ok(arm.wrist[1] > anatomy.chin + 8 && arm.wrist[1] < 152, label + ' holds the wrist at ' + arm.wrist[1].toFixed(1));
      }
      if (gesture.touch === 'heart') {
        const palm = arm.inPicture(arm.onHand([0, gesture.palm]));
        assert.ok(Math.hypot(palm[0] - anatomy.touch.heart[0], palm[1] - anatomy.touch.heart[1]) < 1.5, label + ' lays the palm on the heart');
        // The heart is on the picture's right: the hand from the other side reaches across to it.
        assert.equal(side, 'left', label);
      } else if (!gesture.both) assert.equal(side, lead, label + ' uses the leading hand');
      if (gesture.both) assert.ok(held.raised.left > .2 && held.raised.right > .2 && held.shrug > .8, label + ' uses both hands and the shoulders');
      else assert.deepEqual(held[side === 'left' ? 'right' : 'left'], rig.REST.left, label + ' leaves the other arm alone');
      assert.deepEqual(frame(at + .1), held, 'seeking back gives the same arm');
    }
  }
});

test('a gesture on an opening syllable lifts from rest without jumping into the middle of the reach', async () => {
  const { castActors } = await cast;
  const { anatomyOf } = await build;
  const { armTrack, armsAt } = await arms;
  for (const actor of castActors(mars, sheets, rigs).values()) {
    for (const gesture of ['finger', 'temple']) {
      const actions = armTrack(rig, [{ at: .1, accent: true, strength: 1 }],
        { duration: 6, gesture, persona: actor.persona, anatomy: anatomyOf(actor) });
      const at = time => armsAt(rig, actions, time, { relaxed: .57 });
      assert.deepEqual(at(0).right, rig.REST.right);
      assert.ok(Math.abs(at(1 / 30).right[1] - rig.REST.right[1]) < 1);
      assert.ok(at(1.5).raised.right > .8, gesture + ' completes the reach');
    }
  }
});

test('a shallow frame cut close beside the speaker keeps a raised or offered hand inside it', async () => {
  const { castActors } = await cast;
  const { anatomyOf } = await build;
  const { armTrack, armsAt, COMFORTABLE_BEND } = await arms;
  const { gestureLibrary } = await gestures;
  const actor = castActors(mars, sheets, rigs).values().next().value;
  const anatomy = anatomyOf(actor);
  // The orbital station on a phone shows 52 units to the speaker's right and far more to the left.
  const room = { left: 98, right: 52 };
  for (const [name, gesture] of Object.entries(gestureLibrary)) {
    if (gesture.touch || gesture.both) continue;
    const plan = (side, frame) => {
      const actions = armTrack(rig, [{ at: 2, strength: 1, accent: true, hold: 1.2 }], { duration: 9, gesture: name === 'count' ? undefined : name,
        persona: { ...actor.persona, gestures: 0 }, lead: side, openSide: side, compact: true, ...frame, text: 'three', marks: [[0, 2, 2.4]],
        counts: name === 'count' ? { three: 3 } : undefined, anatomy });
      return armOf(rig, armsAt(rig, actions, actions[0].at + .1, { relaxed: .57 }), side);
    };
    const tight = plan('right', { room }), roomy = plan('left', { room }), unmeasured = plan('left', {});
    // Half a hand's width beside the wrist is still in the picture.
    assert.ok(tight.wrist[0] + 6 <= 80 + room.right, name + ' holds the wrist at ' + tight.wrist[0].toFixed(1));
    assert.ok(tight.bend <= COMFORTABLE_BEND + .5, name + ' still bends the elbow as an elbow bends');
    assert.deepEqual(roomy.wrist, unmeasured.wrist, name + ' is as it was where there is room');
  }
});

test('a bigger talker carries the same gesture further from rest', async () => {
  const { castActors } = await cast;
  const { anatomyOf } = await build;
  const { armTrack } = await arms;
  const actor = castActors(mars, sheets, rigs).values().next().value;
  const anatomy = anatomyOf(actor);
  // How far the shoulder and the elbow turn from where the arm hangs.
  const travel = (name, reach) => {
    const [{ target }] = armTrack(rig, [{ at: 2, strength: 1, accent: true, hold: 1.2 }], { duration: 9, gesture: name,
      persona: { ...actor.persona, reach, gestures: 0 }, anatomy });
    return Math.abs(target.up - rig.REST.right[0]) + Math.abs(target.fore - rig.REST.right[1]);
  };
  for (const name of ['shrug', 'reassure', 'finger']) assert.ok(travel(name, 1.3) > travel(name, 1) && travel(name, 1) > travel(name, .7), name);
  // A touch lands where it is aimed, whoever makes it.
  for (const name of ['chest', 'temple']) assert.equal(travel(name, 1.3), travel(name, .7), name);
});

test('a lively speaker gestures more often than a composed one on the same words', async () => {
  const { selectGestures } = await selection;
  const { styleTraits } = await personas;
  const text = 'It was the first time. The whole thing arrived twice, and nobody said so. Then I waited. One means relax. The other means trouble.';
  const words = text.split(' ');
  let offset = 0;
  const marks = words.map((word, i) => { const mark = [offset, i * .6, i * .6 + .5]; offset += word.length + 1; return mark; });
  const beats = marks.map(([, start], i) => ({ at: start + .2, start, strength: i % 3 ? .6 : 1, accent: true, span: .5, face: 'neutral', dip: 1, hold: 1 }));
  const count = style => selectGestures(beats, { text, marks, duration: words.length * .6 + 2, pace: styleTraits(style).pace, after: .5,
    rate: styleTraits(style).gestures }).length;
  assert.ok(count('animated') > count('gentle') && count('gentle') >= count('composed') && count('composed') >= 1);
  assert.equal(selectGestures(beats, { text, marks, duration: 20, pace: 1, after: .5, rate: 0 }).length, 0, 'hands can be kept down');
});

test('the portrait engine names no character, scenario or scene', () => {
  const names = [...Object.keys(sheets), ...scenarios.map(scenario => scenario.id),
    ...scenarios.flatMap(scenario => scenario.stakeholders.map(person => person.id))].filter(name => name.length > 2);
  const engine = readdirSync('js/stakeholder-interview').filter(name => /^(portrait|wardrobe|collars|gesture-selection|persona|cast)/.test(name))
    .map(name => path.join('js/stakeholder-interview', name));
  assert.ok(engine.length > 12);
  for (const file of engine) {
    // Comments may tell the history of a look. Code may not branch on who is wearing it.
    const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    for (const name of names) {
      assert.doesNotMatch(code, new RegExp('(?<![\\w-])' + name + '(?![\\w-])', 'i'), file + ' names ' + name);
    }
  }
  const stylesheet = readFileSync('css/song-video-opera-cast.css', 'utf8');
  for (const id of Object.keys(sheets)) assert.doesNotMatch(stylesheet, new RegExp('portrait-material="' + id + '"'), 'cast stylesheet names ' + id);
});

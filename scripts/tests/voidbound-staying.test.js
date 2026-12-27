const { test } = require('node:test');
const assert = require('node:assert/strict');
const bundle = {
  ...require('../../assets/voidbound/opening-cutaways.json'),
  ...require('../../assets/voidbound/opening-performances.json'),
};

const frame = 1/60, patience = 2.5;
const degrees = radians => radians*180/Math.PI;
const framesIn = (from,to) => Array.from({length:Math.floor((to-from)/frame)+1},(_,i) => from+i*frame);

// A whole film on one clock, played without a break: the opening, or the clip after the first
// exercise. Every turn of a person in a corner is listed with its place on that clock.
async function film(name = 'opening') {
  const acting = await import('../../js/voidbound/opening-acting.mjs');
  const { inPicture, portraitOpacity } = await import('../../js/voidbound/speaker-frame.mjs');
  const { interludes, prologue } = await import('../../js/voidbound/narrative.mjs');
  const { timing } = await import('../../js/voidbound/edit.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const shots = name === 'opening' ? prologue : interludes['dead-air'];
  const reels = new Map(shots.map(shot => [shot,acting.portraitCuts(shot,acting.openingTracks(shot,bundle))]));
  const cutsOf = shot => reels.get(shot);
  const scenes = [];
  let clock = 0;
  for (const shot of shots) {
    const lead = timing(shot.id).lead/1000, tail = timing(shot.id).tail/1000;
    const { duration } = openingAudio[shot.id];
    scenes.push({ shot, cuts:cutsOf(shot), from:clock, to:clock+lead+duration+tail, voice:clock+lead });
    clock += lead+duration+tail;
  }
  const turns = scenes.flatMap(({ shot, cuts, voice }) => cuts.flatMap((cut,index) => inPicture(shot,cut) ? [] : [{
    shot, cut, cuts, index, voice, start:voice+cut.start, end:voice+cut.end,
    opacity:(t,joined = true) => portraitOpacity(cuts,index,t-voice,joined),
    pose:(t,joined = true) => acting.portraitPose(cutsOf,shot,cut,t-voice,joined),
  }]));
  // What the viewer sees of one person in one corner.
  function seen({ cut:{ person, placement } }, t) {
    const { shot } = scenes.find(scene => t < scene.to) ?? scenes.at(-1);
    return turns.filter(turn => turn.shot === shot && turn.cut.person === person
      && turn.cut.placement === placement && turn.opacity(t) > 0);
  }
  return { turns, scenes, seen };
}

// Two turns of one person with less than `patience` between them, or whose score says that they
// listen meanwhile, and nobody else in that corner.
async function returns() {
  return [...await returnsIn('opening'), ...await returnsIn('clip')];
}
async function returnsIn(which) {
  const { turns, seen } = await film(which);
  return turns.flatMap(first => {
    const second = turns.find(turn => turn.start > first.start && turn.cut.placement === first.cut.placement);
    if (!second || second.cut.person !== first.cut.person || second.start-first.end >= patience && !first.cut.listens) return [];
    const name = `${first.cut.person}, ${first.shot.id} to ${second.shot.id}`;
    return [{ name, first, second, from:first.end, to:second.start,
      pose:t => {
        const [face] = seen(first,t);
        assert.ok(face,name+' is gone at '+t);
        return face.pose(t);
      }, seen:t => seen(first,t) }];
  });
}

test('Mara takes the corner without fading through another face, even after the roll call', async () => {
  for (const name of ['opening','clip']) {
    const { turns } = await film(name);
    const reports = turns.filter(({ cut }) => cut.person === 'engineer' && !cut.listening);
    assert.ok(reports.length);
    for (const turn of reports) {
      const neighbours = turns.filter(other => other !== turn && other.shot === turn.shot
        && other.cut.placement === turn.cut.placement);
      const firstWord = turn.cut.lines[0].phrases[0][0];
      assert.ok(turn.opacity(turn.voice+firstWord) > .99,turn.shot.id);
      for (const previous of neighbours.filter(other => other.start < turn.start)) {
        const lastWord = previous.cut.lines.at(-1)?.phrases.at(-1)?.[1];
        if (lastWord !== undefined) assert.ok(previous.opacity(previous.voice+lastWord) > .5,
          'the preceding speaker vanishes mid-word in '+turn.shot.id);
      }
      for (const t of framesIn(turn.start-1,turn.end+1)) {
        if (turn.opacity(t)) assert.ok(neighbours.every(other => !other.opacity(t)),turn.shot.id+' at '+t);
      }
    }
  }
});

test('whoever goes on speaking stays in the picture', async () => {
  const gaps = await returns();
  assert.deepEqual(gaps.map(gap => gap.name),['hana, lost to shipyard','hana, shipyard to preface','pilot, arrival-dark to arrival-dark',
    'pilot, cabins-open to all-clear','captain, theories to theories','hana, theories to two-cameras']);
  for (const { name, first, second, seen } of gaps) {
    for (const t of framesIn(first.start,second.end)) {
      const faces = seen(t);
      assert.equal(faces.length,1,`${name}: ${faces.length} faces at ${t}`);
      assert.equal(faces[0].opacity(t),1,`${name} fades at ${t}`);
    }
  }
});

const mouth = ['jaw','mandible','raise','depress','wide','round','pucker','funnel','dimple',
  'dental','tongue','compression','lateral','forward','cheekPull'];
const preRoll = .1, intake = .43; // seconds before the first word

test('a face glides from one turn to the next', async () => {
  for (const { name, first, second, from, to, pose } of await returns()) {
    const fastest = {};
    const steps = (times,at) => times.slice(1).map((t,i) => {
      const a = at(times[i]), b = at(t);
      return { t, by:Object.fromEntries(Object.keys({ ...a, ...b }).map(key => [key,Math.abs((b[key] ?? 0)-(a[key] ?? 0))])) };
    });
    const alone = t => second.pose(t,false);
    for (const { by } of [...steps(framesIn(first.start,from),first.pose),...steps(framesIn(to,second.end),alone)]) {
      for (const key in by) fastest[key] = Math.max(fastest[key] ?? 0,by[key]);
    }
    // Before its first word the second turn alone has the same intake.
    for (const { by } of steps(framesIn(to-intake,to),alone)) fastest.breath = Math.max(fastest.breath,by.breath);
    for (const { t, by } of steps(framesIn(from-2*frame,to+2*frame),pose)) {
      for (const key in by) {
        // The lips part for the first sound, with or without a pause.
        if (t > to-preRoll && mouth.includes(key)) continue;
        // Eyes that find another person leap further than while they speak.
        const most = key.startsWith('gaze') || key === 'follow' ? Math.max(.17,fastest[key]) : fastest[key] ?? 0;
        // The frames of the pause fall between those of the speech.
        assert.ok(by[key] <= 1.05*most+1e-9,`${name}: ${key} moves ${by[key]} at ${t}, at most ${fastest[key]} in speech`);
      }
    }
  }
});

test('a face between two turns is at rest but alive', async () => {
  const { headRadians } = await import('../../js/face-engine/pose-units.mjs');
  for (const { name, from, to, pose } of await returns()) {
    // The lips part a moment before the first sound.
    const silent = framesIn(from,to-preRoll).map(pose);
    // The last sound still leaves the mouth, a breath may part the lips. Between
    // the two the mouth says nothing.
    const says = { jaw:.1, wide:.05, round:.05, tongue:.05 };
    // The corners and the jaw let go slowly. For this long they still show the
    // last sound, and only have to move softly.
    const lettingGo = .5;
    for (const [i,face] of silent.entries()) {
      for (const key of mouth) {
        const value = Math.abs(face[key] ?? 0), before = silent[i-1]?.[key] ?? 0;
        if (i*frame > lettingGo) assert.ok(value < (says[key] ?? .1),`${name}: ${key} is ${face[key]} in the pause`);
        // Lips rounded for a last "two" take a quarter of a second to relax.
        const step = i*frame > lettingGo ? .02 : .04;
        assert.ok(!i || Math.abs((face[key] ?? 0)-before) <= step,`${name}: ${key} jumps in the pause`);
      }
    }
    // The head carries the eyes along, and they turn back against it.
    const speeds = silent.slice(1).map((face,i) => 60*degrees(Math.hypot(
      (face.turn-silent[i].turn)*headRadians.turn,(face.nod-silent[i].nod)*headRadians.nod)));
    assert.ok(speeds.filter(speed => speed < .5).length/speeds.length <= .3,name+' holds the head still');
    assert.ok(Math.max(...speeds) <= 20,`${name} turns at ${Math.max(...speeds)} deg/s`);
    const breath = framesIn(from,to).map(t => pose(t).breath);
    // Even a resting chest is hardly still for longer where it turns.
    const pause = 42;
    for (let i = pause; i < breath.length; i++) {
      const lately = breath.slice(i-pause,i+1);
      assert.ok(Math.max(...lately)-Math.min(...lately) > .015,name+' stops breathing');
    }
    const turns = breath.slice(2).filter((_,i) => (breath[i+2]-breath[i+1])*(breath[i+1]-breath[i]) < 0).length;
    assert.ok(turns <= 2*Math.ceil((to-from)/patience),`${name} changes between in and out ${turns} times in one pause`);
  }
});

test('both shots of a cut show the same face at the same moment', async () => {
  const across = (await returns()).filter(({ first, second }) => first.shot !== second.shot);
  assert.ok(across.length);
  for (const { name, first, second, from, to } of across) {
    for (const t of framesIn(from,to)) {
      const before = first.pose(t), after = second.pose(t);
      assert.deepEqual(Object.keys(before).sort(),Object.keys(after).sort());
      for (const key in before) assert.ok(Math.abs(before[key]-after[key]) < 1e-9,`${name}: ${key} differs at ${t}`);
    }
  }
});

for (const which of ['opening','clip']) {
  test(which+' listeners look at whoever is speaking on the bridge', async () => {
    const { marks } = await import('../../js/voidbound/poses.mjs');
    const { turns } = await film(which);
    const asked = [];
    for (const { name, first, from, to, pose } of await returnsIn(which)) {
      const question = turns.find(turn => turn.cut.lines.length && turn.cut.person !== first.cut.person
        && turn.start >= from && turn.end <= to);
      if (!question) continue;
      asked.push(first.cut.person);
      const { gazeX, gazeY } = marks[first.cut.person][question.cut.person];
      // Allow time to find the speaker and to turn back to the answer.
      for (const t of framesIn(question.start+.35,Math.min(question.end,to-.3))) {
        const face = pose(t);
        assert.ok(Math.hypot(face.gazeX-gazeX,face.gazeY-gazeY) < .28,`${name} looks away at ${t}`);
      }
    }
    assert.deepEqual(asked,which === 'opening' ? ['pilot'] : ['captain','hana']);
  });
}

test('Sophia and the captain blink and relax their worried brows while listening', async () => {
  const { turns } = await film('clip');
  for (const { name, first, from, to, pose } of await returnsIn('clip')) {
    if (first.shot.id !== 'theories') continue;
    const other = turns.find(turn => turn.start >= from && turn.end < to);
    const lids = framesIn(other.start,other.end-.3).map(t => pose(t).blink);
    assert.ok(Math.max(...lids) > .95,name+' stares through the reply');
    assert.ok(pose(other.start+2).inner < pose(from).inner-.2,name+' holds the last word’s expression');
  }
});

test('Sophia rests her eyes after the last count and opens them before the photograph', async () => {
  const { turns, scenes } = await film();
  const count = turns.find(turn => turn.shot.id === 'lost');
  const cut = scenes.find(scene => scene.shot.id === 'shipyard').from;
  const lids = framesIn(count.end,cut).map(t => count.pose(t).blink);
  assert.ok(Math.max(...lids) > .95,'she stares from the count into the next line');
  assert.ok(lids[0] < .02 && lids.at(-1) < .02,'the blink belongs in the silence');
});

test('only the shot somebody stays into is known as one, and never the menu', async () => {
  const { staysThroughCut } = await import('../../js/voidbound/opening-acting.mjs');
  const { interludes, prologue } = await import('../../js/voidbound/narrative.mjs');
  const across = (await returns()).filter(({ first, second }) => first.shot !== second.shot);
  assert.deepEqual([...prologue,...interludes['dead-air']].filter(staysThroughCut),across.map(({ second }) => second.shot));
  assert.equal(staysThroughCut({ scene:'lost' }),false);
});

test('a shot opened directly fades its first face in', async () => {
  const { turns, scenes } = await film();
  for (const { shot, from } of scenes) {
    const first = turns.find(turn => turn.shot === shot);
    if (!first) continue;
    const joined = false;
    assert.equal(first.opacity(first.start-.5,joined),0,shot.id);
    const halfway = first.opacity(first.start-.2,joined);
    assert.ok(halfway > .1 && halfway < .9,shot.id+' starts at '+halfway);
    assert.equal(first.opacity(first.start,joined),1,shot.id);
    // Nothing of the shot before is left in the pose either.
    const { performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
    assert.deepEqual(first.pose(from,joined),performanceAt(shot,first.cut,from-first.voice),shot.id);
  }
});

test('a face changes its size gently when the next caption leaves other room', async () => {
  const { changeLayout, speakerFrame } = await import('../../js/voidbound/speaker-frame.mjs');
  const before = { floor:.72, limit:.49 }, after = { floor:.6, limit:.38 };
  const sizes = Array.from({length:25},(_,i) => speakerFrame(390,844,changeLayout(before,after,i/24)).size);
  assert.equal(sizes[0],speakerFrame(390,844,before).size);
  assert.equal(sizes.at(-1),speakerFrame(390,844,after).size);
  const steps = sizes.slice(1).map((size,i) => sizes[i]-size);
  assert.ok(steps.every(step => step >= 0),'the face shrinks and grows');
  assert.ok(Math.max(...steps) < 2*(sizes[0]-sizes.at(-1))/steps.length,'the face changes size in a jump');
});

// A turn that does nothing but blink once and breathe.
const still = { gazeX:0, gazeY:0, breath:.5, blink:0 };
const lid = (t,at) => Math.max(0,1-Math.abs(t-at)/(t < at ? .08 : .17));
const biggestStep = values => Math.max(...values.slice(1).map((value,i) => Math.abs(value-values[i])));

test('a blink in the pause runs its whole course, whenever it comes', async () => {
  const { poseBetween } = await import('../../js/voidbound/portrait-return.mjs');
  const times = framesIn(0,1), moments = [.1,.3,.42,.5,.58,.7,.9];
  for (const early of moments) for (const late of moments) {
    const first = t => ({ ...still, blink:lid(t,early) }), second = t => ({ ...still, blink:lid(t,late) });
    const lids = times.map(t => poseBetween(first,second,{ from:0, to:1 },t).blink);
    const name = `blinks at ${early} and ${late}`;
    for (const [i,t] of times.entries()) {
      assert.ok([first(t).blink,second(t).blink].includes(lids[i]),`${name}: half closed at ${t}`);
    }
    const limit = Math.max(...[first,second].map(turn => biggestStep(times.map(t => turn(t).blink))));
    assert.ok(biggestStep(lids) <= limit+1e-9,`${name}: the lids jump by ${biggestStep(lids)}`);
  }
});

test('two breaths out of step do not cancel each other in the pause', async () => {
  const { poseBetween } = await import('../../js/voidbound/portrait-return.mjs');
  const wave = t => .16*Math.sin(2*Math.PI*t/4);
  const first = t => ({ ...still, breath:.5+wave(t) }), second = t => ({ ...still, breath:.5-wave(t) });
  const range = values => Math.max(...values)-Math.min(...values);
  const pause = { from:0, to:2.4 }, before = framesIn(0,pause.to-intake);
  const own = range(before.map(t => first(t).breath));
  const seen = range(before.map(t => poseBetween(first,second,pause,t).breath));
  assert.ok(seen > .9*own,`the chest moves by ${seen} instead of ${own}`);
  assert.equal(poseBetween(first,second,pause,pause.to).breath,second(pause.to).breath);
});

test('the head reaches the next line in one movement', async () => {
  const { headRadians } = await import('../../js/face-engine/pose-units.mjs');
  const across = (await returns()).filter(({ first, second }) => first.shot !== second.shot);
  for (const { name, second, from, to, pose } of across) {
    const at = (pose,t) => { const { turn, nod } = pose(t); return [turn*headRadians.turn,nod*headRadians.nod].map(degrees); };
    const speed = pose => t => Math.hypot(...at(pose,t+frame).map((x,i) => (x-at(pose,t)[i])/frame));
    const fastest = times => pose => Math.max(...times.map(speed(pose)));
    // It neither stops at the first word nor makes up for lost time after it.
    const early = framesIn(to-.2,to+.35).map(speed(pose));
    assert.ok(Math.min(...early) > .3,`${name}: the head stops at the first word`);
    const line = fastest(framesIn(to,to+1.2));
    assert.ok(line(pose) <= 1.1*line(t => second.pose(t,false)),`${name}: the head hurries`);
    assert.ok(fastest(framesIn(from,to))(pose) < 6,`${name}: the head hurries through the pause`);
  }
});

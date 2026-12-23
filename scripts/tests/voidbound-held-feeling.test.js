const { test, before } = require('node:test');
const assert = require('node:assert/strict');

let createHeldFeeling;
before(async () => ({ createHeldFeeling } = await import('../../js/face-engine/index.mjs')));

const frame = 1/60;
const framesIn = (from,to) => Array.from({ length:Math.round((to-from)/frame)+1 },(_,i) => from+i*frame);
const mean = values => values.reduce((sum,value) => sum+value,0)/values.length;
const range = values => Math.max(...values)-Math.min(...values);
const biggestStep = values => Math.max(...values.slice(1).map((value,i) => Math.abs(value-values[i])));

// The small life of a face differs from seed to seed and cancels out over
// many of them, to within .005. What is left is how strongly the feeling is
// held.
const seeds = Array.from({ length:200 },(_,i) => .37+i);
const heldLevel = (options,key,authored = .4) => {
  const faces = seeds.map(seed => createHeldFeeling({ seed, ...options }));
  return t => mean(faces.map(face => face(t,{ [key]:typeof authored === 'function' ? authored(t) : authored })[key]));
};

test('the same moment gives the same face after sampling elsewhere', () => {
  const face = createHeldFeeling({ seed:3.1, changes:[0,2.4], beats:[{ at:1.5, size:.8 }], holdFrom:6 });
  const authored = { smile:.4, inner:.2, brow:-.1, squint:.1, press:.2, tilt:0, asymmetry:.1, arch:0 };
  for (const t of [-2,0,1.5,3.3,6.4,90]) {
    const first = face(t,authored);
    for (const elsewhere of [50,1.49,-7,t+.01]) face(elsewhere,authored);
    assert.deepEqual(face(t,authored),first,'at '+t);
  }
  assert.equal(authored.smile,.4,'the pose it is given stays as it was');
});

test('a held smile stays for a moment, then eases to about two thirds', () => {
  const smile = heldLevel({ changes:[0] },'smile');
  for (const t of [0,.3,.6,.9]) assert.ok(Math.abs(smile(t)-.4)<=.02,`${smile(t)} at ${t} s`);
  const later = smile(3);
  assert.ok(later>=.27 && later<=.31,`${later} after three seconds`);
  for (const t of framesIn(3,20).filter((_,i) => i%30 === 0)) {
    assert.ok(smile(t)>=.4*.65-.01 && smile(t)<=later+.01,`${smile(t)} at ${t} s`);
  }
});

test('the brows let go first and the mouth last', () => {
  const half = (key,floor) => {
    const level = heldLevel({ changes:[0] },key);
    return framesIn(0,5).find(t => level(t)<.4*(1+floor)/2);
  };
  const [brows,lids,mouth] = [half('inner',.72),half('squint',.7),half('smile',.65)];
  assert.ok(brows+.2<lids && lids+.2<mouth,`half way at ${brows}, ${lids} and ${mouth} s`);
});

test('a stressed word brings a part of the feeling back, for a moment', () => {
  const smile = heldLevel({ changes:[0], beats:[{ at:4, size:1 }] },'smile');
  const tired = smile(3.7), raised = Math.max(...framesIn(3.8,4.2).map(smile));
  assert.ok(raised>=.33-.005 && raised<.38,`${tired} rises to ${raised}`);
  assert.ok(smile(6.5)<=tired+.01,`${smile(6.5)} is left`);
  const weaker = heldLevel({ changes:[0], beats:[{ at:4, size:.5 }] },'smile');
  assert.ok(Math.max(...framesIn(3.8,4.2).map(weaker))<raised-.02,'a weaker word brings back less');
});

test('the last feeling is back at its height before the cut', () => {
  for (const [key,part] of [['smile','mouth'],['inner','brows'],['squint','lids']]) {
    const level = heldLevel({ changes:[0], holdFrom:5 },key);
    assert.ok(level(4.9)<.32,`the ${part} have eased to ${level(4.9)}`);
    assert.ok(level(6)>.38,`the ${part} are at ${level(6)} at the cut`);
  }
});

test('a change renews the feeling without a jump', () => {
  const smile = heldLevel({ changes:[0,5] },'smile');
  assert.ok(smile(4.95)<.3 && Math.abs(smile(5.8)-.4)<=.02,`${smile(4.95)} becomes ${smile(5.8)}`);
  assert.ok(biggestStep(framesIn(4,8).map(smile))<=.012,'the smile jumps');
});

test('an old feeling does not flare up when a new one takes its place', () => {
  // The smile leaves within half a second, as the performance directs it.
  const leaving = t => .5*Math.max(0,Math.min(1,1-(t-5)/.5));
  const smile = heldLevel({ changes:[0,5] },'smile',leaving);
  const before = smile(4.9);
  for (const t of framesIn(4.9,6)) assert.ok(smile(t)<=before+.02,`${smile(t)} at ${t} s, ${before} before`);
});

test('a face that holds a feeling never stands still and never twitches', () => {
  const authored = { smile:.4, inner:.3, squint:.2, press:.3, brow:.1, asymmetry:0, tilt:0 };
  for (const seed of seeds.slice(0,12)) {
    const face = createHeldFeeling({ seed, changes:[0] });
    const poses = framesIn(10,70).map(t => face(t,authored));
    for (let i=0; i+30<poses.length; i+=6) {
      const moment = poses.slice(i,i+31);
      const moved = ['smile','inner','squint','press'].map(key => range(moment.map(pose => pose[key])));
      assert.ok(Math.max(...moved)>.004,`seed ${seed}: nothing moves for half a second at ${10+i*frame}`);
    }
    for (const key of ['smile','inner','squint','press','brow','asymmetry','tilt']) {
      const step = biggestStep(poses.map(pose => pose[key]));
      assert.ok(step<=.012,`seed ${seed}: ${key} moves ${step} in one frame`);
    }
  }
});

test('the two corners of the mouth are seldom at the same height', () => {
  const uneven = seeds.slice(0,20).map(seed => {
    const face = createHeldFeeling({ seed, changes:[0] });
    const heights = framesIn(0,60).map(t => face(t,{ smile:.3, asymmetry:0 }).asymmetry);
    return heights.filter(height => Math.abs(height)>.01).length/heights.length;
  });
  assert.ok(mean(uneven)>=.6,`uneven for ${mean(uneven)} of the time`);
});

test('one corner leads when a smile grows', () => {
  const growing = t => ({ smile:Math.max(0,Math.min(.6,t)), asymmetry:0 });
  const face = createHeldFeeling({ seed:5, changes:[0] });
  const alone = face(.3,growing(.3)).asymmetry, led = face(.3,growing(.3),{ pose:growing(.2), ago:.1 }).asymmetry;
  assert.ok(led-alone>.005 && led-alone<.05,`the corner leads by ${led-alone}`);
  assert.equal(face(3,growing(3),{ pose:growing(2.9), ago:.1 }).asymmetry,face(3,growing(3)).asymmetry,'nothing leads in a smile that stays');
});

test('a face without a feeling hardly moves', () => {
  for (const seed of seeds.slice(0,20)) {
    const face = createHeldFeeling({ seed, changes:[0] });
    for (const t of framesIn(0,30)) for (const [key,value] of Object.entries(face(t,{ smile:0, inner:0, brow:0, squint:0, press:0, asymmetry:0, tilt:0 }))) {
      assert.ok(Math.abs(value)<=.03,`seed ${seed}: ${key} is ${value} at ${t}`);
    }
  }
});

test('lips that speak do not press on their own', () => {
  const people = [1.2,7.9].map(seed => createHeldFeeling({ seed, changes:[0], phrases:[[1,3],[5,6]] }));
  const press = t => people.map(face => face(t,{ press:.4 }).press);
  for (const t of [.85,1,2,3,5.4]) {
    const [one,other] = press(t);
    assert.equal(one,other,`a life of their own at ${t} s, while the lips are needed`);
  }
  for (const t of [.2,4,6.8]) {
    const [one,other] = press(t);
    assert.ok(Math.abs(one-other)>.002,`no life at ${t} s, in a rest`);
  }
  assert.ok(biggestStep(framesIn(0,8).map(t => press(t)[0]))<=.012,'the life of the lips comes and goes softly');
});

test('a silence too short for the lips to settle leaves them alone', () => {
  const press = [1.2,7.9].map(seed => createHeldFeeling({ seed, changes:[0], phrases:[[1,3],[3.6,6],[7,9]] }));
  for (const t of framesIn(1,8.8)) {
    const [one,other] = press.map(face => face(t,{ press:.4 }).press);
    assert.equal(one,other,`a life of their own at ${t} s`);
  }
});

test('eyes, head and speech pass through', () => {
  const others = { gazeX:.3, gazeY:-.2, turn:.1, nod:.05, lean:.2, incline:-.1, jaw:.4, wide:.2, blink:1, breath:.6 };
  const shown = createHeldFeeling({ seed:2, changes:[0], beats:[{ at:1, size:1 }] })(1,{ ...others, smile:.2 });
  for (const [key,value] of Object.entries(others)) assert.equal(shown[key],value,key);
  assert.deepEqual(Object.keys(shown).sort(),[...Object.keys(others),'smile'].sort(),'and nothing is added');
});

const { test, before } = require('node:test');
const assert = require('node:assert/strict');

let createRestingMouth, createSilentLips;
before(async () => ({ createRestingMouth, createSilentLips } = await import('../../js/face-engine/index.mjs')));

const frame = 1/60;
const framesIn = (from,to) => Array.from({ length:Math.round((to-from)/frame)+1 },(_,i) => from+i*frame);
const seeds = Array.from({ length:80 },(_,i) => .3+1.7*i);
const closed = { jaw:0, mandible:0, forward:0, lateral:0, wide:0, round:0, pucker:0, dimple:0, cheekPull:0, compression:0 };
const spoken = { ...closed, jaw:.3, mandible:.3, forward:-.03, wide:.5, dimple:.14, cheekPull:.5 };

// Somebody speaks for a second, is silent until `to`, and speaks again. The
// voice itself closes the mouth at once.
const pauseOf = (seed,{ to = 3, sealed = false } = {}) => {
  const mouth = createRestingMouth({ shapeAt:() => spoken,
    phrases:[{ from:0, to:1, sealed:false, seed:seed+500 },{ from:to, to:to+1, sealed, seed }] });
  return t => mouth(t,{ ...closed });
};

test('most breaths part the lips just before the voice, and some go through the nose', () => {
  const parted = seeds.map(seed => pauseOf(seed)(2.88).jaw);
  assert.ok(Math.max(...parted)<=.14,'no breath gapes');
  const share = parted.filter(jaw => jaw>.05).length/parted.length;
  assert.ok(share>.6 && share<.9,`${share} of the breaths go through the mouth`);
  const deepest = to => Math.max(...seeds.map(seed => pauseOf(seed,{ to })(to-.05).jaw));
  assert.ok(deepest(3)>deepest(1.45)+.03,'a longer pause takes a deeper breath');
  for (const seed of seeds) {
    const face = pauseOf(seed)(2.9);
    assert.ok(face.jaw<.05 || face.mandible>=face.jaw/2-1e-9,'the bone goes along');
  }
});

test('lips that have to close for the next sound stay closed through the breath', () => {
  for (const seed of seeds) for (const t of [2.88,2.95,3]) {
    assert.equal(pauseOf(seed,{ sealed:true })(t).jaw,0,`parted at ${t}`);
  }
});

test('a seal of the voice is never opened', () => {
  for (const seed of seeds) {
    const mouth = createRestingMouth({ shapeAt:() => spoken, phrases:[{ from:3, to:4, sealed:false, seed }] });
    assert.equal(mouth(2.95,{ ...closed, compression:1 }).jaw,0);
  }
});

test('the jaw lets go after the lips, and the corners of the mouth last', () => {
  for (const seed of seeds) {
    const face = pauseOf(seed);
    assert.ok(face(1.15).wide>.25*spoken.wide,`${face(1.15).wide} is left`);
    assert.ok(face(1.15).cheekPull>.25*spoken.cheekPull,'the cheeks go with the corners');
    assert.ok(face(1.08).mandible>.25*spoken.mandible,'the bone lags');
    assert.ok(face(1.3).mandible<.02);
    assert.ok(face(1.6).wide<.02,`${face(1.6).wide} stays`);
  }
});

test('a mouth at rest is a little open or a little pressed, and moves softly', () => {
  const sorts = { parted:0, pressed:0 };
  for (const seed of seeds) {
    const face = pauseOf(seed), { jaw, compression } = face(2.2);
    assert.ok(jaw+compression>.015 && jaw+compression<=.08,`${jaw} and ${compression}`);
    sorts[jaw ? 'parted' : 'pressed']++;
    for (const key of ['jaw','compression','mandible']) {
      const values = framesIn(1.3,3).map(t => face(t)[key]);
      const step = Math.max(...values.slice(1).map((value,i) => Math.abs(value-values[i])));
      assert.ok(step<=.02,`${key} moves ${step} in one frame`);
    }
  }
  assert.ok(sorts.parted>sorts.pressed && sorts.pressed>10,JSON.stringify(sorts));
});

test('in a short silence the mouth is not switched off either', () => {
  for (const seed of seeds) for (const to of [1.5,1.7,1.9]) {
    const face = pauseOf(seed,{ to }), middle = framesIn(1.1,to-.3).map(face);
    for (const { jaw, compression } of middle) assert.ok(jaw+compression>.01,`seed ${seed}: closed in a silence of ${to-1} s`);
  }
});

test('lips that rest apart do not close first', () => {
  for (const seed of seeds) {
    const face = pauseOf(seed), { jaw } = face(2.2);
    if (!jaw) continue;
    for (const t of framesIn(1.1,2.6)) assert.ok(face(t).jaw>.9*jaw,`${face(t).jaw} at ${t}, later ${jaw}`);
  }
});

test('the mouth rests before the first word and after the last for as long as it is seen', () => {
  for (const seed of seeds) {
    const mouth = createRestingMouth({ shapeAt:() => spoken, phrases:[{ from:3, to:4, sealed:false, seed }] });
    for (const t of [-5,1,6,60]) {
      const { jaw, compression } = mouth(t,{ ...closed });
      assert.ok(jaw+compression>.015 && jaw+compression<=.08,`${jaw} and ${compression} at ${t}`);
    }
  }
});

test('a recording begins and ends with closed lips', () => {
  for (const seed of seeds) {
    const mouth = createRestingMouth({ shapeAt:t => t>.5 && t<2 ? spoken : closed,
      start:0, end:2.6, phrases:[{ from:.5, to:2, sealed:false, seed }] });
    for (const t of [0,2.6]) assert.deepEqual(mouth(t,{ ...closed }),closed,`at ${t}`);
  }
});

test('speech is left alone', () => {
  for (const t of [.5,3.2]) {
    const mouth = createRestingMouth({ shapeAt:() => spoken,
      phrases:[{ from:0, to:1, sealed:false, seed:3 },{ from:3, to:4, sealed:false, seed:4 }] });
    assert.deepEqual(mouth(t,{ ...spoken }),spoken);
  }
});

test('somebody silent presses the lips now and then', () => {
  for (const seed of seeds.slice(0,20)) {
    const press = createSilentLips(seed), sample = framesIn(0,12).map(press);
    const beginnings = sample.filter((value,i) => value>0 && !sample[i-1]).length;
    assert.ok(beginnings>=3 && beginnings<=5,`${beginnings} times in twelve seconds`);
    assert.ok(Math.max(...sample)>.05 && Math.max(...sample)<=.08);
    assert.ok(sample.filter(value => value === 0).length/sample.length>.7,'hardly ever at rest');
    assert.equal(press(5.3),press(5.3));
  }
});

test('a short silence belongs to the speech around it', () => {
  for (const seed of seeds) {
    const face = pauseOf(seed,{ to:1.3 });
    for (const t of framesIn(.9,1.35)) assert.deepEqual(face(t),closed);
  }
});

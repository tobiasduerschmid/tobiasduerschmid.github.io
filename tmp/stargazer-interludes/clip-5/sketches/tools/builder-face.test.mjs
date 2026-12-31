// On the same Clip 5 skin that the stage, depth pass and offline renderer pose.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { T, createBuilder, shape, faceOf } from './builders-on-paper.mjs';
const { arriving, look, headFrame } = await import('/js/pair-face.mjs');
const { eyesOn } = await import('/js/film-window-feelings.mjs');
const { acting, feelingOf } = await import('/js/film-cabin-story.mjs');
const { feels } = await import('/js/film-garden-ascent.mjs');

test('The cut uses the thinner head selected for the three friends', () => {
  assert.equal(look, .35);
});

test('A flinch stays at the directed grade, including the short onset and release', () => {
  for (const at of [381.72, 395]) {
    const fear = time => feelingOf('little', time).fear ?? 0;
    const peak = Math.max(...Array.from({length:81}, (_, i) => fear(at - .25 + i / 60)));
    assert.ok(Math.abs(peak - .8) < 1e-6, `star at ${at}, fear peaked at ${peak}`);
  }
});

test('A passing doubt relaxes the same brow and does not swap sides', () => {
  for (const side of [-1, 1]) {
    const story = t => t < 1 ? { doubt:.6*side } : {};
    const doubts = [0, 1, 1.1, 1.3].map(t => (arriving(story, t).doubt ?? 0)*side);
    assert.ok(doubts[0] > 0 && doubts.at(-1) === 0 && Math.min(...doubts) >= 0, `doubt ${doubts}`);
  }
});

test('The friends can watch a steady lamp across acting cues without being told to blink', () => {
  const lamp = new T.Vector3(0,1,-1), frame = new T.Group();
  const rows = [[0,1,'lamp'], [1,2,'lamp'], [2,3,'lamp']];
  for (const t of [0,.91,1,1.2,1.99]) {
    const {blink, lookAt} = eyesOn(rows, t, {lamp}, frame);
    assert.ok(lookAt.distanceTo(lamp) < 1e-6, `lamp lost at ${t}`);
    assert.equal(blink ?? 0, 0, `blink requested at ${t}`);
  }
});

test('The Skeptic reaches full joy on “it stopped asking this question” and holds it to the stop', () => {
  const start = 500.6, words = 515.78, end = 517.2, stop = 522.3;
  const earlier = feels(start).joy;
  assert.ok(Math.abs(earlier-.8) < .01 && feels(words).joy > earlier && feels(words).joy < 1);
  for (const at of [end, (end+stop)/2, stop]) assert.equal(feels(at).joy, 1, `joy at ${at}`);
});

test('A target crossing behind the nape leaves a continuous turn', () => {
  const one = createBuilder({ number:3, shapes:[shape.near1] });
  one.swim(2, { energy:0 });
  let previous;
  for (let side = -1; side <= 1; side += .02) {
    one.face({ lookAt:[side,0,1], still:true });
    const next = new T.Quaternion().setFromRotationMatrix(headFrame(one, new T.Matrix4()));
    if (previous) assert.ok(next.angleTo(previous) < .05, `jump near ${side}`);
    previous = next;
  }
});

test('Accelerating the strokes leaves the head on its own clock', () => {
  const one = createBuilder({ number:3, shapes:[shape.near1] });
  const sample = (beat, faceSeconds) => {
    one.swim(beat, { energy:0, faceSeconds });
    one.face({ worry:.5, joy:.2 });
    return new T.Quaternion().setFromRotationMatrix(headFrame(one, new T.Matrix4()));
  };
  assert.ok(sample(2,4).angleTo(sample(8,4)) < 1e-5);
  assert.ok(sample(2,4).angleTo(sample(2,5)) > .001);
});

test('The child asks on the first bow and receives the answer on the next one', () => {
  const frame = 1/24;
  for (const [hand,start,end] of [['asks',403.806,404.205],['holds',404.595,404.994]]) {
    const position = time => acting(time)[hand];
    assert.ok(position(start) < .05 && position(end) > .95);
    assert.ok(Math.abs(position((start+end)/2)-.5) < .13);
    for (let t = start; t < 406.19; t += frame) {
      const step = position(t+frame)-position(t);
      assert.ok(step >= 0 && step < .2, hand+' lets go or snaps at '+t);
    }
  }
});

// A blink has to cover the real, posed eye. Sample the front pole of each
// eyeball and trace out through the lid in the direction of its normal.
function portrait(young, expression, seconds = 3.14) {
  const mesh = shape.near1;
  const one = createBuilder({number:young ? 5 : 3, young:Number(young), shapes:[mesh]});
  one.swim(seconds, {energy:0});
  one.face(expression);
  const {place, facing, faceMark, irisAcross, irisUp} = faceOf(one, mesh);
  const point = (array, i) => new T.Vector3().fromArray(array, 3*i);
  const head = new T.BufferGeometry();
  head.setAttribute('position', new T.BufferAttribute(place,3));
  const skin = [], poles = new Map(), roots = [];
  for (let i = 0; i < mesh.index.count; i += 3) {
    const first = mesh.index.getX(i);
    if (faceMark[4*first] === 0 && mesh.attributes.position.getZ(first) < -.5)
      skin.push(first, mesh.index.getX(i+1), mesh.index.getX(i+2));
  }
  head.setIndex(skin);
  const face = new T.Mesh(head, new T.MeshBasicMaterial({side:T.DoubleSide}));
  // The packed Z coordinate increases toward the front of each eye.
  // Use its equator to separate the front pole from its antipode, even
  // when no part of the eye is visible through the lids.
  const rest = mesh.attributes.position;
  const depth = [];
  for (let i = 0; i < rest.count; i++)
    if (faceMark[4*i] === 1) depth.push(rest.getZ(i));
  const equator = (Math.min(...depth)+Math.max(...depth))/2;
  for (let i = 0; i < rest.count; i++) {
    const part = faceMark[4*i], x = faceMark[4*i+1], y = faceMark[4*i+2];
    if (part === 2 && x < .001) roots.push(point(place,i));
    if (part !== 1 || rest.getZ(i) < equator) continue;
    const side = Math.sign(rest.getX(i)), radius = Math.hypot(x,y);
    if (radius >= (poles.get(side)?.radius ?? Infinity)) continue;
    const axis = point(irisAcross,i).cross(point(irisUp,i)).normalize();
    poles.set(side, {pos:point(place,i), radius, axis, normal:point(facing,i).normalize()});
  }
  assert.equal(poles.size, 2);
  return {face, roots, eyes:[...poles.values()]};
}

function covered(face, {pos, normal}) {
  return new T.Raycaster(pos, normal, 0, .08).intersectObject(face, false).length > 0;
}

test('The child watches through the answering blink, then both eyes meet again', () => {
  const cabinStart = 348.32;
  for (const time of [404.5, 404.75, 404.79, 405.125]) {
    for (const role of ['little','big']) {
      const {face, eyes} = portrait(role === 'little', feelingOf(role, time), time - cabinStart);
      const closed = role === 'big' && time > 404.6 && time < 405;
      for (const eye of eyes) assert.equal(covered(face, eye), closed, role+' at '+time);
    }
  }
});

for (const young of [false,true]) {
  const who = young ? 'child' : 'adult';
  test(`Both ${who} eyes face out and the eyelids cover them during a blink`, () => {
    for (const blink of [0,1]) {
      const {face, eyes} = portrait(young, {still:true, blink, joy:.3});
      for (const eye of eyes) {
        assert.ok(eye.axis.dot(eye.normal) > .95, 'iris points out of the posed eye');
        assert.equal(covered(face, eye), Boolean(blink));
      }
    }
  });

  test(`The ${who} fin roots stay inside the crown when smiling and frowning`, () => {
    // A ray away from the neck must exit the closed part of the head an odd number of times.
    const outward = new T.Vector3(.03,.18,-.97).normalize();
    for (const mood of [{joy:1}, {sorrow:.6, worry:.2}]) {
      const {face, roots} = portrait(young, mood);
      assert.ok(roots.some(p => p.x < 0) && roots.some(p => p.x > 0));
      for (const root of roots) {
        const hits = new T.Raycaster(root, outward).intersectObject(face, false);
        assert.equal(hits.length % 2, 1, `detached at ${root.toArray()}`);
      }
    }
  });
}

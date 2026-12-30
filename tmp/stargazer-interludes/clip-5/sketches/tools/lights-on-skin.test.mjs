// Every light of a builder belongs to its skin: node --test tools/lights-on-skin.test.mjs
// It runs the film's own vertex shaders (tools/shader-on-paper.mjs), so it sees exactly where a lamp and the skin under it are drawn, in every phase of a stroke.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { T, bodyOf, createBuilder, finest, lampsOf, nearest, ring, shape } from './builders-on-paper.mjs';

const body = await finest(), bodies = [shape.near2, body];       // the two on which the film draws lamps
const { ROUND, swimming } = await import('/js/pair-stroke.mjs');
const { withFreeWing } = await import('/js/film-free-wing.mjs');
const { room } = await import('/js/pair-lamps.mjs');
const eyes = [[0, 3, 0], [0, 1.5, 3], [0, 1.5, -3], [3, 1, 0], [-3, 1, 0]];
/** The three friends by their numbers in js/film-swimmers.mjs, and one of whom the film has many. */
const groups = { architect:3, listener:8, skeptic:14, somebody:75 }, millimetre = .001/1.25;
const poses = {
  'swims':{ energy:1 },
  'swims a curve':{ energy:.8, bank:.7 },
  'lays a wing round somebody':{ energy:.3, cradle:{ left:-1.2, right:.4 } },
  'raises an arm':{ energy:.3, left:.95, right:.1 },
  'looks at something':{ energy:.2, look:.8 },
  'lays a wing on the pane':{ energy:.2, lean:{ left:0, right:1 } },
};

/** What is wrong with the lamps of ONE as it stands now. Half a wing span is 1, so a grown one's millimetre is .0008. */
function astray(one, body, vertex) {
  const skin = nearest(bodyOf(one, body, vertex)), wrong = [], lamps = lampsOf(one, eyes), { position } = one.root.children.find(({ name }) => name === 'lamps').geometry.attributes;
  for (const lamp of lamps) {
    const radius = Math.max(lamp.across.length(), lamp.along.length()), off = skin(lamp.middle), far = Math.max(...ring(lamp, lamp.cup).map(skin)), where = lamp.middle.toArray().map(x => x.toFixed(2)).join(', ');
    // Between head and shoulders the round head is worked out anew for every corner, and between its corners a body is flat. There a lamp may lie a few millimetres deeper or higher. The finest body has folds of its own, up to four millimetres deep.
    const neck = position.getZ(4*lamp.i) < -.45, may = (neck ? 8 : 4.5)*millimetre;
    if (off > may) wrong.push(`its middle is ${(off/millimetre).toFixed(1)} mm off the skin at ${where}`);
    // A flat lens on round skin stands off a little at its rim. Where the skin ends it would stand off by more than half of its own radius. Well inside a wing it may bridge a fold.
    const inside = room({ x:position.getX(4*lamp.i), z:position.getZ(4*lamp.i) }) > .025;
    if (off <= may && far > (neck ? off : 0) + (inside ? 10*millimetre : Math.max(.6*radius, 4*millimetre))) wrong.push(`its rim reaches ${(far/millimetre).toFixed(1)} mm beyond the skin at ${where}`);
  }
  return { wrong, seen:lamps.length };
}
const builder = (number, young, shapes = bodies) => createBuilder({ number, young, shapes });

for (const [name, number] of Object.entries(groups)) for (const young of [0, 1]) test(`The lights of a ${young ? 'young' : 'grown'} ${name} stay on the skin through a whole round of strokes`, () => {
  const one = builder(number, young);
  const moments = [...Array.from({ length:6 }, (_, k) => ['swims', k]), ...Object.keys(poses).slice(1).map((pose, k) => [pose, k + .5])];
  for (const [i, [pose, k]] of moments.entries()) {
    one.swim((k + .37*young)*ROUND/6, poses[pose]);
    one.face(i % 2 ? { joy:.8, excite:.5 } : { sorrow:.6, tilt:.3 });
    one.shine({ strength:1, screen:1080 });
    const { wrong, seen } = astray(one, bodies[+(i % 4 === 1)]);
    assert.ok(seen > (young ? 300 : 600), `only ${seen} lamps are left`);
    assert.deepEqual(wrong, [], `${name} ${pose}, phase ${k}`);
  }
});

test('A wing that points by itself takes its lights with it', () => {
  const one = builder(8, 1), lamps = one.root.children.find(({ name }) => name === 'lamps').material, sweep = { value:new T.Vector3(.8, .2, -1) };
  lamps.vertexShader = withFreeWing(lamps.vertexShader);
  lamps.uniforms.freeWing = one.skin.moving.freeWing = sweep;
  one.swim(5, { energy:.4 }); one.face({}); one.shine({ strength:1, screen:1080 });
  assert.deepEqual(astray(one, shape.near2, withFreeWing(swimming)).wrong, []);
});

test('The check finds a lamp that is planted beside a wing', () => {
  const one = builder(8, 0), { geometry } = one.root.children.find(({ name }) => name === 'lamps'), { position, lot, own } = geometry.attributes, last = Math.max(...Array.from({ length:position.count/4 }, (_, i) => i).filter(i => own.getX(4*i) > .006 && Math.abs(position.getX(4*i)) > .3));
  for (let k = 0; k < 4; k++) { position.setXYZ(4*last + k, .6, .05, -.12); lot.setW(4*last + k, .06); }
  one.swim(5, poses.swims); one.face({}); one.shine({ strength:1, screen:1080 });
  assert.match(astray(one, shape.near2).wrong.join(), /off the skin at 0\.\d+, [^,]+, -0/);
});

test('The lights painted into the sign of a group are not cut off by the edge of a wing', async () => {
  const { signLights } = await import('/js/film-sign-lights.mjs'), given = JSON.parse(readFileSync(new URL('../assets/factions.json', import.meta.url)));
  for (const kind of ['architects', 'listeners', 'skeptics']) {
    const lights = signLights(kind);
    assert.ok(lights.length > .97*given[kind].lights.length, `${kind} keep only ${lights.length} lights`);
    for (const { x, z, cup } of lights) assert.ok(room({ x, z }) >= cup - 1e-6, `${kind}: a light at ${x.toFixed(2)}, ${z.toFixed(2)} reaches over the edge`);
  }
});

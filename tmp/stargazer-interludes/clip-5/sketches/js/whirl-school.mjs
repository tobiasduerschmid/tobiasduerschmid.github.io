// All the others: the crew that swims the slow whirl before the window, as manta rays do when many come together.
//
//   const school = await createSchool({ renderer, count:60 });
//   scene.add(school.root);                                      stands in the axes of the ship (sketches/WHIRL.md)
//   school.swim(seconds, { camera, ripple, lamps });             CAMERA: whoever is near it is drawn finely. RIPPLE: seconds since the lamps of the little one began to ripple;
//                                                                the wave runs on through the whole whirl. LAMPS (1): how strong all lamps are
//   school.draw(level);                                          0, 1 or 2; without a call it follows the film. The recorder (film.ultra) draws everybody finely
//   school.beings                                                who is where: { angle, height, radius, size, bank, … }
//
// ROWS may hold the places, each [angle at second 0 from +X towards +Z, height, radius, half a wing span, bank into the turn, start and pace of its strokes, their strength, a lot];
// without them the places of assets/models/pair-school.json are taken, which tools/models/pair_school.py has moved apart until nobody touches anybody.
import * as T from '/three/three.module.js';
import { answer } from '/js/assets.mjs';
import { film } from '/js/light-fineness.mjs';
import { arms, grownForm } from './pair-arms.mjs';
import { being, palm, shape } from './pair-builder.mjs';
import { createLamps } from './pair-lamps.mjs';
import { livingSkin } from './pair-skin.mjs';

const v3 = (...p) => new T.Vector3(...p), KINDS = 4;
/** How far they get in a second: round the axis (radians) and down towards the window (metres). The ripple runs with so many metres a second. */
export const flow = { round:.085, down:.075, ripple:5.5 };
/** So near (in metres, for half a wing span of 1.2 m and a picture 1080 high) the finer bodies are drawn, for each level of the film. */
const near = [[0, 0], [6, 0], [12, 5.5]], recorder = [1e4, 30];
/** What the arms of the four kinds do: laid back along the body, never quite alike. */
const poses = [{ left:.02, right:.05, spread:.5 }, { left:.10, right:.0, spread:.7 }, { left:.0, right:.13, spread:.6 }, { left:.07, right:.08, spread:.8 }];

export const beingOf = ([angle, height, radius, size, bank, start, pace, energy, lot], i) => ({ i, angle, height, radius, size, bank, start, pace, energy, lot, kind:i % KINDS });
const nose = v3(), back = v3(), side = v3(), rear = v3(), inward = v3();
/** Nose along the turn and a little down, back to the camera, tilted into the turn. */
export function standing({ angle, height, radius, size, bank, lot }, seconds, out = new T.Matrix4()) {
  const a = angle + flow.round*seconds, drifts = Math.sin(.31*seconds + 40*lot), y = height - flow.down*seconds + .10*drifts, r = radius + .06*Math.sin(.23*seconds + 70*lot), tilt = bank*(1 + .18*Math.sin(.41*seconds + 20*lot));
  nose.set(-Math.sin(a), -.20 - .05*drifts, Math.cos(a)).normalize();
  inward.set(-Math.cos(a), 0, -Math.sin(a));
  back.set(0, Math.cos(tilt), 0).addScaledVector(inward, Math.sin(tilt)).addScaledVector(nose, -nose.y*Math.cos(tilt)).normalize();
  side.copy(back).cross(rear.copy(nose).negate());
  return out.makeBasis(side, back, rear).scale(v3(size, size, size)).setPosition(r*Math.cos(a), y, r*Math.sin(a));
}

/** Attributes that belong to a whole being. */
const each = (count, sizes) => Object.fromEntries(Object.entries(sizes).map(([name, size]) => [name, new T.InstancedBufferAttribute(new Float32Array(size*count), size).setUsage(T.DynamicDrawUsage)]));
function withInstances(shape, attributes) {
  const own = new T.BufferGeometry();
  for (const [name, attribute] of Object.entries(shape.attributes)) own.setAttribute(name, attribute);
  own.setIndex(shape.index);
  for (const [name, attribute] of Object.entries(attributes)) own.setAttribute(name, attribute);
  return own;
}

export async function createSchool({ renderer, count = 60, rows } = {}) {
  rows ??= (await answer('/assets/models/pair-school.json').then(r => r.json())).rows;
  const root = new T.Group(), beings = rows.slice(0, count).map(beingOf), selves = beings.map(({ i }) => being(40 + 7*i)), shapes = [shape.near0, shape.near1, shape.near2];
  const kinds = poses.map((pose, k) => {
    const mine = beings.filter(({ kind }) => kind === k), limbs = arms(shape.about.bones, grownForm), skin = livingSkin(limbs.matrices, being(1000 + k), palm);
    skin.material.defines.USE_INSTANCING_SCHOOL = 1;
    const levels = shapes.map((form, level) => {
      const of = each(mine.length, { swimOf:4, buildOf:4, nicksOf:4, ownOf:4, scarOf:4, bodyOf:4, wake:1, whose:2 }), mesh = new T.InstancedMesh(withInstances(form, of), skin.material, mine.length);
      // The card reads sixteen attributes at most, so the lamps get only those they need.
      const { swimOf, buildOf, nicksOf, whose } = of, lamps = createLamps({ number:k, moving:{ strokes:skin.moving.strokes, bonesOf:skin.moving.bonesOf }, wake:{ value:-1 }, count:mine.length, dust:level > 1, of:{ swimOf, buildOf, nicksOf, whose } });
      mesh.customDepthMaterial = skin.depth;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      lamps.mesh.instanceMatrix = mesh.instanceMatrix;
      root.add(mesh, lamps.mesh);
      return { mesh, lamps, of };
    });
    return { mine, limbs, skin, levels, pose };
  });
  const seen = new T.Frustum(), look = new T.Matrix4(), ball = new T.Sphere(), size = new T.Vector2(), eye = v3(0, 26, 0), place = new T.Matrix4(), at = v3(), from = v3(0, 1, 0);
  let follows = true, level = 2;

  function swim(seconds, { camera, ripple = -1, lamps = 1 } = {}) {
    if (follows) level = film.fineness;
    const screen = renderer?.getDrawingBufferSize(size).y ?? 1080, reach = film.ultra ? recorder : near[level], finer = camera ? camera.projectionMatrix.elements[5]/2.2 : 1;
    if (camera) { camera.updateMatrixWorld(); camera.getWorldPosition(eye); seen.setFromProjectionMatrix(look.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
    for (const { mine, limbs, skin, levels, pose } of kinds) {
      const many = [0, 0, 0];
      limbs.pose(seconds + 5*pose.left, { reach:pose.right, spread:pose.spread, point:0, palm:0 }, { reach:pose.left, spread:pose.spread, point:0, palm:0 });
      for (const one of mine) {
        const self = selves[one.i];
        at.setFromMatrixPosition(standing(one, seconds, place));
        // Who is not in the picture is not drawn. The star shines towards the camera, so whoever is missing throws no shadow that one would see, but for a rim of two metres.
        if (camera && !seen.intersectsSphere(ball.set(at, 2.6*one.size + 2))) continue;
        const far = at.distanceTo(eye)/finer/(one.size/1.2), l = far < reach[1] ? 2 : far < reach[0] ? 1 : 0, { mesh, of } = levels[l], n = many[l]++;
        mesh.setMatrixAt(n, place);
        of.swimOf.setXYZW(n, one.start + one.pace*seconds, one.energy, .55 + .5*one.bank, 0);
        for (const [name, value] of [['buildOf', self.build], ['nicksOf', self.nicks], ['ownOf', self.own], ['scarOf', self.scar], ['bodyOf', self.body]]) of[name].setXYZW(n, value.x, value.y, value.z, value.w);
        const since = ripple < 0 ? -1 : ripple - at.distanceTo(from)/flow.ripple;
        of.wake.setX(n, since);
        of.whose.setXY(n, since, one.i);
      }
      skin.simple(!film.ultra && level < 2);
      skin.look.lampStrength.value = lamps;
      levels.forEach(({ mesh, lamps:own, of }, l) => {
        mesh.count = own.mesh.count = many[l];
        mesh.visible = own.mesh.visible = many[l] > 0;
        mesh.instanceMatrix.needsUpdate = true;
        for (const attribute of Object.values(of)) attribute.needsUpdate = true;
        own.glow({ strength:lamps, screen });
      });
    }
  }
  swim(0);
  return { root, swim, beings, draw(to) { follows = false; level = to; } };
}

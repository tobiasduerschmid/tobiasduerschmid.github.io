// The crew in the whirl: sixty builders of js/pair-builder.mjs who swim round the axis of the ship as one stream, each in a rhythm of its own. Where they are is a pure function of the moment.
// The numbers stand in js/whirl-scene.mjs, the same for everybody who draws this scene.
//
//   const crew = createCrew();                        scene.add(crew.root)
//   crew.update({ seconds, eye, fineness });          EYE: where the camera stands; who is near is drawn from a finer model
//   crew.placeOf(i, seconds)                          the matrix of number I
import * as T from '/three/three.module.js';
import { film } from '/js/light-fineness.mjs';
import { createBuilder, shape } from './pair-builder.mjs';
import { ROUND } from './pair-stroke.mjs';
import { school } from './whirl-scene.mjs';

const v3 = (...p) => new T.Vector3(...p), tau = 2*Math.PI, part = x => x - Math.floor(x), up = v3(0, 1, 0);
const before = v3(), after = v3(), nose = v3(), back = v3(), side = v3(), tail = v3(), at = v3(), size3 = v3();

/** Where number I is at this moment. */
function wayOf([a, y, r, , , , , , lot], seconds, out) {
  const [along, across, height] = school.sways, sway = (much, pace, n) => much*Math.sin(pace*seconds + tau*part(lot*n));
  const far = r + sway(across, .47, 7.31), q = a + school.speed*seconds + sway(along, .39, 3.77)/r;
  return out.set(far*Math.cos(q), y - school.sinks*seconds + sway(height, .53, 5.13), far*Math.sin(q));
}
/** Nose where it swims to, a little down; the back to the camera, leaning into the turn, more when the turn is tight. */
export function placeOf(row, seconds, out = new T.Matrix4()) {
  const [,,, size, bank,,,, lot] = row, dt = .08;
  wayOf(row, seconds - dt, before);
  wayOf(row, seconds + dt, after);
  nose.subVectors(after, before).normalize().addScaledVector(up, -.12).normalize();
  back.copy(up).addScaledVector(nose, -nose.y).normalize().applyAxisAngle(nose, bank + .06*Math.sin(.41*seconds + tau*part(lot*9.7)));
  side.copy(back).cross(tail.copy(nose).negate());
  return out.makeBasis(side, back, tail).scale(size3.setScalar(size)).setPosition(wayOf(row, seconds, at));
}

/** FINEST: everybody from the finest model, however far away, to see what the lighter ones change. */
export function createCrew({ finest = false } = {}) {
  const root = new T.Group(), shapes = [shape.near0, shape.near1, shape.near2], arms = 2, each = school.rows.length/arms;
  // Alternate radial lanes within each helix. The hand of the trailing
  // swimmer can now pass the lead swimmer's tail as both bank. Retain
  // the original variation in spacing, size, stroke timing and scars.
  const members = school.rows.map((study, i) => {
    const index = i % each, phase = index / (each - 1);
    const angle = tau*(Math.floor(i/each)/arms + 1.46*phase);
    const radius = 5.6 + (index%2 ? 1.02 : -1.02);
    const row = study.slice();
    [angle, 3.85 + 18.6*phase, radius].forEach((target, axis) => {
      row[axis] = T.MathUtils.lerp(study[axis], target, .89);
    });
    const builder = createBuilder({ number:40 + 7*i, shapes }), { lot } = builder.self, [,,,,, start, pace,, own] = row, place = i % each;
    builder.mesh.matrixAutoUpdate = false;
    root.add(builder.mesh);
    // createBuilder() gives each a start and a pace of its own. Here the arm decides, so these are taken back.
    const theirs = ROUND*lot(20), rate = .94 + .12*lot(21), begins = 6.5*Math.floor(i/each) - school.later*place + 1.6*(start/ROUND - .5);
    return { row, builder, clock:seconds => (begins + pace*seconds - theirs)/rate, does:{ reach:.06 + .12*own, spread:.35 + .3*part(own*3.3) } };
  });
  function update({ seconds, eye, fineness = 2 }) {
    for (const { row, builder, clock, does } of members) {
      const { mesh } = builder, [,,,, bank,,, energy] = row;
      placeOf(row, seconds, mesh.matrix);
      mesh.matrixWorldNeedsUpdate = true;
      const metres = eye.distanceTo(at.setFromMatrixPosition(mesh.matrix));
      builder.draw(film.ultra || finest ? 2 : Math.min(fineness, metres < 7 ? 2 : metres < 14 ? 1 : 0));
      builder.swim(clock(seconds), { energy, bank:1.1*bank, ...does });
    }
  }
  return { root, update, members };
}

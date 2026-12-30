// The crew in the whirl: sixty builders of js/pair-builder.mjs who swim round the axis of the ship as one stream, each in a rhythm of its own. Where they are is a pure function of the moment.
// The numbers stand in js/whirl-scene.mjs, the same for everybody who draws this scene.
//
//   const crew = createCrew();                        scene.add(crew.root)
//   crew.update({ seconds, eye, fineness });          EYE: where the camera stands; who is near is drawn from a finer model
//   crew.follow(courses, looks)                       from now on they swim by courses of their own, one for each member: seconds => { place, nose, back, swim }, as
//                                                     js/film-whirl-courses.mjs makes them for the film. Without them they circle evenly, as in the study.
//                                                     LOOKS: (matrix, seconds) => { gaze:[aside, lift], feels }: how the head of whoever is there turns to something, and what its face shows
import * as T from '/three/three.module.js';
import { film } from '/js/light-fineness.mjs';
import { createBuilder, shape } from './pair-builder.mjs';
import { ROUND } from './pair-stroke.mjs';
import { school } from './whirl-scene.mjs';
import { lanes } from './film-whirl-courses.mjs';

const v3 = (...p) => new T.Vector3(...p), tau = 2*Math.PI, part = x => x - Math.floor(x), up = v3(0, 1, 0);
const before = v3(), after = v3(), nose = v3(), back = v3(), side = v3(), tail = v3(), at = v3(), size3 = v3();

/** Where number I is at this moment. */
function wayOf([a, y, r, , , , , , lot], seconds, out) {
  const [along, across, height] = school.sways, sway = (much, pace, n) => much*Math.sin(pace*seconds + tau*part(lot*n));
  const far = r + sway(across, .47, 7.31), q = a + school.speed*seconds + sway(along, .39, 3.77)/r;
  return out.set(far*Math.cos(q), y - school.sinks*seconds + sway(height, .53, 5.13), far*Math.sin(q));
}
/** The matrix of a body at PLACE that looks towards NOSE, with its BACK that way. */
function standing({ place, nose, back }, size, out) {
  side.copy(back).cross(tail.copy(nose).negate());
  return out.makeBasis(side, back, tail).scale(size3.setScalar(size)).setPosition(place);
}
/** Nose where it swims to, a little down; the back to the camera, leaning into the turn, more when the turn is tight. */
export function placeOf(row, seconds, out = new T.Matrix4()) {
  const [,,, size, bank,,,, lot] = row, dt = .08;
  wayOf(row, seconds - dt, before);
  wayOf(row, seconds + dt, after);
  nose.subVectors(after, before).normalize().addScaledVector(up, -.12).normalize();
  back.copy(up).addScaledVector(nose, -nose.y).normalize().applyAxisAngle(nose, bank + .06*Math.sin(.41*seconds + tau*part(lot*9.7)));
  return standing({ place:wayOf(row, seconds, at), nose, back }, size, out);
}

/** FINEST: everybody from the finest model, however far away, to see what the lighter ones change. */
export function createCrew({ finest = false } = {}) {
  const root = new T.Group(), shapes = [shape.near0, shape.near1, shape.near2], arms = 2, each = school.rows.length/arms;
  let courses, heeds, told = {};
  /** Where everybody is now. Lights and bodies ask for the same moment, so it is worked out once. */
  const whereabouts = seconds => told.seconds === seconds ? told.all : (told = { seconds, all:courses.map(course => course(seconds)) }).all;
  const members = lanes(school.rows).map((row, i) => {
    const builder = createBuilder({ number:40 + 7*i, shapes }), { lot } = builder.self, [,,,,, start, pace,, own] = row, place = i % each;
    builder.mesh.matrixAutoUpdate = false;
    root.add(builder.mesh);
    // createBuilder() gives each a start and a pace of its own. Here the arm decides, so these are taken back.
    const theirs = ROUND*lot(20), rate = .94 + .12*lot(21), begins = 6.5*Math.floor(i/each) - school.later*place + 1.6*(start/ROUND - .5);
    return { row, builder, clock:seconds => (begins + pace*seconds - theirs)/rate, does:{ reach:.06 + .12*own, spread:.35 + .3*part(own*3.3) } };
  });
  function update({ seconds, eye, fineness = 2 }) {
    members.forEach(({ row, builder, clock, does }, i) => {
      const { mesh } = builder, [,,, size, bank,,, energy] = row, now = courses && whereabouts(seconds)[i];
      if (now) standing(now, size, mesh.matrix); else placeOf(row, seconds, mesh.matrix);
      mesh.matrixWorldNeedsUpdate = true;
      const metres = eye.distanceTo(at.setFromMatrixPosition(mesh.matrix));
      builder.draw(film.ultra || finest ? 2 : Math.min(fineness, metres < 7 ? 2 : metres < 14 ? 1 : 0));
      if (now) {
        // Whoever has something to look at turns the head to it. Without that it looks where it swims.
        const { gaze:[aside, lift], feels } = heeds?.(mesh.matrix, seconds) ?? { gaze:[0, 0], feels:{} }, [ahead, level] = now.swim.gaze;
        builder.swim(now.swim.seconds, { ...now.swim, ...does, gaze:[ahead + aside, level + lift] });
        builder.face(feels);
      }
      else builder.swim(clock(seconds), { energy, bank:1.1*bank, ...does });
    });
  }
  return { root, update, members, follow(ways, looks) { courses = ways; heeds = looks; told = {}; },
    /** Where the bodies are at that moment, for lights that go with them. Only for a crew that follows courses. */
    places:seconds => whereabouts(seconds).map(({ place }) => place) };
}

// How far a head and its eyes go in a film. Every one of the crew is a single painting. Beyond these angles the near cheek
// becomes a broad plane, the painted edges of chin and hair stand there like cut paper, and a face stops being the person.
// The numbers are the range of everything that was published before clip 2. What was tried beyond it, and why it
// failed, is in briefs/face-limits.md.
//
// `withinPainting` holds what words, feelings and looks add up to. This is for a film that adds something of its own after
// that, so it has to be the last step before a pose is drawn.
import { headTurn, heldCounter, neckAxes } from '../face-engine/neck.mjs';
import { gazeArc, globeRadius } from '../face-engine/pose-units.mjs';
import heads from './head-data.mjs';

// Each range is [least, most, room]: within ROOM of an end a movement slows down, and it never passes the end.
const head = { turn:[-.36, .36, .07], nod:[-.26, .40, .08], trunk:[-.16, .16, .04] };
// Degrees of the eyes in the head: towards the near side of the face and the far one, up and down.
const eyes = { aside:[-15.3, 13.5, 2], down:[-6.5, 17, 1.5] };
// Sophia was painted looking past us, and turned to us she stays herself for longer. Mara looks up from below, and
// her eyes go farther down to the lens.
const own = { hana:{ turn:[-.64, .36, .07], trunk:[-.2, .16, .04] }, engineer:{ down:[-6.5, 21, 1.5] } };
export const reachOf = person => ({ ...head, ...eyes, ...own[person] });

function held(value, [least, most, room]) {
  if (value > most-room) return most-room+room*Math.tanh((value-most+room)/room);
  if (value < least+room) return least+room-room*Math.tanh((least+room-value)/room);
  return value;
}

const degrees = 180/Math.PI, onGlobe = x => Math.max(-.78, Math.min(.78, x)), axes = new Map();
const axesOf = person => { if (!axes.has(person)) axes.set(person, neckAxes(heads.cameras[person].axes)); return axes.get(person); };
// Sophia's eyes were painted in another light, with more of them uncovered.
const arcOf = person => person === 'hana' ? gazeArc.portraitSideLit : gazeArc.portraitLow;

/** Where the eyes of PERSON stand in the head, in degrees: { aside, down }. The same steps as in the shader of the eyes. */
export function eyesInHead(person, pose) {
  const arc = arcOf(person), [yaw, pitch] = heldCounter(headTurn(axesOf(person), pose), pose, arc);
  const down = onGlobe(Math.sin(Math.asin(onGlobe(pose.gazeY*arc/globeRadius))-pitch));
  const aside = onGlobe(Math.sin(Math.asin(onGlobe(pose.gazeX*gazeArc.portraitX/globeRadius/Math.sqrt(1-down*down)))-yaw));
  return { aside:degrees*Math.asin(aside), down:degrees*Math.asin(down) };
}

const closeEnough = .02; // degrees

/** A pose with head and eyes where the painting of PERSON still carries them. */
export function withinReach(pose, person) {
  const reach = reachOf(person), result = { ...pose };
  for (const key of ['turn','nod','trunk']) if (pose[key] !== undefined) result[key] = held(pose[key], reach[key]);
  const found = eyesInHead(person, result), wanted = { aside:held(found.aside, reach.aside), down:held(found.down, reach.down) };
  // The gaze names a place in the cabin, so the way back from an angle in the head is looked for in a few steps.
  for (let step = 0, now = found; step < 6 && Math.hypot(wanted.aside-now.aside, wanted.down-now.down) > closeEnough; step++) {
    result.gazeX += (wanted.aside-now.aside)/degrees*globeRadius/gazeArc.portraitX;
    result.gazeY += (wanted.down-now.down)/degrees*globeRadius/arcOf(person);
    now = eyesInHead(person, result);
  }
  // The lids follow the eyes.
  if (pose.follow !== undefined) result.follow = pose.follow+result.gazeY-pose.gazeY;
  return result;
}

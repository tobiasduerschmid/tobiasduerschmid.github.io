// How far a painting carries. Every crew member is one painting, seen from one side. It can be
// turned and raised a little before cheek and jaw become broad and the person looks like
// somebody else, and eyes can narrow a little before a face looks tired or ill. Looks, words
// and the life of the body add up to more than any of them means, so every sampler of a face
// hands the sum through here.
import { marks } from './poses.mjs';

// Up to the first value a head moves freely, and it never comes beyond the second.
export const carries = { turn:[.29,.36], nod:[.32,.40] };
// Sophia was painted looking past us, and turned to us she stays herself for longer.
const toUs = { hana:[.52,.64] };
function held(value, [free, most]) {
  const over = Math.abs(value)-free, room = most-free;
  return over <= 0 ? value : Math.sign(value)*(free+room*Math.tanh(over/room));
}

// Beyond this the lids follow a feeling less than half of the way. They still set out with
// it, so that lids and brows keep their order. Wide open eyes are free.
const awake = .14, tired = .38;
const narrowed = squint => squint > awake ? awake+tired*(squint-awake) : squint;

// Whoever meets the eyes of the player keeps their own open, whatever else the face does. The
// upper lid follows the eyes down to the lens already. So the farther down that is, the wider
// they open. A broad smile or a deep frown may narrow them: lids that sink without a reason in
// the face look tired. Eyes that are this far from the lens, in units of the gaze, look at
// something else.
const elsewhere = .5;
export const openFor = (lens, { smile, brow }) => .12-.07*lens.gazeY+.45*Math.max(0,smile,-brow)**2;
function eyeToEye(pose, lens) {
  const away = Math.min(1,Math.hypot(pose.gazeX-lens.gazeX,(pose.follow ?? pose.gazeY)-lens.gazeY)/elsewhere);
  return 1-away*away*(3-2*away);
}

/** A pose as the painting of `person` can show it. */
export function withinPainting(pose, person) {
  const lens = marks[person]?.lens, squint = narrowed(pose.squint);
  return { ...pose, turn:held(pose.turn,pose.turn < 0 && toUs[person] || carries.turn), nod:held(pose.nod,carries.nod),
    squint:lens ? squint-Math.max(0,squint-openFor(lens,pose))*eyeToEye(pose,lens) : squint };
}

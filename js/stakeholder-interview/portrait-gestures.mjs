/**
 * What a speaking hand can do. Each gesture is a place for the wrist, the way the hand is turned
 * and what it shows. portrait-arms.mjs carries the hand there and back.
 *
 * Places are in the cast's figure units for the picture's right arm (the left arm mirrors them):
 * the midline is x = 80, the shoulder joint (104, 95), and the elbow hangs at the waist (109, 138).
 *
 * An arm is two bones, and an elbow folds only so far. The cast draws arms flat to the picture, so
 * a hand held close to its own shoulder folds the forearm back along the upper arm, and the
 * forearm then reads as a stub with a hand on it. Every place here therefore keeps the wrist at
 * least a forearm's length from the shoulder, in one of three ways a person's arm really takes:
 *
 *   beside the body    the elbow stays near the ribs and the forearm swings out (offer, shrug)
 *   raised             the elbow comes out at the chest and the forearm rises beside the cheek (finger)
 *   across the body    the upper arm comes forward and the forearm crosses the chest (chest)
 *
 * portrait-arms.mjs checks each place against the elbow's range, and its tests hold every gesture
 * to it.
 *
 *   reach   the wrist
 *   touch   instead of `reach`, a point of the body the fingertips or palm come to (portrait-build.mjs)
 *   depth   how much of the forearm points at the listener (0 flat to the picture, 0.5 well forward)
 *   lift    how far the upper arm comes forward (0 hanging, 1 at the listener)
 *   dir     where the fingers point: 90 down, 0 out to the side, -90 up, ±180 across the body
 *   shape   the hand: `open` shows the palm, `flat` the back of the hand, `point` raised fingers
 *   turn    how far an open palm turns to the listener (1 fully, less for a hand seen from its side)
 *   grip    how far the fingers curl (0 straight, 1 closed). A talking hand is never quite straight.
 *   hold    the longest the hand stays up, in seconds
 *   elbow   `out` for a hand at the head, where the elbow rises beside the shoulder
 *   near    the same gesture in a shallow frame, which shows the speaker from the chest up and
 *           may crop close beside the shoulder: the hand comes higher and closer, the arm a little
 *           more toward the listener, its elbow still comfortably bent
 *   crowded for a two-handed gesture in a shallow frame with room on one side only: what the hand
 *           on the other side does instead
 */
export const gestureLibrary = Object.freeze({
  // A small lift of a loose hand on a word that matters, the elbow at the ribs.
  beat:   { reach: [139, 148], depth: .06, lift: .06, dir: 20, shape: 'rest', grip: .46, hold: .5,
    near: { reach: [127, 119], dir: -60, depth: .2, lift: .45 } },
  // An open palm offered beside the body: explaining, giving an example.
  offer:  { reach: [138, 124], depth: .07, lift: .1, dir: -28, shape: 'open', turn: .84, grip: .28, hold: 1.9,
    near: { reach: [128, 114], dir: -66, depth: .22, lift: .55 } },
  // The same hand carried higher and wider on a bright thought.
  bright: { reach: [140.5, 110], depth: .08, lift: .14, dir: -50, shape: 'open', turn: .89, grip: .24, hold: 1.4,
    near: { reach: [132, 100], dir: -72, depth: .26, lift: .75 } },
  // The forearm laid across the body, the hand on the chest: a commitment.
  self:   { reach: [79, 116], depth: .1, lift: .5, dir: -158, shape: 'flat', grip: .16, hold: 1.5 },
  // Lower, over the stomach: something admitted.
  quiet:  { reach: [82, 124], depth: .12, lift: .3, dir: -165, shape: 'flat', grip: .28, hold: 2 },
  // One finger raised beside the cheek, the elbow out at the chest: a point to hold on to.
  finger: { reach: [131, 89], depth: .08, lift: .5, dir: -90, shape: 'point', grip: .07, hold: 1.3,
    near: { reach: [125, 89], depth: .12, lift: .7 } },
  // Fingers counted off there, clear of the face.
  count:  { reach: [131, 89], depth: .08, lift: .5, dir: -90, shape: 'point', grip: .04, hold: 1.2,
    near: { reach: [125, 89], depth: .12, lift: .7 } },
  // A palm shown to the listener: it's all right.
  reassure: { reach: [131.5, 91], depth: .08, lift: .5, dir: -86, shape: 'open', grip: .26, hold: 1.5,
    near: { reach: [125, 91], depth: .12, lift: .7 } },
  // Both palms turned up beside the waist as the shoulders rise: who knows. With room on one
  // side only, the other hand comes to the chest instead.
  shrug:  { reach: [138, 127], depth: .08, lift: .06, dir: -22, shape: 'open', turn: .82, grip: .28, hold: .9, both: true, shoulders: 1,
    crowded: 'self', near: { reach: [128, 116], dir: -62, depth: .2, lift: .5 } },
  // A palm laid over the heart, by the hand from the other side of the body.
  chest:  { touch: 'heart', palm: 11, depth: .1, lift: .6, dir: -150, shape: 'flat', grip: .06, hold: 1.8 },
  // A fingertip at the temple: let me think.
  temple: { touch: 'temple', tip: true, depth: .04, lift: 1, dir: -126, shape: 'point', grip: 0, hold: 1.2, elbow: 'out' },
});

// What each purpose a hand can have looks like (gesture-selection.mjs names the purposes).
export const gestureFor = Object.freeze({
  explanation: 'offer', contrast: 'offer', delight: 'bright', commitment: 'self', admission: 'quiet', emphasis: 'beat',
});

const MIDLINE = 80;

/**
 * The arm a gesture needs, if it needs one: a point on one side of the body (the heart) is
 * reached across the chest by the hand from the other side. Null leaves the choice to the speaker.
 */
export function armFor(name, anatomy) {
  const gesture = gestureLibrary[name];
  if (!gesture.touch) return null;
  const across = anatomy.touch[gesture.touch][0] - MIDLINE;
  return gesture.elbow === 'out' || Math.abs(across) < 1e-6 ? null : across > 0 ? 'left' : 'right';
}

// Half a hand's width and a margin: how far inside a frame's edge a wrist keeps a raised hand whole.
const HAND_ROOM = 9;

/**
 * A gesture's wrist target and hand for one actor's arm, in that arm's own frame. `compact` is a
 * shallow frame, which takes the gesture's `near` place, and `room` how far that frame shows
 * beside the midline on this arm's side.
 */
export function placement(name, anatomy, { side = 'right', compact = false, room, indexTip = [0, 0] }) {
  const gesture = gestureLibrary[name];
  const turn = ([x, y], degrees) => {
    const r = degrees * Math.PI / 180;
    return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
  };
  const placed = { ...gesture, ...(compact && gesture.near), name };
  let at = placed.reach;
  if (gesture.touch) {
    // Bring the fingertip, or the middle of the palm, to the body. A touch point is a place in
    // the picture. The left arm's own frame mirrors it.
    const [px, y] = anatomy.touch[gesture.touch];
    const reaching = armFor(name, anatomy);
    const x = reaching ? (side === 'left' ? 2 * MIDLINE - px : px) : px;
    const [dx, dy] = gesture.tip ? turn(indexTip, gesture.dir - 90) : turn([0, gesture.palm], gesture.dir - 90);
    at = [x - dx, y - dy];
  }
  // A frame cut close beside the speaker has no room for a hand held out. The hand comes up
  // inside it instead, in front of the shoulder: fingers up, the arm further toward the listener.
  const most = MIDLINE + room - HAND_ROOM;
  if (compact && !gesture.touch && Number.isFinite(room) && at[0] > most) {
    const tucked = Math.min(1, (at[0] - most) / 12);
    return { ...placed, x: Math.max(most, 108), y: at[1], dir: Math.min(placed.dir, -84),
      lift: Math.min(1, placed.lift + .35 * tucked), depth: Math.min(.34, placed.depth + .14 * tucked) };
  }
  return { ...placed, x: at[0], y: at[1] };
}

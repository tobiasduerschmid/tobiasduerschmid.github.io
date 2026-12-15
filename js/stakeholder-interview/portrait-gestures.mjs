import { indexTip } from '../song-video/hand-rig.mjs';

/**
 * A speaking hand, in the picture's right arm frame. The cast mirrors the whole arm on the left.
 * For a free gesture, direct the joints. A wrist position alone admits two very different elbows.
 * For a contact, solve for the person's own landmark instead (portrait-arms.mjs).
 *
 *   arm     shoulder and forearm turns from hanging, in degrees. The elbow comes away from
 *           the ribs a little as the forearm folds inward, so the second turn is negative.
 *           Only a shrug opens the forearm to the side, with a positive second turn.
 *   touch   a point the fingertips or palm come to (portrait-build.mjs)
 *   depth   how much of the forearm's length is lost to perspective
 *   lift    upper arm foreshortening in units of the cast's standard forward lift
 *   dir     direction of the fingers, from -180 across the body to -90 straight up
 *   shape   the hand: `open` turns palm forward, `flat` shows its back, `point` raises fingers
 *   turn    how far an open palm turns to the listener (1 fully, .5 edge on)
 *   grip    how far the fingers curl (0 straight, 1 closed)
 *   hold    the longest the hand stays up, in seconds
 *   near    the same gesture in a shallow frame, above the captions
 */
export const gestureLibrary = Object.freeze({
  // A loose, half-turned hand marks a syllable just above the waist.
  beat:   { arm: [12, -99], depth: .16, lift: .28, dir: -155, shape: 'open', turn: .38, grip: .66, hold: .32,
    near: { arm: [10, -130], lift: .96, depth: .23, dir: -133 } },
  // Present an idea in front of the body. A bright thought carries the hand a little higher.
  offer:  { arm: [17, -116], depth: .16, lift: .53, dir: -139, shape: 'open', turn: .49, grip: .42, hold: 1.55,
    near: { arm: [15, -132], lift: .88, depth: .21, dir: -124 } },
  bright: { arm: [21, -127], depth: .16, lift: .57, dir: -122, shape: 'open', turn: .58, grip: .29, hold: 1.25,
    near: { arm: [19, -145], lift: .92, depth: .18, dir: -109 } },
  // A personal commitment and a quieter admission.
  self:   { arm: [-5, -123], depth: .1, lift: .5, dir: -158, shape: 'flat', grip: .16, hold: 1.5,
    near: { arm: [-5, -136], lift: .98, dir: -151 } },
  quiet:  { arm: [2, -112], depth: .12, lift: .3, dir: -165, shape: 'flat', grip: .28, hold: 2,
    near: { arm: [2, -134], lift: .94, dir: -156 } },
  // The elbow comes forward, the wrist just inside it and the fingers clear of the cheek.
  finger: { arm: [31, -165], depth: .1, lift: .9, dir: -96, shape: 'point', grip: .07, hold: 1.3,
    near: { arm: [26, -166], lift: 1 } },
  count:  { arm: [34, -169], depth: .1, lift: .9, dir: -92, shape: 'point', grip: .04, hold: 1.2,
    near: { arm: [27, -168], lift: 1 } },
  reassure: { arm: [29, -159], depth: .1, lift: 1, dir: -102, shape: 'open', turn: .9, grip: .29, hold: 1.4,
    near: { arm: [24, -161] } },
  // Both palms open up and out to the sides, the elbows near the waist and the shoulders up.
  // A shallow frame has no room beside the speaker: the palms come up in front of the chest,
  // turned up and leaving daylight between the hands.
  shrug:  { arm: [2, 122], depth: .16, lift: .12, dir: -24, shape: 'open', turn: .78, grip: .3, hold: .85, both: true, shoulders: 1,
    near: { arm: [22, -140], lift: .78, depth: .2, dir: -120, turn: .62, grip: .42 } },
  chest:  { touch: 'heart', palm: 11, depth: .1, lift: .6, dir: -150, shape: 'flat', grip: .06, hold: 1.8 },
  temple: { touch: 'temple', tip: true, depth: .045, lift: 1.65, dir: -119, shape: 'point', grip: 0, hold: 1.2, elbow: 'out' },
});

// What each purpose a hand can have looks like (gesture-selection.mjs names the purposes).
export const gestureFor = Object.freeze({
  explanation: 'offer', contrast: 'offer', delight: 'bright', commitment: 'self', admission: 'quiet', emphasis: 'beat',
});

const MIDLINE = 80;

/** A hand reaches across the chest to the heart. Either hand can reach its own temple. */
export function armFor(name, anatomy) {
  const gesture = gestureLibrary[name];
  if (!gesture.touch) return null;
  const across = anatomy.touch[gesture.touch][0] - MIDLINE;
  return gesture.elbow === 'out' || Math.abs(across) < 1e-6 ? null : across > 0 ? 'left' : 'right';
}

/** Place a free hand for this frame, or back out the wrist position from a contact. */
export function placement(name, anatomy, { side = 'right', compact = false }) {
  const gesture = gestureLibrary[name];
  const placed = { ...gesture, ...(compact && gesture.near), name };
  if (!gesture.touch) return placed;
  const [px, y] = anatomy.touch[gesture.touch];
  const x = armFor(name, anatomy) && side === 'left' ? 2 * MIDLINE - px : px;
  const [across, along] = gesture.tip ? indexTip : [0, gesture.palm];
  const angle = (gesture.dir - 90) * Math.PI / 180;
  return { ...placed, x: x - across * Math.cos(angle) + along * Math.sin(angle),
    y: y - across * Math.sin(angle) - along * Math.cos(angle) };
}

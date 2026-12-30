// What the builders feel, and where they look: the direction of every face, as data. The scenes only say who plays a part and where the things are that it looks at.
//
//   play('window', 'child', one, seconds, { planet, chart })      for each picture, after swim() and after the camera has moved. SECONDS since the shot began
//
// A row holds, in seconds of the film as it was cut when the row was written (BEGAN is the start of its shot then, so a shot may move as a whole):
//   feels   a feeling of builder-face.mjs: [[from, how much], …]; between two moments it goes softly from one to the other
//   looks   [[from, name of a place, seconds the glance takes], …]; null: ahead
//   neck    how much of a look the head takes over from the eyes, 1 if nothing is said
//   blinks  [from, …]: a slow blink by hand.   still, moves   between these two nothing moves by itself: no blinks, no glances.   posture   how much of a feeling the head shows
//
// These people are at work and do not know that anybody will ever watch them. Whoever has no row is calm (CALM). Nobody laughs, waves an ear, opens its mouth, is afraid, or looks into the lens.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { arriving, drives, headOf } from './builder-face.mjs';

/** A calm face is content, not blank. */
export const calm = { joy:.12 };
const always = value => [[0, value]];

const direction = {
  // A little one on its way home beside a grown one. Twice it looks up at it, as children do; its ears stay as they are.
  spots:{ began:48.76, parts:{
    child:{ feels:{ joy:[[50, .12], [51, .3]] }, looks:[[0, null], [51, 'elder', .4], [52.7, null, .6], [54.6, 'elder', .4], [55.9, null, .6]], neck:.45 },
  } },
  // The child comes every evening for this: the planets going round their lamp.
  window:{ began:60.02, parts:{
    child:{
      feels:{ wonder:[[70, 0], [71.2, .45], [73.6, .45], [74.6, .35], [78.8, .35], [80, .2]] },
      looks:[[69.8, 'planet'], [76, 'chart', .3], [76.7, 'planet', .3]],
    },
  } },
  // Years later. The one tender moment of the film: it notices a small one beside it, and makes room.
  child:{ began:351.18, parts:{
    astronomer:{
      feels:{ joy:[[356.4, .15], [358, .25]], love:[[356.6, 0], [358, .45]], tilt:[[359.5, 0], [360.5, .2]] },
      looks:[[0, 'lamp'], [356, 'little', .8], [359.5, 'planet', .8]],
    },
    little:{
      // Shy beside a wing so much larger than itself. The grown one makes room, it looks up, once, and the shyness goes.
      feels:{
        wonder:[[356.6, .25], [357.2, .4], [358.5, .4], [360, .5]], joy:[[357, 0], [357.6, .2], [357.8, .2], [358.8, .1]],
        ears:[[356.8, -.2], [357.6, 0]], lift:[[356.6, -.05], [357.5, 0]],  tilt:[[356.5, 0], [357, .45], [357.8, .45], [358.6, 0]],
      },
      looks:[[0, 'wing'], [356.8, 'astronomer', .3], [357.8, 'lamp', .4], [359, 'planet', .4]], blinks:[356.7, 357.8], still:360,
    },
  } },
  // It has counted the same numbers as we have. The acting is stillness: only the ears rise.
  recognition:{ began:141.49, parts:{
    astronomer:{
      feels:{ wonder:[[143, .1], [146.2, .4], [149, .4], [151, .25]], lift:always(.1) },
      looks:[[0, 'row0'], [147.6, 'row1', .6], [148.4, 'row2', .6], [149.2, 'row3', .6], [150.1, 'row4', .6]],
      still:0, blinks:[147.2],
    },
  } },
  // They have come to see it with their own eyes, and they do not agree about it. One sees that only in where they go, and in their ears.
  crowd:{ began:185.32, parts:{
    architect:{ feels:{ joy:always(.15) }, looks:[[0, 'lantern'], [187.6, 'away', .8]] },
    skeptic:{ feels:{ worry:[[187.5, 0], [188.6, .2]] }, looks:[[0, 'lantern'], [187.6, 'away', .8]] },
    listener:{ feels:{ wonder:[[187.5, 0], [188.6, .25]] }, looks:[[0, 'lantern'], [187.6, 'away', .8]] },
  } },
  // The two spectators near us at the railing.
  launch:{ began:307.6, parts:{
    first:{ feels:{ wonder:[[312.8, 0], [314.3, .35], [317.5, .35], [319, .2]] }, looks:[[0, 'ship'], [316.6, 'other', .3], [317.3, 'ship', .3]] },
    second:{ feels:{ wonder:[[312.8, 0], [314.3, .35], [317.5, .35], [319, .2]] }, looks:[[0, 'ship']] },
  } },
  // It works beside a stranger, finds the stranger's hand next to its own, looks who that is, and is quietly glad of the company.
  building:{ began:325.7, parts:{
    builder:{
      feels:{
        wonder:[[329, 0], [330.5, .3], [331.2, .3], [332.4, .15]], joy:[[325.7, .1], [329, .1], [330, 0], [332, 0], [333.4, .25]],
        ears:[[325.7, -.1], [329, -.1], [330.5, -.3]], open:[[331.2, 0], [331.5, -.15], [331.8, -.15], [332.1, 0]], tilt:[[332, 0], [333.4, .08]],
      },
      looks:[[0, 'hand', 0, .3], [327.4, 'girder', .3, .3], [327.9, 'hand', .3, .3], [329, 'herHand', .3, .3], [330.8, 'visor', .4, .3], [333.6, 'herHand', .3, .3], [334.4, 'visor', .3, .3]],
      blinks:[329, 330.8, 332.4, 333.6], still:331.2, moves:333.4, posture:.5, neck:0,
    },
  } },
};

// Whoever stays small for a whole shot is drawn with a coarser body: 1 below about 500 pixels from wing tip to wing tip in a picture 1920 wide, 2 below 200. Measured over the whole of each shot. It never changes within one.
const smaller = { count:{ astronomer:1 }, recognition:{ astronomer:1 }, meaning:{ astronomer:1 }, ice:{ colleague:1 }, listen:{ guide:1 }, silent:{ visitor:1 }, launch:{ first:2, second:2 }, child:{ little:1 } };
const ease = T.MathUtils.smoothstep, SHUTS = .35;
/** How much of a feeling there is at T. */
function felt(keys, t) {
  const next = keys.findIndex(([at]) => at > t);
  if (next <= 0) return keys.at(next)[1];
  const [a, from] = keys[next - 1], [b, to] = keys[next];
  return from + (to - from)*ease(t, a, b);
}

const HEAD_WAITS = .12, HEAD_TAKES = .8;
const eye = new T.Vector3(), from = new T.Vector3(), to = new T.Vector3();
/** Where the way from one place to the next has got to, seen from the head. It goes round the head, not straight through the room. */
function between(before, name, share, places) {
  const placeOf = (out, one) => { if (!places[one]) throw Error('Nobody said where "' + one + '" is.'); return out.copy(places[one]).sub(eye); };
  if (!before || !name) return placeOf(from, name ?? before).clone().add(eye);
  const [a, b] = [placeOf(from, before), placeOf(to, name)], far = T.MathUtils.lerp(a.length(), b.length(), share);
  return a.normalize().lerp(b.normalize(), share).normalize().clone().multiplyScalar(far).add(eye);
}
/** The eyes go first, the head follows and takes its time. */
function gaze(one, looks, neck, t, places) {
  headOf(one, eye);
  const now = looks.findLastIndex(([at]) => at <= t), [at, name = null, lasts = .4, most = 1] = looks[now] ?? [0], [, before = null, , mostBefore = 1] = looks[now - 1] ?? [];
  if (!name && !before) return {};
  const weightAt = share => !name ? (1 - share)*mostBefore : !before ? share*most : mostBefore + (most - mostBefore)*share;
  const eyes = ease(t, at, at + lasts), head = ease(t, at + HEAD_WAITS, at + HEAD_WAITS + Math.max(HEAD_TAKES, lasts));
  return { lookAt:between(before, name, eyes, places), weight:weightAt(eyes), headAt:between(before, name, head, places), headWeight:neck*weightAt(head) };
}

const closed = ({ mouthFeels, ...feels }) => ({ ...feels, mouthFeels, gape:(feels.gape ?? 0) - drives.gape.wonder*(mouthFeels.wonder ?? 0) });
/** HELD: what the scene itself says about the face, for example noseTo. Lets ONE play its PART in SHOT. PLACES: for every name in its looks a THREE.Vector3 in the world. */
export function play(shot, part, one, seconds, places, held = {}) {
  const { began, parts } = direction[shot], { feels, looks, blinks = [], still = Infinity, moves = Infinity, posture = 1, neck = 1 } = parts[part], t = began + seconds;
  one.coarser(smaller[shot]?.[part] ?? 0);
  const all = Object.entries({ joy:always(calm.joy), ...feels });
  one.face({
    posture,
    // Nobody in this film opens its mouth: the "oh" that belongs to wonder stays closed.
    ...closed(arriving(at => Object.fromEntries(all.map(([name, keys]) => [name, felt(keys, at)])), t)),
    ...gaze(one, looks, neck, t, places), still:t >= still && t < moves, ...held,
    blink:Math.max(0, ...blinks.map(at => ease(t, at, at + .4*SHUTS)*(1 - ease(t, at + .5*SHUTS, at + SHUTS)))),
  });
}

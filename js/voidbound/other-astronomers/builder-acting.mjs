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
const always = value => [[0, value]], lowered = -.6;

const direction = {
  // A little one on its way home beside a grown one. Twice it looks up at it, as children do; its ears stay as they are.
  spots:{ began:48.76, parts:{
    // Between the looks it stretches its head forward into the sun.
    child:{
      feels:{ joy:[[50.3, .12], [51.3, .3]], ears:always(-.2), lift:[[51, -.12], [51.9, .7], [52.4, .7], [53.4, -.12], [54.6, -.12], [55.4, .7], [55.8, .7], [56.8, -.12]] },
      looks:[[0, null], [51, 'elder', .4], [52.4, null, .6], [54.6, 'elder', .4], [55.8, null, .6]], neck:.45, still:50.5, moves:57, blinks:[50.85, 54.45],
    },
  } },
  // The child comes every evening for this: the planets going round their lamp.
  // Seen from behind an ear is an open fan as long as it stands low. So here and in 'child' the wonder raises them from a lower rest, and the crown comes a little towards us.
  window:{ began:60.02, parts:{
    child:{
      feels:{ wonder:[[70, 0], [71.2, .45], [73.6, .45], [74.6, .35], [78.8, .35], [80, .2]], ears:always(-.6), lift:[[69, 0], [71, .35]] },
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
        ears:[[356.8, -.75], [357.6, -.55]], lift:[[356.6, .2], [357.5, .35]], tilt:[[356.5, 0], [357, .45], [357.8, .45], [358.6, 0]],
      },
      looks:[[0, 'wing'], [356.8, 'astronomer', .3], [357.8, 'lamp', .4], [359, 'planet', .4]], blinks:[356.7, 357.8], still:360,
    },
  } },
  // An everyday errand: it asks the city for another way, and gets one. The brow lies level, for it is used to this.
  mind:{ began:37.35, parts:{
    asking:{
      feels:{ joy:[[44.9, .1], [46, .2]], open:[[44.9, -.1], [46, 0]], ears:[[44.9, .15], [46, 0]] },
      looks:[[0, 'junction'], [44.9, 'city', .4]], still:0, moves:44.9, blinks:[39.35],
    },
  } },
  // Both hands set up the map of the night. One take leads from here to the great picture, so each of these rows begins as the one before has ended.
  // It turns its head towards the plate, to its right: that also shows us an eye, and keeps the near ear behind the cheek. So does 'other'.
  watch:{ began:120.14, parts:{
    astronomer:{ feels:{ turn:[[123.2, 0], [125.4, .8]], tilt:[[123.2, 0], [125.4, -.2]], lift:[[123.2, 0], [125.4, .2]], ears:[[123.2, .15], [125.4, .4]] }, looks:[[0, 'ring'], [123.4, 'palm', .4]], still:124 },
  } },
  // The points do not lie on the curve.
  measure:{ began:127.79, parts:{
    astronomer:{ feels:{ turn:always(.8), lift:always(.2), ears:[[128, .4], [129.5, .3]], tilt:[[132, -.2], [135.6, -.08]] }, looks:[[0, 'palm'], [131.2, 'row0', .4]], still:0 },
  } },
  count:{ began:135.99, parts:{
    astronomer:{ feels:{ wonder:always(.1), turn:[[136.6, .8], [139, 0]], lift:[[136.6, .2], [139, .1]], ears:[[136.6, .3], [139, 0]], tilt:[[136.6, -.08], [139, 0]] }, looks:[[0, 'row0']], still:0 },
  } },
  // It has counted the same numbers as we have. The acting is stillness: only the ears rise.
  recognition:{ began:141.49, parts:{
    astronomer:{
      feels:{ wonder:[[143, .1], [146.2, .4], [149, .4], [151, .25]], lift:always(.1) },
      looks:[[0, 'row0'], [147.6, 'row1', .6], [148.4, 'row2', .6], [149.2, 'row3', .6], [150.1, 'row4', .6]],
      still:0, blinks:[147.2],
    },
  } },
  // Its colleague at the pole wants to be sure.
  ice:{ began:153.92, parts:{
    colleague:{ feels:{ worry:always(.15) }, looks:[[0, 'dome']], neck:.4, still:0, blinks:[157.5] },
  } },
  // This is the test: is the pattern a fault of the first detector? As every peak comes to stand on a peak, the care lets go. The answer is grave, not a win.
  other:{ began:161.57, parts:{
    astronomer:{
      feels:{ worry:[[167.6, .2], [168.8, 0]], wonder:[[168, 0], [172, .3]], turn:always(.8), tilt:always(-.2), lift:always(.2), ears:[[167.6, .15], [168.8, .3]] },
      looks:[[0, 'edge'], [163.6, 'row0', .3], [164.4, 'edge', .3], [166, 'row0', .3], [166.8, 'edge', .3], [168, 'row0', .4], [170.2, 'row1', .5], [171.1, 'row2', .5], [172, 'row3', .5], [172.9, 'row4', .5]],
      still:0, blinks:[164.4, 168, 172],
    },
  } },
  // Who counts before there are stars? It has no answer, and at last its ears go down.
  meaning:{ began:175.11, parts:{
    astronomer:{
      feels:{ wonder:[[175.2, .3], [176.5, .25]], doubt:[[175.2, 0], [176.8, .2]], turn:[[175.2, .8], [178, 0]], lift:[[175.2, .2], [178, 0]], tilt:[[175.2, -.2], [178, 0], [181.8, 0], [183, .2]], ears:[[175.2, .3], [177.5, 0], [184, 0], [185.3, -.24]] },
      looks:[[0, 'row4'], [175.6, 'row0', .6]], still:0, blinks:[179.4],
    },
  } },
  // They have come to see it with their own eyes, and they do not agree about it. One sees that only in where they go, and in their ears.
  crowd:{ began:185.32, parts:{
    architect:{ feels:{ joy:always(.15) }, looks:[[0, 'lantern'], [187.6, 'away', .8]] },
    skeptic:{ feels:{ worry:[[187.5, 0], [188.6, .2]] }, looks:[[0, 'lantern'], [187.6, 'away', .8]] },
    listener:{ feels:{ wonder:[[187.5, 0], [188.6, .25]] }, looks:[[0, 'lantern'], [187.6, 'away', .8]] },
  } },
  // A Listener follows one ray of the receiver out to its tip, and then looks up through the surface.
  listen:{ began:189.62, parts:{
    guide:{ feels:{ wonder:always(.2) }, looks:[[0, 'tip'], [194.6, 'above', .5]] },
  } },
  // It has sent a greeting and waits for one. The near ear stays LOWERED, so that it gives way under the cheek. The small sinking at the end is all the disappointment that this film shows.
  silent:{ began:206.94, parts:{
    visitor:{
      feels:{ wonder:always(.25), open:[[209.6, 0], [210, -.1]], lift:[[209.6, 0], [210, -.08]], ears:[[209.6, lowered], [210.6, lowered - .24]] },
      looks:[[0, 'hub'], [208.2, 'stars', .4]], neck:.4, still:0, blinks:[209.3],
    },
  } },
  // It swims in its sea and suspects nothing. It must not notice anything: the same ease from first to last.
  simulation:{ began:226.61, parts:{
    swimmer:{ feels:{ joy:always(.2), open:always(-.1), turn:[[229.5, .6], [231.5, .2]], tilt:[[229.5, .4], [231.5, 0]], ears:[[229.5, .7], [231.5, 0]] }, looks:[[0, 'ahead'], [228, 'reef', .5], [231, 'ahead', .5]], neck:.6, still:0, blinks:[227.6] },
  } },
  // A Skeptic knows this pattern and hopes that it is the answer, tests the hope with its own hand, and the hope does not hold. All that it looks at lies on the sand.
  tide:{ began:242.37, parts:{
    skeptic:{
      feels:{
        worry:[[258.5, .2], [259.7, .1], [262.6, .1], [264.5, .25], [266.3, .25], [266.9, .3]],
        wonder:[[258.5, 0], [259.7, .2], [260.9, .2], [262, 0]], joy:[[259.5, 0], [260.5, .2], [261, .2], [262, .1], [263.5, 0]],
        doubt:[[261.5, 0], [262.6, .2], [266.3, .2], [266.9, 0]], smile:[[262, 0], [264.5, -.55]], tilt:[[261.5, 0], [262.6, .1], [266.3, .1], [267, 0]], lift:[[259, 0], [260.5, -.06], [266.3, -.06], [267, -.10]],
      },
      looks:[[0, 'ridge0'], [255.3, 'ridge1', .25], [256.2, 'ridge2', .25], [257.1, 'ridge3', .25], [258, 'hand', .3], [259, 'crest', .3], [262.6, 'finger', .3, .9], [264.2, 'next', .2, .9], [264.7, 'finger', .2, .9], [266.5, 'pads', .3]],
      neck:0, blinks:[258, 261.6, 264.2, 267], still:262.6,
    },
  } },
  // It has set two runs going and wants to see what the numbers do. From behind every look is a turn of the ears, so there are only three.
  models:{ began:267.54, parts:{
    architect:{ feels:{ joy:always(.2), ears:always(.15) }, looks:[[0, 'bright'], [274.4, 'dark', .4], [276.2, 'bright', .4]], still:0, blinks:[270.8, 274.4] },
  } },
  // The second sky stays dark, and it holds its eyes there.
  gravity:{ began:278.35, parts:{
    architect:{ feels:{ joy:[[280, .2], [284, .1]], ears:[[280, .15], [284, 0]] }, looks:[[0, 'bright'], [288, 'dark', .5]], neck:.4, still:0, blinks:[293.5] },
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

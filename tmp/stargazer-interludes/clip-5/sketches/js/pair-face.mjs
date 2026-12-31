// The face of a builder: how far the new look goes, and how the eyes, lids, brows, mouth and ears act, and what of a feeling the head, the lights and the wings show.
//
// HOW FAR   `look` is one number for the whole film: 0 is the head of clip 4 without eyes, 1 goes as far as Tobias's reference pictures.
//           The film's own amount stands in `usual`; the address of a page may ask for another one (&look=0.35).
//
// ACTING    one.face({ lookAt, toward, wonder, joy, love, sorrow, worry, doubt, fear, … })   for each picture, after the body has been placed and after swim().
//   FEELINGS, 0 to 1. Each moves eyes, brows, mouth, ears, head, lights and wing tips together. They may be mixed.
//   wonder  eyes wide, pupils large, brows high, the mouth an "oh", ears up, the head raised
//   joy     ten steps, a tenth each (review-film-2026-12-30/fixes/FEELINGS.md says which scene has which):
//             .1–.2 content, as at rest;  .3–.4 eyes brighten, a small closed smile, ears lift a little;  .5–.6 a clear smile, the cheeks begin to lift, ears up and open;
//             .7–.8 a broad smile that begins to open, eyes narrowed, now and then one or two flaps of the ears;  .9 laughing, ears wave in bursts;
//             1 eyes are crescents and the ears wave without stopping. That is for the last scene only
//   love    soft half-closed eyes with large pupils, a small smile, the head leaning over, the lights warm and slow. Give it a lookAt
//   sorrow  brows and lids slant down to the outside, the corners of the mouth fall, ears hang, the head sinks, the lights go out
//   worry   graded in the same way: .3 is the usual carefulness of a Skeptic, .5 one who comes forward to ask, .8 the most this film has. Brows drawn up in the middle, eyes a little wide, glances to and fro, ears half back, a small mouth
//   doubt   -1 to 1: one eye narrows under a low brow, the right one above 0 and the left one below; the other brow rises, the mouth goes crooked
//   fear    eyes wide with small pupils, brows up in the middle, ears back, the head drawn in, the lights weak and trembling, wings folded down
//   excite  0 to 1, beside any of them: the rims of the ears flutter, lights run. It counts as a tenth of joy for the flaps of the ears, no more
//   GAZE
//   lookAt  a THREE.Vector3 (or [x, y, z]) in the world, or an Object3D. The eyes go there first; what they cannot reach, the head adds (HEAD:false keeps it still)
//   glance  a change of target with separate eye and head timing, from film-glances.mjs
//   weight  0 to 1: how much of the way to lookAt. Ease it for a soft glance, .25 to .4 seconds from one place to the next
//   toward  the camera, or a place: the head rolls and turns as far as a neck goes so that from there one sees the face, with its crown up. SHOW, 0 to 1, how much of it (.8).
//           In this film we mostly swim behind them, so without it a feeling is seen in ears, brows and lights only. Ease SHOW over .5 seconds and more
//   PARTS, on top of what the feelings do
//   open -1 shut … 1 wide;  smile -1 … 1;  gape 0 … 1, the mouth falls open. It never speaks;  ears -1 back … 1 raised;  wings -1 … 1, the tips
//   blink   0 to 1: a lid closed by hand, on top of its own blinks. STILL:1 or true holds off its own blinks and glances, 0 leaves them free
//   tilt    the head leans to one side; turn, lift: the head turns towards its right (+X) or towards its back. In radians
//   posture 1: how much of a feeling the head and the wings show. 0 for somebody whose head has to stay where it is
// Every call describes the whole face: what is left out is at rest. Without any call a builder looks ahead, blinks and glances about, all from its own clock (seconds in swim()).
//   A feeling that comes or goes: put what is felt through arriving() below, then the eyes come first and the mouth, the ears and the head follow.
//   Example: child.face({ lookAt:lamp, weight:ease(43.2, 43.5, t), wonder:.7*ease(43.4, 44, t), toward:camera, show:.6 });
import * as T from '/three/three.module.js';
import { reachableAngle } from './film-neck.mjs';

const usual = .35;      // chosen by Tobias on 30 December 2026
const asked = new URLSearchParams(globalThis.location?.search ?? '').get('look');
/** The amount of the new look, 0 to 1. Pages that use the word for something else (lab/pair.html) get the usual one. */
export const look = asked !== null && asked !== '' && Number.isFinite(Number(asked)) ? T.MathUtils.clamp(Number(asked), 0, 1) : usual;

/** What the shaders of js/pair-face-form.mjs and js/pair-face-skin.mjs read. Zero everywhere is a face at rest, so a shader that is given none of it still draws one. */
export const faceUniforms = () => ({
  faceOffset:{ value:0 },               // difference between elapsed time and the speeding and slowing beat of the wings
  faceGaze:{ value:new T.Vector4() },      // a place in the axes of the body, and how much it is looked at
  faceLids:{ value:new T.Vector4() },      // open, wonder, joy, sorrow
  faceMore:{ value:new T.Vector4() },      // doubt, ears, a blink by hand, 1 without blinks and glances of its own
  faceMood:{ value:new T.Vector4() },      // love, fear, excitement, how far the wing tips are lifted
  faceHead:{ value:new T.Vector3() },      // turn, lift, tilt
  faceMouth:{ value:new T.Vector3() },     // smile, open, crooked
  armsNow:{ value:Array.from({ length:6 }, () => new T.Vector3()) },      // elbow, wrist and finger ends, right and left, on the body before its strokes: the ears give way to them (js/pair-builder.mjs)
  faceEars:{ value:new T.Vector2() },      // how far the ears have grown into a Listener's, and how golden they are (js/film-listener-sign.mjs)
});

/** How much each feeling moves the mouth and the ears. The shader of js/pair-face-form.mjs is written from the same numbers, so that a mouth or an ear can come a moment later than the eyes (see arriving()). */
export const drives = {
  smile:{ rest:.19, wonder:-.26, joy:.74, love:.39, sorrow:-.93, fear:-.89, doubt:-.40 },
  gape:{ wonder:.40, laugh:.26 },
  concern:{ sorrow:1.10, fear:1.25, doubt:.45 },
  lifted:{ wonder:.95, joy:.72, love:.20 },
};
const sum = ({ rest = 0, ...parts }, felt) => Object.entries(parts).reduce((all, [name, much]) => all + much*Math.abs(felt[name] ?? 0), rest);
/** Gladness becomes a laugh only in its upper half: below it the eyes brighten and the mouth stays closed. The shaders have the same curve (LAUGH in js/pair-face-form.mjs). */
const laughOf = joy => T.MathUtils.smoothstep(joy, .50, 1);
/** Worry is made of a little fear and a little sorrow. That is what it is, and the shaders need no words of their own for it. */
const plain = ({ sorrow = 0, fear = 0, worry = 0, ...others }) => ({ ...others, laugh:laughOf(others.joy ?? 0), sorrow:Math.min(1, sorrow + .34*worry), fear:Math.min(1, fear + .52*worry) });

/** Eyes lead, mouth follows, then ears and posture. Sample each cue at its own delay.
 *  This keeps the chosen intensity even in a startle, and a raised brow relaxes on the same side. */
export function arriving(at, t) {
  const now = at(t), mouth = at(t - .10), ears = at(t - .19);
  const out = { ...now, mouthFeels:mouth, earsFeel:ears };
  for (const name of ['smile', 'gape']) if (now[name] !== undefined || mouth[name] !== undefined) out[name] = mouth[name] ?? 0;
  for (const name of ['ears', 'tilt', 'turn', 'lift', 'show']) if (now[name] !== undefined || ears[name] !== undefined) out[name] = ears[name] ?? 0;
  return out;
}

const NAPE = new T.Vector3(0, 0, -.67), EYES = .45, HEAD = .6;      // where the head turns; how far the eyes go alone, and the head after them
/** As far as a neck goes: to the side, up and down, and over. */
const NECK = { turn:.95, up:.85, down:.52, tilt:1.2 }, SHOWN = { up:.55, down:.24 };
const limit = (value, most) => T.MathUtils.clamp(value, -most, most), mix = T.MathUtils.lerp;

/** What the head and the wing tips add to a feeling: radians up, radians over, and a share of the wings. */
const bearing = { wonder:[.14, 0, .10], joy:[.07, .20, .30], love:[.04, .34, .06], sorrow:[-.42, .22, -.34], worry:[-.10, .24, -.18], doubt:[.02, -.34, 0], fear:[-.16, 0, -.62] };

/** Where the head of ONE stands now, as a matrix in the axes of its body: for things that hang on it. The same bends as in breathe() of js/pair-stroke.mjs, without the beat of the body. */
export function headFrame({ skin }, out) {
  const { faceHead, faceMood, faceMore, faceOffset, cradle, laid, swim, child } = skin.moving;
  const t = swim.value.x + faceOffset.value, phase = 2.16*t + .24*Math.sin(.83*t);
  const free = 1 - T.MathUtils.clamp(Math.max(laid.value.x, laid.value.y), 0, 1), drift = 1 + .8*child.value, worried = (1 - faceMore.value.w)*.17*faceMood.value.y*Math.tanh(3*Math.sin(1.3*t));
  const turn = limit(cradle.value.z, .29) + faceHead.value.x + free*(drift*.026*Math.sin(1.09*t + .38*Math.sin(.57*t)) + worried);
  const lift = limit(cradle.value.w, .29) + faceHead.value.y + free*(.20*look + drift*.017*Math.sin(phase - .42));
  return out.makeTranslation(0, 0, NAPE.z).multiply(new T.Matrix4().makeRotationZ(faceHead.value.z)).multiply(new T.Matrix4().makeRotationX(lift)).multiply(new T.Matrix4().makeRotationY(-turn))
    .multiply(new T.Matrix4().makeTranslation(0, 0, -NAPE.z));
}

export function createFace(root, { faceGaze, faceLids, faceMore, faceMood, faceHead, faceMouth, cradle }, number = 0) {
  const place = new T.Vector3(), way = new T.Vector3(), aim = new T.Vector3(), nose = new T.Vector3(), crown = new T.Vector3(), inside = new T.Matrix4(), turned = new T.Quaternion();
  const earlier = new T.Vector3();
  const side = number % 2 ? 1 : -1;        // not everybody leans the same way
  /** What of an angle the eyes leave to the head. */
  const rest = angle => limit(Math.sign(angle)*Math.max(0, Math.abs(angle) - EYES)*.75, HEAD);
  const placeOf = what => what.isObject3D ? what.getWorldPosition(place) : Array.isArray(what) ? place.set(...what) : place.copy(what);

  /** Turn a sight line about the nape. Never interpolate through the skull when a distant
   *  star gives way to a face close by. Head and pupils take different amounts of time. */
  function attend(lookAt, weight, glance) {
    way.copy(placeOf(lookAt)).applyMatrix4(inside).sub(NAPE);
    const range = way.length();
    way.normalize();
    let over = rest(reachableAngle(way.x, -way.z)), up = rest(Math.asin(limit(way.y, 1)));
    if (glance) {
      const { from, eyes, follow } = glance;
      earlier.copy(placeOf(from)).applyMatrix4(inside).sub(NAPE);
      const before = earlier.length();
      earlier.normalize();
      over = mix(rest(reachableAngle(earlier.x, -earlier.z)), over, follow);
      up = mix(rest(Math.asin(limit(earlier.y, 1))), up, follow);
      aim.lerp(place.copy(earlier).lerp(way, follow), weight);
      way.lerp(earlier, 1 - eyes);
      // Let an eye pass through its neutral position between nearly opposite rays.
      weight *= T.MathUtils.smoothstep(way.length(), .05, .60);
      way.setLength(mix(before, range, eyes));
    } else {
      aim.lerp(way, weight);
      way.multiplyScalar(range);
    }
    way.add(NAPE);
    faceGaze.value.set(way.x, way.y, way.z, weight);
    return [over, up];
  }

  /** Turn, lift and tilt that show the face to TOWARD: the nose about half way between there and where it points anyway, the crown up. */
  function shown(toward) {
    placeOf(toward).applyMatrix4(inside).sub(NAPE).normalize();
    nose.copy(aim).multiplyScalar(.42).add(place).normalize();
    root.getWorldQuaternion(turned).invert();
    crown.set(0, 1, 0).applyQuaternion(turned);
    crown.addScaledVector(nose, -crown.dot(nose));
    // Near a vertical view there is no unique upright. Ease back to the natural swim attitude.
    crown.divideScalar(Math.max(.45, crown.length()));
    // The neck turns, lifts and then leans (breathe() in js/pair-stroke.mjs): these are the three angles that bring the crown and the nose there.
    const lift = Math.asin(limit(crown.z, 1)), tilt = reachableAngle(-crown.x, crown.y), c = Math.cos(tilt), s = Math.sin(tilt);
    const x = c*nose.x + s*nose.y, y = c*nose.y - s*nose.x, z = Math.cos(lift)*nose.z - Math.sin(lift)*y;
    return [reachableAngle(x, -z), lift, tilt];
  }

  return ({ lookAt, glance, weight = 1, head = true, toward, show = .8, open = 0, wonder = 0, joy = 0, love = 0, sorrow = 0, worry = 0, doubt = 0, fear = 0, excite = 0, smile = 0, gape = 0,
    ears = 0, wings = 0, blink = 0, tilt = 0, turn = 0, lift = 0, posture = 1, still = false, mouthFeels, earsFeel } = {}) => {
    // What swim() has already asked of the neck (its GAZE), and the height at which a head with eyes is carried.
    const own = { x:limit(cradle.value.z, .29), y:limit(cradle.value.w, .29) + .20*look };
    faceGaze.value.set(0, 0, 0, 0);
    root.updateWorldMatrix(true, false);
    inside.copy(root.matrixWorld).invert();
    aim.set(0, 0, -1);
    if (lookAt) {
      const [over, up] = attend(lookAt, weight, glance);
      if (head) { turn += weight*over; lift += weight*up; }
    }
    for (const [name, much] of Object.entries({ wonder, joy, love, sorrow, worry, doubt, fear })) {
      const [up, over, tips] = bearing[name];
      lift += posture*Math.abs(much)*up; tilt += posture*much*over*(name === 'doubt' ? 1 : side); wings += posture*Math.abs(much)*tips;
    }
    if (toward && show > 0) {
      const [a, b, c] = shown(toward);
      // Of what a feeling does to the head about half is kept, else every shown head would be held alike.
      turn = mix(turn, limit(a, NECK.turn) - own.x, show);
      lift = mix(lift, T.MathUtils.clamp(b + .45*lift, -SHOWN.down, SHOWN.up) - own.y, show);
      tilt = mix(tilt, limit(c, NECK.tilt) + .55*tilt, show);
    }
    const felt = plain({ wonder, joy, love, sorrow, worry, doubt, fear });
    // What the mouth and the ears still lack, or have too much, while a feeling is on its way.
    const late = (feels, drive) => feels ? sum(drive, plain(feels)) - sum(drive, felt) : 0;
    faceLids.value.set(open, wonder, joy, felt.sorrow);
    faceMouth.value.set(smile + late(mouthFeels, drives.smile), gape + .14*(mouthFeels ? mouthFeels.fear ?? 0 : fear) + late(mouthFeels, drives.gape), .05*side);
    ears += late(earsFeel, drives.lifted) - .45*late(earsFeel, drives.concern);
    faceMore.value.set(doubt, ears, blink, T.MathUtils.clamp(Number(still), 0, 1));
    faceMood.value.set(love, felt.fear, excite, wings);
    // Together with the bend of swim() it is never more than a neck can do.
    faceHead.value.set(limit(turn + own.x, NECK.turn) - own.x, T.MathUtils.clamp(lift + own.y, -NECK.down, NECK.up) - own.y, limit(tilt, NECK.tilt));
  };
}

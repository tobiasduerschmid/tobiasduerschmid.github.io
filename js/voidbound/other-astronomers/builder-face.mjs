// The face of a builder: how far the new look goes, and how the eyes, lids, brows, mouth and ears act, and what of a feeling the head, the lights and the wings show.
//
// HOW FAR   `look` is one number for everybody: 0 is a head without eyes, 1 goes as far as the reference pictures.
//
// ACTING    one.face({ lookAt, toward, wonder, joy, love, sorrow, worry, doubt, fear, … })   for each picture, after the body has been placed and after swim().
//   FEELINGS, 0 to 1. Each moves eyes, brows, mouth, ears, head, lights and wing tips together. They may be mixed.
//   wonder  eyes wide, pupils large, brows high, the mouth an "oh", ears up, the head raised
//   joy     ten steps, a tenth each:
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
//   headAt, headWeight: where the head turns, if it is still behind the eyes on the way there
//   weight  0 to 1: how much of the way to lookAt. Ease it for a soft glance, .25 to .4 seconds from one place to the next
//   bows    how far the head may go down, in radians, if a scene needs more than a neck usually does
//   noseTo  a direction in the world: the nose points there and the crown up, whatever the body does, as far as a neck goes. All else is added to it
//   toward  the camera, or a place: the head rolls and turns as far as a neck goes so that from there one sees the face, with its crown up. SHOW, 0 to 1, how much of it (.8).
//           The camera mostly follows them from behind, so without it a feeling is seen in ears, brows and lights only. Ease SHOW over .5 seconds and more
//   PARTS, on top of what the feelings do
//   open -1 shut … 1 wide;  smile -1 … 1;  gape 0 … 1, the mouth falls open. It never speaks;  ears -1 back … 1 raised;  wings -1 … 1, the tips
//   blink   0 to 1: a lid closed by hand, on top of its own blinks. STILL:true stops its own blinks and glances
//   tilt    the head leans to one side; turn, lift: the head turns towards its right (+X) or towards its back. In radians
//   posture 1: how much of a feeling the head and the wings show. 0 for somebody whose head has to stay where it is
// Every call describes the whole face: what is left out is at rest. Without any call a builder looks ahead, blinks and glances about, all from its own clock (seconds in swim()).
//   A feeling that comes or goes: put what is felt through arriving() below, then the eyes come first and the mouth, the ears and the head follow.
//   Example: child.face({ lookAt:lamp, weight:ease(43.2, 43.5, t), wonder:.7*ease(43.4, 44, t), toward:camera, show:.6 });
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

/** The amount of the new look, 0 to 1, chosen by Tobias on 30 December 2026. */
export const look = .35;

/** What the shaders of builder-face-form.mjs and builder-face-skin.mjs read. Zero everywhere is a face at rest, so a shader that is given none of it still draws one. */
export const faceUniforms = () => ({
  faceGaze:{ value:new T.Vector4() },      // a place in the axes of the body, and how much it is looked at
  faceLids:{ value:new T.Vector4() },      // open, wonder, joy, sorrow
  faceMore:{ value:new T.Vector4() },      // doubt, ears, a blink by hand, 1 without blinks and glances of its own
  faceMood:{ value:new T.Vector4() },      // love, fear, excitement, how far the wing tips are lifted
  faceHead:{ value:new T.Vector3() },      // turn, lift, tilt
  faceMouth:{ value:new T.Vector3() },     // smile, open, crooked
  armsNow:{ value:Array.from({ length:6 }, () => new T.Vector3()) },      // elbow, wrist and finger ends, right and left, on the body before its strokes: the ears give way to them (swimmer.mjs)
  faceEars:{ value:new T.Vector2() },      // how far the ears have grown into a Listener's, and how golden they are (swimmer.mjs)
});

/** How much each feeling moves the mouth and the ears. The shader of builder-face-form.mjs is written from the same numbers, so that a mouth or an ear can come a moment later than the eyes (see arriving()). */
export const drives = {
  smile:{ rest:.28, wonder:-.12, joy:.68, love:.36, sorrow:-1.05, fear:-1.08, doubt:-.45 },
  gape:{ wonder:.46, laugh:.24 },
  concern:{ sorrow:1.10, fear:1.25, doubt:.45 },
  lifted:{ wonder:.95, joy:.72, love:.20 },
};
const sum = ({ rest = 0, ...parts }, felt) => Object.entries(parts).reduce((all, [name, much]) => all + much*Math.abs(felt[name] ?? 0), rest);
/** Gladness becomes a laugh only in its upper half: below it the eyes brighten and the mouth stays closed. The shaders have the same curve (LAUGH in builder-face-form.mjs). */
const laughOf = joy => T.MathUtils.smoothstep(joy, .50, 1);
/** Worry is made of a little fear and a little sorrow. That is what it is, and the shaders need no words of their own for it. */
const plain = ({ sorrow = 0, fear = 0, worry = 0, ...others }) => ({ ...others, laugh:laughOf(others.joy ?? 0), sorrow:Math.min(1, sorrow + .34*worry), fear:Math.min(1, fear + .52*worry) });

const FEELINGS = ['wonder', 'joy', 'love', 'sorrow', 'worry', 'doubt', 'fear', 'excite', 'smile', 'gape', 'ears', 'open', 'show', 'tilt', 'turn', 'lift', 'wings'];
/** A feeling as it comes to a living face: eyes, lids and brows first, a tenth of a second later the mouth, and last the ears and the head; it goes a little too far and settles.
 *    one.face({ ...arriving(t => feltAt(rows, t), seconds), lookAt, toward:camera })
 *  AT gives what is felt at a second of the film, so nothing has to be remembered from the picture before. */
export function arriving(at, t) {
  const now = at(t), before = at(t - .20), mouth = at(t - .10), ears = at(t - .19), out = { ...now, mouthFeels:mouth, earsFeel:ears };
  for (const name of FEELINGS) {
    if (now[name] === undefined && before[name] === undefined) continue;
    const value = now[name] ?? 0, rush = value - (before[name] ?? 0);
    out[name] = value + (['show', 'open'].includes(name) ? 0 : .30*rush);
  }
  for (const name of ['tilt', 'turn', 'lift', 'show']) if (now[name] !== undefined || ears[name] !== undefined) out[name] = ears[name] ?? 0;
  return out;
}

const NAPE = new T.Vector3(0, 0, -.67), EYES = .45, HEAD = .6;      // where the head turns; how far the eyes go alone, and the head after them
/** As far as a neck goes: to the side, up and down, and over. */
const LIMITS = { turn:.95, up:.85, down:.80, tilt:1.2 }, SHOWN = { up:.55, down:.24 };
const limit = (value, most) => T.MathUtils.clamp(value, -most, most), mix = T.MathUtils.lerp;

/** What the head and the wing tips add to a feeling: radians up, radians over, and a share of the wings. */
const bearing = { wonder:[.14, 0, .10], joy:[.07, .20, .30], love:[.04, .34, .06], sorrow:[-.42, .22, -.34], worry:[-.10, .24, -.18], doubt:[.02, -.34, 0], fear:[-.16, 0, -.62] };

const NECK = { rear:-.28, front:-.66 }, neckAt = new T.Vector3(), step = new T.Vector3(), part = new T.Matrix4();
/** The turn of a head to the side, up and over: bent() in builder-face-form.mjs. */
const bend = (out, turn, lift, lean) => out.makeRotationZ(lean).multiply(part.makeRotationX(lift)).multiply(part.makeRotationY(-turn));
/** Where the head of ONE stands now, as a matrix in the axes of its body: for things that hang on it. The same bends as in breathe() of builder-stroke.mjs, without the beat of the body. */
function headFrame({ moving }, out) {
  const { faceHead, faceMood, faceMore, cradle, laid, swim, child } = moving, t = swim.value.x, phase = 2.16*t + .24*Math.sin(.83*t);
  const free = 1 - T.MathUtils.clamp(Math.max(laid.value.x, laid.value.y), 0, 1), drift = 1 + .8*child.value, worried = (1 - faceMore.value.w)*.17*faceMood.value.y*Math.tanh(3*Math.sin(1.3*t));
  const turn = limit(cradle.value.z, .29) + faceHead.value.x + free*(drift*.026*Math.sin(1.09*t + .38*Math.sin(.57*t)) + worried);
  const lift = limit(cradle.value.w, .29) + faceHead.value.y + free*(.20*look + drift*.017*Math.sin(phase - .42));
  // The line of the neck: neckLine() in builder-face-form.mjs.
  neckAt.set(0, 0, NECK.rear);
  for (const [at, share] of [[.0694318, .1739274], [.3300095, .3260726], [.6699905, .3260726], [.9305682, .1739274]]) {
    const w = at*at*(3 - 2*at);
    neckAt.addScaledVector(step.set(0, 0, 1).applyMatrix4(bend(out, w*turn, w*lift, w*faceHead.value.z)), share*(NECK.front - NECK.rear));
  }
  return bend(out, turn, lift, faceHead.value.z).setPosition(neckAt).multiply(part.makeTranslation(0, 0, -NECK.front));
}

const eyesOnHead = [-1, 1].map(side => new T.Vector3(.095*side, .045, -.92)), onHead = new T.Matrix4(), eyeNow = new T.Vector3();
/** Where the head of ONE is, whichever way it is turned: others look there. */
export function headOf({ root }, out = new T.Vector3()) {
  root.updateWorldMatrix(true, false);
  return out.set(0, .03, -.88).applyMatrix4(root.matrixWorld);
}
/** How far before the lens the nearer eye of ONE is: the focus for a picture that is about somebody. */
export function eyeDistance(camera, one) {
  one.root.updateWorldMatrix(true, false);
  headFrame(one, onHead).premultiply(one.root.matrixWorld);
  camera.updateMatrixWorld();
  return Math.min(...eyesOnHead.map(eye => -eyeNow.copy(eye).applyMatrix4(onHead).applyMatrix4(camera.matrixWorldInverse).z));
}

export function createFace(root, { faceGaze, faceLids, faceMore, faceMood, faceHead, faceMouth, cradle }, number = 0) {
  const place = new T.Vector3(), way = new T.Vector3(), aim = new T.Vector3(), nose = new T.Vector3(), crown = new T.Vector3(), inside = new T.Matrix4(), turned = new T.Quaternion();
  const side = number % 2 ? 1 : -1;        // not everybody leans the same way
  /** Turn and lift of the head towards a DIRECTION in the axes of the body: what the eyes alone cannot do. It is one bend of the neck, away from the nose, so nothing flips when a thing lies beside the breast or behind. */
  function neckTo(direction) {
    const off = Math.acos(limit(-direction.z, 1)), bend = Math.min(HEAD, Math.max(0, off - EYES)*.75), flat = Math.hypot(direction.x, direction.y) || 1;
    const x = Math.sin(bend)*direction.x/flat, y = Math.sin(bend)*direction.y/flat;
    return [Math.atan2(x, Math.cos(bend)), Math.asin(y)];
  }
  const placeOf = what => what.isObject3D ? what.getWorldPosition(place) : Array.isArray(what) ? place.set(...what) : place.copy(what);

  /** The turn, the lift and the lean of the neck that point the nose along NOSE and bring the crown as near to CROWN as that allows. Both are in the axes of the body.
   *  The neck turns, lifts and then leans (breathe() in builder-stroke.mjs). */
  function neckFor(nose, crown) {
    crown.addScaledVector(nose, -crown.dot(nose));
    if (crown.lengthSq() < 1e-4) crown.set(0, 1, 0);
    crown.normalize();
    const lift = Math.asin(limit(crown.z, 1)), tilt = Math.atan2(-crown.x, crown.y), c = Math.cos(tilt), s = Math.sin(tilt);
    const x = c*nose.x + s*nose.y, y = c*nose.y - s*nose.x, z = Math.cos(lift)*nose.z - Math.sin(lift)*y;
    return [Math.atan2(x, -z), lift, tilt];
  }
  const upHere = () => crown.set(0, 1, 0).applyQuaternion(root.getWorldQuaternion(turned).invert());
  /** Turn, lift and tilt that show the face to TOWARD: the nose about half way between there and where it points anyway, the crown up. */
  function shown(toward) {
    placeOf(toward).applyMatrix4(inside).sub(NAPE).normalize();
    nose.copy(aim).multiplyScalar(.42).add(place).normalize();
    return neckFor(nose, upHere());
  }

  return ({ lookAt, weight = 1, head = true, headAt, headWeight = weight, noseTo, bows = LIMITS.down, toward, show = .8, open = 0, wonder = 0, joy = 0, love = 0, sorrow = 0, worry = 0, doubt = 0, fear = 0, excite = 0, smile = 0, gape = 0,
    ears = 0, wings = 0, blink = 0, tilt = 0, turn = 0, lift = 0, posture = 1, still = false, mouthFeels, earsFeel } = {}) => {
    // What swim() has already asked of the neck (its GAZE), and the height at which a head with eyes is carried.
    const own = { x:limit(cradle.value.z, .29), y:limit(cradle.value.w, .29) + .20*look };
    faceGaze.value.set(0, 0, 0, 0);
    root.updateWorldMatrix(true, false);
    inside.copy(root.matrixWorld).invert();
    aim.set(0, 0, -1);
    if (lookAt) {
      placeOf(lookAt).applyMatrix4(inside);
      faceGaze.value.set(place.x, place.y, place.z, weight);
      aim.lerp(way.copy(place).sub(NAPE).normalize(), weight).normalize();
      if (head) {
        if (headAt) way.copy(placeOf(headAt)).applyMatrix4(inside).sub(NAPE).normalize();
        const [aside, up] = neckTo(way);
        turn += headWeight*aside;
        lift += headWeight*up;
      }
    }
    for (const [name, much] of Object.entries({ wonder, joy, love, sorrow, worry, doubt, fear })) {
      const [up, over, tips] = bearing[name];
      lift += posture*Math.abs(much)*up; tilt += posture*much*over*(name === 'doubt' ? 1 : side); wings += posture*Math.abs(much)*tips;
    }
    if (noseTo) {
      upHere();
      const [a, b, c] = neckFor(nose.copy(noseTo).normalize().applyQuaternion(turned), crown);
      turn += a - own.x;
      lift += b - own.y;
      tilt += c;
    }
    if (toward && show > 0) {
      const [a, b, c] = shown(toward);
      // Of what a feeling does to the head about half is kept, else every shown head would be held alike.
      turn = mix(turn, limit(a, LIMITS.turn) - own.x, show);
      lift = mix(lift, T.MathUtils.clamp(b + .45*lift, -SHOWN.down, SHOWN.up) - own.y, show);
      tilt = mix(tilt, limit(c, LIMITS.tilt) + .55*tilt, show);
    }
    const felt = plain({ wonder, joy, love, sorrow, worry, doubt, fear });
    // What the mouth and the ears still lack, or have too much, while a feeling is on its way.
    const late = (feels, drive) => feels ? sum(drive, plain(feels)) - sum(drive, felt) : 0;
    faceLids.value.set(open, wonder, joy, felt.sorrow);
    faceMouth.value.set(smile + late(mouthFeels, drives.smile), gape + .14*fear + late(mouthFeels, drives.gape), .05*side);
    ears += late(earsFeel, drives.lifted) - .45*late(earsFeel, drives.concern);
    faceMore.value.set(doubt, ears, blink, still ? 1 : 0);
    faceMood.value.set(love, felt.fear, excite, wings);
    // Together with the bend of swim() it is never more than a neck can do.
    faceHead.value.set(limit(turn + own.x, LIMITS.turn) - own.x, T.MathUtils.clamp(lift + own.y, -bows, LIMITS.up) - own.y, limit(tilt, LIMITS.tilt));
  };
}

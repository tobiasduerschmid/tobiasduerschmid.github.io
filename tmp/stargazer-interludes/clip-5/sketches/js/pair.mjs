// The big one and the little one, at rest in the eye of the whirl, before the window with the star they are leaving.
//
//   const pair = await createPair({ renderer });
//   scene.add(pair.root);                        stands in the axes of the ship (sketches/WHIRL.md): the window is y = 0, up in the picture is +Z
//   pair.pose(seconds, { ripple, lamps });       RIPPLE: seconds since the lamps of the little one began to ripple; leave it out for none. LAMPS (1): how strong all lamps are
//   pair.draw(level);                            0, 1 or 2 as frame.fineness; without a call it follows the film. The recorder (film.ultra) gets the finest by itself
//   pair.about                                   where they are and where their hands meet, for camera and focus
//
// The little one floats right before the pane, one hand flat on the glass. The other lies in the palm of the big one, and the two thumbs of the big hand close over it from both sides.
// tools/models/pair_hands.py fits the hands at rest. movingGrip allows the forearms to turn through the entire shot. The hands move together
// shoulders and elbows follow, so nothing slides while the bodies breathe.
import * as T from '/three/three.module.js';
import { answer } from '/js/assets.mjs';
import { film } from '/js/light-fineness.mjs';
import { createBuilder, finest, shape } from './pair-builder.mjs';

import { movingGrip } from './pair-clasp.mjs';

const v3 = (...p) => new T.Vector3(...p);
const hold = movingGrip(await answer('/assets/models/pair-hold.json').then(r => r.json()));
/** Where they are, in metres and radians. LEAN turns them in the picture, FORWARD tips the nose towards the window. HANDS: the wrist of the big one, the way its fingers point, and which way its palm looks. */
export const stand = {
  big:{ at:[-.62, .98, -.02], size:1.25, lean:.13, forward:.05, elbow:[.55, -.8, .1] },
  little:{ at:[.86, .41, -.74], size:.62, lean:-.20, forward:.03, elbow:[.35, -1, .1], claspElbow:[.57, -1, .47] },
  hands:{ at:[.30, .406, -.134], fingers:[.70, -.445, -.55], palm:[-.45, .411, -.75] },
  glass:{ at:[1.13, .00125, -.36], fingers:[.22, 0, .97] },
};

/** The way of the small forearm, from its elbow to its wrist, in the frame of the big hand, when the grip was fitted. */
const forearm = [0, .52, -.85];
const upright = new T.Matrix4().makeBasis(v3(-1, 0, 0), v3(0, 1, 0), v3(0, 0, -1));
const placed = ({ at, size, lean, forward }) => new T.Matrix4().makeTranslation(...at).multiply(new T.Matrix4().makeRotationX(forward)).multiply(new T.Matrix4().makeRotationY(lean)).multiply(upright).scale(v3(size, size, size));
/** Where the body of 'big' or 'little' is and how it lies, with a GESTURE as pose() takes it. */
export const bodyOf = (who, gesture) => placed({ ...stand[who], ...gesture });
/** A frame with z along FINGERS and y, the back of the hand, away from where the palm looks. */
function handFrame({ at, fingers, palm }) {
  const z = v3(...fingers).normalize(), y = v3(...palm).negate();
  y.addScaledVector(z, -y.dot(z)).normalize();
  return new T.Matrix4().makeBasis(y.clone().cross(z), y, z).setPosition(...at);
}

const flip = new T.Matrix4().makeScale(-1, 1, 1);
/** What pair-arms.mjs wants to know about a hand that stands at FRAME in the ship, for a body at BODY. A left hand is described as its mirror picture. */
function heldAt(frame, body, fingers, { left = false, out, overhand = false } = {}) {
  const inBody = body.clone().invert().multiply(frame), wrist = v3().setFromMatrixPosition(inBody);
  inBody.setPosition(0, 0, 0);
  if (left) { inBody.premultiply(flip).multiply(flip); wrist.x *= -1; }
  return { wrist, turn:new T.Quaternion().setFromRotationMatrix(new T.Matrix4().extractRotation(inBody)), fingers, out, overhand };
}

export async function createPair({ renderer, where = stand, atPane = true } = {}) {
  const root = new T.Group(), best = await finest(), shapes = [shape.near1, shape.near2, best, best];
  const big = createBuilder({ number:3, iris:'gold', shapes, braced:true }), little = createBuilder({ number:5, young:1, shapes, braced:true });
  const bodies = [placed(where.big), placed(where.little)];
  [big, little].forEach((one, i) => { one.root.matrixAutoUpdate = false; one.root.matrix.copy(bodies[i]); root.add(one.root); });
  const small = new T.Matrix4().set(...hold.place.flat()), onGlass = new T.Matrix4().set(...hold.glass.frame.flat());
  /** The frame of a hand flat on the window: y away from the glass, z the way its fingers point. */
  const pane = ({ at, fingers }) => { const z = v3(fingers[0], 0, fingers[2]).normalize(), y = v3(0, 1, 0); return new T.Matrix4().makeBasis(y.clone().cross(z), y, z).setPosition(at[0], at[1], at[2]).multiply(onGlass); };
  /** Turns HANDS, the frame of both joined hands, about the small wrist until the small forearm leaves them as it does in the fitted grip.
   *  So it lies between the same fingers however the little one moves, and the big wrist does the bending. */
  const elbowAt = v3(...shape.about.bones[1].at), wristAt = v3(...shape.about.bones[2].at), turned = new T.Quaternion();
  function goWithForearm(hands) {
    const [elbow, wrist] = [[elbowAt, 4], [wristAt, 6]].map(([at, slot]) => at.clone().applyMatrix4(little.limbs.matrices[slot]).applyMatrix4(bodies[1]));
    const now = wrist.clone().sub(elbow).normalize(), fitted = v3(...forearm).transformDirection(hands);
    turned.setFromUnitVectors(fitted, now);
    hands.premultiply(new T.Matrix4().makeTranslation(...wrist).multiply(new T.Matrix4().makeRotationFromQuaternion(turned)).multiply(new T.Matrix4().makeTranslation(...wrist.negate())));
  }
  let follows = true, drawn;

  const size = new T.Vector2();
  function pose(seconds, { ripple = -1, lamps = 1, gesture } = {}) {
    if (follows && drawn !== film.fineness) take(film.fineness);
    const screen = renderer?.getDrawingBufferSize(size).y;
    little.shine({ strength:lamps, screen, ripple });
    // The big one feels it a moment later, through the hand.
    big.shine({ strength:lamps, screen, ripple:ripple < 0 ? -1 : ripple - 1.1 });
    // Re-solve elbows from the original wrist contacts as the bodies turn in the water.
    if (gesture) [big,little].forEach((one,i)=>{
      const key=i?'little':'big';
      bodies[i].copy(placed({...where[key],...gesture[key]}));
      one.root.matrix.copy(bodies[i]);
      one.root.matrixWorldNeedsUpdate=true;
    });
    // A hand holds tighter with the outer joints of its fingers and thumbs, each by its own angle.
    const tighter = (fingers, by) => by ? fingers.map((joints, digit) => joints.map((bend, i) => i < joints.length - 2 ? bend : bend + by[digit])) : fingers, squeeze = gesture?.squeeze;
    // The four long fingers of the big hand can straighten, away from what comes under them.
    const straighter = (fingers, by = 0) => fingers.map((joints, digit) => digit % 5 ? joints.map((bend, i) => bend - [0, 1, .5, 0][i]*by) : joints), opens = gesture?.opens;
    const hands = handFrame(gesture?.hands ? {...where.hands,...gesture.hands} : where.hands), palmInPalm = hands.clone().multiply(small);
    // On the way into the pool there is no pane to press against.
    const glassHand=atPane?heldAt(pane({ ...where.glass, at:where.glass.at.map((x, i) => x + (gesture?.glass?.[i] ?? 0)) }), bodies[1], hold.glass.fingers, { left:true, out:where.little.elbow }):null;
    const small_ = () => little.swim(seconds, { energy:gesture?.little.energy??.14, look:gesture?.little.look??0,
      gaze:gesture?.little.gaze, cradle:gesture?.little.cradle??{ left:-.08, right:-.08 },
      left:.19+.042*Math.sin(1.44*seconds), spread:.81,
      held:{ left:glassHand, right:heldAt(palmInPalm, bodies[1], tighter(hold.small, squeeze?.little), { out:where.little.claspElbow ?? stand.little.claspElbow }) } });
    // The small arm is short. What it cannot reach comes to it, or its hand would slip out of the grip: the big arm has room to spare.
    if (gesture) {
      const shoulder = little.limbs.shoulder.clone().applyMatrix4(bodies[1]), way = shoulder.sub(v3().setFromMatrixPosition(palmInPalm)), most = .955*little.limbs.reach*bodies[1].getMaxScaleOnAxis(), over = way.length() - most;
      const comes = .5*(over + Math.sqrt(over*over + .0004));
      hands.premultiply(new T.Matrix4().makeTranslation(...way.setLength(comes)));
      palmInPalm.copy(hands).multiply(small);
    }
    small_();
    if (gesture) {
      goWithForearm(hands);
      palmInPalm.copy(hands).multiply(small);
      small_();
    }
    const fingers=straighter(tighter(hold.big,squeeze?.big),opens);
    if(gesture?.thumbSpread)fingers[5]=[fingers[5][0]+gesture.thumbSpread,...fingers[5].slice(1)];
    big.swim(seconds, { energy:gesture?.big.energy??.10, look:gesture?.big.look??0,
      gaze:gesture?.big.gaze, cradle:gesture?.big.cradle??{ left:-.30, right:-.12 },
      right:.128+.012*Math.sin(.92*seconds), spread:.75,
      held:{ left:heldAt(hands, bodies[0], fingers, { left:true, out:gesture?.big.elbow ?? where.big.elbow, overhand:gesture?.big.overhand }) } });
  }
  function take(level) { drawn = level; big.draw(level); little.draw(level); }
  pose(0);
  return { root, pose, draw(level) { follows = false; take(level); }, big, little, about:{ ...where, hands:where.hands.at } };
}

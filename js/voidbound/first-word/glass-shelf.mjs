// She takes a plate. In the mouth of the cleft across from ours she floats before the shelf, open to us, one glove on the edge of a plate. She draws it out, glides with it into the edge of the shaft of light, and holds it before her face with both
// hands, as one holds a slide against the light; in that moment the gold falls through it on her. Her lamp is in the clip on her strap. He is a little farther in, at the other shelf.
import { between } from './archive-poses.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { glide, smoothly } from './glass-curves.mjs';
import { said } from './first-word-times.mjs';
import { lettersFrom } from './glass-letters.mjs';
import { lens } from './glass-light-steps.mjs';
import { slots } from './glass-measures.mjs';
import { atItsRim } from './glass-plate-hold.mjs';
import { plateBetween } from './glass-plate-light.mjs';
import { begins, herBay, inBay, when } from './glass-scenes.mjs';
import { between as mixedForms, forms, living } from './glass-fingers.mjs';
import { swimmer } from './glass-swim.mjs';
import { goingIn, inTheStarlight, lightBegins, onStrap, strapWay } from './glass-way-in.mjs';
import { bayAt, plates, well } from './hall-measures.mjs';
import { scaled } from './glass-vectors.mjs';

const degrees = Math.PI/180, plus = (a, b, k = 1) => a.map((v, i) => v+k*b[i]), mixed = (a, b, share) => a.map((v, i) => v+(b[i]-v)*share), unit = v => v.map(x => x/Math.hypot(...v)), dot = (a, b) => a.reduce((sum, v, i) => sum+v*b[i], 0), cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
// Everything here is told as somebody has it who looks out of her cleft: to the right, up, and ahead. She is before the shelf on the left. In the hall a place is `placeOf` that, and a way `wayOf`.
const placeOf = local => inBay(herBay, local), wayOf = local => plus(placeOf(local), placeOf([0, 0, 0]), -1), inHers = way => [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(axis => dot(way, wayOf(axis))), out = Math.atan2(...[0, 2].map(i => wayOf([0, 0, 1])[i]))/degrees;

// --- When ---------------------------------------------------------------------------------------------------------------------------
const { plate, glove, half, writes } = when, likeUs = said('just like us')-begins;
/** She begins to draw it out, it is out, both hands have it, and it is where the light meets it. In between she looks at it. */
const draws = glove+.35, holds = half-.03;
export const takes = half-1.05;
// --- The plate ------------------------------------------------------------------------------------------------------------------------
/** Which plate it is: on the shelf by its place, its row and its wall, see hall-plates.mjs, and among the twelve, see glass-case.mjs. */
export const taken = { inRow:3, row:22, wall:4*herBay, n:slots.many-1, from:begins+draws };
// The marked edge stands proud of the comb. Her closed glove can get
// behind it without reaching through the adjacent glass.
const leading = .104;
export const inShelf = [-1.5-.011-plates.deep/2+leading, well.top-(taken.row+1)*plates.row+plates.board+.150, -(well.radius+.1)-(taken.inRow+.5)*plates.every];
/** From how many degrees over the horizon the gold comes in this scene, and the way to it: over our shoulder. */
export const goldRises = 41;
const toGold = (() => { const around = bayAt(herBay+6)+7*degrees, rises = goldRises*degrees; return inHers([Math.cos(around)*Math.cos(rises), Math.sin(rises), Math.sin(around)*Math.cos(rises)]); })();
const toTheLight = unit([-.17, .24, .956]);
/** Her hips, how many degrees to the right of ahead she faces, and how far she leans to the front. The shaft of light begins half a metre to her right, so she glides there with the plate. */
const floats = smoothly([[plate, -.80, inShelf[1]-.31, -21.70, 2, 5], [draws, -.78, inShelf[1]-.32, -21.71, 0, 4], [takes, -.42, inShelf[1]-.35, -21.73, -6, -1], [holds, .14, inShelf[1]-.38, -21.75, -6, 2], [half+.9, .30, inShelf[1]-.385, -21.76, -6, 3]], ['first', 'last']);
/** Which way somebody faces in the hall, in degrees. */
const headingOf = ({ head:{ frame:[, , ahead] } }) => Math.atan2(ahead[0], ahead[2])/degrees;
/** They come swimming along the shelves, see glass-shelves-steps.mjs. From here on this file tells what she does. */
export const atHerShelf = when.atShelf-.3;
/** For the first moment her arms and legs are still those of the way before, which has brought her to the same place. */
const settled = (after, pose) => after > glove+.4 ? pose : between(goingIn(begins+after)[0], pose, soft(after, atHerShelf, glove+.4));
/** Her body at a second, for `swimmer`. */
function bodyAt(after) {
  const [x, y, z, faces, leans] = floats(after);
  const holds_ = soft(after, takes-.2, holds);
  return { who:'sophia', at:placeOf([x, y, z]), heading:(out+faces+6*holds_)*degrees, pitch:leans*degrees, turns:16*degrees*holds_, arms:[-.1, -.45], legs:[.35, .15], alive:.5 };
}
// Pull straight out until the trailing edge clears the shelf. The second
// glove meets the first while the glass is still travelling, and lifts it
// in one arc. There is no stop or change of hand at the bottom of the shot.
const across = smoothly([
  [draws, inShelf[0]], [draws+.36, -1.368], [draws+.68, -1.096],
  [takes, -.811], [takes+.31, -.515], [half-.34, -.091], [half, .112],
], ['first']);
function herPlate(after) {
  const out = glide(after, draws+.41, takes+.10, .29, .27);
  const lift = glide(after, takes+.12, half+.12, .56, .48);
  const middle = [
    across(Math.max(draws, after))[0],
    inShelf[1]+.035*soft(after, draws, draws+.60)+.355*lift,
    inShelf[2]+.158*out-.087*lift,
  ];
  const swing = soft(after, draws+.51, takes-.17)*(1-soft(after, takes+.17, half-.05));
  const incline = mixed([0, 0, 1], toTheLight, soft(after, takes-.08, half-.12));
  const front = unit(plus(incline, [-.079, 0, 0], swing)), level = unit(cross([0, 1, 0], front));
  const bank = -.146*soft(after, draws+.51, takes)*(1-soft(after, takes+.12, half-.21));
  const right = plus(scaled(level, Math.cos(bank)), cross(front, level), Math.sin(bank));
  return { right, up:cross(front, right), front, middle };
}
/** The plate as a frame of the hall: its way to the right, up, and out of its front, and its middle. In the light her pose has it with it, until both faces are gone. */
export function plateInHall(after) {
  if (after >= half) return goingIn(begins+Math.min(after, writes-.01))[0].plate;
  // The light comes without a cut, so shortly before it the plate goes over to where it is then.
  const { right, up, front, middle } = herPlate(after), own = { right:wayOf(right), up:wayOf(up), front:wayOf(front), middle:placeOf(middle) }, share = glide(after, half-.52, half, .23, .26);
  const [r, u, f, m] = share > 0 ? inTheStarlight(begins+after)[0].plate : [], now = share > 0 ? plateBetween(own, { right:r, up:u, front:f, middle:m }, share) : own;
  return [now.right, now.up, now.front, now.middle];
}

// --- The two ----------------------------------------------------------------------------------------------------------------------------
/** The hand on one SIDE of the plate, 1 where its way to the right goes, in the hall. */
function byItsRim(side, plate) {
  const { at, ahead, back, form } = atItsRim(side, plate);
  return { at:placeOf(at), ahead:wayOf(ahead), back:wayOf(back), form };
}
/** Her left hand on that edge of the plate which looks out of the shelf, a little under its middle. It draws the plate out, and holds on until the right hand has it. */
function herGrip({ right, up, front, middle }) {
  return byItsRim(-1, { right:scaled(right, -1), up, front, middle:plus(middle, up, -.075) });
}
function sophia(after, { right, up, front, middle }) {
  const time = begins+after, body = bodyAt(after), [x, y, z] = floats(after);
  // Her head stays open to us, and only her eyes go all the way to the plate, see archive-face.mjs. At "just like us" she looks up from it. When it is out she looks at it, and then ahead again, before it passes low before her.
  const toUs = soft(after, likeUs-.45, likeUs)*(1-soft(after, likeUs+.9, likeUs+1.6)), gaze = placeOf(mixed(mixed(...after < half ? [[x-.30, y+.44, z+1.40], [x-.06, y+.62, z+2.0]] : [[x-.62, y+.52, z+1.30], [x+.45, y+.72, z+2.2]], toUs), plus(middle, [0, -.10, 0]), .8*soft(after, draws+.05, draws+.55)*(1-soft(after, takes-.15, takes+.25)))), share = soft(after, takes-.75, takes-.15);
  // The hand comes open. The fingers go in behind the edge, and close before the plate moves.
  const { form:around, ...grip } = herGrip({ right, up, front, middle }), closes = soft(after, glove, draws-.04), free = after < glove && swimmer({ ...body, gaze, holds:{ strap:strapWay(0, after), opens:[soft(after, glove-1, glove-.45), 0] } }, time), touching = share < 1 && swimmer({ ...body, gaze, holds:{ strap:strapWay(0, after), cups:{ ...grip, share:1, opens:1-closes, closes, around } } }, time);
  const reaching = free ? between(free, touching, soft(after, glove-1, glove)) : touching;
  const holding = share > 0 && swimmer({ ...body, gaze, holds:{ strap:strapWay(0, after), plate:{ at:placeOf(middle), right:wayOf(right), up:wayOf(up), wide:.30 }, pinch:[herGrip({ right, up, front, middle }), byItsRim(1, { right, up, front, middle:plus(middle, up, .065) })] } }, time);
  if (!holding) return reaching;
  // Her right hand comes open to the edge, the thumb before the glass and the fingers behind it, and closes only there: before that its arm is too short.
  const pose = reaching ? between(reaching, holding, share) : holding, [left, grasp] = holding.fingers;
  const open = living(forms.open, time, 1.4, .3);
  const approaching = reaching ? mixedForms(reaching.fingers[1], open, share) : open;
  return { ...pose, fingers:[pose.fingers?.[0] ?? left, mixedForms(approaching, grasp, soft(after, takes-.26, takes))] };
}
/** Everybody and everything there at a TIME of the film: the poses of the two with their lamps, the plate as { frame, n, both }, and its letters of light, see glass-letters.mjs. */
export function atTheShelf(time) {
  const after = time-begins, frame = plateInHall(after), letters = lettersFrom({ right:frame[0], up:frame[1], front:frame[2], middle:frame[3] }, wayOf(toGold), 900+131*taken.n, 1), his = goingIn(time)[1], held = { frame, n:taken.n, both:after > takes };
  if (after >= half) return { two:goingIn(time), held, letters };
  const share = lightBegins(after), own = settled(after, sophia(after, herPlate(after))), her = share > 0 ? between(own, inTheStarlight(time)[0], share) : own;
  return { two:[{ ...her, lamp:{ ...her.lamp, power:onStrap(after) } }, his], held, letters };
}
/** Our place beside her in the hall, seconds after the first shot begins, and the place that we look at. We go with her into the light and come a little nearer. */
const beside = smoothly([[plate, -.12, inShelf[1]+.18, -19.30, -.55, inShelf[1]+.12, -21.62], [draws, -.10, inShelf[1]+.20, -19.44, -.52, inShelf[1]+.14, -21.62], [holds+.2, .62, inShelf[1]+.74, -20.02, .04, inShelf[1]+.26, -21.62]], ['first', 'last']);
/** With the plate we go near, round to before her, and are there when the light comes. From there on glass-light-steps.mjs has our lens: its place, and the place that it looks at. */
const goesNear = after => glide(after, takes-1.3, half+.5, 1.1, 1.2);
const nearHer = (after, from, to) => placeOf(mixed(beside(after).slice(from, to), lens(after).slice(from, to), goesNear(after)));
export const besideHer = after => nearHer(after, 0, 3), onHer = after => nearHer(after, 3, 6);
/** How long our lens is there: longer when we are near, so that her face keeps its shape. */
export const shelfLens = after => 1360+(lens(after)[6]-1360)*goesNear(after);

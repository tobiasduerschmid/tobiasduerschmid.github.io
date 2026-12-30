// The way of the camera into the glass archive and out again: out of the night down to two small lamps, past the glove of the woman who holds one of them, and through the clear floor. Under it we stay with her while she finds the door
// and opens it. We are with the two in the lock, go down with them into the hall (that part is in glass-way-in.mjs), stand beside her when she takes a plate, draw back from her across the whole hall into a cleft on its other side, and rise
// again to the two and after the pods. It begins and ends in the pictures of the library.
// Metres. The middle of the clear floor is 0, x is to the right, y up and z ahead.
import { ground } from '../crater-shape.mjs';
import { line, said, shot } from './first-word-times.mjs';
import { caseAt, firstRecord } from './glass-measures.mjs';
import { glide, smoothly } from './glass-curves.mjs';
import { begins, levelAxes, scenes } from './glass-scenes.mjs';
import { doorCamera } from './glass-door.mjs';
import { besideHer } from './glass-shelf.mjs';
import { acrossTheHall, besideThem, visit } from './glass-way-across.mjs';
import { wayIn } from './glass-way-in.mjs';

export { smoothly, visit };
const degrees = Math.PI/180, plus = (a, b, k = 1) => a.map((v, i) => v+k*b[i]), unit = v => v.map(x => x/Math.hypot(...v));
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
/** The focal length for a picture 1600 wide: near the two people, and in the hall, which is too large for that lens. */
export const focal = 940;
const focalInTheHall = 780;

// --- Where it is in the crater ------------------------------------------------------------------------------------------------
/** The middle of the clear floor in the crater, in its kilometres: on the axis of the avenue on which the pods come, in the one place without monoliths. We look down that avenue. */
const site = [-5.475, ground(-5.475, 7.2), 7.2];
/** A place or a way of the glass archive as the crater has it. Its z comes towards us. */
export const inCrater = ([x, y, z]) => [site[0]+x/1000, site[1]+y/1000, site[2]-z/1000];
const wayInCrater = ([x, y, z]) => [x, y, -z];

// --- Curves -------------------------------------------------------------------------------------------------------------------
// From hundreds of metres to a hand's width the way is measured by its size: far away in shares of the distance, near by in metres.
const near = 1.5, asSize = v => Math.asinh(v/near), asLength = v => near*Math.sinh(v);

// --- Looking ------------------------------------------------------------------------------------------------------------------
/** The axes right, up and ahead of a camera that looks RISES degrees up and then ASIDE degrees to the right. Straight up the picture has its upper edge towards us, and whoever kneels over us stands upright in it. */
function axesFor(aside, rises) {
  const [ca, sa, cr, sr] = [aside, rises].flatMap(a => [Math.cos(a*degrees), Math.sin(a*degrees)]);
  return [[ca, -sa*sr, -sa*cr], [0, cr, -sr], [sa, ca*sr, ca*cr]];
}
/** How a camera at EYE has to look, in degrees to the right and up, so that it sees POINT at the place [x, y] of the picture. */
function lookFor(eye, point, [x, y]) {
  const way = unit(plus(point, eye, -1)), [right, above, deep] = unit([x-800, 450-y, focal]), aside = Math.asin(Math.max(-1, Math.min(1, way[0]/Math.hypot(right, deep))))-Math.atan2(right, deep), ahead = deep*Math.cos(aside)-right*Math.sin(aside);
  return [aside, Math.atan2(way[1], way[2])-Math.atan2(above, ahead)].map(a => a/degrees);
}
/** Where a POINT stands on the picture, 1600 by 900 from the upper left, and how far ahead of us it is. */
export function onPicture({ from, look, focal }, point) {
  const d = plus(point, from, -1), [right, up, ahead] = [0, 3, 6].map(i => d[0]*look[i]+d[1]*look[i+1]+d[2]*look[i+2]);
  return { at:[800+focal*right/ahead, 450-focal*up/ahead], ahead };
}

// --- The way ------------------------------------------------------------------------------------------------------------------
const called = said('That was one fifty-seven'), leaves = shot('18-the-last-burst').from;
/** The words on which her discovery hangs, in seconds after the shot begins: her lamp's light falls into the glass a second before she can speak, then she speaks of one plate. */
export const moments = { light:line('found them').begins-begins-1, speaks:line('found them').begins-begins, plate:said('Each plate')-begins, silent:line('found them').begins+line('found them').lasts-begins };
const { light, plate } = moments;
const between = [.6, .9, -4.0], theGate = [-2.4, 1.6, -10], sheKneels = [.10, .50, .30], herFace = [.09, .51, .10], theWindow = [-.04, 0, .10], record = [firstRecord.at[0], -.04, firstRecord.at[1]], theCase = [caseAt[0], .22, caseAt[1]];
/** A place FAR metres from the two people, RISES degrees over them and AROUND degrees to the left of straight behind. */
const awayFrom = (far, rises, around) => plus(between, [-Math.sin(around*degrees)*Math.cos(rises*degrees), Math.sin(rises*degrees), -Math.cos(around*degrees)*Math.cos(rises*degrees)], far);
/** One mark of the way: so many seconds after the shot begins, where the camera is, and which POINT it sees at which place of the picture. */
const mark = (after, eye, point, place) => [begins+after, ...eye.map(asSize), ...lookFor(eye, point, place)];
const down = smoothly([
  // After the lamps of the two pods, which sink towards the one place where nothing stands, and down to the ground with them, so that the dust flies towards us and the stones of the library rise over the horizon.
  mark(-3.0, awayFrom(960, 26, 0), theGate, [800, 740]),
  mark(-1.95, awayFrom(610, 30, 0), theGate, [800, 660]),
  mark(-.95, awayFrom(330, 28.5, 1), theGate, [800, 560]),
  mark(0, awayFrom(165, 22.5, 2.5), theGate, [800, 500]),
  mark(.60, awayFrom(86, 16.0, 4), theGate, [800, 490]),
  mark(1.12, awayFrom(41, 9.8, 5), theGate, [796, 490]),
  // Low past the nose of the pod that stands on our side of the place, see glass-landing.mjs. Behind it the two kneel already, and she wipes the dust away. From here one sees her light go into the ground.
  mark(1.50, [-3.35, 3.70, -22.6], sheKneels, [800, 470]),
  mark(1.76, [-3.95, 3.05, -13.2], sheKneels, [822, 456]),
  mark(light-.90, [-1.75, 2.42, -7.2], sheKneels, [826, 462]),
  mark(light-.55, [-.20, .90, -2.55], sheKneels, [812, 424]),
  mark(light-.12, [-.15, .40, -1.10], theWindow, [800, 400]),
  // Down to the glass that she has wiped, so that one sees its surface and her light in it, and slowly through it. Her face is over us when she understands.
  mark(light+.18, [-.17, .245, -.74], theWindow, [800, 450]),
  mark(light+.55, [-.19, .135, -.42], theWindow, [800, 480]),
  // Flat, so that one sees the surface from above, its edge, and the surface from below. Then up to her.
  mark(light+.80, [-.20, .050, -.17], [.03, 0, .60], [800, 720]),
  mark(light+1.00, [-.21, -.020, -.07], [.03, 0, .60], [800, 770]),
  mark(light+1.46, [-.205, -.27, .035], herFace, [765, 400]),
  mark(light+1.80, [-.185, -.45, .09], herFace, [752, 400]),
  mark(plate+.50, [-.175, -.49, .10], herFace, [745, 402]),
  // Here we stay with her, and go over into the picture of the door that she finds, see glass-door.mjs.
  mark(scenes.door, [-.21, -.56, .06], herFace, [730, 396]),
], ['last']);

// --- In the glass ----------------------------------------------------------------------------------------------------------------
const { there } = visit;
/** In the lock, the small room of glass under the door. */
const inTheLock = smoothly([[scenes.lock, .80, -1.12, -.82, -38, 4], [scenes.dark, .74, -1.02, -.76, -36, 1]], ['first', 'last']);
/** From her across the hall and up to the case. */
const backAndUp = after => acrossTheHall(after, besideHer(after), { near:focal, hall:focalInTheHall });
const home = smoothly([
  // Near them, over the floor, with her face in the picture. A plate comes out of its frame and goes into the case.
  mark(there-.80, [-1.60, .22, -1.60], theCase, [952, 535]),
  mark(there+.38, besideThem, theCase, [958, 552]),
  mark(there+1.3, [-1.70, .42, -1.45], theCase, [965, 575]),
  // From here on we go around them very slowly.
  mark(called-begins-.6, [-1.76, .45, -1.345], theCase, [965, 582]),
  // The Captain calls. They look up, and we look up with them, just so far that their visors stay in the picture when the lamps of the pods come out of the stars. A little later the library goes on with our camera.
  [called+.75, ...[-1.785, .46, -1.305].map(asSize), 8.4, 2.5],
  [called+2, ...[-1.805, .465, -1.265].map(asSize), 9.6, 11.5],
  [called+3.3, ...[-1.83, .475, -1.22].map(asSize), 10.8, 20.5],
  [leaves-.5, ...[-1.845, .65, -1.195].map(asSize), 11.3, 24.6],
  [leaves, ...[-1.85, .76, -1.18].map(asSize), 11.5, 26.6],
  [leaves+.25, ...[-1.83, 1.56, -1.17].map(asSize), 11.4, 27.8],
  [leaves+.5, ...[-1.74, 5.4, -1.12].map(asSize), 11, 29.6],
  [leaves+.8, ...[-1.4, 22, -.9].map(asSize), 10, 32.4],
  [leaves+1.35, 0, asSize(150), 0, 8, 37],
], ['first']);
/** One of the two curves through marks as a camera. */
const alongMarks = curve => time => { const [x, y, z, aside, rises] = curve(time); return { from:[x, y, z].map(asLength), axes:axesFor(aside, rises), focal }; };
/** The axes a SHARE of the way from ONE to OTHER, by the shortest turn between them. */
function turnedTowards(one, other, share) {
  const m = [0, 1, 2].map(i => [0, 1, 2].map(k => one.reduce((sum, axis, n) => sum+other[n][i]*axis[k], 0))), angle = Math.acos(Math.max(-1, Math.min(1, (m[0][0]+m[1][1]+m[2][2]-1)/2)));
  if (angle < 1e-6) return other;
  const around = [m[2][1]-m[1][2], m[0][2]-m[2][0], m[1][0]-m[0][1]].map(v => v/(2*Math.sin(angle))), c = Math.cos(share*angle), s = Math.sin(share*angle);
  return one.map(axis => { const beside = cross(around, axis), along = around.reduce((sum, v, i) => sum+v*axis[i], 0); return axis.map((v, i) => c*v+s*beside[i]+(1-c)*along*around[i]); });
}
/** From one camera into another one that goes nearly the same way, so that nobody feels where the one ends. */
const into = (one, other, share) => share <= 0 ? one : share >= 1 ? other : { from:one.from.map((v, i) => v+(other.from[i]-v)*share), axes:turnedTowards(one.axes, other.axes, share), focal:one.focal+(other.focal-one.focal)*share };
const axesOf = ({ from, look, focal }) => ({ from, axes:[0, 3, 6].map(i => look.slice(i, i+3)), focal });
/** The camera of the scene in which a second lies. There are cuts that nobody sees: her lamp blinds us before the lock, its floor opens into the black, and when the two have come up it is dark for a moment, until we are at the case. */
const cuts = [scenes.lock, scenes.dark, scenes.plate];
function sceneCamera(time, scene = cuts.filter(at => time-begins >= at).length) {
  const after = time-begins;
  if (scene === 0) return into(alongMarks(down)(time), axesOf(doorCamera(Math.max(time, begins+scenes.door))), glide(after, scenes.door-5.4, scenes.door+1.4, 2.4, 2.2));
  if (scene === 1) { const [x, y, z, heading, rises] = inTheLock(after); return { from:[x, y, z], axes:levelAxes(heading, rises), focal:focalInTheHall }; }
  if (after < scenes.plate) return axesOf(wayIn(time));
  return after < there-.60 ? backAndUp(after) : alongMarks(home)(time);
}
const asView = ({ from, axes, focal }) => ({ from, look:axes.flat(), focal });
/** Where we are and how we look at a second of the film: { from, look, focal } as viewFrom of orbit-camera.mjs has it. */
export const cameraAt = time => asView(sceneCamera(time));
/** The same a moment LATER, for what is blurred by our own way. It never looks past a cut. */
export function soonAt(time, later = 1/60) {
  const scene = at => cuts.filter(cut => at-begins >= cut).length;
  if (scene(time) === scene(time+later)) return cameraAt(time+later);
  const [now, before] = [cameraAt(time), cameraAt(time-later)];
  return { ...now, from:now.from.map((v, i) => 2*v-before.from[i]) };
}
/** The same camera for the painter of the library, in kilometres of the crater. Its last axis looks back. */
export function cameraInCrater({ from, look }) {
  const [right, upwards, ahead] = [0, 3, 6].map(i => wayInCrater(look.slice(i, i+3)));
  return { eye:inCrater(from), look:[...right, ...upwards, ...ahead.map(v => -v)], focal };
}
/** How fast the camera moves, in metres a second, how high it is over the ground, and how many degrees it looks up. */
export function motionAt(time) {
  const step = 1/240, { from, look } = cameraAt(time);
  return { speed:plus(soonAt(time, step).from, from, -1).map(v => v/step), height:from[1], tilt:Math.asin(Math.max(-1, Math.min(1, look[7])))/degrees };
}

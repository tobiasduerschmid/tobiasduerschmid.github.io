// The way of the camera through the archive, with what is sharp in it. Seconds AFTER the first of these shots begins; metres and axes as in glass-measures.mjs, see archive-staging.mjs for three.js.
//
// It is as few ways as possible, and each of them is one curve. Cuts are only where we look at somebody or come to another place: from her glove to under the glass, to the door, into the lock (in the glare of her lamp), under the opening floor, to
// her face in the dark, to her when she speaks, over her shoulder into the deep, to the two in the dark cleft, to the plate, to both their faces, to the great picture again, and from the window home to the case.
import { bothAt, headOf, herHead, inTheCleft, inTheDark, inTheFlight, inTheMoonlight, theTwo } from './archive-calm.mjs';
import { around, beside, byHand, holding, looking, over, upright } from './archive-cameras.mjs';
import { bothCamera, faceCamera, speaksCamera } from './archive-face-camera.mjs';
import { sharpAt } from './archive-focus.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { glide, smoothly } from './glass-curves.mjs';
import { doorCamera } from './glass-door.mjs';
import { farewellCamera, risesAgain } from './glass-farewell.mjs';
import { hangs } from './glass-lock-measures.mjs';
import { moments } from './glass-light-steps.mjs';
import { lockCamera } from './glass-lock.mjs';
import { cameraAt as wayBefore } from './glass-path.mjs';
import { archive, begins, herBay, inBay, levelAxes, when } from './glass-scenes.mjs';
import { cross, dot, long, mixed, plus, unit } from './glass-vectors.mjs';
import { bayAt } from './hall-measures.mjs';

const degrees = Math.PI/180, { found, door, lock, dark, lampsDown, herFace, flies, together, moonlit, parts, again, drawsBack, stands, speaks, leaves, dimsAgain, swims, atShelf, half, answers, faces, writes, goes, home } = when;

// --- The glove on the dust, and from below ----------------------------------------------------------------------------------------------
/** Close to the ground, before her glove, while it wipes the dust away. Then a cut on this movement: from below, through the glass, we see the same glove, her lamp and her face, and stay with her until she looks for the door. We look along the panes, so that they and she stand upright in the picture. */
const byTheGlove = smoothly([[archive.from-begins, -.44, .34, -.52, -.09, .02, .15], [found, -.33, .29, -.44, -.11, .01, .20]], ['last']), fromBelow = after => { const aside = -.04+.05*(after-found); return looking([aside, -.90+.033*(after-found), -.14], [aside, .42, .10], 1000); };
function finding(after) {
  if (after >= found) return fromBelow(after);
  const [x, y, z, ...to] = byTheGlove(after);
  return looking([x, y, z], to, 1060);
}

// --- Into the dark -------------------------------------------------------------------------------------------------------------------------
const inTheLock = after => { const { from, ...view } = lockCamera(begins+after); return { ...view, from:plus(from, [0, -hangs, 0]) }; };
/**
 * The floor of the lock opens, and we are in the hall under it, nearly in its middle, and look straight up through the opening: a bright round in the black, and in it the soles of their boots, legs, bodies. They sink towards us, one on our left and one on our
 * right, and we give way before them, until both are whole in our picture and the room of glass hangs over them like a lantern. Our place as an angle of the hall, how far from its middle and how high; the place that we look at is SHARE of the way from
 * the opening to the middle of their heads; and where that place stands in our picture, and the lens.
 */
const underTheOpening = smoothly([
  [dark, 44, .50, -10.2, 0, 0, 0, 1420], [dark+.9, 44, .85, -10.25, .12, 0, 0, 1420], [dark+1.8, 45, 1.70, -10.1, .52, 0, 25, 1400], [dark+2.7, 47, 2.70, -9.7, .86, 0, 45, 1370], [lampsDown+.2, 51, 3.85, -8.9, 1, 0, 60, 1330],
  [lampsDown+1.4, 55, 4.45, -8.5, 1, 0, 70, 1300], [herFace, 64, 4.75, -8.25, 1, 0, 90, 1290],
]);
function withThemInTheDark(after) {
  const [angle, away, high, share, x, y, focal] = underTheOpening(after), from = [away*Math.cos(angle*degrees), high, away*Math.sin(angle*degrees)];
  return { from, focal, look:holding(mixed([0, -hangs, 0], inTheDark(after), Math.min(1, Math.max(0, share))), [x, y], { from, focal, tilt:0 }) };
}
/** The floor opens with a cut, and our camera rests there as it has rested in the lock. Then it begins to go with them. */
function intoTheDark(after) {
  const moves = soft(after, dark+.25, dark+1.5);
  return moves < 1 ? over(withThemInTheDark(dark), withThemInTheDark(after), moves) : withThemInTheDark(after);
}

// --- Her face, the two in flight, the whole hall ------------------------------------------------------------------------------------------
/**
 * With them in flight. Their hands meet in the middle of our picture, against the bright window, and hold. While they turn around each other and the gold drains out of the hall we come near, and stand nearly still while she says it. Then the second gold,
 * which is his.
 */
const besideThem = smoothly([
  [flies, 112, -34, 2.7, 0, 60, 1120], [flies+2.6, 124, -37, 3.0, 0, 90, 1140], [together, 133, -38, 3.0, 0, 110, 1150], [together+2, 137, -38, 2.95, 0, 105, 1160], [moonlit, 146, -38, 2.10, 0, 75, 1340], [moonlit+.9, 148, -38, 1.82, 0, 65, 1390],
  [parts, 150, -38.3, 1.86, -35, 85, 1340], [again+.3, 151, -38.5, 2.10, -85, 115, 1290], [drawsBack+.4, 153, -38, 2.31, -80, 115, 1280], [stands, 172, -36, 4.2, 0, 0, 1000],
]);
const inFlight = after => beside(inTheFlight(after), besideThem(after));
/** Beside the shaft, before the wall: from here one sees all of it, from the eye of the vault down to the wall that burns. We float there and drift on, a hand's breadth a second, up and to the side, so the arches near us go by before the far wall. */
const place = (bay, away, high) => [away*Math.cos(bayAt(bay)), high, away*Math.sin(bayAt(bay))], besideTheShaft = after => {
  const since = after < half ? after-stands : after-writes;
  return looking(place(6.5+.007*since, 18.6-.03*since, -20+.10*since), place(5.23, 12.5, -12.4), 450/Math.tan(33*degrees));
};
const turnsToHim = flies-2, leavesFace = flies+.2;
let last;
/** Her face while she turns to him. We go on with her, but do not swing around with her head: we stay near and calm, and in her visor the whole burning hall goes by. */
function fromHerFace(after) {
  last ??= { view:faceCamera(turnsToHim), head:headOf(turnsToHim) };
  return over(faceCamera(after), { ...last.view, from:plus(plus(headOf(after), last.head, -1), last.view.from) }, soft(after, turnsToHim, turnsToHim+1.3));
}
/** From her face to the two, with them, and back from them until one sees all of the hall. */
function withThem(after) {
  const share = glide(after, leavesFace, together+.4, 1.3, 1.3), back = glide(after, drawsBack, stands, 3, 3), flying = inFlight(after);
  return back > 0 ? around(flying, besideTheShaft(after), theTwo(after), theTwo(after), back) : around(fromHerFace(after), flying, headOf(after), inTheFlight(after), share);
}

// --- Over her shoulder, and down along the wall ---------------------------------------------------------------------------------------------
/** The middle of the well, so deep that the rings around it are the last ones that one sees. */
const theDeep = [0, -130, 0];
/** What she sees: where the middle of all rings stands in our picture, how far we are from her head, where that stands, and the lens. Her helmet is large and soft at the left edge, and slowly we drift past it. The light of the star goes across the picture. */
const overHer = smoothly([[leaves, 190, -100, .98, -640, -110, 800], [leaves+2, 190, -115, .90, -740, -90, 800], [leaves+4, 200, -170, 1.3, -780, 60, 800]]);
/** Where the top of our picture points while we look straight down: along the wall that we are going to follow. */
const alongTheRim = levelAxes(-7, 0)[2];
function overHerShoulder(after) {
  const [x, y, away, herX, herY, focal] = overHer(after), head = herHead(after);
  let from = head, right, up, ahead = unit(plus(theDeep, from, -1));
  for (let i = 0; i < 12; i++) {
    right = unit(cross(alongTheRim, ahead));
    up = cross(ahead, right);
    from = plus(head, unit(plus(plus(ahead, right, herX/focal), up, herY/focal)), -away);
    ahead = unit(plus(plus(unit(plus(theDeep, from, -1)), right, -x/focal), up, -y/focal));
  }
  return { from, look:upright([...right, ...up, ...ahead]), focal };
}
/**
 * Then she tips over, passes close by us on the left and dives after him, and we go after her, never farther away than two bodies: our place in the hall, the heading and the rise of our look, and the lens. The wall that burns goes by while the gold leaves it, and
 * before the two the cleft opens, blue and dark.
 */
const afterHer = smoothly([
  [leaves, -12.70, -11.40, 2.00, -7, -84, 800], [leaves+1.6, -12.55, -11.59, 2.38, 12.2, -77.3, 800], [leaves+2.4, -12.57, -11.66, 2.21, -4.2, -74.5, 805], [leaves+3.2, -12.77, -11.83, 2.03, -17.5, -69.2, 810], [leaves+4, -13.22, -12.18, 1.87, -21.8, -62, 815],
  [leaves+4.8, -13.87, -12.84, 1.81, -19.4, -53.9, 820], [leaves+5.8, -14.40, -13.37, 2.22, -20.6, -48.2, 830], [swims, -15.30, -14.23, 3.23, -15.8, -46.5, 840],
]);
function intoTheDeep(after) {
  const [x, y, z, heading, rises, focal] = afterHer(after);
  return over(overHerShoulder(after), { from:[x, y, z], look:levelAxes(heading, rises).flat(), focal }, glide(after, leaves+.7, leaves+3.68, 1.7, 1.24));
}

// --- In the cleft, at the shelf, through the plate -------------------------------------------------------------------------------------------
/** A place or a way in her cleft: to the right, high, and ahead, out into the hall. */
const inHers = place => inBay(herBay, place), outOfIt = place => dot(place, inHers([0, 0, 1]));
/**
 * They swim towards us along the shelves, out into the hall, just like the builders on the monoliths. We glide before them, close to the shelves on the other side and a little under them, so that one sees both from the side: the long line of each body, the
 * stroke of the arms, and both faces. How far we are from the middle of the cleft, how far under their heads, how far before them, where the place behind their heads stands in the picture, and the lens.
 */
const besideTheSwim = smoothly([[swims, 1.15, -.40, 2.3, -110, 10, 1000], [swims+1.6, 1.15, -.36, 1.9, -190, 10, 1000], [atShelf-3.2, 1.15, -.36, 1.9, -190, 10, 1000], [atShelf-1.6, 1.06, -.22, 2.55, -45, 12, 1005], [atShelf, 1.15, -.65, 3.04, 65, 15, 1270], [atShelf+1.6, 1.25, -.30, 2.2, 0, 20, 1040], [half, 1.25, -.30, 2.2, 0, 20, 1040]]);
function beforeThem(after) {
  const [aside, under, before, x, y, focal] = besideTheSwim(after), heads = inTheCleft(after), from = inHers([aside, heads[1]+under, outOfIt(heads)+before]);
  return { from, focal, look:holding(plus(heads, inHers([0, -.15, -.5])), [x, y], { from, focal, tilt:0 }) };
}
/**
 * Before the two in the mouth of her cleft, as somebody has it who looks out of it: to the right, up and ahead, first our place, then the one that we look at, and the lens. The star shines through her plate on her, and we go round her on one side, until one sees the sign in the glass and its light on her cheek beside each other. When she
 * holds her hand into the light we go back until both are in the picture. And when he has seen that the shelves outside write and says so, a good part of them already stands in the picture. The star reaches only those on our left, and from the middle of the
 * cleft they are a thin strip. So we glide round to the right as we go back, until the burning wall stands left of the middle, with its rays going up over us, and the two are small beside it.
 */
const beforeTheTwo = smoothly([
  [half-4.2, -.35, -17.900, -19.900, -.980, -18.030, -21.60, 1120], [half-2.4, -.62, -17.860, -20.130, -1.080, -18.040, -21.55, 1240], [half-1.55, -.60, -17.830, -20.210, -.960, -18.030, -21.56, 1290], [half-.6, -.230, -17.715, -20.540, -.300, -17.900, -21.69, 1480],
  [half+.3, .030, -17.700, -20.760, .080, -17.812, -21.73, 1650], [half+2.4, -.180, -17.945, -20.950, .115, -17.825, -21.75, 1500],
  [moments.shifts-.2, -.180, -17.945, -20.970, .145, -17.845, -21.75, 1500], [moments.inHerPalm-.3, -.170, -18.050, -20.580, .090, -17.985, -21.60, 1450], [moments.moves-.6, -.170, -18.050, -20.580, .090, -17.985, -21.60, 1450],
  [moments.onHim, -.159, -17.836, -20.131, -.042, -17.915, -21.74, 1640], [moments.sees-.05, -.049, -17.840, -19.709, .201, -17.860, -21.70, 1430],
  [moments.sees+.45, .106, -17.876, -19.076, .538, -17.780, -21.65, 1100], [moments.sees+1.05, -.103, -17.958, -18.426, .633, -17.620, -21.55, 940], [moments.sees+1.85, -.588, -18.163, -17.807, .658, -17.400, -21.40, 920], [faces-1.14, -.923, -18.384, -17.344, .942, -17.260, -21.30, 965],
  [faces, -1.400, -18.520, -16.550, 1.070, -17.200, -21.20, 1000],
]);
function inTheLight(after) {
  const place = beforeTheTwo(after);
  return looking(inHers(place.slice(0, 3)), inHers(place.slice(3, 6)), place[6]);
}

// --- And up again ------------------------------------------------------------------------------------------------------------------------------
/** With the two on their way up, on the side from which we come: so near that one sees how they swim, and a face. The window grows behind them, and at last they go over us towards it, and through it one sees home. */
const nearThemUp = smoothly([[goes, -146, -16, 5.4, 40, -20, 960], [goes+2.6, -136, -20, 4.2, 20, -20, 1000], [goes+4.8, -124, -37, 3.6, 0, -10, 980], [goes+6.8, -108, -57, 3.1, 0, 40, 940], [home, -100, -70, 3.0, 0, 150, 930]]);
/** The same VIEW with its horizon turned by so many DEGREES, against the clock. */
function rolled({ look, ...view }, turned) {
  const [c, s] = [Math.cos(turned*degrees), Math.sin(turned*degrees)], right = look.slice(0, 3), up = look.slice(3, 6);
  return { ...view, look:[...plus(right.map(v => c*v), up, s), ...plus(up.map(v => c*v), right, -s), ...look.slice(6)] };
}
/**
 * Low before the wall that burns, close to it: on the left its shelves, over the depth of the hall the vault, and between them the haze. So one sees that these plates throw the great word up there. We rise a little all the time. When it has been read, we rise and draw
 * back, in one move, until the whole hall is there with the shaft and the window.
 */
function belowTheWord(after) {
  const since = after-writes, near = rolled(looking([-17.6, -21+.07*since, 2.6-.03*since], [-15.3, -12.3, 9.2], 715), -20);
  return over(near, besideTheShaft(after), glide(after, writes+2.3, writes+5.4, 1.4, 1.4));
}
/** Then we leave that place, slowly at first, and with the end of the gold we glide through the dark hall up to the two, on one curve. */
function upToThem(after) {
  const heads = inTheMoonlight(after), share = glide(after, goes-0.8, goes+4.9, 2.4, 2.4);
  return over(belowTheWord(after), beside(heads, nearThemUp(after)), share);
}

// --- All of it --------------------------------------------------------------------------------------------------------------
function wayAt(after) {
  if (after < door) return finding(after);
  if (after < lock) return doorCamera(begins+after);
  if (after < dark) return inTheLock(after);
  if (after < herFace) return intoTheDark(after);
  if (after < turnsToHim) return faceCamera(after);
  if (after < speaks) return withThem(after);
  if (after < leaves) return speaksCamera(after);
  if (after < swims) return intoTheDeep(after);
  if (after < faces) {
    // We go nearer onto her hand, the plate and her face while she draws it out, and then with the plate round her, until it no longer stands before her face.
    return over(beforeThem(after), inTheLight(after), soft(after, half-4.6, half-2.4));
  }
  if (after < writes) return bothCamera(after);
  if (after < home) return upToThem(after);
  // Half an hour is over, and we are beside the case on the clear floor.
  const byTheCase = farewellCamera(after, bothAt(after));
  return { ...over(byTheCase, wayBefore(begins+after), risesAgain(after)), focus:byTheCase.focus, aperture:byTheCase.aperture };
}
/** Our camera: { from, look, focal, focus, aperture }. */
export function cameraAt(after) {
  const way = wayAt(after), near = long(plus(way.from, headOf(after), -1));
  // One sees the hand that guides it only near somebody. In the great picture every fine line would tremble by it, and at the end our way goes on into the next scene.
  const view = byHand(way, after, Math.min(1, 2.2/near)*(1-risesAgain(after))), [focus, aperture] = sharpAt(after, view);
  return { ...view, focus, aperture };
}

// The way of the camera through the archive, with what is sharp in it. Seconds AFTER the first of these shots begins; metres and axes as in glass-measures.mjs, see archive-staging.mjs for three.js.
//
// It is as few ways as possible, and each of them is one curve. Cuts are only where we look at somebody or come to another place: from her glove to under the glass, to the door, into the lock (in the glare of her lamp), under the opening floor, to
// her face in the dark, to her when she speaks, over her shoulder into the deep, to the two in the dark cleft, to the plate, to both their faces, to the great picture again, and from the window home to the case.
import { bothAt, headOf, herHead, inTheCleft, inTheDark, inTheFlight, inTheMoonlight, theTwo } from './archive-calm.mjs';
import { stagedAt } from './archive-staging.mjs';
import { around, beside, byHand, holding, looking, over, upright } from './archive-cameras.mjs';
import { bothCamera, faceCamera, speaksCamera } from './archive-face-camera.mjs';
import { helmetCamera } from './archive-helmet-camera.mjs';
import { sharpAt } from './archive-focus.mjs';
import { gatheringCamera, returnCamera } from './archive-gather-camera.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { glide, smoothly } from './glass-curves.mjs';
import { doorCamera } from './glass-door.mjs';
import { farewellCamera, risesAgain } from './glass-farewell.mjs';
import { hangs } from './glass-lock-measures.mjs';
import { moments } from './glass-light-steps.mjs';
import { lockCamera } from './glass-lock.mjs';
import { cameraAt as wayBefore } from './glass-path.mjs';
import { archive, begins, herBay, inBay, inHelmet, levelAxes, onDescent, onReturn, when } from './glass-scenes.mjs';
import { cross, dot, long, mixed, plus, unit } from './glass-vectors.mjs';
import { bayAt } from './hall-measures.mjs';

const degrees = Math.PI/180, { found, door, lock, dark, lampsDown, herFace, flies, together, moonlit, parts, again, drawsBack, stands, speaks, leaves, dimsAgain, swims, atShelf, half, answers, faces, writes, goes, home } = when;

// --- The glove on the dust, and from below ----------------------------------------------------------------------------------------------
/** Close to the ground, before her glove, while it wipes the dust away. Then a cut on this movement: from below, through the glass, we see the same glove, her lamp and her face, and stay with her until she looks for the door. We look along the panes, so that they and she stand upright in the picture. */
const byTheGlove = smoothly([[archive.from-begins, -.44, .34, -.52, -.09, .02, .15], [found, -.33, .29, -.44, -.11, .01, .20]], ['last']);
function fromBelow(after) {
  const t = after-found;
  const aside = -.128+.038*t;
  return looking([aside, -.88+.022*t, -.14], [aside+.016, .42, .067], 1205);
}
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
  return looking(place(6.5+.007*since, 18.6-.03*since, -20+.10*since), place(5.23, 12.5, -11.12), 450/Math.tan(36.5*degrees));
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
  if (back > 0) return around(flying, besideTheShaft(after), theTwo(after), theTwo(after), back);
  // Give the shielding hand room to cross the lens before it reaches for him.
  const view = around(fromHerFace(after), flying, headOf(after), inTheFlight(after), share);
  const away = .202*soft(after, flies-1.48, flies+.46)*(1-soft(after, flies+.46, flies+2.78));
  return { ...view, from:plus(view.from, view.look.slice(6), -away) };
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
  const view = over(overHerShoulder(after), { from:[x, y, z], look:levelAxes(heading, rises).flat(), focal }, glide(after, leaves+.7, leaves+3.68, 1.7, 1.24));
  // Bank around the nearer swimmer, keeping the far swimmer in the shaft
  // of gold as she passes below him. Keep the horizon continuous at nadir.
  const bank = soft(after, leaves+1.85, leaves+3.88)*(1-soft(after, leaves+4.1, leaves+6.58));
  const wide = soft(after, leaves+1.55, leaves+3.12);
  const up = view.look.slice(3, 6), ahead = view.look.slice(6), high = 1.91*bank;
  const from = plus(plus(view.from, up, high), ahead, -.49*wide);
  const look = upright([...view.look.slice(0, 6), ...plus(ahead, up, -high/3.96)]);
  return { from, look, focal:view.focal*(1-.063*wide) };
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
  [half-4.2, -.35, -17.900, -19.900, -.980, -18.030, -21.60, 1120], [half-2.4, -.62, -17.860, -20.130, -1.080, -18.040, -21.55, 1240], [half-1.55, -.60, -17.860, -20.150, -.960, -18.060, -21.56, 1230],
  // Look down the edge as the second glove takes the weight, before rising with it into the light.
  [half-1.06, -.48, -17.82, -20.04, -.72, -18.11, -21.62, 1210], [half-.55, -.215, -17.78, -20.11, -.275, -18.18, -21.65, 1200],
  [half-.24, -.050, -17.78, -20.19, -.065, -18.045, -21.70, 1270], [half+.23, .051, -17.83, -20.47, .115, -17.836, -21.73, 1450],
  [half+1.36, -.080, -17.980, -20.804, .197, -17.81, -21.75, 1380], [half+2.4, -.180, -18.044, -20.848, .276, -17.815, -21.75, 1370],
  [moments.shifts-.2, -.19, -18.043, -20.850, .252, -17.835, -21.75, 1370], [moments.inHerPalm-.3, -.205, -18.163, -20.443, .125, -17.985, -21.60, 1440], [moments.moves-.6, -.205, -18.170, -20.45, .127, -17.985, -21.60, 1440],
  // Let the pointing gesture lead a gradual pullback. Keep both
  // figures in the frame as the gold spreads along the left wall.
  [moments.onHim, -.196, -17.972, -20.183, -.042, -18.035, -21.74, 1570],
  [moments.sees-.05, -.214, -17.938, -19.741, .124, -17.993, -21.70, 1400],
  [moments.sees+.45, -.273, -17.913, -19.272, .313, -17.837, -21.65, 1250],
  [moments.sees+1.05, -.408, -17.995, -18.714, .518, -17.642, -21.55, 1090],
  [moments.sees+1.85, -.637, -18.163, -18.02, .689, -17.400, -21.40, 967],
  [faces-1.14, -.923, -18.384, -17.344, .942, -17.260, -21.30, 965],
  [faces, -1.400, -18.520, -16.550, 1.070, -17.200, -21.20, 1000],
]);
function inTheLight(after) {
  const place = beforeTheTwo(after);
  // Widen as he coasts into profile. Leave the projected word clear
  // of the rim, then follow it from her cheek to her palm.
  const u = soft(after, half-1.12, moments.beside-.43)*(1-soft(after, moments.shifts-.94, moments.moves-.49));
  const from = plus(place.slice(0, 3), [.17, -.065, .615], u);
  const aim = plus(place.slice(3, 6), [-.261, -.042, .084], u);
  return looking(inHers(from), inHers(aim), place[6]-78*u);
}

// --- And up again ------------------------------------------------------------------------------------------------------------------------------
/** With the two on their way up, on the side from which we come: so near that one sees how they swim, and a face. The window grows behind them, and at last they go over us towards it, and through it one sees home. */
const nearThemUp = smoothly([
  [goes, -146, -16, 5.4, 40, -20, 960], [goes+2.6, -136, -20, 4.2, 20, -20, 1000],
  [goes+4.8, -122, -33, 3.94, -51, 151, 924], [goes+6.8, -118, -41, 4.06, -45, 131, 864],
  [home, -122, -54, 3.48, -5, 22, 856],
]);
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
  if (after < home) return beside(inTheMoonlight(after), nearThemUp(after));
  // Half an hour is over, and we are beside the case on the clear floor.
  const byTheCase = farewellCamera(after, bothAt(after));
  return { ...over(byTheCase, wayBefore(begins+after), risesAgain(after)), focus:byTheCase.focus, aperture:byTheCase.aperture };
}
// Cut across the raised hand. We see the same movement over Malik's
// shoulder, and his helmet gives way to her outstretched glove.
function behindHim(after) {
  const [her, him] = stagedAt(after).people.map(({ pose }) => pose.trunk.slice(6));
  const ease = soft(after, onDescent.shoulder-.35, onDescent.offered+.42);
  const from = plus(him, [.96-.11*ease, .37-.43*ease, -.33+.06*ease]);
  const target = plus(mixed(her, him, .18+.13*ease), [0, -.12-.15*ease, .035]);
  return { ...looking(from, target, 1480-160*ease), focus:long(plus(her, from, -1))-.26*ease, aperture:.64 };
}

// Hold the full sentence and the silence after it from the gallery.
function gallery(after) {
  const t = after-onDescent.hall;
  return { ...looking([-14.14-.063*t, -8.16+.01*t, 6.36], [0, -9.55, -1.44], 584), focus:11, aperture:.065 };
}

/** Our camera: { from, look, focal, focus, aperture }. */
export function cameraAt(after) {
  if (after >= onDescent.shoulder && after < onDescent.offered) return behindHim(after);
  if (after >= onDescent.hall && after < onDescent.light) return gallery(after);
  if (inHelmet(after)) return helmetCamera(after, stagedAt(after).people[0].pose);
  if (after >= when.gathers && after < when.crosses) return gatheringCamera(after);
  if (after >= when.crosses && after < onReturn.lock) return returnCamera(after);
  const way = wayAt(after), near = long(plus(way.from, headOf(after), -1));
  // One sees the hand that guides it only near somebody. In the great picture every fine line would tremble by it, and at the end our way goes on into the next scene.
  const view = byHand(way, after, Math.min(1, 2.2/near)*(1-risesAgain(after))), [focus, aperture] = sharpAt(after, view);
  return { ...view, focus, aperture };
}

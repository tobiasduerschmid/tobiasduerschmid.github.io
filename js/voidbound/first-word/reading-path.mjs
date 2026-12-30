import { curve, looking, mixed, soft, towards } from './library-cameras.mjs';
import { back, face, middleOf, onBack, onWall } from './library-valley-places.mjs';
import { ends, said, shot } from './first-word-times.mjs';
import { insideCamera } from './inside-path.mjs';

// The one camera of take 3, from the lesson to the crater. It reads the wall like a line of writing: it travels, rests before what there is to compare, and travels on. All shots of the
// take ask the same path, so nobody sees where one of them ends. A rig is a list: where the camera stands (x, y, z), its heading, how far it rises, both in degrees, and its focal length.

/** The lens for everything on the wall. It only changes on the way back over the whole crater. */
const lens = 1240, degrees = Math.PI/180;
/** How far away the camera stands when HIGH kilometres of the wall fill the picture from its lower to its upper edge. */
const awayFor = high => high*lens/900;
/** Before the wall: the place [along, up] stands in the middle of the picture, of which HIGH kilometres are seen. TURNED looks to the right. */
function before([along, up], high, turned = 0, rises = 0) {
  const away = awayFor(high), [, y, z] = onWall(along-away*Math.tan(turned*degrees), up-away*Math.tan(rises*degrees));
  return [face.x+away, y, z, 180+turned, rises, lens];
}
/** The same behind it. The next district stands a little askew there and comes near, so nobody can stand farther away than 1.8 kilometres, except beside the end of the wall. */
function behind([along, up], high, turned = 0, rises = 0) {
  const away = awayFor(high), [, y, z] = onBack(along-away*Math.tan(turned*degrees), up-away*Math.tan(rises*degrees));
  return [back.x-away, y, z, turned, rises, lens];
}
/** Beside the end of the wall: ALONG it and UP, and so far before its face. */
function aroundTheEnd(along, up, before_, heading, rises = 0) {
  const [, y, z] = onWall(along, up);
  return [face.x+before_, y, z, heading, rises, lens];
}

/** From where the whole crater is seen at the end. We go back from the dark side, so it lies on the side from which we have read that. */
export const overCrater = [-31, 15.2, 17.5, -27, -17.5, 1050];
/** Backwards and up, over rows of monoliths. Every second the camera is farther away by the same factor, and it rises first, because stones stand behind it. */
function backAndUp(from, to, begins, arrives) {
  const [, up, along] = onBack(middleOf(2), 1.30), pivot = [back.x, up, along];
  const polar = rig => { const d = pivot.map((v, i) => rig[i]-v), far = Math.hypot(...d); return [Math.log(far), Math.asin(d[1]/far), Math.atan2(d[2], -d[0])]; };
  const [p, q] = [polar(from), polar(to)];
  return time => {
    const way = soft(time, begins, arrives), far = Math.exp(mixed(p[0], q[0], way)), high = mixed(p[1], q[1], soft(way, 0, .55)), round = mixed(p[2], q[2], way);
    return [pivot[0]-far*Math.cos(high)*Math.cos(round), pivot[1]+far*Math.sin(high), pivot[2]+far*Math.cos(high)*Math.sin(round), mixed(from[3], to[3], way), mixed(from[4], to[4], soft(way, 0, .75)), mixed(from[5], to[5], way)];
  };
}

/** The stops of the take, by what stands there. */
export const stops = {
  // The camera stands to the right and looks back a little, so that every monolith shows its blazing edge, and the next one, still dark, stands near the lens.
  lesson:before([1.62, .69], 1.50, -12), digits:before([3.92, .465], 1.02, -15), twelve:before([4.76, .475], 1.03, -15), being:before([5.66, .86], 1.66, -12), hands:before([5.85, 1.325], .56, -7),
  pair:before([7.10, .465], 1.02, -15), third:before([7.94, .40], .91, -14), light:before([7.41, 1.21], 1.42, -9), both:before([8.55, .82], 1.64, -15), alone:before([9.02, .52], 1.04, -14),
  corner:aroundTheEnd(10.02, .50, 1.06, 140, 1), 
  lamp:behind([middleOf(0)+.05, .36], .95, 18, 4), found:behind([middleOf(0)-.02, .72], 1.62, 18, 13), leaves:behind([middleOf(1)-.02, .70], 1.29, 15, 11), little:behind([middleOf(2)-.02, .60], 1.18, 13, 8),
  shining:behind([middleOf(2), .56], .92, 6, 3), corners:behind([middleOf(2), 1.27], .43, 3, 0),
};

/** The moves: when each begins and ends, and the marks on its way. A move begins with the word that causes it. */
function moves() {
  const s = stops, twelve = said('Then twelve'), hands = said('Look at their hands'), third = said('Then what’s this?'), where = said('Kite, where else'), found = said('Under a light'), nice = said('That’s a nice guess'), need = said('We need one that'), around = said('around the edge');
  const next = said('So the next picture'), climbs = said('Our own lamp'), there = said('There it is'), read = said('Kite, you can read'), away = said('The big one swims away'), alone = said('It’ll come back'), no = said('No, it isn’t'), corners = said('The corners!'), whole = said('It’s a dictionary');
  const go = (from, to, begins, arrives) => time => mixed(from, to, soft(time, begins, arrives));
  /** Through several rigs without a stop between them. */
  const through = marks => { const way = curve(marks.map(([second, rig]) => [second, ...rig])); return way; };
  return [
    [0, () => s.lesson],
    [ends('Numbers are something')-.35, (at => go(s.lesson, s.digits, at, at+2.6))(ends('Numbers are something')-.35)],
    [twelve-.55, go(s.digits, s.twelve, twelve-.55, twelve+1.15)],
    // First the whole being is there, and then the camera goes slowly to its hands and stays until one has counted.
    [hands-1.15, through([[hands-1.15, s.twelve], [hands+.35, s.being], [said('Twelve fingers')+.55, s.hands]])],
    [ends('That’s why they count')-.1, (at => go(s.hands, s.pair, at, at+2.5))(ends('That’s why they count')-.1)],
    [third-.3, go(s.pair, s.third, third-.3, third+1.7)],
    [where+.35, through([[where+.35, s.third], [where+1.55, before([7.98, .72], .66, -13)], [where+2.45, before([7.06, .80], .62, -11)], [found+.75, s.light]])],
    [nice-1.5, go(s.light, s.both, nice-1.5, nice+1.1)],
    [need-.15, go(s.both, s.alone, need-.15, need+2.5)],
    [around-.25, go(s.alone, s.corner, around-.25, around+2.9)],
    // Round the end of the wall. The narrow side passes close to us, and then we are where the star never shines.
    [next-1.5, through([[next-1.5, s.corner], [next+.4, aroundTheEnd(10.42, .48, .42, 113, 1)], [next+1.35, aroundTheEnd(10.42, .44, -.34, 82, 2)], [next+2.35, aroundTheEnd(10.05, .36, -1.02, 47, 3)], [next+3.6, s.lamp]])],
    // The camera goes up with the lamp, a little late, like somebody who looks after it.
    [climbs-.4, through([[climbs-.4, s.lamp], [there-1.2, behind([middleOf(0)+.05, .66], 1.0, 18, 11)], [there+.5, behind([middleOf(0)+.03, .84], 1.1, 18, 16)], [read+2.3, s.found]])],
    [away-1.5, go(s.found, s.leaves, away-1.5, away+1.0)],
    [alone-1.5, go(s.leaves, s.little, alone-1.5, alone+.9)],
    [no-.2, through([[no-.2, s.little], [no+2.6, s.shining]])],
    // From here to the small pictures the way goes through the glass, see throughTheGlass.
    [corners, () => s.corners],
    [whole+.35, backAndUp(s.corners, overCrater, whole+.35, ends('It’s a dictionary')+.05)],
  ];
}
let made;
/** Between these two rigs the camera is in the glass, or on its way there and back. */
function throughTheGlass() {
  const asRig = ([x, y, z, heading, rises, focal], second) => ({ second, place:[z-onBack(middleOf(2), 0)[2], y-face.foot, x-back.x], heading, rises, focal });
  return [asRig(stops.shining, said('No, it isn’t')+2.6), asRig(stops.corners, said('The corners!')+.1)];
}
let glass;
/** The rig at a TIME of the film. At a stop it drifts by a hair, like a camera on a long arm. */
function rigAt(time) {
  made ??= moves();
  return made.findLast(([begins]) => time >= begins)?.[1](time) ?? made[0][1](time);
}
/** The camera of a rig. */
export const rigged = ([x, y, z, heading, rises, focal]) => looking([x, y, z], towards(heading, rises), focal);
/** The camera of take 3 at a second of the film. */
export function readingCamera(time) {
  const sway = [.16*Math.sin(.23*time), .10*Math.sin(.31*time+1)];
  glass ??= throughTheGlass();
  if (time > glass[0].second && time < glass[1].second) return insideCamera(time, ...glass, sway);
  const [x, y, z, heading, rises, focal] = rigAt(time);
  return rigged([x, y, z, heading+sway[0], rises+sway[1], focal]);
}
/** A camera before the lower framed picture of one monolith. So high is what it sees, in kilometres. */
export const pictureHigh = .304;
export const pictureCamera = monolith => rigged(before([middleOf(monolith), .46], pictureHigh));
/** The camera of shot 04. First the whole row is there, with both beings. Then one move goes close along it, past the little one, which is far behind, to the big one, which waits. */
export function rowCamera(time) {
  const seen = ends('They’re swimming')-.5, finds = said('waiting for the little one'), { to } = shot('04-it-moves');
  way04 ??= curve([[seen, before([3.42, .84], 2.62, -5)], [finds-3.4, before([2.10, .66], 1.50, -7)], [finds+.7, before([4.90, .70], 1.46, -7)], [to+2, before([4.84, .70], 1.42, -7)]].map(([second, rig]) => [second, ...rig]));
  return rigged(way04(time));
}
let way04;
/** Whether that camera sees the side of the wall that the light reaches. While it changes over it stands beside the end of the wall and sees neither. In the glass it still belongs to the dark side. */
export const seesFront = ({ eye, inGlass }) => !inGlass && eye[0] > (face.x+back.x)/2;
/** The second at which the camera rests over the whole crater. */
export const overAll = () => Math.max(ends('It’s a dictionary')+.05, shot('13d-the-whole-crater').from);

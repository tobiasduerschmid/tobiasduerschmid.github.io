// When and where the parts of their way into the hall of glass are, for everybody who builds one of them. Metres, in the same places as glass-measures.mjs and hall-measures.mjs, and seconds after the first of these shots begins.
import { soft } from '../cold-plates-cameras.mjs';
import { ends, said, shot } from './first-word-times.mjs';
import { apparition, climb, cross, gather, inFilm, reopen, restored, rendezvous, riseBeat, riseTime } from './glass-edit.mjs';
import { bayAt } from './hall-measures.mjs';

const degrees = Math.PI/180;
/** The second of the film at which the first of these shots begins. */
export const begins = shot('17b-under-the-floor').from;
/** When each part of their way in begins: they find the door, stand in the lock, sink into the dark hall, the light comes, she takes a plate, and half an hour goes by. */
export const scenes = Object.fromEntries(Object.entries({ door:'17c-the-door', lock:'17d-the-lock', dark:'17e-into-the-dark', light:'17f-the-light-comes', plate:'17g-a-plate', half:'17h-half-an-hour' }).map(([name, of]) => [name, shot(of).from-begins]));

const { door, lock, dark, light, plate, half } = scenes, at = second => second-begins, called = at(said('That was one fifty-seven')), speaks = at(said('It goes down')), lampsDown = at(ends('lamp for a moment')+.08), end = at(shot('18-the-last-burst').from);
/**
 * Every moment of the archive once, by its name, in seconds after the first of these shots begins, as live/BREATHTAKING.md has them. Whoever builds a part takes his times from here, so that a change is one number in this file.
 * What hangs on a shot or on a word follows it by itself. The others hang on the music.
 */
export const when = {
  // The glove on the dust; from below we see her through the glass that it has wiped; the door; the lock, and the first note of the music with the gas.
  // The rush already lifts dust inside the chamber under the opening
  // pane. Its simulation and Foley run across the cut to the two boots.
  found:at(340.95), door, lock, gas:at(357.898),
  // The floor opens. She asks him to turn off his lamp, they do it, and it is black. Then our eyes get used to the dark, and the two hang in a sky of fine silver lines. A cut to her face, near. GLIMMER is the older name of the sky.
  dark, lampsDown, inTheSky:at(372.9), glimmer:at(372.9), herFace:at(376.1),
  // The first gold: with the strings it begins as a gleam on the rim of her helmet, and with the deep bass it stands at its height and dazzles her. She smiles. We come around from her to both of them in flight. Their hands meet. The gold goes, and moonlight stays.
  light, full:at(378.7), smiles:at(381.2), flies:at(383.9), handCovers:at(384.2), dims:at(388.4), together:at(388.9), moonlit:at(392.9), parts:at(397.9),
  // The second gold finds his face, a gleam at first and at its height with the bass. Then he looks for her, and the slow draw back begins, until the great picture of the whole hall stands. The Captain asks. A cut to her: she tells him, he answers "Take your time", and she smiles.
  again:at(shot('17f-the-whole-hall').from), fullAgain:at(399.4), drawsBack:at(400.6), stands:at(410.2), asks:at(said('Sophia, what do you see')), speaks,
  // A cut to what she sees: over her shoulder into the deep. She tips over and dives, and we go with her along the wall that burns, until its gold is gone.
  leaves:at(423.2), dimsAgain:at(427.8),
  // On the bar a cut into the dark cleft: the two swim towards us along the shelves, and she says that they swam in here, just like us. At her shelf her glove finds the edge of a plate and draws it out. PLATE is the older name of the same second.
  plate, swims:plate, atShelf:at(437.8), glove:at(438.6), drawn:at(439.2),
  // A cut to the plate, and the third gold goes through it. She knows the sign that falls on her cheek. She lowers the plate, and the gold spreads into the hall.
  half, knows:at(444.2), spreads:at(446.5), backs:at(447.4),
  // The two carriers match across a time cut. First we see the open
  // well through her visor, then look down as she turns back for him.
  answers:at(449.32), faces:at(453.74), gathers:at(gather), climbs:at(climb), crosses:at(cross), rendezvous:at(rendezvous),
  writes:at(inFilm(gather)), goes:at(inFilm(461.44)), opensAgain:at(reopen), home:at(inFilm(469.45)), there:at(inFilm(470.2)), called, looksUp:at(said('Come back')), end,
};
// A dimmed work light stays in its chest clip through the two-shot.
// It can return to the belt across the time cut to the open carriers.
export const lampOnChest = after => after >= when.swims && after < when.gathers;
export const lampsStowed = when.lampsDown+.42;

// As her palm settles on the glass, the blue light stored in the stones
// dies around her. The Captain speaks into the darkness left behind.
export const afterglow = after => 1-soft(after, when.called-1.83, when.called+.15);

/** The seconds at which the gold comes back while the whole hall answers. */
export const comesBack = [when.answers, at(451.18), when.faces, when.writes, when.writes+2.54];
// Lens cuts include changes of angle while the swimmers themselves move
// continuously. No exposure or reflection can straddle one of these.
export const closerAt = 5.1;
export const onDescent = {
  shoulder:when.flies-.13, offered:when.together-.64,
  hall:at(said('They wanted somebody'))-1.22, light:when.again+.03,
  depth:at(ends('Sophia, what do you see')+.50), reports:at(ends('every wall')+.31),
};
// Cut on the name of the sign, while Malik is still in her view.
// Let his last words carry into the turn from him to the glass.
export const inHand = {
  receives:at(said('comes back” on')-.03), shows:at(said('Look, now')+.37),
};
export const riseAt = beat => at(riseTime(beat));
export const risingBeat = after => riseBeat(begins+after);
export const swimmerSeconds = after => risingBeat(after)-apparition;
export const onReturn = {
  inside:riseAt(-3.20), free:riseAt(.65), hands:riseAt(4.89), sees:riseAt(6.99),
  opens:riseAt(apparition), answers:riseAt(14.28), together:when.writes+1.35,
  beyond:when.goes+.75, lock:when.home-3.53,
};
export const inHelmet = after => after >= onDescent.depth && after < onDescent.reports
  || after >= inHand.receives && after < inHand.shows
  || after >= onReturn.inside && after < onReturn.free;
// Do not carry momentum, cloth or particles between discontinuous positions.
const swimCuts = [when.dark, when.herFace, when.leaves, when.swims, when.faces, when.gathers, when.crosses, onReturn.beyond];
export const swimmingSince = after => swimCuts.findLast(cut => cut <= after) ?? -Infinity;
export const cameraCuts = [...new Set([
  when.found, when.door, when.lock, when.herFace, ...Object.values(onDescent), ...Object.values(inHand), ...swimCuts,
  when.gathers+closerAt, ...Object.values(onReturn), when.home,
])].sort((a, b) => a-b).map(after => begins+after);

// Measure the apparent motion of the shelves from the camera path, even
// after a seek. Near the end of a shot look back along the same path.
export function shelfExposure(after) {
  const aisle = after >= when.swims && after < when.faces;
  const rising = after >= when.crosses && after < when.writes;
  if (!aisle && !rising) return;
  const step = 1/60;
  const cutAhead = cameraCuts.some(cut => after < cut-begins && after+step >= cut-begins);
  return after+(cutAhead ? -step : step);
}
/**
 * The gold, one flash in a line: AT which second it begins, how many seconds it takes until it has COME (none after a cut), how long it LASTS in all, how long before its end it begins to GO, and FROM how many degrees over the horizon it shines and TO how many it goes,
 * because the plates around the star swing. The last one begins with the plate that she holds against it, CALM, and stays: each bar of the music LIFTS it, and between two bars it SINKS to a part of its strength: only a little while the lens goes back and shows more and more of the wall that burns, and further beside their faces, from the last of these bars on. With the cut to the great picture, half an hour later,
 * there is ANOTHER flash from another height. It WAITS for a moment, in which one sees by the moonlight that time has passed, and SWELLS like every flash. Light gathers in the dust just as the music rises, then dies away with it.
 */
export const flashes = [
  { at:when.light, comes:when.full-when.light, lasts:when.moonlit-when.light, goes:when.moonlit-when.dims, from:52, to:47.5 },
  { at:when.again, comes:when.fullAgain-when.again, lasts:at(428.7)-when.again, goes:at(428.7)-when.dimsAgain, from:47.5, to:42.5 },
  { at:when.half, comes:.40, lasts:when.goes-when.half, goes:1.30, from:40.4, to:40.6, another:{ at:when.writes, lasts:when.goes-when.writes, from:43.27, to:43.33, waits:.28, swells:.76 }, calm:.85, lifts:comesBack.slice(0, 3), sinksTo:[.90, .60] },
];
/** How far the bars of the music have lifted the light, 0 to 1: up at once, and slowly down again. */
const lifted = (after, bars) => Math.max(...bars.map(bar => after < bar ? 0 : soft(after, bar, bar+.14)*(1-soft(after, bar+.40, bar+2.20))));
/** The strength of a flash between its beginning and its end, 0 to 1. */
function strength(after, { calm = 1, lifts, sinksTo, another }) {
  if (after >= another?.at) return soft(after, another.at+another.waits, another.at+another.waits+another.swells);
  if (after >= when.gathers) {
    // When she turns back for him, the gold travels up with them. As their
    // gloves meet it stands at its height. Night returns as the glints begin to take shape.
    const warmth = .60-.38*soft(after, when.gathers, when.crosses)+.72*soft(after, onReturn.free, riseAt(5.34));
    return warmth*(1-soft(after, riseAt(6.0), when.writes-.28));
  }
  if (!lifts) return calm;
  const [first, last] = [lifts[0], lifts.at(-1)].map(bar => soft(after, bar, bar+.14)), stays = calm+(sinksTo[0]-calm)*first+(sinksTo[1]-sinksTo[0])*last;
  return stays+(1-stays)*lifted(after, lifts);
}
/** How high the star stands. It begins to swing softly and stops softly, so that whoever flies in its light does so, too. */
function heightIn({ at:first, lasts, from, to }, after) {
  const share = Math.min(1, Math.max(0, (after-first)/lasts));
  return from+(to-from)*(share-Math.sin(2*Math.PI*share)/(2*Math.PI));
}
/** How strong the gold is, 0 to 1, and from how many degrees over the horizon it comes. In the dark after a flash the star stays where it was. */
export function flashAt(after) {
  const flash = flashes.findLast(one => one.at <= after) ?? flashes[0], { at:first, comes, lasts, goes, another } = flash, since = Math.min(lasts, Math.max(0, after-first));
  const arc = after >= another?.at ? another : another ? { ...flash, lasts:lasts-restored } : flash;
  return { gold:(comes ? soft(since, 0, comes)**1.5 : 1)*(1-soft(since, lasts-goes, lasts))*strength(after, flash), rises:heightIn(arc, after) };
}

/** The seconds of the clip that the sound waits for: the gas streams into the lock, its floor opens, her glove comes to rest on the edge of a plate, and she begins to draw it out. */
export const gas = begins+when.gas, floorOpens = shot('17e-into-the-dark').from, gloveRests = begins+when.glove, plateDrawn = begins+when.drawn;
/** The archive in the technique of clip 4 begins with an honest cut, from the landing to the glove on the dust, and ends where the last burst begins. */
export const archive = { from:338.4, to:begins+end };

/** The axes right, up and ahead of a camera that looks HEADING degrees to the right of ahead and RISES degrees up, with the horizon level. */
export function levelAxes(heading, rises) {
  const [ch, sh, cr, sr] = [heading, rises].flatMap(a => [Math.cos(a*degrees), Math.sin(a*degrees)]);
  return [[ch, 0, -sh], [-sh*sr, cr, -ch*sr], [sh*cr, sr, ch*cr]];
}
/** Which way a camera at EYE has to look to have POINT in the middle of the picture: heading and rise in degrees. */
export function towards(eye, point) {
  const [x, y, z] = point.map((v, i) => v-eye[i]);
  return [Math.atan2(x, z)/degrees, Math.atan2(y, Math.hypot(x, z))/degrees];
}
/** A place in the hall for somebody who rests in the cleft of a BAY and looks out: so far to the right, at a height, and so far ahead of the middle of the hall. In its mouth that is -21. */
export function inBay(bay, [right, high, ahead]) {
  const [c, s] = [Math.cos(bayAt(bay)), Math.sin(bayAt(bay))];
  return [-s*right-c*ahead, high, c*right-s*ahead];
}
/** The cleft in which she takes the plate, across from ours, and the place there on which our camera stays: between her and the shelf. */
export const herBay = 5, atHerShelf = inBay(herBay, [-1.02, -17.94, -21.55]);

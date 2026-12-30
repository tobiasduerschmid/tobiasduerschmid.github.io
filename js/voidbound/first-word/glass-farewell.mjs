import { glide, smoothly } from './glass-curves.mjs';
import { forms, living } from './glass-fingers.mjs';
import { caseFrame, inSlot, packing, slots } from './glass-lift.mjs';
import { caseAt, record } from './glass-measures.mjs';
import { begins, levelAxes, when } from './glass-scenes.mjs';
import { posed, turned } from './glass-suit-pose.mjs';
import { bones } from './glass-suit-shape.mjs';
import { cross, dot, inFrame, mixed, plus, scaled, through, unit } from './glass-vectors.mjs';

// The farewell, beside the padded case on the clear floor. She lets the last plate down into its slot with her fingertips. Her left glove takes hold of the edge of the case, she leans on it, and the
// right one she puts flat on the clear floor, as she did in the beginning, and looks down into the hall once more. He has held the lid for her, sees it, and lays a hand on her shoulder. Then the
// Captain calls. She closes her hand on the floor, as if she took something along, and both look up.
//
// Each kneels on the right knee, with the left boot flat beside the case, as one kneels in a suit who has to get up again. Hips and chest go to where the weight is: over the knee, onto the case,
// back. Seconds are counted as in glass-scenes.mjs, places are metres of the archive.

const degrees = Math.PI/180, { there, called, looksUp, end } = when;
/** The last plate stands in its slot. Her glove lies on the floor. His leaves the lid for her shoulder. She begins to close hers. */
const placed = there+2.35, touches = placed+1.45, comforts = touches-.10, closes = looksUp-1.25;
/** The same for the faces, which hang on them. */
export const farewellMoments = { placed, touches, comforts, closes };
/** From 0 to 1 between two seconds, as softly at the end as at the beginning. */
const goes = (after, from, to) => glide(after, from, to, (to-from)/2, (to-from)/2);

// --- The last plate ------------------------------------------------------------------------------------------------------------------------
const last = slots.many-1, [row, , acrossIt] = caseFrame, home = inSlot(last), toHer = scaled(row, -1);
/**
 * Its way as somebody has it who looks along the row of slots: how far before its slot its middle is, how far to her left, how high over it, and how far its upper edge leans away from her, in
 * degrees. She holds it up against the dark, looks through it once more, and lets it down slowly.
 */
// Carry the plate above the other eleven until its bottom edge is
// square with the empty slot. Both wrists have room over the top edge.
const plateWay = smoothly([
  [there-1, -.136, -.038, .414, 14], [there+.50, -.132, -.039, .422, 12],
  [there+.95, -.105, -.034, .391, 8], [there+1.33, -.012, -.013, .323, 1.3],
  [there+1.50, 0, 0, .264, 0], [placed-.25, 0, 0, .030, 0], [placed, 0, 0, 0, 0],
], ['first', 'last']);
/** The last plate as a frame like those of glass-lift.mjs: across it, up in it, its face to her, and its middle. */
function lastPlate(after) {
  const [before, aside, over, leans] = plateWay(Math.min(after, placed)), c = Math.cos(leans*degrees), s = Math.sin(leans*degrees);
  return [acrossIt, plus([0, c, 0], toHer, -s), plus(scaled(toHer, c), [0, 1, 0], s), plus(plus(plus(home, toHer, before), acrossIt, aside), [0, 1, 0], over)];
}
const elevenInside = packing([[0, 1, last]], 0).records;
/** What lies in the case at a second, in the form of `packing` in glass-lift.mjs. */
export const packedAt = after => ({ records:[...elevenInside.slice(0, last), lastPlate(after)], moves:last, share:Math.min(1, (after-there+1)/(placed-there+1)), glint:-.34+.68*goes(after, there+.2, there+1.6) });

// --- How somebody kneels ---------------------------------------------------------------------------------------------------------------------
/** Where each kneels, [x, z], and which way they face, in degrees. */
const hers = { at:[-1.845, .315], faces:135, size:.95, broad:.95 }, his = { at:[-.98, .52], faces:213, size:1.01, broad:.96 };
const frameOf = ({ faces }) => turned(faces*degrees);
/** A place of the archive as somebody has it who kneels there: to the right, up and ahead, for a body of 1.75 m. And a way. */
const placeFor = (who, [x, y, z]) => scaled(inFrame(frameOf(who), [x-who.at[0], y, z-who.at[1]]), 1/who.size), wayFor = (who, way) => inFrame(frameOf(who), way);
/** Of a kneeling body: the height of a knee in its pad, how far ahead it is, and how long a thigh is. So the hips go on a circle round the knees, from upright, 0 degrees, back to the heels. */
const knee = { high:.082, ahead:.285, thigh:.415 }, hipsHigh = .938;
const hipsAt = (back, aside) => [aside, hipsHigh-.030-knee.high-knee.thigh*Math.cos(back*degrees), knee.ahead-knee.thigh*Math.sin(back*degrees)];
/** The right shin lies behind its knee, the toes on the ground. Her left boot stands farther out, because she bows down past that knee. */
const kneels = {
  hers:[{ at:[-.290, .360], turn:-.36, knee:[-.62, .30, 1] }, { at:[.150, -.145], turn:-.07, high:.018, heel:1.20 }],
  his:[{ at:[-.265, .300], turn:-.30, knee:[-.52, .30, 1] }, { at:[.135, -.140], turn:.05, high:.018, heel:1.22 }],
};
/** So many seconds before the trunk the head goes where both are going. */
const headLeads = .16;
const breath = (after, own) => .62*Math.sin(after*1.30+own)+.38*Math.sin(after*.53+2*own);

// --- She ----------------------------------------------------------------------------------------------------------------------------------------
/** Her body: how far the hips sit back, in degrees, and are moved to the right, in metres; how far the chest is bowed, turned to the right and leans to the right, in degrees. */
const herBody = smoothly([
    [there-1, 24, .030, 11, -8, 1], [there+.45, 26, .038, 14, -9, 0], [there+1.35, 25, .030, 30, -3, 0], [placed-.45, 26, .034, 46, 1, 1], [placed+.35, 30, .040, 48, 4, 4],
  [touches-.15, 44, .070, 77, 0, 10], [touches+.8, 46, .080, 83, 0, 12], [called+.9, 45, .078, 82, 1, 12], [closes+.3, 46, .076, 82, 0, 11], [looksUp-.1, 42, .052, 50, 6, 5],
  [looksUp+.95, 33, .034, 16, 13, 2],
  [end+.6, 32, .030, 13, 13, 1],
], ['first', 'last']);
/** Which way her helmet points: the heading in the archive and how far down, in degrees. We stand to the right of it, and her eyes do the rest. */
const herHead = smoothly([[there-1, 148, 6], [there+.45, 147, 8], [there+1.3, 146, 20], [placed-.3, 147, 29], [placed+.4, 151, 27], [touches-.3, 154, 33], [touches+.7, 155, 34], [called+1.3, 154, 33], [closes+.5, 154, 31], [looksUp-.05, 154, 17], [looksUp+.85, 153, 2], [end+.6, 153, -1]], ['first', 'last']);
/**
 * Her right glove when it does not hold the plate: to the right, up and ahead as she has it, in metres, and which way its fingers point: to the right and down, in degrees. It comes to the floor with
 * the fingertips first and lies there, the fingers towards us, where the forearm goes on. At last it closes, and she takes it to her chest.
 */
const herGlove = smoothly([
    [placed-.2, .165, .335, .43, -10, 38], [placed+.45, .27, .34, .43, 8, 40], [touches-.45, .395, .160, .505, 16, 38], [touches-.10, .410, .094, .520, 18, 29],
  [touches+.25, .412, .067, .524, 19, 20], [touches+.60, .412, .064, .525, 20, 19], [called+.6, .413, .065, .526, 20, 19], [closes, .413, .064, .526, 20, 19], [closes+.35, .411, .068, .524, 20, 20],
  [closes+.95, .385, .130, .490, 15, 30], [looksUp+.20, .275, .430, .390, -22, -6], [looksUp+.75, .125, .660, .370, -56, -22], [end+.5, .100, .690, .360, -60, -26],
]);
/** The hand on one SIDE of a plate, 1 for the left one: its fingertips are on the side of the plate that looks away from her, the thumb on that to her. LOWERS says how steeply it comes from above. */
function byTheRim(side, [across, up, front, middle], lowers) {
  const tips = plus(plus(plus(middle, across, side*(record.tall/2-.020)), up, .045+.055*lowers), front, -.012), ahead = unit(plus(plus(scaled(across, -.46*side), front, -.62), up, -.35-.45*lowers));
  return { at:plus(tips, ahead, -.166), ahead, back:unit(plus(plus(scaled(across, .86*side), up, .42), front, .10)) };
}
/** Her left hand on the edge of the case that is towards her: between a latch and the corner the rim is free for a hand, and there the palm lies on it, with the fingers inside. */
const onEdge = (() => {
    const ahead = unit([.52, -.34, .80]), palm = plus(placeFor(hers, plus([caseAt[0], .1875, caseAt[1]], plus(scaled(toHer, .230), acrossIt, -.0756))), [0, 1, 0], .036);
  return { at:plus(palm, ahead, -.100), ahead, back:unit([.10, 1, .36]) };
})();
/** Where it rests when she has straightened up: on the raised knee. */
const onKnee = { at:[-.235, .585, .330], ahead:unit([-.22, -.38, .90]), back:unit([-.10, .92, .38]) };
/** From one hand of a kneeling body to another one by a SHARE, on a way that rises a little. */
const handBetween = (one, other, share) => ({ at:plus(mixed(one.at, other.at, share), [0, .06*Math.sin(Math.PI*share), 0]), ahead:unit(mixed(one.ahead, other.ahead, share)), back:unit(mixed(one.back, other.back, share)) });
/** Hers and then his at a second: `posed` with fingers. LAMPS stand beside the case. */
function sophia(after, lamp) {
  const calm = breath(after, .4), [back, aside, bow, turns, leans] = herBody(after), [heading, down] = herHead(after+headLeads), plate = lastPlate(after), lowers = goes(after, there+.9, placed), lets = [goes(after, placed+.02, placed+.55), goes(after, placed-.02, placed+.42)];
  const rims = [1, -1].map(side => { const { at, ahead, back:away } = byTheRim(side, plate, lowers); return { at:placeFor(hers, at), ahead:wayFor(hers, ahead), back:wayFor(hers, away) }; });
    // The left one lies on the edge of the case, the fingers over it, and does not move there. The right one goes its own way.
  const [right, up, ahead, aims, points] = herGlove(after), closed = goes(after, closes, closes+.95), toChest = goes(after, closes+.8, looksUp+.9);
    // On the floor its back looks up, before her chest it looks away from her.
  const flat = { at:[right, up, ahead], ahead:unit([Math.sin(aims*degrees), -Math.tan(points*degrees), Math.cos(aims*degrees)]), back:unit(mixed([.05, 1, .12], [.42, .46, .78], toChest)) };
  const hands = [[rims[0], handBetween(onEdge, onKnee, goes(after, looksUp-.35, looksUp+.75)), lets[0]], [rims[1], flat, lets[1]]].map(([one, other, share], i) => ({ at:mixed(one.at, other.at, share), ahead:unit(mixed(one.ahead, other.ahead, share)), back:unit(mixed(one.back, other.back, share)), grips:share < 1 || !i ? .166-.066*share : undefined, pole:i ? [.80, -.45, -.40] : [-.85, mixed([-.45], [.35], share)[0], -.30] }));
  const pose = posed({ at:hers.at, yaw:hers.faces*degrees, size:hers.size, broad:hers.broad, standing:lamp, hips:hipsAt(back, aside), sway:.010*calm+.3*leans*degrees, bow:(bow+.8*calm)*degrees, twist:turns*degrees, tip:leans*degrees, gaze:[heading*degrees, (down+.5*calm)*degrees, .25*leans*degrees], feet:kneels.hers, hands });
  const bends = (one, other, share) => one.map((finger, n) => finger.map((v, i) => v+(other[n][i]-v)*share));
  return { ...pose, fingers:[bends(forms.rim, forms.edge, lets[0]), bends(bends(forms.rim, forms.flat, lets[1]), forms.closed, closed)].map((form, i) => living(form, begins+after, .7+i, .15)) };
}

// --- He ------------------------------------------------------------------------------------------------------------------------------------------
/** The same of him. He holds the lid until the plate stands, and has eyes for her. When she bows down he leans over to her, and when she comes up he goes back. */
const hisBody = smoothly([
  [there-1, 21, .020, 13, 5, 0], [there+.6, 19, .026, 15, 7, 1], [placed-.3, 21, .020, 17, 9, 1], [placed+.6, 23, .028, 14, 13, 2], [touches-.2, 27, .040, 23, 8, 4],
  [touches+.75, 31, .066, 36, -4, 8], [called+.6, 32, .070, 38, -5, 9], [closes+.2, 31, .064, 35, -3, 8], [looksUp-.1, 27, .036, 17, 10, 3], [looksUp+1.15, 27, .022, 2, 8, 1],
  [end+.6, 28, .020, 0, 7, 1],
], ['first', 'last']);
const hisHead = smoothly([[there-1, 222, 13], [there+.7, 223, 14], [placed+.2, 228, 18], [touches, 237, 25], [called, 237, 25], [closes+.4, 235, 22], [looksUp+.25, 228, 12], [looksUp+1.2, 222, 1], [end+.6, 221, -1]], ['first', 'last']);
/** A place on somebody's chest as that chest has it, for a body of 1.75 m, and a way there. */
const chestOf = ({ bones:row }) => [0, 1, 2, 3].map(n => row.slice(12*bones.chest+3*n, 12*bones.chest+3*n+3));
/**
 * His right hand on her left shoulder, from behind: the palm on top, the fingers over it. So he feels how she breathes.
 */
function onHerShoulder(her) {
  const [right, up, front, origin] = chestOf(her), at = plus(origin, through([right, up, front], [-.200, .430, -.105])), away = unit(plus(plus(scaled(front, -1), up, .30), right, -.42)), from = [his.at[0]-.20, .95, his.at[1]];
  const way = plus(at, from, -1), ahead = unit(plus(way, away, -dot(way, away)-.10));
  return { at:plus(placeFor(his, at), wayFor(his, ahead), -.100), ahead:wayFor(his, ahead), back:wayFor(his, away) };
}
function malik(after, lamp, her) {
  const calm = breath(after, 2.1), [back, aside, bow, turns, leans] = hisBody(after), [heading, down] = hisHead(after+headLeads), onLid = plus(plus([caseAt[0], .560, caseAt[1]], acrossIt, .285), row, .10-.03*goes(after, placed+.1, placed+1.2));
  const lid = { at:plus(placeFor(his, onLid), [-.034, .053, -.096]), ahead:unit([.34, -.24, 1]), back:unit([.05, 1, .24]), pole:[-.85, -.30, -.40], grips:.105 };
    // The right one holds the lid, too. Then it lies on her shoulder, and when she comes up it goes to his knee.

  const other = plus(plus([caseAt[0], .560, caseAt[1]], acrossIt, .285), row, -.12), steady = { at:plus(placeFor(his, other), [.045, .053, -.090]), ahead:unit([-.46, -.24, .90]), back:unit([-.05, 1, .24]) }, hisKnee = { at:[-.165, .640+.004*calm, .330], ahead:unit([-.55, -.38, .75]), back:unit([.15, .92, .36]) };
    
  const right = { ...handBetween(handBetween(steady, onHerShoulder(her), goes(after, comforts, comforts+1.05)), hisKnee, goes(after, closes+.35, looksUp+.35)), pole:[.85, -.25, -.45], grips:.100 };
  const pose = posed({ at:his.at, yaw:his.faces*degrees, size:his.size, broad:his.broad, standing:lamp, hips:hipsAt(back, aside), sway:.010*calm, bow:(bow+.8*calm)*degrees, twist:turns*degrees, tip:leans*degrees, gaze:[heading*degrees, (down+.5*calm)*degrees, 0], feet:kneels.his, hands:[lid, right] });
  return { ...pose, fingers:[forms.edge, forms.loose].map((form, i) => living(form, begins+after, 4.3+i, .2)) };
}

/**
 * Where their two lamps are. Hers stands in the picture, low on our right, on the end of its handle and its bow, and lights her from her side, him from in front, and the case. His lies in the open
 * lid, turned down, and shines past the plates towards her. The lamps that archive-padded-case.mjs and its neighbours build there read their places from here.
 */

export const lampsBeside = [{ at:[-.75, .101, -.30], to:[-1.70, .72, .12], power:1.0 }, { at:[-1.2413, .2302, .0923], to:[-1.9462, .3699, .8392], power:.16 }].map(({ at, to, power }) => ({ at, aim:unit(plus(to, at, -1)), power }));
/** The poses of the two AFTER so many seconds, hers and then his. LAMPS are where their lamps stand. */
export function farewell(after, lamps) {
  const her = sophia(after, lamps[0]);
  return [her, malik(after, lamps[1], her)];
}

// --- Our place beside them -----------------------------------------------------------------------------------------------------------------------
/**
 * Where we are, the heading and the rise of our look, in degrees. We see both and the case. As she bows we sink with her, nearly to the glass, until her glove lies before us, her face over it, and he
 * behind her. When she has closed her hand we rise with her, so that we see both faces from their own height while they look for the lamps in the sky.
 */
const way = smoothly([
  [there-1.2, -1.09, .855, -.84, -20, -20.5], [there+.65, -1.38, .83, -.93, -3, -20],
  [placed-.7, -1.72, .77, -1.01, 14, -22.5], [placed, -1.81, .63, -1.09, 18, -18.5],
  [touches-.1, -1.49, .315, -1.45, 1.6, 2.5], [touches+1, -1.16, .26, -1.42, -13, 4.6],
  [closes-.2, -1.08, .27, -1.4, -16, 5.2], [looksUp-.5, -1.22, .34, -1.4, -10.5, 6],
  [looksUp+.1, -1.40, .38, -1.41, -3.5, 6], [looksUp+.64, -1.67, .46, -1.35, 7, 11], [end, -1.83, .67, -1.20, 11.2, 25],
  [end+.6, -1.85, .72, -1.19, 11.4, 27],
], ['first']);
/** At last our camera becomes the one that leaves with the light. So much of that way we have come. */
export const risesAgain = after => glide(after, looksUp+.32, end, .48, .42);
/** Our camera beside them: { from, look, focal, focus, aperture }. For a moment her glove on the glass is sharp, and then her face. */
export function farewellCamera(after, [her, him]) {
  const [x, y, z, heading, rises] = way(after), from = [x, y, z], far = place => Math.hypot(...plus(place, from, -1)), onGlove = goes(after, touches-.7, touches-.1)*(1-goes(after, touches+.95, touches+1.95)), opens = goes(after, looksUp-.4, looksUp+1);
  const toHer = far(her.trunk.slice(6))-.12, toGlove = far(her.palms.slice(6, 9));
  const releases = goes(after, placed+.14, touches-.15), glass = far(lastPlate(after)[3]);
  const focus = toHer+(toGlove-toHer)*onGlove+.35*opens*(far(him.trunk.slice(6))-toHer);
  return { from, look:levelAxes(heading, rises).flat(), focal:940, focus:glass+(focus-glass)*releases, aperture:.115+.052*releases-.09*opens };
}

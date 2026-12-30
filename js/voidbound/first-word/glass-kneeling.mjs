import { soft } from '../cold-plates-cameras.mjs';
import { smoothly } from './glass-curves.mjs';
import { between as mixedForms, forms, living } from './glass-fingers.mjs';
import { begins, scenes } from './glass-scenes.mjs';
import { posed } from './glass-suit-pose.mjs';
import { mixed, unit } from './glass-vectors.mjs';
import { herGlove as wipes } from './glass-visit.mjs';

// The two on the clear floor, from the dust to the open door. She kneels on her right knee, the left boot flat beside her, and her weight is on the right glove: first it wipes the dust away, then it
// lies on the glass, then it feels along the frame for a handle. He comes from behind her, kneels down on his right knee, too, and rests the left arm on the other one; his right hand talks: it shows
// how a lamp is tilted, and points at the mark. When the pane lets go, both draw back, and then they lean over the opening. Nobody in a suit kneels still: the weight goes from the knee to the hand
// and back, and they breathe. Metres on the clear floor, see glass-measures.mjs; seconds are those of the film. What somebody does is told as that body has it: to the right, up from the floor, ahead.

const degrees = Math.PI/180, breath = (time, seed) => Math.sin(time*1.35+seed)*.6+Math.sin(time*.52+2*seed)*.4, door = begins+scenes.door;
/** Where each kneels, and which way they face, in degrees to the right of ahead: over the dust, and behind the door. */
const places = { hers:[{ at:[.060, .545], faces:170 }, { at:[.12, .545], faces:182 }], his:[{ at:[-.80, .86], faces:129 }, { at:[-.62, .72], faces:150 }] }, size = { hers:.95, his:1.01 };
/** So many seconds before the trunk the head goes where both are going. */
const headLeads = .16;
/** At the cut to the door both are a little farther along. */
const now = (two, time) => two[+(time >= door)];
/** A curve for each of the two shots, because at the cut nothing has to go over. It can be asked for what comes SOONER than its second. */
function inBoth(before, after) {
  const curves = [before, after].map(marks => smoothly(marks, ['first', 'last']));
  return (time, sooner = 0) => curves[+(time >= door)](time+sooner);
}

/** How the trunk is held: how far the hips are lowered, how far they are to the right and ahead, in metres; how far it bows, turns to the right and tips to the right, in degrees; and hers how far it rolls, the right shoulder down, because that arm carries her. */
const herTrunk = inBoth([
  // While she wipes she sits back a little, and when the light falls into the glass she comes forward over it.
  [338.2, .492, 0, -.15, 92, 4, -2, 24], [339.0, .495, .020, -.14, 95, 8, -4, 28], [339.8, .488, -.010, -.16, 90, 0, -1, 18], [340.5, .492, .010, -.12, 95, 5, -3, 27], [341.2, .482, 0, -.07, 98, 2, -2, 24], [342.0, .476, -.010, -.07, 97, -1, 0, 22],
  [342.6, .478, -.016, -.07, 96, -4, 0, 21], [343.2, .482, .016, -.05, 99, 5, -3, 26], [344, .476, .004, -.08, 95, 2, -1, 22], [344.8, .482, .012, -.05, 98, 5, -3, 25], [345.6, .477, -.010, -.07, 95, 0, -1, 23], [346.2, .479, 0, -.06, 96, 3, -2, 24],
], [
  // She feels along the frame, low over it, and straightens up to listen; draws back when the pane lets go, and bows over the opening.
  [345.6, .488, .010, -.06, 88, 6, 2, 27], [346.6, .492, .022, -.04, 91, 10, 3, 31], [347.6, .486, .008, -.06, 87, 4, 2, 26], [348.6, .493, .024, -.04, 92, 11, 3, 31], [349.3, .482, 0, -.07, 80, 3, 1, 18], [350.3, .468, -.008, -.09, 63, 0, 0, 2], [351, .468, 0, -.07, 60, 3, 0, 0],
  [352.4, .470, .010, -.06, 63, 5, -1, 2], [353.5, .468, -.006, -.07, 61, 2, 0, 0], [354.2, .474, .010, -.05, 65, 4, -1, 3], [354.85, .467, 0, -.09, 60, 2, 1, 0], [355.3, .456, -.020, -.17, 47, -4, 2, -8], [356.05, .488, -.010, -.21, 70, 2, 1, 14],
  [356.6, .500, .010, -.23, 80, 6, 2, 24], [357.7, .502, .016, -.23, 82, 7, 2, 26],
]);
const hisTrunk = inBoth([
  [338, .10, 0, .04, 17, -6, 2], [338.7, .19, .010, .01, 27, -4, 3], [339.6, .39, .020, -.05, 31, -2, 3], [340.3, .468, .030, -.02, 23, -6, 2], [341, .446, .030, 0, 19, -8, 2],
  [342.4, .456, .020, .05, 35, -3, 4], [343.5, .450, .032, .03, 31, -9, 2], [344.7, .456, .018, .06, 36, -2, 4], [345.6, .450, .026, .04, 33, -6, 3], [346.2, .450, .026, .04, 33, -6, 3],
], [
  [345.6, .446, .030, .02, 34, -6, 2], [347, .453, .020, .04, 39, -2, 3], [348.5, .446, .032, .02, 34, -8, 2], [349.6, .440, .030, 0, 29, -4, 1], [350.7, .444, .022, .02, 33, 1, 1],
  [351.8, .446, .020, .02, 34, 5, 0], [353.2, .444, .026, .02, 35, 1, 1],
  [354.2, .454, .010, .05, 41, 7, 0], [354.9, .446, .020, .02, 36, 1, 1], [355.35, .428, .024, -.06, 23, -6, 2], [356.2, .440, .020, 0, 32, -3, 2], [357, .456, .014, .05, 43, 0, 2],
  [357.7, .460, .012, .06, 46, 1, 2],
]);
/**
 * Where they look. She goes after her glove, then along the plates under the glass; at the door along the frame, to him while he speaks, and after the light in the pane. Her helmet stays open to us,
 * and the eyes do the rest.
 */
const herGaze = inBoth([
  [338.3, -.20, .05, -.25], [339.3, .15, .05, -.20], [339.9, -.20, .05, -.10], [340.55, .20, 0, .05], [341.05, .40, -.35, .07], [342, .26, -.45, .22], [342.7, .14, -.45, .16],
  [343.4, .34, -.40, -.02], [344.2, .48, -.42, .10], [345, .34, -.45, .24], [346.2, .40, -.40, .08],
], [
  [345.5, -.10, -.10, -.42], [346.6, -.26, -.10, -.44], [347.8, .02, -.12, -.46], [348.8, -.22, -.12, -.46], [349.8, -.06, .02, -.62], [350.8, -.02, -.16, -.70], [351.8, .105, -.10, -.34],
  [353.1, .02, -.20, -.42], [354.35, -.08, -.22, -.36], [355.3, -.10, -.02, -.44], [356.2, -.18, -.22, -.42], [357, -.25, -.34, -.40], [357.7, -.30, -.36, -.40],
]);
const hisGaze = inBoth([
  [338, -.10, .05, .30], [339.5, -.15, .05, .10], [340.8, -.05, -.02, .05], [341.6, .05, -.30, .05], [342.8, .10, -.45, .10], [344, -.05, -.45, .20], [344.7, .18, .45, .05], [345.4, .16, .40, .05],
  [346.2, .08, .10, .05],
], [
  [345.5, -.10, -.10, -.42], [347, -.24, -.10, -.44], [348.5, -.10, -.12, -.46], [349.6, .10, .40, -.20], [350.6, .06, .30, -.24], [351.8, .105, -.05, -.34], [353, -.04, -.18, -.40],
  [354.3, -.08, -.22, -.36], [355.4, -.16, -.02, -.44], [356.3, -.22, -.24, -.42], [357.1, -.28, -.36, -.40], [357.7, -.30, -.38, -.40],
]);

/** A hand that lies on the glass at a place [x, z] and so HIGH over it, with its fingers away from whoever kneels there, or by a share TOWARDS their left. */
function flatHand({ at:[x, z], faces }, tall, [px, pz], high, towards = 0) {
  const [s, c] = [Math.sin(faces*degrees), Math.cos(faces*degrees)], [far, left] = [(px-x)*s+(pz-z)*c, (pz-z)*s-(px-x)*c], long = Math.hypot(1, towards), [ahead, turns] = [1/long, towards/long];
  return { at:[-(left-.115*turns)/tall, .042+high, (far-.115*ahead)/tall], ahead:[-turns, -.10, ahead], back:[0, 1, .12] };
}
/**
 * Her right glove on the glass at the door: [x, z], and how high over it. It feels along the frame for a handle that is not there. At last it lies on the bar behind the opening, the fingers over its
 * edge.
 */
const feels = smoothly([
  [345.5, -.16, .02, 0], [346.4, -.29, .00, 0], [347.5, -.10, -.02, .003], [348.6, -.32, -.01, 0], [349.3, -.26, .02, .015], [350.2, -.20, .10, .20], [355.4, -.22, .22, .24], [356.15, -.215, .345, .045], [356.45, -.215, .340, .014], [357.7, -.212, .338, .014],
], ['first', 'last']);
/** How far the fingers point down there, and how far the hand has gone to the thigh meanwhile, and up before her when she starts back. */
const overTheEdge = time => soft(time, 355.7, 356.3), onHerThigh = time => soft(time, 349.35, 350.35)*(1-soft(time, 354.85, 355.2)), startsBack = time => soft(time, 354.85, 355.25)*(1-soft(time, 355.5, 356.15));
/** The hand on her right thigh, and the open one that she lifts before her. */
const thigh = { at:[.205, .395, .110], ahead:unit([-.22, -.78, .58]), back:unit([.72, .22, .62]) }, lifted = { at:[.275, .610, .420], ahead:unit([-.10, .52, .85]), back:unit([.30, .55, -.78]) };
/** From one hand to another one by a SHARE. */
const towards = (one, other, share) => share <= 0 ? one : { at:mixed(one.at, other.at, share), ahead:unit(mixed(one.ahead, other.ahead, share)), back:unit(mixed(one.back, other.back, share)) };
/** His hands, as his body has them: the wrist, the ways of the fingers and of the back of the hand. The left arm comes to rest over the left knee, and the hand hangs from it. */
const hisLeft = inBoth([
  [338, -.32, .86, .12, .05, -1, .25, -1, .1, .2], [339.2, -.30, .72, .26, .10, -.85, .55, -.9, .3, .3], [340.3, -.225, .545, .400, .15, -.62, .78, -.35, .75, .45],
  [341.8, -.190, .520, .455, .20, -.80, .56, -.45, .55, .65], [346.2, -.185, .515, .460, .22, -.82, .52, -.45, .55, .65],
], [[345.5, -.190, .520, .455, .20, -.80, .56, -.45, .55, .65], [354.7, -.185, .515, .465, .24, -.80, .55, -.45, .55, .65], [355.35, -.215, .580, .365, .10, -.60, .80, -.40, .80, .40], [356.3, -.190, .525, .450, .20, -.78, .60, -.45, .58, .62], [357.7, -.180, .500, .480, .22, -.82, .55, -.45, .55, .65]]);
/** The right one lies on the thigh. While he explains, it is a lamp: level, and then tilted. Then it points at the mark in the glass. */
const hisRight = inBoth([
  [338, .32, .84, .16, -.05, -1, .25, 1, .1, .2], [339.6, .30, .60, .16, -.05, -.85, .50, .9, .3, .2], [340.6, .215, .505, .20, -.15, -.45, .88, .45, .85, .30],
  [343, .215, .505, .21, -.15, -.45, .88, .45, .85, .30], [343.7, .19, .66, .36, -.12, -.15, .98, .50, .84, .10], [344.6, .215, .510, .21, -.15, -.45, .88, .45, .85, .30],
  [346.2, .215, .505, .21, -.15, -.45, .88, .45, .85, .30],
], [
  [345.5, .215, .505, .21, -.15, -.45, .88, .45, .85, .30], [350.3, .215, .510, .22, -.15, -.45, .88, .45, .85, .30], [351.15, .28, .655, .42, -.05, .05, 1, .15, .98, -.05],
  [351.6, .28, .675, .43, -.08, .02, 1, .10, .99, 0], [352.3, .26, .665, .43, -.66, -.42, .62, -.38, .88, .22], [352.9, .26, .650, .43, -.60, -.38, .70, -.32, .90, .22],
  [353.4, .25, .610, .42, -.20, -.25, .95, .30, .92, .22], [353.95, .19, .555, .555, -.10, -.52, .85, .25, .80, .54], [354.7, .19, .550, .560, -.10, -.54, .84, .25, .79, .55],
  [355.35, .27, .600, .27, -.05, -.30, .95, .45, .85, .20], [356.2, .215, .510, .23, -.15, -.45, .88, .45, .85, .30], [357.7, .215, .500, .27, -.12, -.52, .85, .42, .84, .36],
]);
/** While his hand points only one finger is stretched. */
const points = time => soft(time, 353.45, 354.0)*(1-soft(time, 354.7, 355.25));
const hand = (told, pole) => ({ at:told.slice(0, 3), ahead:unit(told.slice(3, 6)), back:unit(told.slice(6, 9)), pole });

function sophia(time, lamp) {
  const [low, aside, ahead, bow, twist, tip, roll] = herTrunk(time), calm = breath(time, .4), place = now(places.hers, time), [x, z, high] = time < door ? wipes(time-begins) : feels(time), flat = flatHand(place, size.hers, [x, z], high, time < door ? .25 : 0), lies = 1-soft(high, .004, .10);
  const edge = overTheEdge(time), curled = { ...flat, ahead:unit(mixed(flat.ahead, [flat.ahead[0], -.30, flat.ahead[2]], edge)) }, glove = towards(towards(curled, thigh, onHerThigh(time)), lifted, startsBack(time));
  const pose = posed({
    at:place.at, yaw:place.faces*degrees, size:size.hers, broad:.95, hips:[aside, low+.003*calm, ahead], sway:.02, bow:(bow+.5*calm)*degrees, twist:twist*degrees, tip:tip*degrees, roll:roll*degrees, gaze:{ place:herGaze(time, headLeads) },
    feet:[{ at:[-.31, .14], turn:-.38, knee:[-.62, .30, 1] }, { at:[.115, -.47], turn:.05, high:.02, heel:1.22 }],
    hands:[{ lamp, pole:[-1, .20, -.4] }, { ...glove, pole:[1, .55, -.35] }],
  });
  const free = mixedForms(forms.loose, forms.open, startsBack(time)), on = mixedForms(forms.flat, forms.edge, edge);
  return { ...pose, fingers:[undefined, living(mixedForms(free, on, lies), time, 1.7, .25+.5*(1-lies))] };
}
function malik(time) {
  const [low, aside, ahead, bow, twist, tip] = hisTrunk(time), calm = breath(time, 2.1), place = now(places.his, time), kneels = soft(time, 338.4, 340.1);
  const pose = posed({
    at:place.at, yaw:place.faces*degrees, size:size.his, broad:.96, hips:[aside, low+.003*calm, ahead], sway:-.02, bow:(bow+.6*calm)*degrees, twist:twist*degrees, tip:tip*degrees, gaze:{ place:hisGaze(time, headLeads) }, standing:{ hook:[-.200, .035, -.030] },
    feet:[{ at:[-.20, .33], turn:-.22 }, { at:[.12, -.40], turn:.06, high:.035*kneels, heel:.22+.83*kneels }],
    hands:[hand(hisLeft(time), [-.9, .10, -.45]), hand(hisRight(time), [.9, -.1, -.6])],
  });
    return { ...pose, lamp:{ ...pose.lamp, power:0 }, fingers:[living(forms.loose, time, 4.1, .6), living(mixedForms(forms.loose, forms.point, points(time)), time, 5.3, .7)] };
}
const wears = [{ sleeves:'hers-dust', left:'lamp', right:'flat' }, { sleeves:'his-dust', left:'rest', right:'rest' }];
/** The two at a second of the film as { pose, wears }, hers first. LAMP is the one in her left hand. His hangs switched off at his belt, see `lamp` of his pose. */
export const kneelingAt = (time, lamp) => [sophia(time, lamp), malik(time)].map((pose, i) => ({ pose, wears:wears[i] }));

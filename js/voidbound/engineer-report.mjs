import { stroke } from '../face-engine/soft-move.mjs';
import { lidPosition } from './attention.mjs';
import { attitudes } from './attitudes.mjs';
import { openingAudio } from './opening-cues.mjs';
import { readings } from './film-readings.mjs';
import { timing } from './edit.mjs';

// How Mara reports to the captain, in seconds of the voice. Everything hangs
// on the words: a feeling is there with the breath before the first word that
// carries it, the eyes arrive before the head, and the head before the trunk.
const id = 'air-loss';
const word = (line,name) => openingAudio[id].starts[line]+readings[id+'-'+line][1][name]/100;
const [jump,tripped,breaker,we,lost,oxygen,controller] =
  ['jump','tripped','breaker','we','lost','oxygen','controller'].map(name => word(0,name));
const backup = word(1,'backup');
const [no,it,worked,yesterday,i,tested,myself] =
  ['no','it','worked','yesterday','i','tested','myself'].map(name => word(2,name));
const [cabins,twenty,reserve] = ['cabins','twenty','reserve'].map(name => word(3,name));
// She was already at it when the picture began.
const before = -9;

// Degrees. `nod` lowers the chin, `turn` faces the right of the picture and
// `tilt` tips the head to the right. `lean`, `twist` and `sway` do the same to
// the trunk. `sink` lets the shoulders drop, in pixels.
const attitude = attitudes([
  // Reads the breaker on the screen in front of her while she says it.
  { at:before, nod:3.4, turn:-3.4, tilt:-1, lean:.4, sway:-.3, twist:-.4 },
  { at:breaker+.28, pace:.12, nod:2.5, turn:-2.7, tilt:-.5, lean:.3, sway:-.2, twist:-.3 },
  // Looks up to tell him the worse half.
  { at:we-.27, pace:.105, nod:-.6, turn:.8, tilt:.6, lean:.1, sway:.15, twist:.2 },
  { at:oxygen-.2, pace:.16, nod:.8, turn:.2, tilt:-.5, lean:.3, sway:.1, twist:.1 },
  { at:oxygen+.75, pace:.2, nod:1.8, turn:-.2, tilt:-.9, lean:.35, sink:1 },
  // Listens, with the ear to the cup.
  { at:oxygen+1.15, pace:.12, nod:.1, turn:-.9, tilt:-2, lean:.15, sway:-.25, twist:-.1 },
  // Looks for the backup on the other bank before he has finished asking.
  { at:backup-.35, pace:.11, nod:2.9, turn:3.2, tilt:.6, lean:.35, sway:.3, twist:.5 },
  { at:backup+.5, pace:.2, nod:3.8, turn:2.9, tilt:1.1, lean:.55, sway:.3, twist:.4, sink:1 },
  { at:no-.9, pace:.14, nod:1.2, turn:.6, tilt:-.4, lean:.2 },
  { at:no-.1, pace:.15, nod:2.1, turn:.3, tilt:-.8, lean:.3 },
  // Cannot believe it.
  { at:it-.36, pace:.14, nod:-.7, turn:-.3, tilt:1, lean:-.05, sway:.15 },
  { at:yesterday, pace:.17, nod:-.2, turn:-1, tilt:1.6, sway:.1 },
  // The log says who tested it. The breath goes out and the shoulders drop.
  { at:i-.57, pace:.135, nod:2.8, turn:-2.8, tilt:-.9, lean:.4, sway:-.3, twist:-.4 },
  { at:myself-.12, pace:.18, nod:3.9, turn:-2.5, tilt:-1.6, lean:.7, sway:-.35, twist:-.3, sink:3.5 },
  { at:myself+.8, pace:.26, nod:4.5, turn:-1.9, tilt:-1.4, lean:.9, sway:-.2, twist:-.2, sink:5.5 },
  // His voice pulls her together.
  { at:cabins-.25, pace:.17, nod:.2, turn:.6, tilt:.1, lean:-.2, sway:.1, twist:.1, sink:1.5 },
  { at:twenty-.05, pace:.22, nod:-.7, turn:.3, tilt:.4, lean:-.35, sway:.05 },
  { at:reserve-.12, pace:.12, nod:3.45, turn:-2.5, tilt:-.5, lean:-.05, sway:-.2, twist:-.3 },
  { at:reserve+.6, pace:.22, nod:3.9, turn:-2.2, tilt:-.7, lean:.15, sway:-.2, twist:-.3, sink:-1 },
]);

// A tired, certain “no”: one swing and a half, begun before the word and
// smaller at the end. The muscles are quicker here and return at their ease.
const refusal = attitudes([
  { at:before, turn:0 },
  { at:no-.3, pace:.05, turn:-3.8 },
  { at:no-.03, pace:.05, turn:4.2 },
  { at:no+.24, pace:.05, turn:-2.8 },
  { at:no+.51, pace:.07, turn:0 },
]);

// The words she leans on, each in its own way: a moment, a pace and angles.
const accents = [
  [jump+.12,.07,{ nod:-.6 }], [tripped+.17,.08,{ nod:1.1 }], [breaker+.22,.06,{ nod:1.5, tilt:.6 }],
  // The stresses land on “trol” and “self” in this reading.
  [lost+.08,.075,{ nod:1.3 }], [oxygen,.06,{ nod:1.4, turn:.6 }], [controller+.34,.07,{ nod:1.3, tilt:-.75 }],
  [worked+.07,.08,{ nod:-1.1 }], [yesterday+.04,.065,{ nod:.6, turn:-.7 }], [yesterday+.47,.07,{ nod:-.8, tilt:.6 }],
  [tested+.13,.08,{ nod:1.1 }], [myself+.49,.075,{ nod:2.1, tilt:-.5 }],
];
const emphasis = (t,[at,pace]) => stroke(t-at,pace,2*pace);

// How full her lungs are: 1 after a deep breath, below 0 as she runs out of
// it. She speaks while the breath goes out.
const lungs = attitudes([
  { at:before, breath:-.1 },
  { at:-.62, pace:.07, breath:.6 },
  { at:jump, pace:.3, breath:-.2 },
  { at:we-.42, pace:.05, breath:.35 },
  { at:we, pace:.4, breath:-.4 },
  { at:oxygen+1.35, pace:.16, breath:.42 },
  { at:backup+.3, pace:.25, breath:-.28 },
  { at:no-.75, pace:.11, breath:.65 },
  { at:no, pace:.2, breath:.05 },
  { at:it-.36, pace:.07, breath:.4 },
  { at:it, pace:.3, breath:-.2 },
  { at:i-.52, pace:.1, breath:.55 },
  { at:tested, pace:.33, breath:-.72 },
  { at:myself+1.15, pace:.17, breath:.3 },
  { at:cabins+.8, pace:.3, breath:-.25 },
  { at:twenty+.35, pace:.22, breath:.3 },
  { at:reserve+.3, pace:.24, breath:.8 },
]);

// What her body does at a moment of the shot, in the terms of receiver-rig.
export function reportBody(seconds) {
  const t = voice(seconds), degree = Math.PI/180;
  const head = attitude(t), trunk = attitude(t,{ late:.12, slow:1.7 });
  // A raised arm is heavy. It goes along with the head, but only half with a
  // stressed word and not with a shake.
  const { nod, turn, tilt } = attitude(t,{ late:.04, slow:1.25 }), late = { nod, turn, tilt };
  const { turn:shaken } = refusal(t);
  const body = { nod:head.nod, turn:head.turn+shaken, tilt:head.tilt+.2*shaken,
    lean:trunk.lean, twist:trunk.twist, sway:trunk.sway };
  for (const accent of accents) {
    const height = emphasis(t,accent), [,,angles] = accent;
    for (const [key,angle] of Object.entries(angles)) {
      body[key] += height*angle;
      late[key] += .5*height*angle;
    }
    body.lean += .12*height*(angles.nod ?? 0);
  }
  const inRadians = pose => Object.fromEntries(Object.entries(pose).map(([key,angle]) => [key,degree*angle]));
  return { ...inRadians(body), late:inRadians(late), sink:trunk.sink, breath:lungs(t).breath };
}

// Where she looks, in gaze units to the right and below the lens.
// The instruments are low in front of her. Much lower than this, her lids would
// hide the irises, and she would look sleepy instead of alert.
const captainOnTheLine = [.42,.17], breakerScreen = [-.8,.78];
const otherBank = [.7,.76], testLog = [-.8,.82], airGauge = [-.8,.76];
const looks = [
  [before,breakerScreen], [we-.27,captainOnTheLine], [backup-.35,otherBank], [no-.9,captainOnTheLine],
  // Her eyes drop while she refuses, then they come back to him.
  [no-.2,[.1,.62]], [no+.52,captainOnTheLine],
  [i-.57,testLog], [cabins-.2,captainOnTheLine], [reserve-.12,airGauge],
];
export const reportLook = seconds => looks.findLast(([at]) => at <= voice(seconds))[1];

// Her face. `brow` and `inner` lift the brows and their inner ends, `tilt` the
// right one alone, `lids` narrow the eyes, `corners` lift the corners of the
// mouth, `press` closes her lips and `part` opens them for a breath.
const feeling = attitudes([
  { at:before, brow:-.32, inner:.14, tilt:.05, lids:-.08, corners:-.1, press:.5 },
  { at:-.62, pace:.07, brow:-.28, inner:.16, tilt:.05, lids:-.1, corners:-.1, part:.6 },
  // Alarm as the breaker comes out of her mouth.
  { at:breaker-.32, pace:.08, brow:-.12, inner:.34, tilt:.1, lids:-.12, corners:-.15 },
  // Fear. The eyes open, the inner brows rise.
  { at:we-.4, pace:.07, brow:.12, inner:.5, tilt:.12, lids:-.36, corners:-.2, part:.7 },
  { at:oxygen-.1, pace:.075, brow:.22, inner:.58, tilt:.1, lids:-.29, corners:-.24 },
  { at:oxygen+.85, pace:.1, inner:.5, tilt:.05, lids:-.1, corners:-.32 },
  // Waits for his answer with closed lips.
  { at:oxygen+1.3, pace:.09, brow:-.18, inner:.36, tilt:-.05, lids:.05, corners:-.25, press:.62 },
  { at:backup-.35, pace:.07, brow:-.32, inner:.18, tilt:-.12, lids:-.02, corners:-.2, press:.4 },
  // It never came on.
  { at:backup+.62, pace:.09, brow:-.2, inner:.42, tilt:-.05, lids:-.05, corners:-.35, press:.1 },
  { at:no-.8, pace:.09, brow:-.42, inner:.24, lids:.08, corners:-.35, part:.8 },
  // A dark, knit brow.
  { at:no-.3, pace:.075, brow:-.55, inner:.1, tilt:-.09, lids:.06, corners:-.31 },
  { at:no+.34, pace:.08, brow:-.32, inner:.2, lids:.12, corners:-.24, press:.26 },
  // Cannot believe it.
  { at:it-.42, pace:.085, brow:.34, inner:.32, tilt:.22, lids:-.2, corners:-.1, part:.5 },
  { at:yesterday+.2, pace:.1, brow:.22, inner:.4, tilt:.2, lids:-.08, corners:-.2 },
  // Doubt, then guilt.
  { at:i-.6, pace:.08, brow:-.1, inner:.62, tilt:.05, lids:-.1, corners:-.3, part:.45 },
  { at:tested, pace:.1, brow:-.02, inner:.64, tilt:-.07, lids:-.12, corners:-.27 },
  { at:myself+.75, pace:.13, brow:-.18, inner:.62, lids:.04, corners:-.33, press:.6 },
  // Pulls herself together.
  { at:cabins-.2, pace:.09, brow:-.05, inner:.3, lids:-.08, corners:-.2, press:.5 },
  { at:twenty, pace:.08, brow:.1, inner:.44, tilt:.09, lids:-.19, corners:-.19, press:.08, part:.26 },
  { at:reserve-.12, pace:.08, brow:-.34, inner:.12, lids:-.06, corners:-.12, press:.74 },
  { at:reserve+.62, pace:.14, brow:-.52, inner:.04, lids:0, corners:-.04, press:.92 },
]);

// A feeling that lasts is never still. Each control drifts on waves of its
// own that never line up: [size, radians per second, start].
const unrest = {
  brow:[.05,1.1,.4], inner:[.07,1.7,2.1], tilt:[.08,.9,4], lids:[.05,1.4,5.2], corners:[.05,.8,1.1], press:[.06,1.9,3.3],
};
export function reportFace(seconds) {
  const t = voice(seconds), face = feeling(t);
  // The words she leans on carry more of it.
  const weight = accents.reduce((sum,accent) => sum+emphasis(t,accent),0);
  for (const key of ['brow','inner','lids']) face[key] *= 1+.12*weight;
  face.brow += .06*weight;
  for (const [key,[size,rate,start]] of Object.entries(unrest)) {
    face[key] += size*(.6*Math.sin(rate*t+start)+.4*Math.sin(2.3*rate*t+1.7*start));
  }
  return { ...face, press:Math.max(0,face.press), part:Math.max(0,face.part) };
}

// Time the contact itself to the glance. Keep watching him through the
// handover after “controller”, then blink as she looks for the backup.
const blinks = [
  { at:we-.24, closing:.083, shut:.033, opening:.155 },
  { at:backup-.32, closing:.076, shut:.027, opening:.15 },
  { at:no-.86, closing:.08, shut:.034, opening:.17 },
  { at:no+.03, closing:.23, shut:.052, opening:.39, depth:.14 },
  { at:i-.54, closing:.081, shut:.036, opening:.16 },
  // Hold for a beat on the exhale after “myself”.
  { at:myself+1.05, closing:.105, shut:.135, opening:.207 },
  { at:reserve-.09, closing:.079, shut:.029, opening:.146 },
];
export function reportBlink(seconds) {
  return lidPosition(blinks,voice(seconds));
}

function voice(seconds) {
  return seconds-timing(id).lead/1000;
}

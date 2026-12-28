// How the crew acts in clip 2: poses of the game's own faces, with the feelings of cold-plates-lines.mjs and mouths that follow the recordings.
import { openingAudio } from './opening-cues.mjs';
import { openingPerformances } from './speech-cues.mjs';
import { filmScore } from './film-score.mjs';
import { portraitCuts, portraitPose } from './opening-acting.mjs';
import { leastJerk, trailing } from './head-turn.mjs';
import * as p from './poses.mjs';
import { lines } from './cold-plates-lines.mjs';
import { withinReach } from './within-reach.mjs';

// Not everybody knows where to find everybody else, see `marks` in poses.mjs.
const known = { pilot:{ hana:'crew', engineer:'crew' }, hana:{ pilot:'malik' }, captain:{}, engineer:{ pilot:'crew' } };
const pose = name => { if (!p[name]) throw new Error('no pose '+name); return p[name]; };
// Father and daughter at the window. A look at each other goes as far to the side as the paintings carry, about 17 degrees with head
// and eyes together, and no farther. So the shot puts whoever is looked at into that direction: she looks past us up to him, and he,
// where he stands behind her, down to her. `lost` is how he looks when he thinks of something that he does not like.
const beside = { captain:{ gazeX:.70, gazeY:1.25, turn:.33, nod:.35 }, hana:{ gazeX:.74, gazeY:-.12, turn:.31, nod:-.08 } };
// The same, but only for her: the eyes go down as far as the painting carries them.
const down = { gazeX:.95, gazeY:1.95, turn:.33, nod:.35 };
const lost = { gazeX:.34, gazeY:.60, turn:.20, nod:.22 };
function look(who, text, atWindow) {
  if (text.startsWith('lost ')) return { ...pose(text.slice(5)), ...lost };
  if (text.startsWith('down ')) return { ...pose(text.slice(5)), ...down };
  if (text.startsWith('beside ')) return { ...pose(text.slice(7)), ...beside[who] };
  if (!text.startsWith('to ')) return pose(text);
  const [, whom, as] = text.split(' ');
  // At the window the two stand at different heights, much closer
  // together than when they speak across the bridge.
  if (atWindow && (who === 'hana' && whom === 'captain' || who === 'captain' && whom === 'hana')) {
    return { ...pose(as), ...beside[who] };
  }
  return p.toward(known[who][whom] ?? whom, pose(as));
}
// People who stay in the picture from one line to the next. They act through all of it as one take, so the breath,
// the feeling, the eyes and the head go on, and the words of each line stay a layer of their own. Everybody else
// has one line to a take. `seen` is when the face is on screen, on the clock of the film, for the large faces, whose
// eyes live before and after their words too. `glances` are looks in the silence, as [when, look], and `swallows` the
// moments at which somebody who listens swallows. `stirs` are small movements of the face that no feeling makes by itself:
// from when, for how long, how quickly they come and go, and what is added to which control. `awake` opens the eyes and
// lifts the brows, `eased` lets go of the painted frown. `eyeContact` holds a look between two turns.
const surprise = (at, much = 1, holds = .34) => ({ at, holds, rises:.22, falls:.7, adds:{ awake:much, squint:-.16*much, nod:-.05*much } });
const relaxed = (from, to) => ({ at:from-.15, holds:to-from-.65, rises:.8, falls:.9, adds:{ eased:1, brow:.10, inner:.15, squint:-.05 } });
// She listens or asks with an open face. Her smile waits for what makes her happy.
const attentive = (from, to, much) => ({ at:from, holds:to-from-.5, rises:.3, falls:.3, adds:{ smile:-much, brow:.10, inner:.08, squint:-.12 } });
const together = [
  // Malik checks the clock, then looks up for dawn.
  { of:[2], glances:[[23.36, 'windowView']], stirs:[
    { at:22.33, holds:.31, rises:.27, falls:.48, adds:{ brow:-.20, squint:.17, smile:-.08 } },
  ] },
  { of:[3, 4], seen:[29.3, 38.7], stirs:[
    surprise(29.24, 1, .5), surprise(29.86, .6),
    // Excitement on “both”. The brow settles before she turns to thank
    // the architect. One corner leads, then the eyes join the smile.
    { at:30.66, holds:.25, rises:.26, falls:.63, adds:{ tilt:.18, brow:.11, asymmetry:-.12 } },
    { at:32.27, holds:.37, rises:.38, falls:.53, adds:{ smile:-.13, squint:-.15 } },
    { at:33.01, holds:.27, rises:.43, falls:.83, adds:{ asymmetry:-.21, tilt:.13 } },
    { at:34.39, holds:.23, rises:.46, falls:1.05, adds:{ squint:.09, inner:.09, smile:.07 } },
    { at:35.1, holds:.5, rises:.8, falls:1.3, adds:{ nod:.15, incline:-.9, smile:-.05 } },
    { at:36.6, holds:1.7, rises:.9, falls:1, adds:{ nod:-.05, turn:.06, incline:.7, smile:-.10, squint:-.12 } },
  ] },
  // He follows the edge of one plate, then lets the size sink in.
  { of:[45], stirs:[
    { at:38.19, holds:1.03, rises:.48, falls:.86, adds:{ tilt:-.17, squint:.21, lean:.2, smile:-.12 } },
    { at:40.66, holds:.56, rises:.42, falls:.71, adds:{ inner:.19, awake:.33, nod:-.06 } },
    { at:42.71, holds:.54, rises:.61, falls:1.06, adds:{ smile:.14, asymmetry:.21, squint:.17 } },
  ] },
  { of:[6], stirs:[attentive(44.8, 51.75, .47), surprise(51.6, .8)] },
  // Mara owns the mistake, then peers along the edge until she can hardly see it.
  { of:[7, 9], glances:[[62.48, 'to pilot steady'], [67.32, 'windowView']], eyeContact:[63.55, 65.37], stirs:[
    { at:53.10, holds:.78, rises:.34, falls:.72, adds:{ smile:-.26, tilt:-.32, inner:.17, asymmetry:-.17 } },
    { at:55.72, holds:.52, rises:.47, falls:.53, adds:{ squint:.18, brow:-.21, smile:-.18, lean:.28 } },
    surprise(57.32, .58),
    { at:59.97, holds:.32, rises:.34, falls:.69, adds:{ tilt:-.24, brow:.17, nod:.064 } },
    // She catches Malik's objection, tries to keep a straight face and gives in on “bubbles”.
    { at:62.43, holds:.56, rises:.32, falls:.62, adds:{ tilt:.31, inner:.16, squint:-.18, incline:.33 } },
    { at:62.99, holds:.47, rises:.44, falls:.52, adds:{ smile:-.17, press:.26 } },
    { at:63.74, holds:.39, rises:.36, falls:.82, adds:{ asymmetry:.33, brow:.14 } },
    { at:64.09, holds:.37, rises:.48, falls:.67, adds:{ smile:.29, squint:.16 } },
    { at:64.55, holds:.25, rises:.3, falls:.4, adds:{ nod:-.10, breath:.18 } },
    { at:65.66, holds:.22, rises:.37, falls:.54, adds:{ tilt:-.31, smile:.13, asymmetry:-.19 } },
    { at:67.22, holds:.68, rises:.58, falls:.64, adds:{ smile:-.26, inner:-.21, squint:-.12 } },
    surprise(68.75, .63, .46),
    { at:69.62, holds:.53, rises:.56, falls:.86, adds:{ tilt:.26, asymmetry:.23, smile:.11 } },
  ] },
  // He checks the star, looks back to Mara for an answer, then catches
  // her joke. The corner of his mouth gives way before his eyes crease.
  { of:[8], seen:[59.5, 70], glances:[[62.48, 'windowView'], [63.66, 'to engineer question']], eyeContact:[65.96, 66.97], stirs:[
    // Two short chuckles escape before he tries to make his objection.
    { at:61.37, holds:.33, rises:.29, falls:.44, adds:{ smile:.21, squint:.19, tilt:-.26, inner:.09 } },
    { at:61.61, holds:.08, rises:.16, falls:.34, adds:{ nod:.09, breath:.19 } },
    { at:62.72, holds:.39, rises:.35, falls:.54, adds:{ squint:.19, brow:-.16, smile:-.16 } },
    { at:63.73, holds:.32, rises:.39, falls:.68, adds:{ tilt:.22, asymmetry:.21, brow:.12 } },
    { at:64.72, holds:.39, rises:.34, falls:.47, adds:{ smile:-.13, press:.18 } },
    { at:65.62, holds:.21, rises:.24, falls:.50, adds:{ tilt:.19, brow:.11, incline:-.32 } },
    { at:65.88, holds:.55, rises:.43, falls:.78, adds:{ smile:.32, asymmetry:-.23 } },
    { at:66.11, holds:.28, rises:.38, falls:.66, adds:{ squint:.23, nod:.08 } },
  ] },
  // Stay with Malik through “hope for us”, meeting the crew's eyes.
  { of:[12], glances:[[90.26, 'to crew steady']], eyeContact:[90.41,92.35], stirs:[
    { at:88.09, holds:1.03, rises:.47, falls:.58, adds:{ smile:-.28, inner:.21, brow:-.18, tilt:-.12 } },
    { at:90.17, holds:.46, rises:.52, falls:.82, adds:{ smile:.23, squint:.15, asymmetry:.15 } },
  ] },
  // Minho admires the engineering. His smile fades on “but”, before he looks away on “twice”.
  { of:[13, 15], seen:[90.9, 110], glances:[[104.7, 'lost steady']], eyeContact:[99.54, 100.93], swallows:[104.0], stirs:[
    relaxed(92.9, 96.5),
    { at:96.14, holds:2.30, rises:.62, falls:.68, adds:{ smile:-.24, squint:.16, tilt:-.13 } },
    { at:97.88, holds:1.36, rises:.71, falls:1.05, adds:{ inner:.18, brow:-.14, incline:-.30 } },
    { at:105.83, holds:.56, rises:.44, falls:.86, adds:{ brow:.16, tilt:.22, eased:.42, nod:-.05 } },
  ] },
  // She catches his doubt, then tries an explanation on him. The small, hopeful smile fades on “why”.
  { of:[14], seen:[90.9, 110], glances:[[99.35, 'beside steady'], [101.6, 'skyward'], [109.0, 'skyward']], swallows:[98.3], stirs:[
    { at:99.40, holds:2.41, rises:.54, falls:.93, adds:{ inner:.24, tilt:.15, squint:.10, smile:-.30 } },
    { at:103.02, holds:.39, rises:.41, falls:.79, adds:{ awake:.29, tilt:-.16, incline:-.29 } },
    { at:104.41, holds:1.47, rises:.74, falls:1.16, adds:{ smile:.14, asymmetry:.16, squint:.09 } },
    { at:108.35, holds:1.4, rises:.53, falls:.78, adds:{ smile:-.23, inner:.18, nod:.06 } },
  ] },
  // Mara follows a ray back into the star. Sophia has caught the “nearly”.
  // A rueful nod, then back to the display for the awkward part.
  { of:[17, 19], glances:[[115.35, 'windowView'], [119.23, 'to hana steady']], stirs:[
    { at:114.17, holds:.24, rises:.32, falls:.56, adds:{ tilt:.28, asymmetry:.18 } },
    { at:115.52, holds:.82, rises:.55, falls:.94, adds:{ brow:-.23, squint:.25, inner:-.19, smile:-.18 } },
    { at:117.68, holds:.27, rises:.39, falls:.60, adds:{ nod:.09, brow:.14, tilt:-.18 } },
    { at:119.2, holds:.32, rises:.36, falls:.63, adds:{ brow:.21, tilt:-.37, squint:-.16, inner:.17 } },
    { at:119.58, holds:.25, rises:.45, falls:.62, adds:{ smile:.19, asymmetry:-.3, nod:.11, press:.14 } },
    { at:120.54, holds:1.26, rises:.41, falls:.73, adds:{ smile:-.27, squint:.23, brow:-.24, inner:-.16 } },
    { at:123.24, holds:.78, rises:.48, falls:1.02, adds:{ inner:.21, arch:.18, tilt:.2, smile:-.15 } },
    { at:125.47, holds:.25, rises:.45, falls:.72, adds:{ nod:.08, inner:.17, squint:.14 } },
  ] },
  { of:[18], stirs:[attentive(118.2, 121.4, .42)] },
  // Tracking the motion takes concentration. On “there” he recognises the moon.
  { of:[20], stirs:[
    { at:126.88, holds:1.28, rises:.35, falls:.63, adds:{ squint:.29, smile:-.18, brow:-.16, lean:.23 } },
    surprise(128.98,.64,.21),
    { at:130.46, holds:.48, rises:.38, falls:.74, adds:{ nod:.072, tilt:-.16, inner:.15 } },
  ] },
  { of:[39], stirs:[
    { at:134.53, holds:.65, rises:.39, falls:.61, adds:{ smile:-.11, squint:.20, brow:-.20 } },
  ] },
  { of:[22], glances:[[141.49, 'controls'], [142.48, 'windowView']], eyeContact:[142.12,143.48], stirs:[
    { at:140.28, holds:.56, rises:.42, falls:.72, adds:{ tilt:-.23, squint:.29, lean:.18 } },
    { at:142.23, holds:.73, rises:.4, falls:.66, adds:{ smile:-.13, brow:-.15, inner:.21 } },
  ] },
  // She has a prediction but no evidence yet. The light should
  // arrive in the crater, and her attention goes there first.
  { of:[23], stirs:[attentive(143.98,147.62,.31)] },
  // Count against the display. His gaze settles before the final number.
  { of:[24], glances:[[157.98, 'controls'], [158.62, 'windowView']], stirs:[
    { at:156.16, holds:1.32, rises:.33, falls:1.01, adds:{ squint:.45, smile:.32, brow:.14 } },
    { at:158.63, holds:.28, rises:.29, falls:.52, adds:{ squint:.17, smile:.16, inner:.16, tilt:-.16 } },
  ] },
  { of:[25], stirs:[
    { at:175.12, holds:1.6, rises:.32, falls:.56, adds:{ smile:-.23, squint:.13, tilt:-.18 } },
    { at:176.06, holds:1.44, rises:.066, falls:.12, adds:{ gazeX:.19 } },
    { at:176.16, holds:.57, rises:.45, falls:.52, adds:{ turn:.058, inner:.12 } },
  ] },
  // Mara rules out waiting for a signal. The solution dawns on her in the breath before “every”.
  { of:[11], eyeContact:[83.1, 84.76], stirs:[
    { at:80.5, holds:1.41, rises:.5, falls:.72, adds:{ inner:-.28, brow:-.31, tilt:-.18, smile:-.29, squint:.23 } },
    surprise(83.08, .61, .25),
    { at:83.59, holds:.27, rises:.41, falls:.61, adds:{ asymmetry:.3, tilt:.14 } },
    { at:84.85, holds:.46, rises:.58, falls:.93, adds:{ smile:.18, squint:.18, nod:.05 } },
  ] },
  // Keep the blink at the end of "speed" and the one with the turn
  // to the crew. She is counting the seconds in between.
  { of:[10], eyeContact:[74.36,76.76], stirs:[
    { at:72.0, holds:.9, rises:.35, falls:.6, adds:{ smile:.26, squint:.16 } },
    { at:75.02, holds:.38, rises:.36, falls:.72, adds:{ inner:.11, tilt:.12, nod:.044 } },
  ] },
  // First she picks out one monolith, then the whole field. She checks the reading before looking back up.
  { of:[26], glances:[[181.68, 'readLog'], [182.82, 'windowView']], stirs:[
    { at:178.65, holds:.69, rises:.36, falls:.53, adds:{ brow:-.28, tilt:-.31, squint:.34, smile:-.29 } },
    surprise(180.06, .78, .42),
    { at:181.53, holds:.57, rises:.39, falls:.68, adds:{ smile:-.26, inner:-.21, squint:.22 } },
    { at:182.91, holds:.48, rises:.5, falls:.83, adds:{ inner:.19, tilt:.16, smile:.21, asymmetry:.19 } },
  ] },
  { of:[27], stirs:[attentive(183.8, 189.0, .42), surprise(185.55, 1, .45), surprise(187.25, .6)] },
  // On “moon” he turns the question from the image to Mara.
  { of:[28], stirs:[
    { at:189.98, holds:.55, rises:.31, falls:.53, adds:{ brow:-.18, squint:.27, smile:-.19 } },
    { at:191.61, holds:.47, rises:.38, falls:.66, adds:{ tilt:.32, inner:.18, incline:.28 } },
  ] },
  // The conditions are ordinary facts to Mara. How long this could last strikes her as she says it.
  { of:[29], glances:[[195.4, 'study'], [196.35, 'to pilot steady']], stirs:[
    { at:194.03, holds:.26, rises:.38, falls:.67, adds:{ nod:.086, tilt:-.31, smile:-.12 } },
    { at:195.41, holds:.69, rises:.39, falls:.65, adds:{ brow:-.28, inner:-.14, squint:.21, smile:-.28 } },
    { at:197.78, holds:.54, rises:.55, falls:.87, adds:{ inner:.19, tilt:.17, asymmetry:.24 } },
    { at:198.45, holds:.35, rises:.25, falls:.5, adds:{ awake:.45, brow:.10 } },
    { at:198.73, holds:.51, rises:.52, falls:.73, adds:{ smile:.29, squint:.21 } },
  ] },
  // Sophia works it out. Her eyes open on “Oh” and the smile catches up on “library”.
  // The offer to go there is tentative, one corner first.
  { of:[30, 32], seen:[200, 210], atWindow:true, blinkAt:202.06, eyeContact:[205.12,205.91], stirs:[
    { at:199.86, holds:1.44, rises:.46, falls:.58, adds:{ smile:-.26, inner:.14, brow:-.12, squint:.14 } },
    surprise(202.3, .5),
    { at:203.91, holds:.58, rises:.48, falls:.85, adds:{ smile:.14, squint:.10, awake:.34 } },
    { at:207.74, holds:.16, rises:.34, falls:.62, adds:{ asymmetry:.21, tilt:.16 } },
    { at:208.04, holds:.54, rises:.62, falls:.82, adds:{ smile:.24, squint:.18 } },
  ] },
  // He has almost finished answering when one corner of her mouth
  // lifts. The smile reaches her eyes as the camera settles on her.
  { of:[43], seen:[213.9, 222], glances:[[219.25, 'beside steady'], [221.53, 'skyward']], eyeContact:[219.72, 221.18], stirs:[
    { at:216.42, holds:.54, rises:.45, falls:.78, adds:{ asymmetry:.25, tilt:-.17, squint:.11 } },
    { at:219.74, holds:.22, rises:.49, falls:.92, adds:{ asymmetry:-.21, tilt:.14, inner:.13 } },
    { at:219.93, holds:.26, rises:.86, falls:1.17, adds:{ smile:.33, incline:-.74, brow:-.10 } },
    { at:220.15, holds:.19, rises:.75, falls:.84, adds:{ squint:.34, press:.12, nod:.072 } },
    // A small refixation from his mouth to his eyes. Let the chin
    // recover on a breath before she looks back out of the window.
    { at:220.51, holds:.58, rises:.05, falls:.07, adds:{ gazeX:.042, gazeY:-.093, follow:-.093 } },
    { at:220.9, holds:.1, rises:.49, falls:.59, adds:{ breath:.14, nod:-.055, asymmetry:.12 } },
  ] },
  // He weighs her offer until “keep the light on”. When he looks down at her, the
  // lids follow his eyes. A private smile starts before his answer and grows after it.
  { of:[31, 33, 44], seen:[204.2, 222], atWindow:true, glances:[[218.30, 'down steady'], [221.2, 'skyward']], swallows:[216.4],
    stirs:[
      { at:207.45, holds:.2, rises:.8, falls:.9, adds:{ turn:-.09, nod:-.05 } },
      { at:208.72, holds:1.89, rises:.57, falls:1.12, adds:{ smile:-.19, squint:.12, inner:.14, tilt:.14 } },
      relaxed(211.7, 222.4),
      { at:213.18, holds:.73, rises:.46, falls:1.12, adds:{ smile:.11, squint:.13, asymmetry:.10 } },
      { at:217.34, holds:.38, rises:.59, falls:.86, adds:{ asymmetry:-.19, tilt:.20, inner:.12 } },
      { at:218.3, holds:1.6, rises:.6, falls:.8, adds:{ smile:.12, squint:.10, inner:.06 } },
      { at:218.43, holds:.11, rises:.26, falls:.62, adds:{ breath:-.17, nod:.054, eased:.06 } },
      { at:219.8, holds:.84, rises:.55, falls:1.26, adds:{ smile:.24, squint:.12 } },
    ] },
  // The camera cuts to the ship, but the man giving the order is
  // still smiling at his daughter. Authority returns on "Malik".
  { of:[34], eyeContact:[223.72,224.65], stirs:[
    { at:221.34, holds:.2, rises:.52, falls:1.02, adds:{ smile:.17, inner:.35, eased:.88, squint:.09 } },
  ] },
  { of:[35], stirs:[
    { at:228.88, holds:.1, rises:.26, falls:.43, adds:{ nod:.14, smile:.10 } },
    { at:229.97, holds:.49, rises:.42, falls:.72, adds:{ smile:-.12, tilt:-.25, inner:.16 } },
    { at:231.79, holds:.76, rises:.43, falls:.72, adds:{ squint:.23, brow:-.23, lean:.20 } },
  ] },
  { of:[36], stirs:[
    { at:234.76, holds:.08, rises:.30, falls:.46, adds:{ nod:.14, eased:.42, smile:.085 } },
  ] },
  // He looks down to whoever is watching. With the chin lower and the lids open one sees his eyes.
  { of:[37, 38], seen:[245.4, 262], swallows:[254.5, 259.6], stirs:[
    { at:240, holds:30, rises:1, falls:1, adds:{ turn:-.07, nod:.16, squint:-.40, awake:.55, eased:.45, inner:.12 } },
    // He weighs how little light they have. His face softens when he names Sophia.
    { at:248.32, holds:.47, rises:.38, falls:.80, adds:{ inner:.20, tilt:.14, squint:.18, smile:-.10 } },
    { at:252.03, holds:.66, rises:.53, falls:.99, adds:{ inner:.14, smile:.18, asymmetry:.12, eased:.36 } },
    { at:252.31, holds:.60, rises:.48, falls:.73, adds:{ squint:.15, brow:.08 } },
    // He breathes in, nods once and waits for an answer. His gaze stays with the viewer.
    { at:256.95, holds:.1, rises:.55, falls:.55, adds:{ nod:-.13, breath:.30 } },
    { at:257.75, holds:.15, rises:.4, falls:.7, adds:{ nod:.09 } },
    { at:258.17, holds:.54, rises:.44, falls:.93, adds:{ tilt:-.13, smile:.13, brow:.09, squint:.16 } },
  ] },
];
/** How much of a movement is there at TIME, from 0 to 1. */
const shareOf = ({ at, holds, rises, falls }, time) => leastJerk((time-at)/rises)*(1-leastJerk((time-at-rises-holds)/falls));
function stirred(pose, stirs, time) {
  let face = pose;
  for (const stir of stirs) {
    const share = shareOf(stir, time);
    if (!share) continue;
    if (face === pose) face = { ...pose };
    for (const key in stir.adds) face[key] = (face[key] ?? 0)+share*stir.adds[key];
  }
  // Two surprises in a row do not open the eyes twice as far.
  if (face.awake > 1) face.awake = 1;
  return face;
}
/**
 * One take of one person. Each of its PARTS is a line: { who, words, act, begins, lasts, cue }, times on the clock of the film.
 * The game's acting reads its lines from shared tables (opening-acting.mjs, speech and score), so a take enters itself there, under
 * ids that no line of the game has.
 */
export function takeFrom(id, parts, { seen, glances = [], swallows = [], stirs = [], eyeContact, blinkAt, atWindow } = {}) {
  const [{ begins, who }] = parts;
  const facing = text => look(who, text, atWindow);
  parts.forEach(({ act, words, lasts, cue }, i) => {
    const clip = id+'-'+i;
    openingPerformances[clip] = cue ?? ['0SIL', Object.fromEntries(words.toLowerCase().replace(/’/g, "'").replace(/[^a-z' ]/g, '').split(' ').map((w, k, all) => [w, Math.round(100*lasts*k/all.length)]).reverse())];
    filmScore[clip] = { accents:[], stress:0, end:act.end ?? 'ease', undertone:[p.composed, p.fond], to:act.to, mood:act.mood, turns:act.turns, plannedTurns:true,
      // However long somebody else speaks in between, they stay.
      ...(i ? { before:{} } : {}),
      looks:act.looks.map(x => Array.isArray(x) ? [x[0], facing(x[1]), x[2] ?? 0] : facing(x)),
      cues:(act.cues ?? []).map(([at, emotion, intensity, hold, offset]) => ({ at, emotion, intensity, attack:.45, hold, ...(offset ? { offset } : {}) })) };
  });
  const last = parts.at(-1);
  openingAudio[id] = { duration:last.begins+last.lasts-begins, starts:parts.map(line => line.begins-begins) };
  const shot = { id, scene:'orbit', swallows:swallows.map(at => at-begins), seen:seen?.map(at => at-begins), glances:glances.map(([at, text]) => ({ at:at-begins, aim:p.aimOf(facing(text), who) })),
    // The First Word groups lines by camera take, but its recordings keep their script numbers.
    lines:parts.map((line, i) => ({
      person:who, words:line.words,
      motion:id.startsWith('first-word ') && Number.isInteger(line.n) ? 'first-word-'+line.n : id+'-'+i,
      pause:i ? line.begins-parts[i-1].begins-parts[i-1].lasts : 0,
    })) };
  const cutsOf = other => other.cuts ??= portraitCuts(other, new Map()), [cut] = cutsOf(shot);
  // The brow samples the lids on both sides of this frame. Give it
  // the actual blink, including a held gaze or an intentional closure.
  if (eyeContact || blinkAt !== undefined) {
    const sample = cut.eyes;
    cut.eyes = elapsed => {
      const eyes = sample(elapsed), time = elapsed+begins;
      let blink = eyes.blink;
      if (eyeContact) {
        const [from,to] = eyeContact;
        const held = leastJerk((time-from)/.15)*leastJerk((to-time)/.15);
        blink *= 1-held;
      }
      if (blinkAt !== undefined) {
        const closure = leastJerk((time-blinkAt+.08)/.08)*leastJerk((blinkAt+.20-time)/.17);
        blink = Math.max(blink,closure);
      }
      return { ...eyes, blink };
    };
  }
  return { begins, plan:cut.turning, pose(time) {
    const face = stirred(portraitPose(cutsOf, shot, cut, time-begins, false), stirs, time);
    // How the muscles between the brows are held, for the renderer. The Captain is painted with a frown, so his can also let go.
    const change = .6*(face.frown ?? 0)-(face.eased ?? 0);
    face.knit = [change, 1, Math.min(1, Math.max(0, change+(who === 'captain' ? 1 : 0)))];
    // Whatever adds up here, nobody turns or looks farther than their painting carries.
    return withinReach(face, who);
  } };
}
const takes = [...together, ...lines.filter(({ n }) => !together.some(({ of }) => of.includes(n))).map(({ n }) => ({ of:[n] }))];
/** The take of line N: when it begins, the plan of its turns, and the pose at a time. */
export function takeOf(n) {
  const take = takes.find(({ of }) => of.includes(n));
  return take.made ??= takeFrom('cold-plates-'+take.of[0], take.of.map(k => {
    const part = lines.find(line => line.n === k);
    // The camera can start its move while the speaker finishes a quiet answer.
    return part.spokenFor ? { ...part, lasts:part.spokenFor } : part;
  }), take);
}
/** What the speaker of line N does at TIME, in seconds of the film. Lines of one take answer alike. */
export const actingAt = (n, time) => takeOf(n).pose(time);
/** How far free hair lags behind the turn and the nod of the head of line N's speaker. */
export function hairLagAt(n, time) {
  // The two axes need the very same instants. Keep one sample of each
  // pose for this frame only, so a seek never inherits previous motion.
  const { pose } = takeOf(n), samples = new Map();
  function sample(t) {
    if (!samples.has(t)) samples.set(t, pose(t));
    return samples.get(t);
  }
  return ['turn', 'nod'].map(key => trailing(t => sample(t)[key], time));
}

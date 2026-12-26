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
function look(who, text) {
  if (text.startsWith('lost ')) return { ...pose(text.slice(5)), ...lost };
  if (text.startsWith('down ')) return { ...pose(text.slice(5)), ...down };
  if (text.startsWith('beside ')) return { ...pose(text.slice(7)), ...beside[who] };
  if (!text.startsWith('to ')) return pose(text);
  const [, whom, as] = text.split(' '); return p.toward(known[who][whom] ?? whom, pose(as));
}
// People who stay in the picture from one line to the next. They act through all of it as one take, so the breath,
// the feeling, the eyes and the head go on, and the words of each line stay a layer of their own. Everybody else
// has one line to a take. `seen` is when the face is on screen, on the clock of the film, for the large faces, whose
// eyes live before and after their words too. `glances` are looks in the silence, as [when, look], and `swallows` the
// moments at which somebody who listens swallows. `stirs` are small movements of the face that no feeling makes by itself:
// from when, for how long, how quickly they come and go, and what is added to which control. `awake` opens the eyes and
// lifts the brows, `eased` lets go of the painted frown. After `awakeFrom` nobody blinks any more.
const surprise = (at, much = 1, holds = .34) => ({ at, holds, rises:.22, falls:.7, adds:{ awake:much, squint:-.16*much, nod:-.05*much } });
const relaxed = (from, to) => ({ at:from-.15, holds:to-from-.65, rises:.8, falls:.9, adds:{ eased:1, brow:.10, inner:.15, squint:-.05 } });
// She listens or asks with an open face. Her smile waits for what makes her happy.
const attentive = (from, to, much) => ({ at:from, holds:to-from-.5, rises:.3, falls:.3, adds:{ smile:-much, brow:.10, inner:.08, squint:-.12 } });
const together = [
  { of:[3, 4], seen:[29.3, 38.7], stirs:[surprise(29.24, 1, .5), surprise(29.86, .6), { at:35.1, holds:.5, rises:.8, falls:1.3, adds:{ nod:.15, incline:-.9, smile:-.05 } }, { at:36.6, holds:1.7, rises:.9, falls:1, adds:{ nod:-.05, turn:.06, incline:.7, smile:-.10 } }] },
  { of:[6], stirs:[attentive(44.8, 51.75, .47), surprise(51.6, .8)] },
  { of:[7, 9], seen:[45, 70], stirs:[{ at:63.62, holds:.75, rises:.22, falls:.6, adds:{ smile:.30, asymmetry:.22, brow:.16, squint:.08 } }, { at:64.55, holds:.25, rises:.3, falls:.4, adds:{ nod:-.10, breath:.18 } }] },
  { of:[8], seen:[59.5, 70] },
  { of:[13, 15], seen:[90.9, 110], glances:[[104.7, 'lost steady']], swallows:[104.0], stirs:[relaxed(92.9, 96.5)] },
  { of:[14], seen:[90.9, 110], glances:[[99.35, 'beside steady'], [101.6, 'skyward'], [109.0, 'skyward']], swallows:[98.3] },
  { of:[17, 19] },
  { of:[18], stirs:[attentive(118.2, 121.4, .42)] },
  { of:[10], stirs:[{ at:72.0, holds:.9, rises:.35, falls:.6, adds:{ smile:.26, squint:.16 } }] },
  { of:[27], stirs:[attentive(183.8, 189.0, .42), surprise(185.55, 1, .45), surprise(187.25, .6)] },
  { of:[29], glances:[[195.4, 'study'], [196.35, 'to pilot steady']], stirs:[{ at:198.45, holds:.35, rises:.16, falls:.5, adds:{ awake:.45, brow:.10 } }] },
  { of:[30, 32], seen:[200, 210], stirs:[{ at:201.98, holds:.03, rises:.08, falls:.17, adds:{ blink:1 } }, surprise(202.3, .5), surprise(203.96, 1, .6)] },
  // She says it to the star. He turns to her before he answers, and to his answer she turns as well, and smiles.
  { of:[43], seen:[213.9, 222], glances:[[219.25, 'beside steady'], [221.3, 'skyward']], stirs:[{ at:219.7, holds:1.7, rises:.55, falls:.8, adds:{ smile:.24, squint:.10 } }] },
  // He says it down to her and stays with her. Proud, and quiet: a small smile while he speaks, and more of it with closed lips when he has said it, most of it in his eyes. His brow stays easy from the library on.
  // By the time he glances down to her the lens is on him, and his lids go with his eyes, so that one sees it.
  // Before the great screen he asks, and turns to her for the answer.
  { of:[31, 33, 44], seen:[204.2, 222], glances:[[206.75, 'beside steady'], [218.30, 'down steady'], [221.2, 'skyward']], swallows:[216.4],
    // While she answers his head goes on moving a little.
    stirs:[{ at:207.45, holds:.2, rises:.8, falls:.9, adds:{ turn:-.09, nod:-.05 } }, { at:219.8, holds:1.4, rises:.55, falls:.7, adds:{ smile:.24, squint:.12 } }, relaxed(211.7, 222.4), { at:218.45, holds:1.30, rises:.35, falls:.6, adds:{ blink:.26 } }, { at:218.3, holds:1.6, rises:.6, falls:.8, adds:{ smile:.12, squint:.10, inner:.06 } }] },
  // He looks down to whoever is watching. With the chin lower and the lids open one sees his eyes.
  { of:[37, 38], seen:[245.4, 262], swallows:[254.5, 259.6], stirs:[{ at:240, holds:30, rises:1, falls:1, adds:{ nod:.16, squint:-.40, awake:.55, eased:.45, inner:.12 } },
    // After his last word he breathes in, nods to us once and waits for an answer. The eyes stay on us and never quite stand still.
    { at:256.95, holds:.1, rises:.55, falls:.55, adds:{ nod:-.13, breath:.30 } }, { at:257.75, holds:.15, rises:.4, falls:.7, adds:{ nod:.09 } }, { at:258.35, holds:.5, rises:.3, falls:.5, adds:{ smile:.10, brow:.07 } },
    ...[[257.9, .10], [258.7, -.09], [259.3, .08], [260.2, -.10]].map(([at, gazeX]) => ({ at, holds:.42, rises:.04, falls:.04, adds:{ gazeX } }))] },
];
/** How much of a movement is there at TIME, from 0 to 1. */
const shareOf = ({ at, holds, rises, falls }, time) => leastJerk((time-at)/rises)*(1-leastJerk((time-at-rises-holds)/falls));
function stirred(pose, stirs, time) {
  const all = stirs.map(stir => [shareOf(stir, time), stir.adds]).filter(([share]) => share > 0);
  if (!all.length) return pose;
  const face = { ...pose };
  for (const [share, adds] of all) for (const key in adds) face[key] = (face[key] ?? 0)+share*adds[key];
  // Two surprises in a row do not open the eyes twice as far.
  if (face.awake > 1) face.awake = 1;
  return face;
}
/**
 * One take of one person. Each of its PARTS is a line: { who, words, act, begins, lasts, cue }, times on the clock of the film.
 * The game's acting reads its lines from shared tables (opening-acting.mjs, speech and score), so a take enters itself there, under
 * ids that no line of the game has.
 */
export function takeFrom(id, parts, { seen, glances = [], swallows = [], stirs = [], awakeFrom = Infinity } = {}) {
  const [{ begins, who }] = parts;
  parts.forEach(({ act, words, lasts, cue }, i) => {
    const clip = id+'-'+i;
    openingPerformances[clip] = cue ?? ['0SIL', Object.fromEntries(words.toLowerCase().replace(/’/g, "'").replace(/[^a-z' ]/g, '').split(' ').map((w, k, all) => [w, Math.round(100*lasts*k/all.length)]).reverse())];
    filmScore[clip] = { accents:[], stress:0, end:act.end ?? 'ease', undertone:[p.composed, p.fond], to:act.to, mood:act.mood, turns:act.turns, plannedTurns:true, pictures:30,
      // However long somebody else speaks in between, they stay.
      ...(i ? { before:{} } : {}),
      looks:act.looks.map(x => Array.isArray(x) ? [x[0], look(who, x[1]), x[2] ?? 0] : look(who, x)),
      cues:(act.cues ?? []).map(([at, emotion, intensity, hold, offset]) => ({ at, emotion, intensity, attack:.45, hold, ...(offset ? { offset } : {}) })) };
  });
  const last = parts.at(-1);
  openingAudio[id] = { duration:last.begins+last.lasts-begins, starts:parts.map(line => line.begins-begins) };
  const shot = { id, scene:'orbit', swallows:swallows.map(at => at-begins), seen:seen?.map(at => at-begins), glances:glances.map(([at, text]) => ({ at:at-begins, aim:p.aimOf(look(who, text), who) })),
    lines:parts.map((line, i) => ({ person:who, words:line.words, pause:i ? line.begins-parts[i-1].begins-parts[i-1].lasts : 0 })) };
  const cutsOf = other => other.cuts ??= portraitCuts(other, new Map()), [cut] = cutsOf(shot);
  return { begins, plan:cut.turning, pose(time) {
    const face = stirred(portraitPose(cutsOf, shot, cut, time-begins, false), stirs, time);
    // How the muscles between the brows are held, for the renderer. The Captain is painted with a frown, so his can also let go.
    const change = .6*(face.frown ?? 0)-(face.eased ?? 0);
    face.knit = [change, 1, Math.min(1, Math.max(0, change+(who === 'captain' ? 1 : 0)))];
    // Whatever adds up here, nobody turns or looks farther than their painting carries.
    return withinReach(time > awakeFrom ? { ...face, blink:0 } : face, who);
  } };
}
const takes = [...together, ...lines.filter(({ n }) => !together.some(({ of }) => of.includes(n))).map(({ n }) => ({ of:[n] }))];
/** The take of line N: when it begins, the plan of its turns, and the pose at a time. */
export const takeOf = n => { const take = takes.find(({ of }) => of.includes(n)); return take.made ??= takeFrom('cold-plates-'+take.of[0], take.of.map(k => lines.find(line => line.n === k)), take); };
/** What the speaker of line N does at TIME, in seconds of the film. Lines of one take answer alike. */
export const actingAt = (n, time) => takeOf(n).pose(time);
/** How far free hair lags behind the turn and the nod of the head of line N's speaker. */
export const hairLagAt = (n, time) => ['turn','nod'].map(key => trailing(t => actingAt(n, t)[key], time));

import { createBodyTrack } from '../face-engine/body-track.mjs';
import { createEmotionTrack } from '../face-engine/emotions.mjs';
import { createHeldFeeling } from '../face-engine/held-feeling.mjs';
import { headRadians } from '../face-engine/pose-units.mjs';
import { createRestingMouth } from '../face-engine/resting-mouth.mjs';
import { createSpeechTrack } from '../face-engine/speech-track.mjs';
import { createSpokenMouth, readSounds } from '../face-engine/spoken-mouth.mjs';
import { accentTimes, changeTimes, direction, facingTimes, lineAims, stressOf, subtext } from './acting.mjs';
import { plannedEverywhere, planTurns } from './head-turn.mjs';
import { articulation, shortPauses, speechPauses, speechPhrases, speechStresses, spokenStretches } from './articulation.mjs';
import { planLooks, speakingEyes, turnsOf } from './attention.mjs';
import { closeupReaction } from './closeup-reactions.mjs';
import { deliveries } from './delivery-cues.mjs';
import { filmScore } from './film-score.mjs';
import { performances, openingPerformances } from './speech-cues.mjs';
import { actorKey, cast } from './crew-cast.mjs';
import { seedOf } from './seed.mjs';
import { marks } from './poses.mjs';
import { withinPainting } from './portrait-range.mjs';
export { cast };

const ease=x=>x<=0 ? 0 : x>=1 ? 1 : x*x*(3-2*x);
const signed=x=>Math.max(-1,Math.min(1,x));

// `deliveries` was filled when it was loaded. The notes of a line that came into the score later have cues as well.
const scored=clip=>filmScore[clip]?.cues ? { cues:filmScore[clip].cues } : {};

// The host clock can be a continuous reel or a single answer. Only
// this boundary converts the alignment's centiseconds and scene offsets.
// `person` is who speaks: a look towards somebody depends on where they are.
// Without notes in the score a line is an answer to whoever watches.
export function planLine({clip,person,track,start=0,end,narration=false,reading}, settings=deliveries[clip] ?? scored(clip)) {
  const film=Object.hasOwn(openingPerformances,clip);
  // The third part of a performance has every sound to the thousandth of a second, for a mouth of its own.
  const [,starts,sheet]=reading ?? (film ? openingPerformances : performances)[clip] ?? [];
  const timing=reading ?? clip;
  const words=Object.fromEntries(Object.entries(starts ?? {}).map(([key,cs])=>[key,cs/100]));
  const duration=end-start;
  const preRoll=film ? .09 : 0;
  const notes=filmScore[clip];
  const feeling={ mood:notes?.mood, end:notes?.end, ...settings };
  const emotion=createEmotionTrack({ ...feeling, words });
  const sampleSpeech=createSpeechTrack({
    track, duration, speech:settings.speech, preRoll,
    articulate:(t,solve)=>articulation(clip,t,.8,solve,duration,settings.speech?.effort),
  });
  const blocking=closeupReaction(clip,start,starts);
  // Where the eyes and the head go can be a layer of its own, so that it runs through several lines.
  // An exchange that is blocked move by move brings its own places and times, and of somebody unknown nobody
  // knows where they find things.
  const planned=!blocking && Object.hasOwn(marks,person ?? '') && (notes?.plannedTurns ?? plannedEverywhere);
  const aims=planned ? lineAims(clip,duration,starts,person).map(aim=>({ ...aim, at:start+aim.at })) : undefined;
  const turning=aims && planTurns(aims);
  const feelingAt=time=>{
    const t=time-start;
    const look=direction(clip,t,duration,starts,person,planned), mood=subtext(clip,t,starts);
    // Both the place looked at and the slow feeling tilt the head.
    return emotion(t,{ ...look, ...mood, incline:look.incline+mood.incline, ...blocking?.(time) });
  };
  const intent=turning ? time=>placed(feelingAt(time),turning(time)) : feelingAt;
  const changes=[start,...[...changeTimes(clip,starts,duration,person),...emotion.changes].map(t=>start+t),
    ...blocking?.changes ?? []].sort((a,b)=>a-b);
  return { clip, track, start, end, preRoll, narration, to:notes?.to ?? 'viewer', stress:notes?.stress ?? 0, follows:notes?.before?.follows, intent, expression:turning && feelingAt, aims, turning, changes,
    holds:feeling.end === 'hold', missing:emotion.missing,
    // The words on which the feeling changes, on the host clock.
    cued:(settings.cues ?? []).map(({ at }) => words[at]).filter(Number.isFinite).map(at => start+at),
    // The stretches in which the eyes stay with the listener.
    held:(notes?.stay ?? []).map(([first,last]) => [start+words[first]-.2,start+words[last]+.6]),
    // The stretches that are said eye to eye with whoever watches.
    facing:facingTimes(clip,starts,duration).map(([from,to]) => [start+from,start+to]),
    pauses:speechPauses(timing,start,end), shortPauses:shortPauses(timing,start,end), accents:accentTimes(clip,starts),
    phrases:speechPhrases(timing,start,end), stretches:spokenStretches(timing,start,end),
    stresses:speechStresses(timing,start,end),
    sounds:sheet && readSounds(sheet,start,end),
    speak:(time,base)=>sampleSpeech(time-start,base) };
}

/** A face with the place of the eyes and the head added to it. */
export function placed(face,there) {
  const pose={ ...face };
  for (const key in there) pose[key]=(face[key] ?? 0)+there[key];
  return pose;
}

// An authored accent already moves the head. A second nod on the same
// word looks like a tic. An approved mark has settled that already, `accented`
// or with a draw of its own, and keeps it when a word next to it moves.
const accentReach = .45; // seconds
export function unaccentedStresses({start,accents,stresses}) {
  return stresses.filter(({ at, draw, accented }) => !accented &&
    (draw !== undefined || accents.every(accent => Math.abs(start+accent-at)>=accentReach)));
}

// Which way the brows go to mark a word, 1 up to -.6 down. Open brows go up.
// Brows that are already drawn together press closer, or every stressed word
// would wipe the frown off the face. The feeling around the word decides once:
// brows that change their mind within a stroke snap.
function markingBrows(at,feltBrow) {
  const around=[-.3,-.15,0,.15,.3].map(offset => feltBrow(at+offset));
  const felt=around.reduce((sum,brow) => sum+brow)/around.length;
  return 1-1.6*ease((-felt-.04)/.14);
}

// The breath and head movements of one person through consecutive lines,
// on the clock those lines were planned with. `turns` are the leaps of the eyes,
// `holds` the stretches in which the breath stands still, and `feltBrow` tells
// how high the feeling holds the brows.
export function speakerBody(lines,seed,{ period, brows },{ breathSeed, turns, holds, feltBrow=()=>0 } = {}) {
  return createBodyTrack({ seed, breathSeed, period, brows, turns, holds, tension:stressOf(lines),
    phrases:lines.flatMap(line => line.phrases), beats:lines.flatMap(unaccentedStresses).map(beat => ({ ...beat, brows:markingBrows(beat.at,feltBrow) })) });
}

// The draws suit the opening film: never two breaths through the nose in a row.
const restingDraws = { open:54, nose:28 };

// The mouth of one person through consecutive lines, also between them:
// (seconds, spoken face) => face. `lineAt` finds the line of a moment. A take
// with an edge has closed lips there, because another face takes over.
export function speakerMouth(lines,lineAt,edges) {
  // Lines whose sounds are known exactly share one mouth, which also knows what to do between them.
  if (lines.every(({ sounds }) => sounds)) {
    const mouth=createSpokenMouth(lines.flatMap(({ sounds }) => sounds),{ seed:seedOf(lines[0].clip) });
    // The live clock already gives the instant heard. The mouth anticipates vowels
    // itself, while consonant contacts stay on their recorded boundaries.
    return (time,face) => Object.assign(face,mouth(time,face));
  }
  return createRestingMouth({ ...edges, draws:restingDraws, phrases:lines.flatMap(line => line.stretches),
    shapeAt:time => speakCloseup(lineAt(time),time,{}) });
}

// The last feeling of a line that holds is back at its height this long before
// the end.
const lastMoment=1; // seconds

// How the feelings of one person ease and come back through consecutive lines.
// `handovers` are the moments at which the feeling of a further line comes up.
export function speakerFeeling(lines,seed,handovers=[]) {
  const { holds, end }=lines.at(-1);
  return createHeldFeeling({ seed,
    changes:[...lines.flatMap(line => line.changes),...handovers].sort((a,b) => a-b),
    beats:lines.flatMap(line => line.stresses), phrases:lines.flatMap(line => line.phrases),
    holdFrom:holds ? end-lastMoment : Infinity });
}

// The same movement in the units of a pose.
export function bodyPose({breath,pitch,yaw,roll,lean,brow}) {
  return { breath, lean, brow, nod:pitch/headRadians.nod,
    turn:yaw/headRadians.turn, incline:roll/headRadians.incline };
}

// Close-ups resolve individual changes between solve samples. Use a
// symmetric response in audio time so seeks and slower renderers get
// the same pose without delaying the consonants.
const jawAxes = ['mandible','forward','lateral'];
const articulators = ['jaw','raise','depress',
  'wide','round','pucker','funnel','dimple','compression'];

export function speakCloseup(line,time,base) {
  if (line.sounds) return { ...base };
  const face=line.speak(time,base);
  // A film line has a short lead-in. A self-contained interview
  // starts precisely at rest. Never borrow motion across either cut.
  const start=line.start-line.preRoll;
  if (time<=start || time>=line.end || line.end-start<.08) return face;
  let weight=ease((time-start)/.04)*ease((line.end-time)/.04);
  // The release and intake during a breath already have a slower
  // trajectory. Give it full control in the interior of the pause.
  for (const {from,to} of line.pauses) {
    if (time>from && time<to) weight*=1-ease((time-from)/.06)*ease((to-time)/.06);
  }
  const before=line.speak(time-.06), after=line.speak(time+.06);
  const a=line.speak(time-.04), b=line.speak(time-.02);
  const d=line.speak(time+.02), e=line.speak(time+.04);
  // The jaw is a single bone. Filter its three axes together over a
  // syllable, letting the lips reach contact on a shorter timescale.
  for (const key of jawAxes) {
    const value=(2*(before[key]+after[key])+4*(a[key]+e[key])+
      6*(b[key]+d[key])+7*face[key])/31;
    face[key]+=weight*(value-face[key]);
  }
  for (const key of articulators) {
    const value=(a[key]+4*b[key]+6*face[key]+4*d[key]+e[key])/16;
    // The edges must meet at M, P and B even if the jaw is moving.
    // Reduce the filter's influence smoothly near contact. Preserve
    // both a zero gap and the ease into it, even on a very fast stop.
    const target=key==='jaw' && value>face.jaw ? face.jaw*(2-face.jaw/value) : value;
    face[key]+=weight*(target-face[key]);
  }
  // A broad vowel recruits the cheek gradually. Let the pad trail the
  // lip corners by 20 ms and carry through a short consonant. This is
  // signed, so a rounded vowel relaxes the pull towards the ears.
  const cheek=(3*pull(before)+5*pull(a)+4*pull(b)+3*pull(d)+pull(after))/16;
  face.cheekPull=weight*cheek+(1-weight)*pull(face);
  // Keep the quicker tongue and tooth contacts on a shorter window.
  for (const key of ['tongue','dental']) {
    face[key]+=.2*weight*(b[key]+d[key]-2*face[key]);
  }
  return face;
}

function pull(frame) {
  return frame.wide*(1-frame.round)-.48*frame.round;
}

// Seconds by which the head and a corner of the mouth trail the acting.
export const trail=.115;

/** One recorded answer, planned like a shot of the film with a single line. */
export function planReply(personId,clip,duration,track,settings) {
  const person=actorKey(personId);
  const actor=cast[person] ?? cast.engineer;
  const narration=person==='hana' && /^(lost|shipyard|preface)-/.test(clip);
  const line=planLine({clip,person,track,end:duration,narration},settings);
  const looks=planLooks(person,[line],line.intent,undefined,{ turning:line.turning });
  // Nobody gives two answers with the same movements. With this divisor they
  // never add up to more than a portrait can show.
  const seed=seedOf('reply '+clip)/71;
  const feeling=speakerFeeling([line],seed+.11);
  return { line, looks, feeling, body:speakerBody([line],seed,actor,
    { breathSeed:actor.phase, turns:turnsOf(looks), feltBrow:time => feeling(time,line.intent(time)).brow }) };
}

// Absolute audio time drives the entire performance, including the slower
// head turn and breathing. A seek needs no sequence of warm-up frames.
export function auditionLine(personId,clip,duration,track,settings) {
  const person=actorKey(personId);
  const actor=cast[person] ?? cast.engineer;
  const { line, looks, feeling, body:bodyAt }=planReply(person,clip,duration,track,settings);
  const eyes=speakingEyes(person,[line],line.intent,looks);
  const mouth=speakerMouth([line],()=>line,{start:0,end:duration});
  return time=>{
    const body=bodyPose(bodyAt(time));
    const trailing=line.intent(time-trail);
    const pose=feeling(time,line.intent(time),{ pose:trailing, ago:trail });
    const base={...pose,...eyes(time)};
    const face=mouth(time,speakCloseup(line,time,base));
    const brow=signed(face.brow+actor.brow);
    face.breath=body.breath;
    face.brow=signed(brow+body.brow);
    face.smile=signed(face.smile+actor.smile);
    face.nod=signed(.68*pose.nod+.32*trailing.nod+body.nod);
    face.turn=.58*pose.turn+.42*trailing.turn+body.turn;
    face.incline+=body.incline;
    face.lean+=body.lean;
    face.squint=signed(face.squint+actor.squint+.17*Math.max(0,face.smile)+.11*Math.max(0,-brow));
    return withinPainting(face,person);
  };
}

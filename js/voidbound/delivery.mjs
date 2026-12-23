import { createBodyTrack } from '../face-engine/body-track.mjs';
import { createEmotionTrack } from '../face-engine/emotions.mjs';
import { headRadians } from '../face-engine/pose-units.mjs';
import { createSpeechTrack } from '../face-engine/speech-track.mjs';
import { accentTimes, direction, subtext } from './acting.mjs';
import { articulation, speechPauses, speechPhrases, speechStresses } from './articulation.mjs';
import { speakingEyes } from './attention.mjs';
import { closeupReaction } from './closeup-reactions.mjs';
import { filmScore } from './film-score.mjs';
import { deliveries } from './delivery-cues.mjs';
import { performances, openingPerformances } from './speech-cues.mjs';
import { actorKey, cast } from './crew-cast.mjs';
export { cast };

const ease=x=>x<=0 ? 0 : x>=1 ? 1 : x*x*(3-2*x);
const signed=x=>Math.max(-1,Math.min(1,x));

// The host clock can be a continuous reel or a single answer. Only
// this boundary converts the alignment's centiseconds and scene offsets.
// `person` is who speaks: a look towards somebody depends on where they are.
// `alive` turns on the rules by which a face lives between the notes. The
// interviews and the bridge do not have them yet.
export function planLine({clip,person,track,start=0,end,narration=false,alive=false}, settings=deliveries[clip] ?? {}) {
  const film=Object.hasOwn(openingPerformances,clip);
  const starts=(film ? openingPerformances : performances)[clip]?.[1];
  const words=Object.fromEntries(Object.entries(starts ?? {}).map(([key,cs])=>[key,cs/100]));
  const duration=end-start;
  const preRoll=film ? .09 : 0;
  const notes=filmScore[clip];
  const emotion=createEmotionTrack({ mood:notes?.mood, end:notes?.end, ...settings, words });
  const sampleSpeech=createSpeechTrack({
    track, duration, speech:settings.speech, preRoll,
    articulate:(t,solve)=>articulation(clip,t,.8,solve,duration),
  });
  const blocking=closeupReaction(clip,start);
  const intent=time=>{
    const t=time-start;
    return emotion(t,{ ...direction(clip,t,duration,starts,person), ...subtext(clip,t,starts), ...blocking?.(time) });
  };
  return { clip, track, start, end, preRoll, narration, alive, to:filmScore[clip]?.to, intent, missing:emotion.missing,
    pauses:speechPauses(clip,start,end), accents:accentTimes(clip,starts),
    phrases:speechPhrases(clip,start,end), stresses:speechStresses(clip,start,end),
    speak:(time,base)=>sampleSpeech(time-start,base) };
}

// An authored accent already moves the head. A second nod on the same
// word looks like a tic.
const accentReach = .45; // seconds
function unaccentedStresses({start,accents,stresses}) {
  return stresses.filter(({at}) => accents.every(accent => Math.abs(start+accent-at)>=accentReach));
}

// The breath and head movements of one person through consecutive lines,
// on the clock those lines were planned with.
export function speakerBody(lines,seed,period) {
  return createBodyTrack({ seed, period,
    phrases:lines.flatMap(line => line.phrases), beats:lines.flatMap(unaccentedStresses) });
}

// The body of a crew member who gives one recorded answer.
export function replyBody(personId,line) {
  const actor=cast[actorKey(personId)] ?? cast.engineer;
  return speakerBody([line],actor.phase,actor.period);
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

// Absolute audio time drives the entire performance, including the slower
// head turn and breathing. A seek needs no sequence of warm-up frames.
export function auditionLine(personId,clip,duration,track,settings) {
  const person=actorKey(personId);
  const actor=cast[person] ?? cast.engineer;
  const narration=person==='hana' && /^(lost|shipyard|preface)-/.test(clip);
  const line=planLine({clip,person,track,end:duration,narration},settings);
  const eyes=speakingEyes(person,[line],line.intent);
  const bodyAt=replyBody(person,line);
  return time=>{
    const body=bodyPose(bodyAt(time));
    const pose=line.intent(time);
    const trailing=line.intent(time-.115);
    const base={...pose,...eyes(time)};
    const face=speakCloseup(line,time,base);
    const brow=signed(face.brow+actor.brow);
    face.breath=body.breath;
    face.brow=signed(brow+body.brow);
    face.smile=signed(face.smile+actor.smile);
    face.nod=signed(.68*pose.nod+.32*trailing.nod+body.nod);
    face.turn=.58*pose.turn+.42*trailing.turn+body.turn;
    face.incline+=body.incline;
    face.lean+=body.lean;
    face.squint=signed(face.squint+.17*Math.max(0,face.smile)+.11*Math.max(0,-brow));
    return face;
  };
}

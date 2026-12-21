import { createEmotionTrack } from '../face-engine/emotions.mjs';
import { createSpeechTrack } from '../face-engine/speech-track.mjs';
import { accentTimes, direction, subtext } from './acting.mjs';
import { articulation, speechPauses } from './articulation.mjs';
import { speakingEyes } from './attention.mjs';
import { closeupReaction } from './closeup-reactions.mjs';
import { deliveries } from './delivery-cues.mjs';
import { performances, openingPerformances } from './speech-cues.mjs';

export const cast = {
  engineer: { phase:.53, tempo:.93, tilt:-.07, brow:-.11, smile:-.04 },
  captain: { phase:2.32, tempo:.86, tilt:.04, brow:-.18, smile:-.11 },
  pilot: { phase:1.41, tempo:1.08, tilt:.09, brow:.09, smile:.025 },
  hana: { phase:.84, tempo:1, tilt:0, brow:0, smile:0 },
};
const ease=x=>x<=0 ? 0 : x>=1 ? 1 : x*x*(3-2*x);
const signed=x=>Math.max(-1,Math.min(1,x));

// The host clock can be a continuous reel or a single answer. Only
// this boundary converts the alignment's centiseconds and scene offsets.
export function planLine({clip,track,start=0,end,narration=false}, settings=deliveries[clip] ?? {}) {
  const film=Object.hasOwn(openingPerformances,clip);
  const starts=(film ? openingPerformances : performances)[clip]?.[1];
  const words=Object.fromEntries(Object.entries(starts ?? {}).map(([key,cs])=>[key,cs/100]));
  const duration=end-start;
  const preRoll=film ? .09 : 0;
  const emotion=createEmotionTrack({...settings,words});
  const sampleSpeech=createSpeechTrack({
    track, duration, speech:settings.speech, preRoll,
    articulate:(t,solve)=>articulation(clip,t,.8,solve,duration),
  });
  const blocking=closeupReaction(clip,start);
  const intent=time=>{
    const t=time-start;
    return emotion(t,{ ...direction(clip,t,duration,starts), ...subtext(clip,t,starts), ...blocking?.(time) });
  };
  return { clip, track, start, end, preRoll, narration, intent, missing:emotion.missing,
    pauses:speechPauses(clip,start,end), accents:accentTimes(clip,starts),
    speak:(time,base)=>sampleSpeech(time-start,base) };
}

// Close-ups resolve individual changes between solve samples. Use a
// symmetric response in audio time so seeks and slower renderers get
// the same pose without delaying the consonants.
const articulators = ['jaw','mandible','forward','lateral','raise','depress',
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
  const a=line.speak(time-.04), b=line.speak(time-.02);
  const d=line.speak(time+.02), e=line.speak(time+.04);
  for (const key of articulators) {
    const value=(a[key]+4*b[key]+6*face[key]+4*d[key]+e[key])/16;
    // The edges must meet at M, P and B even if the jaw is moving.
    // Blend opening distances geometrically as they approach contact
    // so that an exact zero stays closed without a hard release limit.
    const target=key==='jaw' && value>face.jaw ? Math.sqrt(value*face.jaw) : value;
    face[key]+=weight*(target-face[key]);
  }
  // A broad vowel recruits the cheek gradually. Let the pad trail the
  // lip corners by 20 ms and carry through a short consonant. This is
  // signed, so a rounded vowel relaxes the pull towards the ears.
  const before=line.speak(time-.10), after=line.speak(time+.06);
  const cheek=(2*pull(before)+5*pull(a)+4*pull(b)+3*pull(d)+2*pull(after))/16;
  face.cheekPull=weight*cheek+(1-weight)*pull(face);
  // A shorter response preserves more of the quick tongue and tooth
  // contacts than the heavier jaw's five-sample window would.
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
export function auditionLine(person,clip,duration,track,settings) {
  const actor=cast[person] ?? cast.engineer;
  const narration=person==='hana' && /^(lost|shipyard|preface)-/.test(clip);
  const line=planLine({clip,track,end:duration,narration},settings);
  const eyes=speakingEyes(person,[line],line.intent);
  const breaths=line.pauses.filter(p=>!p.last && p.from>.38 && p.to-p.from>.18);
  return time=>{
    let inhale=0;
    for (const {from,to} of breaths) {
      const onset=Math.max(from-.04,to-.43);
      const lift=ease((time-onset)/(to-onset))*(1-ease((time-to)/1.12));
      inhale=Math.max(inhale,lift*ease((to-from-.14)/.16));
    }
    const rhythm=actor.phase+time*actor.tempo;
    const breath=.48+.15*Math.sin(1.36*rhythm+.22*Math.sin(.39*rhythm))+.36*inhale;
    const pose=line.intent(time);
    const trailing=line.intent(time-.115);
    const base={...pose,...eyes(time)};
    const face=person==='engineer' || person==='hana'
      ? speakCloseup(line,time,base) : line.speak(time,base);
    face.breath=breath;
    face.brow=signed(face.brow+actor.brow);
    face.smile=signed(face.smile+actor.smile);
    face.nod=signed(.68*pose.nod+.32*trailing.nod+.05*(breath-.5)-.053*inhale);
    face.turn=.58*pose.turn+.42*trailing.turn;
    face.squint=signed(face.squint+.17*Math.max(0,face.smile)+.11*Math.max(0,-face.brow));
    return face;
  };
}

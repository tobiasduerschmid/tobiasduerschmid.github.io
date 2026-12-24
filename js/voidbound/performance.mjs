import { createBodyTrack } from '../face-engine/body-track.mjs';
import { createHeldFeeling } from '../face-engine/held-feeling.mjs';
import { articulation } from './articulation.mjs';
import { direction, listeningPose, stirredAfter, subtext, viewerMark } from './acting.mjs';
import { longestRest, watchListener } from './attention.mjs';
import { auditionLine, bodyPose } from './delivery.mjs';
import { actorKey, cast } from './crew-cast.mjs';
import { preloadPerformances } from './meta-performance.mjs';
import { withinPainting } from './portrait-range.mjs';

function bridgeLine(clip) {
  return clip.startsWith('bridge-') || ['home', 'voices', 'harbor'].includes(clip);
}

// The bridge supplies the frame clock. Articulation follows the recording's
// playback position so that seeking and speed changes stay synchronized.
const samplesPerSecond = 40;
const sampleRate = 16000;
const step = sampleRate / samplesPerSecond;
const clamp = value => Math.min(1, Math.max(0, value));
const ease = value => clamp(value) ** 2 * (3 - 2 * clamp(value));
const mix = (a, b, t) => a + t * (b - a);
const signed = value => Math.min(1, Math.max(-1, value));

function sample(curve, at) {
  const i = Math.floor(at);
  return mix(curve[i] ?? 0, curve[i + 1] ?? 0, at - i);
}

// The recording supplies intensity, independently of the phonetic timing.
function envelope(samples) {
  const rms = new Float32Array(Math.ceil(samples.length / step));
  for (let i=0; i<samples.length; i++) rms[Math.floor(i/step)] += samples[i]**2;
  const level = rms.slice().sort()[Math.floor(rms.length*.93)] || 1;
  return rms.map(value => clamp((value/level)**.25));
}

// Decode independently, never reroute the stage's audio through Web Audio.
async function speechLevels(source) {
  const response = await fetch(source);
  if (!response.ok) return null;
  const decoder = new OfflineAudioContext(1, 1, sampleRate);
  const buffer = await decoder.decodeAudioData(await response.arrayBuffer());
  return { volume: envelope(buffer.getChannelData(0)) };
}

function voiceMeter(meter) {
  const context = meter.getContext('2d');
  meter.width = 256;
  meter.height = 40;
  return (levels, speaker, cursor) => {
    meter.hidden = !context || !levels || !speaker;
    if (meter.hidden) return;
    context.clearRect(0, 0, meter.width, meter.height);
    context.fillStyle = speaker === 'student' ? '#ffd181' : '#79f5ff';
    for (let i = 0; i < 32; i++) {
      const height = 1.5 + sample(levels.volume, cursor - 31 + i) * 18;
      context.globalAlpha = .36 + .02 * i;
      context.fillRect(2 + 8 * i, 20 - height, 4, height * 2);
    }
  };
}

const restMouth=articulation(null,0,0);
const rest={...direction(null),...subtext(null)};
const gazeKeys=new Set(['gazeX','gazeY','follow']);
const bodyKeys=new Set(['breath','nod','turn','incline','lean']);
// The chest and the neck take this long to change hands, in seconds. The
// face is there much sooner.
const bodySpan=.94;

// Only the transition between listening and speaking uses the departing
// pose. Keep speech on the current recording, even at the first syllable.
// The body can set out before the face does. `drift` is how fast it was moving:
// a head has weight and runs out softly instead of stopping dead.
const runOut=.25; // seconds
function transition(from,to,seconds,span,bodySeconds=seconds,drift=null) {
  if (!from || seconds>=Math.max(span,bodySpan)) return to;
  const face=ease(seconds/span);
  const body=ease(bodySeconds/bodySpan);
  const eyes=ease(seconds/Math.min(.115,span));
  const carried=runOut*(1-Math.exp(-bodySeconds/runOut));
  for (const key in to) {
    if (Object.hasOwn(restMouth,key)) continue;
    to[key]=mix((from[key] ?? 0)+(bodyKeys.has(key) ? carried*(drift?.[key] ?? 0) : 0),to[key],gazeKeys.has(key) ? eyes : bodyKeys.has(key) ? body : face);
  }
  return to;
}

// People fill their chest before they answer. They keep the air for a
// moment if the answer is late, and let it out if none comes. In seconds.
const intake={ lead:.6, quickest:.3, hold:.5, release:1.5, full:.95 };

function answeringBreath() {
  let level=0, readyAt=-Infinity;
  return (clock,elapsed,untilAnswer,quiet)=>{
    level=Math.min(level,clamp(1-(clock-readyAt-intake.hold)/intake.release));
    if (untilAnswer<intake.lead) {
      // A skip into the last word must not make the chest jump.
      const risen=Math.min(1-untilAnswer/intake.lead,level+elapsed/intake.quickest);
      level=Math.max(level,risen);
      readyAt=clock;
    }
    return mix(quiet,intake.full,ease(level));
  };
}

// What somebody feels while they listen eases like the feeling of a speaker.
// Nobody knows when the next question stirs them, so `stir` notes the moment.
function listenersFeeling(seed) {
  let changes=[], feel=createHeldFeeling({seed});
  return {
    stir(clock) {
      // An endless conversation keeps a short history.
      changes=[...changes.slice(-3),clock];
      feel=createHeldFeeling({seed,changes});
    },
    show:(clock,pose)=>feel(clock,pose),
  };
}

// The eyes play this much less around a thing than over a face.
const onThing=.5;

function listenerFor(person,actor) {
  const watch=watchListener(person,actor.phase,undefined,{longest:longestRest});
  const feeling=listenersFeeling(actor.phase+.7);
  const bodyAt=createBodyTrack({seed:actor.phase,period:actor.period});
  const breathe=answeringBreath();
  let attention=0, stirred=false;
  const viewer=viewerMark(person);
  const target={...rest,gazeX:viewer.gazeX,gazeY:viewer.gazeY};
  return (clock,elapsed,reply,progress,duration,untilAnswer)=>{
    const interested=progress>=0 && progress<1;
    const approach=(a,b,rate)=>mix(a,b,1-Math.exp(-elapsed*rate));
    if (interested) {
      const pose=listeningPose(person,reply,progress,duration);
      for (const key in pose) {
        target[key]=approach(target[key],pose[key],gazeKeys.has(key)?40:7);
      }
    }
    const stirs=interested && progress>=stirredAfter(person,reply);
    if (stirs && !stirred) feeling.stir(clock);
    stirred=stirs;
    attention=approach(attention,interested?1:0,interested?7:2);
    const eyes=watch(clock), shift=watch(Math.max(0,clock-.14));
    const body=bodyPose(bodyAt(clock));
    // The head faces the student. It stays out of the small glances of
    // the eyes, which are far too quick for a neck.
    const idle=1-.72*attention;
    // Eyes that are sent somewhere still move about there, or they would stare.
    const aimX=mix(viewer.gazeX,target.gazeX,attention), aimY=mix(viewer.gazeY,target.gazeY,attention);
    const reach=mix(1,onThing,ease(Math.hypot(aimX-viewer.gazeX,aimY-viewer.gazeY)/.3));
    const gazeAt=({look,down})=>({ x:aimX+reach*(look-viewer.gazeX), y:aimY+reach*(down-viewer.gazeY) });
    const gaze=gazeAt(eyes);
    const felt=feeling.show(clock,{
      brow:target.brow*attention, smile:target.smile*attention, tilt:target.tilt*attention,
      squint:target.squint*attention, asymmetry:target.asymmetry*attention, arch:target.arch*attention,
      inner:target.inner*attention, press:.32*attention,
    });
    return withinPainting({
      ...restMouth, breath:breathe(clock,elapsed,untilAnswer,body.breath), blink:ease(eyes.blink),
      ...felt, brow:signed(actor.brow+felt.brow+body.brow), smile:signed(actor.smile+felt.smile),
      tilt:actor.tilt+felt.tilt, squint:signed(actor.squint+felt.squint),
      incline:target.incline*attention+body.incline, lean:target.lean*attention+body.lean,
      gazeX:gaze.x, gazeY:gaze.y, follow:gazeAt(shift).y,
      nod:.15*viewer.gazeY*idle+target.nod*attention+body.nod,
      turn:.24*viewer.gazeX*idle+target.turn*attention+body.turn,
    },person);
  };
}

// One interview owns one player. A late solve is eligible on the next
// playback only. Pauses and buffering retain the selected performance.
export function createPerformance(stage,meter,tracks,settings) {
  const stageAudio=stage?.querySelector('[data-stage-audio]');
  const question=stage?.querySelector('[data-stage-student-line]');
  const paintMeter=meter && voiceMeter(meter);
  const readings=new Map();
  const available=tracks ?? new Map();
  let loadBridge=!stage && !tracks && typeof window!=='undefined';
  let speaker, source, clip, previous, listen, playback, last, lastQuestion;
  let clock=0, questionAt=-2, release, drift=null;
  const moving=(before,now,seconds)=>before && seconds>0
    ? Object.fromEntries([...bodyKeys].map(key=>[key,(now[key]-before[key])/seconds])) : null;
  return function samplePerformance(nowMs,personId,spokenAudio) {
    if (loadBridge) {
      loadBridge=false;
      void preloadPerformances(available,undefined,bridgeLine);
    }
    const person=actorKey(stage?.dataset.person ?? personId);
    const audio=stageAudio ?? spokenAudio;
    const elapsed=Math.min(.075,Math.max(0,(nowMs-(last ?? nowMs))/1000));
    last=nowMs;
    if (!listen || speaker!==person) {
      speaker=person;
      listen=listenerFor(person,cast[person] ?? cast.engineer);
      playback=previous=lastQuestion=release=undefined;
      clock=0;
      questionAt=-2;
    }
    const current=audio?.currentSrc ?? '';
    const reply=stage?.dataset.reply ?? question?.textContent;
    const seekReply=current.startsWith('blob:') && stage?.dataset.reply;
    const changed=source!==current || (seekReply && seekReply!==clip);
    if (changed) {
      source=current;
      clip=seekReply || current.split('/').pop().split('?')[0].replace(/\.mp3$/,'');
    }
    const time=audio?.currentTime || 0;
    const ready=audio && !audio.ended && !audio.error;
    const playing=ready && !audio.paused;
    const same=playback && !changed && playback.audio===audio;
    const held=ready && audio.paused && audio.hasAttribute('src') && (time>0 || same);
    const speaking=stage ? stage.dataset.speaking : 'stakeholder';
    const talking=playing && speaking==='stakeholder';
    const listening=playing && speaking==='student';
    // Only the meter needs a second decode. The face follows the solved
    // channels and phoneme alignment even if audio decoding is delayed.
    if (paintMeter && playing && source && globalThis.OfflineAudioContext && !readings.has(source)) {
      readings.set(source,null);
      speechLevels(source).catch(()=>null).then(data=>readings.set(current,data));
    }
    paintMeter?.(readings.get(current),playing?speaking:null,time*samplesPerSecond);

    // A paused same-source seek has a different cursor and no "speaking" label.
    if (previous && !changed && held && (!same || time===playback.time)) return previous;
    if (same && playing && !speaking) return previous;
    clock+=elapsed;
    if (reply && reply!==lastQuestion) {
      lastQuestion=reply;
      questionAt=clock;
    }
    const readyToSample=Number.isFinite(audio?.duration) && audio.duration>0;
    if ((talking && readyToSample) || (same && (held || talking))) {
      if (!same) {
        const take=available.get(clip);
        const track=take && Math.abs(take.duration-audio.duration)<=2/take.fps ? take : null;
        playback={audio, clip, from:time<.24 && !playback ? previous : null,
          sample:auditionLine(person,clip,audio.duration,track,settings?.[clip])};
      }
      release=undefined;
      if (time===playback.time) return previous;
      const step=time-playback.time, before=previous;
      playback.time=time;
      previous=transition(playback.from,playback.sample(time),time,.24);
      // A seek is no movement.
      drift=step>0 && step<.1 ? moving(before,previous,step) : null;
      return previous;
    }

    // Hold the thought after the last sound, then return to the listener.
    // Only the face holds it. The body goes on breathing.
    // A new student question takes the eyeline immediately.
    if (playback) {
      const id=playback.clip;
      const linger=id==='voice'?1.1:id==='orders'||id==='drill'?1:.86;
      release={face:previous,at:clock,linger,drift};
      playback=undefined;
    }
    const duration=listening && audio.duration>0 && Number.isFinite(audio.duration)?audio.duration:1.8;
    const progress=(listening?time:clock-questionAt)/duration;
    const untilAnswer=listening?duration-time:Infinity;
    const face=listen(clock,elapsed,reply,progress,duration,untilAnswer);
    if (release) {
      if (!release.interrupted && (listening || (changed && seekReply))) {
        // The student owns the sound immediately, so the lips stay
        // at rest. Start the turn from the actual outgoing pose,
        // including any part of the reaction already played.
        release={face:previous,at:clock,interrupted:true};
      }
      const age=clock-release.at;
      if (release.interrupted) {
        transition(release.face,face,age,.24);
        if (age>=bodySpan) release=undefined;
      } else if (age>release.linger+bodySpan) release=undefined;
      else {
        const blink=face.blink;
        transition(release.face,face,Math.max(0,age-release.linger),bodySpan,age,release.drift);
        face.blink=mix(release.face.blink,blink,ease(age/.17));
        for (const key in restMouth) face[key]=release.face[key]*(1-ease(age/.115));
      }
    }
    previous=face;
    return face;
  };
}

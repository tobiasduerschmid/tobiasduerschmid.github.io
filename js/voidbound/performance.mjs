import { articulation, solvedPose, speechPauses } from './articulation.mjs';
import { accentTimes, direction, listeningPose, speakingSmile, subtext } from './acting.mjs';
import { speakingEyes, watchListener } from './attention.mjs';
import { preloadPerformances } from './meta-performance.mjs';
import { performances } from './speech-cues.mjs';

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

const cast = {
  engineer: { phase: .53, tempo: .93, tilt: -.07, brow: -.11, smile: -.04 },
  captain: { phase: 2.32, tempo: .86, tilt: .04, brow: -.18, smile: -.11 },
  pilot: { phase: 1.41, tempo: 1.08, tilt: .09, brow: .09, smile: .025 },
};

function planReply(person, clip, duration, track) {
  const starts = performances[clip]?.[1];
  const line = {clip, track, start:0, end:duration,
    pauses:speechPauses(clip,0,duration), accents:accentTimes(clip,starts)};
  const eyes = speakingEyes(person,[line],time => direction(clip,time,duration,starts));
  // Let the next phrase grow out of a breath. Start the intake during
  // the silence, then let the shoulders settle over the spoken phrase.
  const breaths = line.pauses.filter(p => !p.last && p.from > .38 && p.to-p.from > .18);
  return time => {
    let inhale = 0;
    for (const { from, to } of breaths) {
      const onset = Math.max(from-.04,to-.43);
      const lift = ease((time-onset)/(to-onset))*(1-ease((time-to)/1.12));
      inhale = Math.max(inhale,lift*ease((to-from-.14)/.16));
    }
    return { ...eyes(time), inhale };
  };
}

function energy(levels, cursor) {
  if (!levels) return .64;
  let sum = 0;
  for (let i=-3; i<=3; i++) sum += (4-Math.abs(i))*sample(levels.volume, cursor+i);
  return sum/16;
}

export function createPerformance(stage, meter, tracks) {
  const stageAudio = stage?.querySelector('[data-stage-audio]');
  const paintMeter = meter && voiceMeter(meter);
  const readings = new Map();
  const available = tracks ?? new Map();
  let loadBridge = !stage && !tracks && typeof window !== 'undefined';
  const question = stage?.querySelector('[data-stage-student-line]');
  let previous, last, speaker, source, clip, lastQuestion, questionAt;
  let feeling = subtext(null), listener = direction(null);
  let playback, track, replyPlan, watching, suppressBlink;
  let cue = direction(null);
  let clock = 0, attention = 0, response = 0, release = 0, contact = 0;

  // Interviews own one audio channel and identify the current speaker.
  // The bridge instead passes the visible crew member and any live line.
  return function samplePerformance(nowMs, personId, spokenAudio) {
    // Wait for an actual animated frame. The still version uses no curves.
    if (loadBridge) {
      loadBridge = false;
      void preloadPerformances(available, undefined, bridgeLine);
    }
    const audio = stageAudio ?? spokenAudio;
    const person = stage?.dataset.person ?? personId;
    const actor = cast[person] ?? cast.engineer;
    const playing = audio && !audio.paused && !audio.ended;
    const speaking = stage ? stage.dataset.speaking : 'stakeholder';
    const current = audio?.currentSrc ?? '';
    const elapsed = Math.min(.075, Math.max(0, (nowMs - (last ?? nowMs)) / 1000));
    last = nowMs;
    if (!watching || speaker !== person) {
      speaker = person;
      playback = undefined;
      previous = replyPlan = undefined;
      watching = watchListener(person,actor.phase);
      suppressBlink = false;
      clock = attention = response = release = contact = 0;
      cue = direction(null);
      listener = direction(null);
      feeling = subtext(null);
      lastQuestion = null;
      questionAt = -2;
    }

    // Interview seeks play local blobs whose URLs have no recording name.
    // The stage identifies the displayed exchange, including during review.
    const seekReply = current.startsWith('blob:') && stage?.dataset.reply;
    const changed = source !== current || (seekReply && seekReply !== clip);
    // Pausing a reply holds this exact pose. A stopped or completed line
    // releases the actor to the listening animation instead.
    const held = audio?.paused && !audio.ended && !audio.error && audio.hasAttribute('src') && audio.currentTime > 0;
    if (previous && held && !changed) {
      if (meter) meter.hidden = true;
      return previous;
    }
    if (changed) {
      source = current;
      playback = replyPlan = undefined;
      clip = seekReply || current.split('/').pop().split('?')[0].replace(/\.mp3$/, '');
    }
    // A solved bridge line has no level meter. Avoid decoding that audio
    // a second time or fetching a recording the listener never plays.
    if (playing && source && globalThis.OfflineAudioContext && !readings.has(source) &&
        (paintMeter || !available.has(clip))) {
      readings.set(source, null);
      speechLevels(source).catch(() => null).then(data => readings.set(source, data));
    }

    const time = audio?.currentTime || 0;
    const cursor = time * samplesPerSecond;
    const levels = readings.get(current);
    const talking = playing && speaking === 'stakeholder';
    const listening = playing && speaking === 'student';
    paintMeter?.(levels, playing ? speaking : null, cursor);

    // Choose once for the whole utterance. Late downloads become available
    // on replay, without a jump in lip shape on arrival or after a pause.
    if (!talking) playback = undefined;
    if (talking && playback !== audio && (time > 0 || Number.isFinite(audio.duration))) {
      playback = audio;
      const take = available.get(clip);
      track = take && Math.abs(take.duration - audio.duration) <= 2 / take.fps ? take : null;
      if (clip && Number.isFinite(audio.duration)) replyPlan = planReply(person,clip,audio.duration,track);
    }
    const controls = talking && playback === audio && track ? solvedPose(track, time) : null;
    const handoff = controls ? ease(time/.18) * ease((track.duration-time)/.22) : 0;

    clock += elapsed;
    const rhythm = actor.phase + clock * actor.tempo;
    const breathing = Math.sin(1.36 * rhythm + .22 * Math.sin(.39 * rhythm));

    // A spoken caption changes as words pass. Start the silent response
    // just once for the exchange, even when the subtitle wraps or advances.
    const reply = stage?.dataset.reply ?? question?.textContent;
    if (reply && reply !== lastQuestion) {
      lastQuestion = reply;
      questionAt = clock;
    }
    // Listen on the student track. In text mode a new question still gets
    // an acknowledgment. In both cases the mouth remains at rest.
    const since = clock-questionAt;
    const interested = listening || (!talking && since < 1.8);
    const duration = listening && Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 1.8;
    const progress = (listening ? time : since)/duration;
    const approach = (from,to,rate) => mix(from,to,1-Math.exp(-elapsed*rate));
    if (interested) {
      release = 0;
      const target = listeningPose(person,reply,progress,duration);
      for (const key of Object.keys(listener)) {
        listener[key] = approach(listener[key],target[key],key.startsWith('gaze') ? 40 : 7);
      }
    }
    attention = approach(attention,interested ? 1 : 0,interested ? 7 : talking ? 6 : 2);
    const focus = talking && replyPlan?.(time);
    const inhale = focus?.inhale ?? 0;
    if (talking) {
      const starts = performances[clip]?.[1];
      const target = direction(clip,time,audio.duration,starts);
      feeling = subtext(clip,time,starts);
      // Neutral brows in the audio solves are already raised about a third.
      // Add the change to the authored intent, and let that intent linger.
      if (controls?.brow != null) target.brow += handoff*.43*(controls.brow-.35);
      if (controls?.smile != null) target.smile = speakingSmile(target.smile, controls.smile, handoff);
      for (const key of Object.keys(cue)) {
        cue[key] = key.startsWith('gaze') ? (focus?.[key] ?? target[key]) : approach(cue[key],target[key],16);
      }
      release = clock+(clip === 'voice' ? 1.1 : clip === 'orders' || clip === 'drill' ? 1 : .86);
    }
    // Eyes return to the listener before the answering expression fades.
    const holding = talking || (clock<release && !interested);
    contact = approach(contact,holding ? 1 : 0,30);
    response = approach(response,holding ? 1 : 0,talking ? 6 : interested ? 7 : 2.4);
    const idle = (1-response)*(1-.72*attention);
    const breath = .48 + (.15+.31*idle)*breathing + .36*inhale;
    const watch = watching(clock);
    const shift = watching(Math.max(0,clock-.14));
    const face = talking ? articulation(clip,time,controls ? .8 : energy(levels,cursor),controls,audio.duration) : null;
    // Finish a listening blink if a line starts mid-closure. At the end
    // of a line, wait for open eyes before resuming the listening clock.
    if (!watch.blink) suppressBlink = talking;
    else if (talking && !previous?.blink) suppressBlink = true;
    const blink = Math.max(focus?.blink ?? 0, suppressBlink ? 0 : ease(watch.blink));
    // The audio solver can start on a fully open vowel. Blend in from
    // the listening pose over the first two frames of a voiced line.
    const attack = controls ? ease(time/Math.min(.09,track.duration/2)) : 1;
    // Never carry half a vowel across a seek or into a student's question.
    const lip = key => {
      if (face) return attack*face[key];
      if (listening || (changed && seekReply)) return 0;
      return approach(previous?.[key] ?? 0,0,21);
    };
    const soft = (key,extra=0) => approach(previous?.[key] ?? 0,
      (controls?.[key] ?? 0)*handoff+cue[key]*response+listener[key]*attention+extra,17);
    const looking = (key,rest) => signed(mix(mix(rest,listener[key],attention),cue[key],contact));
    const gazeY = looking('gazeY',watch.down);
    const follow = focus ? mix(mix(watch.down,listener.gazeY,attention),focus.follow,contact)
      : approach(previous?.follow ?? 0,gazeY,19);
    const expression = (key,extra=0) => approach(previous?.[key] ?? 0,feeling[key]*response+extra,9);
    // A response moves across the face. The cheeks and lower lids take
    // up some of the tension of the mouth. Keep that shape through the
    // listening beat instead of cycling the smile with a background clock.
    const smile = signed(actor.smile+listener.smile*attention+response*cue.smile);
    const brow = signed(actor.brow+listener.brow*attention+cue.brow*response);
    const cheek = .17*Math.max(0,smile)+.11*Math.max(0,-brow);
    previous = {
      jaw: lip('jaw'), wide: lip('wide'), round: lip('round'), dental: lip('dental'),
      pucker: lip('pucker'), funnel: lip('funnel'), dimple: lip('dimple'), compression: lip('compression'),
      tongue: lip('tongue'), blink, mandible: lip('mandible'),
      lateral: lip('lateral'), forward: lip('forward'), raise: lip('raise'), depress: lip('depress'),
      asymmetry: soft('asymmetry'), arch: soft('arch'),
      tilt: soft('tilt',actor.tilt*(1-response)), squint: soft('squint',cheek), follow,
      inner: expression('inner',listener.brow*attention),
      press: expression('press',.32*attention),
      incline: expression('incline',listener.turn*attention),
      lean: approach(previous?.lean ?? 0,cue.lean*response+listener.lean*attention,5),
      gazeX: looking('gazeX',watch.look),
      gazeY,
      brow, smile,
      nod: signed(.05*(breath-.5)-.053*inhale+.15*shift.down*idle+response*cue.nod+listener.nod*attention),
      turn: approach(previous?.turn ?? 0,
        signed(shift.look*.24*idle+response*cue.turn+listener.turn*attention), 9),
      breath,
    };
    return previous;
  };
}

import { traitsOf } from './persona.mjs';
import { addressAt, attentionAt, attentionTrack } from './portrait-attention.mjs';
import { eyeTrack } from './portrait-eyes.mjs';
import { phrasingTrack, phrasingAt, pulse } from './portrait-phrasing.mjs';
import { armTrack, armsAt } from './portrait-arms.mjs';
export { armGesture } from './portrait-arms.mjs';

/** Acknowledge the setup as the interviewer moves to the actual question.
 * A single sentence has no such boundary. Keep the lips still either way. */
export function listeningAt(time, duration, reply, questionAt) {
  if (!reply || !Number.isFinite(duration) || duration <= 0) return {};
  const remaining = duration-time;
  const hasSetup = questionAt > 1.1 && questionAt < duration-1.2;
  const setup = hasSetup ? pulse(time-questionAt+.08,.46,.73) : 0;
  // A difficult premise can take the smile away. Don't put it back
  // between the acknowledgement and the end of the question.
  const concern = Math.max(reply.misery,reply.frown);
  const held = hasSetup ? Math.min(.73,concern)*pulse(Math.min(0,time-questionAt),1.12,1) : 0;
  const approach = Math.min(2.4,duration*.56);
  if (!held && !setup && remaining > approach && remaining > 1.16) return {};
  const anticipation = Math.max(held,.58*setup,pulse(remaining,.5,approach));
  const ready = pulse(remaining, .5, Math.min(1.16,duration));
  const acknowledge = pulse(remaining-.37, .47,.36) * Math.min(1,duration/1.6,time/.4);
  return {
    anticipation,
    inflection:ready * (.12*(reply.happy-.4) - .21*concern),
    browLift:.06*acknowledge + .12*setup,
    tilt:.29*reply.tilt*ready,
    incline:.25*reply.spine*ready + .28*setup,
    nod:(.51-.33*concern)*acknowledge + .38*setup,
    rise:(.21+.15*reply.happy)*ready,
  };
}

/** Small directions such as a rueful head shake live on their own
 * phrase. Don't turn every change of expression into the same nod. */
function directionAt(fields, faces, time, sign) {
  for (const {time:at, action} of faces) {
    if (!action || time < at || time > at+1.6) continue;
    const t = time-at;
    if (action === 'shake') {
      fields.turn += sign * (.21*pulse(t-.38,.38,.32) - .16*pulse(t-.97,.27,.53));
    } else if (action === 'shrug') {
      fields.rise += 1.12*pulse(t-.52,.46,.82);
      fields.incline += sign*.63*pulse(t-.6,.55,.93);
    } else if (action === 'wince') {
      fields.squint += .47*pulse(t-.39,.25,.55);
    }
  }
}

// A face at rest, for a take whose feelings are not known.
const calm = {glance:0, gaze:0, misery:0};

// The head and trunk carry the combined weight of a thought, a change
// of expression and a gesture. Trace a cubic B-spline through their
// targets on the audio clock. The curve has continuous velocity and
// acceleration even when two cues meet. Only four samples contribute
// to any instant, so a seek doesn't need the intervening frames.
function postureTrack(targetAt, pace) {
  const step = .15 / pace;
  const samples = new Map();
  function sample(i) {
    if (!samples.has(i)) samples.set(i, targetAt(Math.max(0,i*step)));
    return samples.get(i);
  }
  return time => {
    // Let the eyes lead the head by a fraction of a beat.
    const frame = (time - .05) / step;
    const i = Math.floor(frame);
    const u = frame-i, v = 1-u;
    const a = sample(i-1), b = sample(i), c = sample(i+1), d = sample(i+2);
    const blend = key => (a[key]*v**3 + b[key]*(4 - 6*u*u + 3*u**3)
      + c[key]*(4 - 6*v*v + 3*v**3) + d[key]*u**3)/6;
    return {nod:blend('nod'), tilt:blend('tilt'), turn:blend('turn'), incline:blend('incline'), rise:blend('rise')};
  };
}

/**
 * A shared clock for the whole performance. Only joint targets and times are stored. No frame
 * history or DOM measurements are needed. `moodAt(time)` is the feeling on the face through the
 * take (portrait-expression.mjs), which the eyes are planned around.
 */
export function bodyTrack(cast, track, {words, text, marks, counts, duration, voice, phase, seed, style, gesture, openSide, compact, room, anatomy, moodAt}) {
  const phrasing = phrasingTrack(track, words, voice, {seed, duration});
  const delivery = traitsOf(style);
  // Leave room to settle on either side of an intentional look. A
  // half-finished incidental glance would pull against it.
  const looks = track.phrases?.filter(cue => cue.focus) ?? [];
  const attention = attentionTrack(phrasing.spans,duration,seed,phrasing.beats,delivery)
    .filter(({at,span}) => !looks.some(({start,end}) => at+span > start-.46 && at < end+.62));
  // How much this person's body joins in. A composed speaker makes the same points with less travel.
  const vigor = delivery.energy;
  // The hand that leads is the persona's, or else settled by the stakeholder for good.
  const lead = delivery.hand ?? (phase > 2 ? 'right' : 'left');
  const sign = lead === 'right' ? 1 : -1;
  const actions = armTrack(cast,phrasing.beats,{duration,gesture,persona:delivery,lead,openSide,compact,room,text,marks,counts,anatomy});
  // A raised hand already marks its word. Keep the brow accent and
  // let the chin yield to it, especially during a touch or a count.
  for (const beat of phrasing.beats) {
    if (actions.some(action => beat.at >= action.start && beat.at < action.end - .5*action.release)) {
      beat.dip = (beat.dip ?? 1) * .38;
    }
  }

  /**
   * Where the speaker wants their eyes: on the listener for a point, away for a thought, down in a
   * vulnerable pause, and wherever the feeling itself takes them.
   */
  function gazeAt(time, beat, mood) {
    const focus = attentionAt(attention,time);
    const address = addressAt(track.phrases ?? [],time,duration,sign);
    const accent = Math.min(1,beat.stress);
    const contact = 1 - Math.min(.94, .78*accent + .7*beat.engage + Math.abs(mood.glance) + .85*Math.abs(mood.gaze));
    // In a vulnerable moment the gaze can drop in the pause, then come
    // back up to the listener as the speaker commits to the next words.
    const resolve = Math.min(1,.69*beat.carry + .61*accent);
    let look = focus.look*contact - .45*mood.glance*resolve;
    let down = focus.down*contact + (.09+.23*mood.misery)*beat.release - .68*mood.gaze*resolve;
    for (const cue of track.sounds) {
      if (cue.kind !== 'pause' || time < cue.start-.14 || time > cue.end+.71) continue;
      const t = Math.min(0,time-cue.start-.24) + Math.max(0,time-cue.end);
      down += .16*cue.size*pulse(t,.38,.56);
    }
    // Authored contact overrides the incidental glance, including the part the feeling carries.
    look += address.look - address.contact*(look + mood.glance);
    down += address.down - address.contact*(down + mood.gaze);
    return {look:look + mood.glance, down:down + mood.gaze,
      lock:Math.max(.9*accent,address.contact,beat.engage)};
  }
  const silences = phrasing.spans.slice(1).map(([start],i) => [phrasing.spans[i][1],start]);
  const eyes = eyeTrack(time => gazeAt(time,phrasingAt(phrasing,time),moodAt?.(time) ?? calm), {
    seed, blink:delivery.blink, gaze:delivery.gaze, pauses:silences,
    accents:phrasing.beats.filter(beat => beat.accent).map(beat => beat.at),
    // Sorrow and weariness slow a blink and hold it shut a moment.
    heavy:moodAt && (time => (moodAt(time).misery - .3)/.5),
  });
  function bodyAt(time, mood, sound, idle) {
    const beat = phrasingAt(phrasing,time);
    const focus = attentionAt(attention,time);
    const address = addressAt(track.phrases ?? [],time,duration,sign);
    const {misery, happy, wide, frown} = mood;
    const energy = delivery.tilt * (1 + .16*happy + .12*wide - .46*misery);
    const accent = Math.min(1,beat.stress);
    const pause = sound.kind === 'pause' ? sound.level : 0;
    const relaxed = cast.REST.rightGrip + .09*misery + .06*frown - .05*happy - .12*idle.rise - .065*beat.inhale + .045*pause;
    const drift = .028*Math.sin(.84*time + phase);
    const phrase = track.faces.reduce((level, cue) =>
      Math.max(level,cue.strength*pulse(time-cue.time-.31,.43,.98)),0);
    const lift = energy*beat.lift;
    const soften = beat.release;
    const lean = vigor*delivery.tilt*(beat.carry - .57*soften);
    const warmth = Math.max(0,happy - misery);
    // How far this person's head joins in, and how open the face is to a passing smile.
    const poise = vigor*delivery.tilt;
    const social = Math.max(0,1 - 2.5*(misery + frown))*delivery.cheek;
    const brows = delivery.brow*Math.max(.1,1 - .76*frown - .49*wide - .35*misery);
    const {raised:{right, left}, shrug, ...arms} = armsAt(cast,actions,time,{relaxed, drift, accent});
    const counter = left-right;
    // Eye contact on a stressed syllable needn't redirect the skull.
    // A deliberate look at the listener can still settle it.
    const follow = 1-address.contact;
    const orientation = .04*phrase - .038*lean + .078*poise*beat.lean;
    const fields = {
      ...arms,
      // Each thought has its own attitude of the head, under the beats of its words.
      turn:.76*focus.turn*follow + sign*orientation*(.35 + .65*follow)
        + address.turn - address.contact*.4*mood.glance,
      nod:.94*beat.nod*energy*(.5+.5*vigor) - .2*beat.inhale + .34*misery*soften - .16*lean
        + .19*poise*beat.chin + .1*beat.engage + address.nod,
      tilt:.76*focus.tilt*follow + sign*(.28*phrase - .26*lift + .31*lean + 1.34*poise*beat.lean),
      browLift:(.3*beat.brow + .085*phrase + .074*lean + .1*beat.engage)*brows,
      asymmetry:sign*(.09*phrase - .065*accent + .054*lean),
      inflection:.13*accent + .1*phrase + .16*beat.carry - .12*soften - .075,
      cheek:.09*warmth*(beat.brow - .56*soften) + .12*social*beat.engage,
      // A stressed word opens the eyes a little, and a check-in lifts the corners of the mouth.
      widen:.26*accent*brows, corners:.11*social*beat.engage,
      squint:.07*soften + .076*warmth*beat.lift,
      breath:.48*(idle.breath || 0) + .83*beat.inhale,
      rise:.7*idle.rise + .27*beat.inhale + .2*lift + .18*(right+left) + .21*lean + .94*shrug,
      incline:.42*counter + sign*(.13*vigor*phrase - .17*lift + .25*lean + .45*shrug + .23*poise*beat.lean),
      sway:vigor*idle.sway, shift:vigor*idle.shift + .36*counter - sign*.24*lean,
    };
    directionAt(fields,track.faces,time,sign);
    for (const cue of track.sounds) {
      if (time < cue.start-.14 || time > cue.end+.71) continue;
      const t = Math.min(0,time-cue.start-.24) + Math.max(0,time-cue.end);
      const weight = cue.size*pulse(t,.38,.56);
      if (cue.kind === 'laugh') {
        const burst = voice ? .5*voice(time-.07) + .25*(voice(time-.16)+voice(time+.02))
          : .5-.5*Math.cos(8*Math.PI*time);
        fields.rise += weight*(.24 + .26*burst);
        fields.breath -= .37*weight*burst;
        fields.nod += weight*(.32*burst - .29);
        fields.inflection += .09*weight;
        fields.squint += .17*cue.size*pulse(time-cue.end-.19,.24,.5);
      } else if (cue.kind === 'breath') {
        fields.breath += .74*weight;
        fields.rise += .52*weight;
      } else if (cue.kind === 'sigh') {
        fields.breath -= .61*weight;
        fields.rise -= .58*weight;
        fields.nod += .46*weight;
      }
    }
    return fields;
  }
  const still = {rise:0, sway:0, shift:0};
  const posture = moodAt && postureTrack(time => {
    const mood = moodAt(time);
    const body = bodyAt(time,mood,{},still);
    return {nod:body.nod + mood.nod, tilt:body.tilt + mood.tilt, turn:body.turn + .4*mood.glance,
      incline:body.incline + mood.spine, rise:body.rise + mood.chest};
  },delivery.pace);
  return (time, mood, sound, idle) => {
    const fields = bodyAt(time,mood,sound,idle);
    if (posture) {
      // The portrait adds the current feeling when it paints. Supply
      // only the difference, leaving the lips, eyes and hands on time.
      const held = posture(time);
      fields.nod = held.nod - mood.nod;
      fields.tilt = held.tilt - mood.tilt;
      fields.turn = held.turn - .4*mood.glance;
      fields.incline = held.incline - mood.spine;
      fields.rise = held.rise - mood.chest + .7*idle.rise;
    }
    const eye = eyes(time);
    fields.eyes = true;
    fields.look = eye.look;
    fields.down = eye.down;
    return {fields, blink:eye.blink};
  };
}

import { expressionStyles } from './scenario.mjs';
import { addressAt, attentionAt, attentionTrack } from './portrait-attention.mjs';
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
    nod:(.61-.4*concern)*acknowledge + .54*setup,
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

/** A shared clock for the whole performance. Only joint targets and
 * times are stored. No frame history or DOM measurements are needed. */
export function bodyTrack(cast, track, {words, text, marks, counts, duration, voice, phase, seed, style, gesture, openSide}) {
  const phrasing = phrasingTrack(track, words, voice);
  const attention = attentionTrack(phrasing.spans,duration,seed,phrasing.beats);
  const delivery = expressionStyles[style] ?? expressionStyles.natural;
  const lead = phase > 2 ? 'right' : 'left';
  const sign = lead === 'right' ? 1 : -1;
  const actions = armTrack(cast,phrasing.beats,{duration,gesture,pace:delivery.pace,lead,openSide,style,text,marks,counts});
  return (time, mood, sound, idle) => {
    const beat = phrasingAt(phrasing,time);
    const focus = attentionAt(attention,time,phase);
    const address = addressAt(track.phrases ?? [],time,duration,sign);
    const {misery, happy, wide, frown} = mood;
    const energy = delivery.tilt * (1 + .22*happy + .18*wide - .46*misery);
    const accent = Math.min(1,beat.stress);
    const pause = sound.kind === 'pause' ? sound.level : 0;
    const relaxed = cast.REST.rightGrip + .09*misery + .06*frown - .05*happy - .12*idle.rise - .065*beat.inhale + .045*pause;
    const drift = .028*Math.sin(.84*time + phase);
    const contact = 1 - Math.min(.94, .78*accent + Math.abs(mood.glance) + .85*Math.abs(mood.gaze));
    const phrase = track.faces.reduce((level, cue) =>
      Math.max(level,cue.strength*pulse(time-cue.time-.31,.43,.98)),0);
    const lift = energy*beat.lift;
    // In a vulnerable moment the gaze can drop in the pause, then come
    // back up to the listener as the speaker commits to the next words.
    const resolve = Math.min(1,.69*beat.carry + .61*accent);
    const soften = beat.release;
    const lean = delivery.tilt*(beat.carry - .57*soften);
    const warmth = Math.max(0,happy - misery);
    const arms = armsAt(cast,actions,time,{lead, relaxed, drift, accent, lift:lift*(1-.52*misery)});
    const reach = side => Math.min(1,Math.abs(arms[side][1]-cast.REST[side][1])/90);
    const right = reach('right'), left = reach('left');
    const counter = left-right;
    const fields = {
      ...arms,
      look:focus.look*contact - .45*mood.glance*resolve,
      down:focus.down*contact + (.09+.23*misery)*soften - .68*mood.gaze*resolve,
      turn:focus.turn*contact + sign*(.095*phrase - .065*lean),
      nod:.8*beat.nod*energy + .33*idle.nod - .25*beat.inhale + .41*misery*soften - .23*lean,
      tilt:focus.tilt*contact + sign*(.65*phrase-.42*lift + .51*lean) + .46*idle.tilt,
      browLift:(.19*beat.brow + .085*phrase + .074*lean)*Math.max(.1,1 - .76*frown - .49*wide - .35*misery),
      asymmetry:sign*(.09*phrase - .065*accent + .054*lean),
      inflection:.13*accent + .1*phrase + .11*beat.carry - .09*soften - .065,
      cheek:.09*warmth*(beat.brow - .56*soften),
      squint:.07*soften + .076*warmth*beat.lift,
      rise:idle.rise + .44*beat.inhale + .34*lift + .24*(right+left) + .31*lean,
      incline:.52*counter + sign*(.19*phrase - .23*lift + .32*lean),
      sway:idle.sway, shift:idle.shift + .36*counter - sign*.24*lean,
    };
    directionAt(fields,track.faces,time,sign);
    for (const cue of track.sounds) {
      if (time < cue.start-.14 || time > cue.end+.71) continue;
      const t = Math.min(0,time-cue.start-.24) + Math.max(0,time-cue.end);
      const weight = cue.size*pulse(t,.38,.56);
      if (cue.kind === 'laugh') {
        const burst = voice ? .5*voice(time-.07) + .25*(voice(time-.16)+voice(time+.02))
          : .5-.5*Math.cos(8*Math.PI*time);
        fields.rise += weight*(.27 + .42*burst);
        fields.nod += weight*(.32*burst - .29);
        fields.inflection += .09*weight;
        fields.squint += .17*cue.size*pulse(time-cue.end-.19,.24,.5);
      } else if (cue.kind === 'breath') fields.rise += .76*weight;
      else if (cue.kind === 'sigh') {
        fields.rise -= .72*weight;
        fields.nod += .46*weight;
      } else if (cue.kind === 'pause') fields.down += .16*weight;
    }
    // Override the incidental glance, including the part carried by
    // the underlying feeling. Keep a little movement between the eyes.
    fields.look += address.look - address.contact*(fields.look + mood.glance - .23*focus.look);
    fields.down += address.down - address.contact*(fields.down + mood.gaze - .18*focus.down);
    fields.turn += address.turn - address.contact*(.4*mood.glance + .78*focus.turn*contact);
    fields.nod += address.nod;
    return {fields, blink:words.length ? focus.blink : cast.blinkAt(time,3)};
  };
}

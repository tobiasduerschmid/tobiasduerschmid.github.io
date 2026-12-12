import { expressionStyles } from './scenario.mjs';
import { attentionAt, attentionTrack } from './portrait-attention.mjs';
import { phrasingTrack, phrasingAt, pulse } from './portrait-phrasing.mjs';
import { findLast } from './reverse-search.mjs';

// Strip the stage actor's face and head cues. In a close shot give a long
// reach more time than a shrug, without slowing the actual tap or hold.
export function armGesture(cast, name, closeUp) {
  const keys = cast.MOVES[name]({pats:0, taps:1, ...(closeUp && {temple:[94,43]})});
  const [start, attack, first] = keys[0];
  const travel = Math.max(...['left','right'].map(side => Math.abs((first[side]?.[1] ?? 0) - cast.REST[side][1])));
  const contact = closeUp ? Math.max(.68, travel / 238) : attack;
  const track = [];
  for (const [at, span, fields] of keys) {
    const joints = {}, shapes = {};
    for (const [key,value] of Object.entries(fields)) {
      if (!/^(right|left)/.test(key)) continue;
      if (closeUp && key.endsWith('Shape')) shapes[key] = value;
      else joints[key] = value;
    }
    if (!Object.keys(joints).length) continue;
    const t = at === start ? 0 : at-start + (contact-attack);
    const lowering = Object.values(shapes).includes('rest');
    const length = lowering ? contact+.1 : at === start ? contact : span;
    track.push([t,length,joints]);
    // Show the palm as the wrist turns near the hip, never swap its
    // silhouette on the way past the face.
    if (Object.keys(shapes).length) track.push([t+length*(lowering ? .8 : .2),.01,shapes]);
  }
  return {track, contact, length:Math.max(...track.map(([at,span]) => at+span))};
}

// Wrist targets in the cast's shoulder frame. The other arm mirrors the
// complete pose. A private admission draws the hand in, an explanation
// opens the palm, and a bright answer has a higher, quicker stroke.
const offers = {
  inward: {reach:[90,123], lift:.44, dir:-154, shape:'flat'},
  explain: {reach:[138,125], lift:.26, dir:-12, shape:'open'},
  bright: {reach:[133,112], lift:.31, dir:-32, shape:'open'},
  quiet: {reach:[90,129], lift:.38, dir:-164, shape:'flat'},
};

// In the shallow phone crop, a waist-level gesture would disappear
// behind the captions. Keep the hand below the chin and the elbow bent.
const compactOffers = {
  inward: {...offers.inward, reach:[90,112], lift:.5},
  explain: {...offers.explain, reach:[138,108]},
  bright: {...offers.bright, reach:[133,99]},
  quiet: {...offers.quiet, reach:[90,115], lift:.49},
};

function intention(face, strong) {
  switch (face) {
    case 'hurt': case 'sad': case 'weary': case 'wistful': case 'sheepish': return 'quiet';
    case 'earnest': case 'tender': case 'concerned': case 'warm': return 'inward';
    case 'excited': case 'surprised': case 'amused': return strong ? 'bright' : 'explain';
    default: return 'explain';
  }
}

function armTrack(cast, beats, { duration = Infinity, gesture, pace, lead, openSide }) {
  const actions = [];
  // A directed contact gets the whole arm to itself. Keep the first
  // movement near the opening if there isn't an early spoken accent.
  if (gesture) {
    const accent = beats.find(beat => beat.accent && beat.at < 3.5);
    const start = Math.max(0, Math.min((accent?.at ?? 0) - gesture.contact, duration - gesture.length));
    actions.push({start, end:start+gesture.length, gesture});
  }
  let nextSide = lead;
  let next = actions.length ? actions[0].end + 2.6 : 1;
  for (const {at, face, accent, strength} of beats) {
    if (at < next || at > duration-1.12) continue;
    // Reserve visible hand gestures for a point worth making. A reply
    // with no marked stresses can still make one conversational gesture.
    if (!accent && (actions.length || strength < .36 || beats.some(b => b.accent && b.at < at+6))) continue;
    const strong = strength >= 1 || (accent && beats.some(b => b.accent && b.at > at && b.at < at+2.4));
    const kind = intention(face,strong);
    if (kind === 'quiet' && (!accent || actions.at(-1)?.kind === 'quiet')) continue;
    const spec = (openSide ? compactOffers : offers)[kind];
    const side = spec.shape === 'open' && (openSide === 'left' || openSide === 'right') ? openSide : nextSide;
    const [,,target] = cast.MOVES.arms({[side]:spec,hold:Infinity})[0];
    const speed = kind === 'quiet' ? .87 : pace;
    const attack = .77 / speed, release = (strong ? 1.22 : 1.04) / speed;
    actions.push({start:at-attack, at, end:at+release, side, target, attack, release, kind});
    next = at + (kind === 'quiet' ? 8.4 : 5.9/pace);
    nextSide = side === 'left' ? 'right' : 'left';
  }
  return actions;
}

// Let the upper arm start the reach, then unfold the elbow, then settle
// the wrist. The hand turns to its speaking surface while still low.
function armAt(cast, actions, time) {
  const motion = findLast(actions, action => action.start <= time);
  if (!motion || time >= motion.end) return cast.REST;
  if (motion.gesture) return cast.poseAt(motion.gesture.track,time-motion.start,false);
  const {side, target, attack, release} = motion;
  const t = time-motion.at;
  const shoulder = pulse(t+.085, attack-.085, release+.085);
  const elbow = pulse(t, attack-.055, release-.06);
  const wrist = pulse(t-.045, attack-.09, release-.15);
  // Lead with a slightly forward elbow. Relax the hand as it comes
  // down so the return does not trace the outward arc in reverse.
  const releaseWrist = 7 * pulse(t-release*.4, release*.38, release*.53);
  const rest = cast.REST;
  const blend = (from, to, weight) => from + (to-from)*weight;
  return {...rest, [side]:[
    blend(rest[side][0],target[side][0],shoulder),
    blend(rest[side][1],target[side][1],elbow),
  ], [side+'Lift']:target[side+'Lift']*shoulder,
    [side+'Hand']:blend(rest[side+'Hand'],target[side+'Hand'],wrist) + releaseWrist,
    [side+'Shape']:elbow > .055 ? target[side+'Shape'] : 'rest'};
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
export function bodyTrack(cast, track, {words, duration, voice, phase, seed, style, gesture, openSide}) {
  const phrasing = phrasingTrack(track, words, voice);
  const attention = attentionTrack(phrasing.spans,duration,seed,phrasing.beats);
  const delivery = expressionStyles[style] ?? expressionStyles.natural;
  const lead = phase > 2 ? 'right' : 'left';
  const sign = lead === 'right' ? 1 : -1;
  const actions = armTrack(cast,phrasing.beats,{duration,gesture,pace:delivery.pace,lead,openSide});
  return (time, mood, sound, idle) => {
    const beat = phrasingAt(phrasing,time);
    const focus = attentionAt(attention,time,phase);
    const arms = armAt(cast,actions,time);
    const {misery, happy, wide, frown} = mood;
    const energy = delivery.tilt * (1 + .22*happy + .18*wide - .46*misery);
    const accent = Math.min(1,beat.stress);
    const contact = 1 - Math.min(.94, .78*accent + Math.abs(mood.glance) + .85*Math.abs(mood.gaze));
    const phrase = track.faces.reduce((level, cue) =>
      Math.max(level,cue.strength*pulse(time-cue.time-.31,.43,.98)),0);
    const lift = energy*beat.lift;
    const reach = side => Math.min(1,Math.abs(arms[side][1]-cast.REST[side][1])/90);
    const right = reach('right'), left = reach('left');
    const counter = left-right;
    const fields = {
      ...arms,
      look:focus.look*contact, down:focus.down*contact + .42*misery*beat.lift,
      turn:focus.turn*contact + sign*.095*phrase,
      nod:.78*beat.nod*energy + .33*idle.nod - .25*beat.inhale,
      tilt:focus.tilt*contact + sign*(.65*phrase-.42*lift) + .46*idle.tilt,
      browLift:(.18*beat.brow + .085*phrase)*(1 - .76*frown - .49*wide - .35*misery),
      asymmetry:sign*(.09*phrase - .065*accent),
      inflection:.17*accent + .1*phrase - .04, squint:0,
      rise:idle.rise + .51*beat.inhale + .46*lift + .24*(right+left),
      incline:.52*counter + sign*(.19*phrase - .23*lift),
      sway:idle.sway, shift:idle.shift + .36*counter,
    };
    directionAt(fields,track.faces,time,sign);
    // Fade small beats out before a reach and back in after the wrist
    // has settled, even when a second stress falls just outside it.
    let free = lift;
    for (const {start,end} of actions) {
      if (time >= start && time <= end) free = 0;
      else free *= 1 - pulse(Math.max(start-time,time-end),.35,.35);
    }
    if (free > 0) {
      const [upper, forearm] = arms[lead];
      fields[lead] = [upper + 6*free, forearm - 14*free];
      fields[lead+'Lift'] = .18*free;
      fields[lead+'Hand'] += 6*free;
    }
    if (sound.kind === 'laugh') {
      const burst = voice ? .5*voice(time-.04) + .25*(voice(time-.12)+voice(time+.04))
        : .5-.5*Math.cos(8*Math.PI*time);
      fields.rise += .84 * sound.level * burst;
      fields.nod += sound.level * (.53*burst - .36);
      fields.inflection += .13 * sound.level;
    } else if (sound.kind === 'breath') fields.rise += .78*sound.level;
    else if (sound.kind === 'sigh') {
      fields.rise -= .74*sound.level;
      fields.nod += .46*sound.level;
    }
    else if (sound.kind === 'pause') fields.down += .24*sound.level;
    for (const cue of track.sounds) {
      if (cue.kind === 'laugh') fields.squint += .21*cue.size*pulse(time-cue.end-.19,.24,.5);
    }
    return {fields, blink:words.length ? focus.blink : cast.blinkAt(time,3)};
  };
}

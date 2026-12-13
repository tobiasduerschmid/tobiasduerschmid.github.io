import { pulse } from './portrait-phrasing.mjs';
import { countSequences, selectGestures } from './gesture-selection.mjs';
import { findLast } from './reverse-search.mjs';
import { indexTip } from '../song-video/hand-rig.mjs';

// Strip the stage actor's face and head cues. In a close shot give a long
// reach more time than a shrug, without slowing the actual tap or hold.
export function armGesture(cast, name, closeUp) {
  const keys = cast.MOVES[name]({pats:0, taps:1, ...(closeUp && {temple:[94,46],indexTip})});
  const [start, attack, first] = keys[0];
  const sides = ['left','right'].filter(side => first[side]);
  const travel = Math.max(0,...sides.map(side => Math.abs(first[side][1] - cast.REST[side][1])));
  const contact = closeUp ? Math.max(.78, travel / 185) : attack;
  const release = contact + (closeUp ? .21 : .1);
  const track = [];
  for (const [at, span, fields] of keys) {
    const joints = {}, shapes = {};
    for (const [key,value] of Object.entries(fields)) {
      if (!/^(right|left)/.test(key)) continue;
      if (key.endsWith('Shape')) {
        shapes[key] = value;
        joints[key.replace('Shape','Roll')] = value === 'rest' ? 0 : 1;
      } else joints[key] = value;
    }
    if (!Object.keys(joints).length) continue;
    const t = at === start ? 0 : at-start + (contact-attack);
    const lowering = Object.values(shapes).includes('rest');
    const length = lowering ? release : at === start ? contact : span;
    track.push([t,length,joints]);
    // Select the target before rolling out of rest. Keep it through
    // the return, including in scenes that sample this track directly.
    if (Object.keys(shapes).length) track.push([lowering ? t+length-.001 : t,.001,shapes]);
  }
  return {track, name, sides, contact, release, length:Math.max(...track.map(([at,span]) => at+span))};
}

// Wrist targets in the cast's shoulder frame. The other arm mirrors the
// complete pose. A private admission draws the hand in, an explanation
// opens the palm, and a bright answer has a higher, quicker stroke.
const offers = {
  inward: {reach:[90,123], lift:.44, dir:-154, shape:'flat'},
  explain: {reach:[141,125], lift:.38, dir:-13, shape:'open'},
  bright: {reach:[138,116], lift:.45, dir:-22, shape:'open'},
  quiet: {reach:[90,129], lift:.38, dir:-164, shape:'flat'},
};

// Val opens a palm below the relay diagram and keeps the elbow close
// to the torso when bringing that hand to the chest.
const composedOffers = {
  ...offers,
  inward: {...offers.inward, reach:[79,121], dir:-148},
  explain: {...offers.explain, reach:[143,148], dir:-7},
};

// In the shallow phone crop, a waist-level gesture would disappear
// behind the captions. Keep the hand below the chin and the elbow bent.
const compactOffers = {
  inward: {...offers.inward, reach:[90,112], lift:.5},
  explain: {...offers.explain, reach:[139,111], dir:-24},
  bright: {...offers.bright, reach:[137,105], dir:-33},
  quiet: {...offers.quiet, reach:[90,115], lift:.49},
};

// With the diagram beside the shoulder, turn the palm up close to the
// body. Specify the elbow bend to avoid flipping at the limit of reach.
const compactComposedOffers = {
  ...compactOffers,
  explain: {arm:[3,128], lift:.52, dir:-70, shape:'open'},
  bright: {arm:[5,133], lift:.59, dir:-74, shape:'open'},
};

// In a shallow crop the hip-level shrug falls behind the captions.
// Raise a palm on each free side. A hand beside the frame edge or
// the relay diagram comes up against the chest instead.
function compactShrug(cast, openSide) {
  const left = openSide !== 'right', right = openSide !== 'left';
  const [,,target] = cast.MOVES.arms({
    left: left ? {arm:[-16,129], lift:.93, dir:-64, shape:'open'} : compactOffers.inward,
    right: right ? {arm:[-15,123], lift:.94, dir:-58, shape:'open'} : compactOffers.inward,
    hold:Infinity,
  })[0];
  return {...target, leftDepth:left ? .46 : 0, rightDepth:right ? .46 : 0};
}

function intention(intent) {
  switch (intent) {
    case 'admission': return 'quiet';
    case 'commitment': return 'inward';
    case 'delight': return 'bright';
    default: return 'explain';
  }
}

function countReach(cast, side, cues, duration, free) {
  // Leave the opening gesture intact, even if it occupies the first
  // word of a sequence. A later word can still be counted on time.
  const counts = cues.filter(cue => cue.at >= free+.7 && cue.at < duration);
  if (!counts.length) return;
  const at = counts[0].at;
  const last = counts.at(-1);
  // The upright fingers sit beside the cheek, clear of the face and of
  // the captions even in the shallow crop. Keep the elbow slightly bent.
  const hand = {reach:[124,88], lift:.63, dir:-89, shape:'point'};
  const [,,target] = cast.MOVES.arms({[side]:hand,hold:Infinity})[0];
  const attack = Math.abs(target[side][1] - cast.REST[side][1])/185;
  const start = Math.max(at-attack,free);
  // A final word may have only a short tail of silence. Keep the count
  // legible on the word and let the listening transition finish the return.
  const lower = Math.max(last.at+.32, Math.min(last.until+.18,duration-.9));
  const release = Math.min(1.25,Math.max(.9,duration-lower));
  return {start, at, end:lower+release, release, sides:[side], target, kind:'count', counts};
}

export function armTrack(cast, beats, { duration = Infinity, gesture, pace = 1, lead, openSide, style, text, marks, counts }) {
  const targets = style === 'composed'
    ? (openSide ? compactComposedOffers : composedOffers)
    : (openSide ? compactOffers : offers);
  const actions = [];
  // A directed contact gets the whole arm to itself. Keep the first
  // movement near the opening if there isn't an early spoken accent.
  if (gesture) {
    const accent = beats.find(beat => beat.accent && beat.at < 3.5);
    const start = Math.max(0, Math.min((accent?.at ?? 0) - gesture.contact, duration - gesture.length));
    const target = openSide && gesture.name === 'shrug'
      ? compactShrug(cast, openSide)
      : cast.poseAt(gesture.track,gesture.contact,false);
    actions.push({start, at:start+gesture.contact, end:start+gesture.length, release:gesture.release,
      sides:gesture.sides, kind:gesture.name, gesture, target});
  }
  // A directed count supplies its own accents. Leave the surrounding
  // words to the speaker's eyes and voice instead of adding open palms.
  const sequences = countSequences(counts,text,marks);
  if (sequences.length) {
    const side = openSide === 'left' || openSide === 'right' ? openSide : lead;
    for (const cues of sequences) {
      const free = actions.length ? actions.at(-1).end+.15 : 0;
      const action = countReach(cast,side,cues,duration,free);
      if (action) actions.push(action);
    }
    return actions;
  }
  const after = actions.length ? actions[0].end + 4.2 : 1;
  const points = selectGestures(beats,{text,marks,duration,pace,gesture,after});
  const opposite = lead === 'left' ? 'right' : 'left';
  for (const {at, intent, strength, hold = 0} of points) {
    const strong = strength >= 1;
    const kind = intention(intent);
    const spec = targets[kind];
    // Keep a personal gesture on the speaker's lead hand. The second
    // half of a comparison can occupy the other side of the frame.
    let side = lead;
    if (spec.shape === 'open') {
      if (openSide === 'left' || openSide === 'right') side = openSide;
      else if (intent === 'contrast') side = opposite;
    }
    const [,,target] = cast.MOVES.arms({[side]:spec,hold:Infinity})[0];
    const speed = kind === 'quiet' ? .87 : pace;
    // A hand can stay on the heart through a thought. An open palm
    // settles earlier. Give either one time to come down before the cut.
    const travel = Math.abs(target[side][1] - cast.REST[side][1]);
    const attack = Math.max(.76 / speed, travel/182);
    const sustain = Math.min(duration-at-.98, (.14 + Math.min(hold*.52, spec.shape === 'flat' ? .59 : .32))/speed);
    const release = Math.min((strong ? 1.22 : 1.04) / speed, duration-at-sustain);
    actions.push({start:at-attack, at, end:at+sustain+release, sides:[side], target, release, kind, strength});
  }
  return actions;
}

// Integrate a smooth acceleration and deceleration with a brief interval
// at cruising speed. Both velocity and acceleration vanish at the ends,
// without racing through the midpoint of a long reach.
function stroke(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const ramp = .39;
  const x = Math.min(t,1-t);
  const u = x/ramp;
  const distance = x < ramp ? ramp*u*u*u*(1-.5*u) : x-.5*ramp;
  const fraction = distance/(1-ramp);
  return t > .5 ? 1-fraction : fraction;
}

const contactGrip = {temple:0, chest:.05, finger:.07, count:.04};

// In conversation, leave the palm angled towards the speaker. The
// forearm lands on the stress and the wrist finishes turning just after.
// A count or a directed contact needs its full pose right on the mark.
function wristRoll(up, down, offering) {
  if (offering) return .89*stroke((up-.17)/.96)*(1-stroke((down-.06)/.89));
  return stroke((up-.19)/.8)*(1-stroke((down-.08)/.78));
}

function countAt(cues, time) {
  let count = cues[0].count;
  for (let i=1; i<cues.length; i++) {
    const change = cues[i].at;
    const lead = Math.min(.36, change-cues[i-1].at);
    if (time < change) {
      if (time > change-lead) count += (cues[i].count-count)*stroke(1 + (time-change)/lead);
      break;
    }
    count = cues[i].count;
  }
  // The wrist roll already unfolds the target fingers. Counting up to
  // the first number during the lift would flash unintended gestures.
  return count;
}

function reach(pose, rest, motion, side, time, accent) {
  const {start, at, end, release, kind, target, strength = 1} = motion;
  const [upper,fore] = target[side];
  const [home, hanging] = rest[side];
  const high = fore > 180;
  const open = target[side+'Shape'] === 'open';
  const offering = kind === 'bright' || kind === 'explain';
  const facingIn = fore < 0;
  const pinned = kind === 'temple' || kind === 'chest';
  // One shoulder leads a two-handed shrug. Fingers finish opening after
  // the forearm has turned and start curling before the sleeve settles.
  const delay = kind === 'shrug' && side === 'left' ? .085 : 0;
  const up = (time-start-delay)/(at-start-delay);
  const down = (time-end+release+delay)/(release+delay);
  const progress = stroke(up)*(1-stroke(down));
  const flight = 16*progress*progress*(1-progress)*(1-progress);
  const returning = down > 0;
  const direction = facingIn ? -1 : 1;
  const depth = target[side+'Depth'] ?? 0;

  // Fold the elbow towards the camera before a high reach. Coming
  // down, the upper arm leads and the wrist trails its weight. Project
  // both segments into depth so the hand doesn't swing in a flat circle.
  const swing = offering ? 1 : 3;
  const arc = high ? (returning ? -21 : -15) : facingIn ? (returning ? 1 : -5) : (returning ? -swing : swing);
  const lead = high ? 0 : (returning ? 2 : -3)*direction;
  const carry = (high ? .42 : facingIn ? .21 : .16) * (returning ? .84 : 1);
  const drag = (returning ? -8 : 9)*direction;
  // Keep quiet contacts planted. An open hand carries past the vowel
  // before yielding to gravity, with the wrist settling after the elbow.
  const hang = end-release-at;
  let follow = open || kind === 'finger' ?
    pulse(time-at-.18,.34,hang+.34) * (.66+.34*strength) : 0;
  if (kind === 'count') {
    pose[side+'Count'] = countAt(motion.counts,time);
    for (const cue of motion.counts) follow = Math.max(follow,pulse(time-cue.at-.06,.32,.56));
  }
  const settle = pinned ? 0 : stroke((time-at)/Math.max(.24,hang+.15))*progress;
  // A palm held toward the camera also comes up in front of the body.
  // Swinging out first would take the fingertips beyond the phone crop.
  const shoulder = home + (upper-home)*progress + (depth ? -10 : arc)*flight + 1.5*follow;
  const elbow = hanging + (fore-hanging)*progress + lead*flight + 1.8*follow - 3.8*settle;
  const wrist = side+'Hand';
  pose[side] = [shoulder, elbow];
  pose[side+'Lift'] = target[side+'Lift']*progress + (high ? .58 : .28)*flight + .05*follow;
  // Keep the offered hand slightly forward even at the apex. Bring it
  // closer to the camera in transit to clear the hip without a wide arc.
  pose[side+'Depth'] = offering
    ? .12*progress + .30*flight
    : (depth ? .2 : carry)*flight + depth*progress;
  pose[wrist] = rest[wrist] + (target[wrist]-rest[wrist])*progress + drag*flight - 3*follow + 4*settle;
  // The target view at zero rotation shares the resting hand and cuff.
  const roll = wristRoll(up,down,offering);
  pose[side+'Roll'] = roll;
  pose[side+'Shape'] = roll > 0 ? target[side+'Shape'] : 'rest';

  const grip = side+'Grip';
  const relaxed = pose[grip];
  const held = contactGrip[kind] ?? (kind === 'quiet' ? .28 : .26-.08*accent);
  const extend = stroke((up-.14)/.86)*(1-stroke(down/.68));
  const curl = pulse(down-.69,.49,.31);
  const tuck = relaxed + (1-relaxed)*(kind === 'quiet' ? .28 : .48+.17*strength);
  pose[grip] = relaxed + (held-relaxed)*extend + (tuck-relaxed)*curl;
}

/** Sample on the recording clock. A tap uses its authored intermediate
 * targets only during contact, leaving the journey to the arm rig. */
export function armsAt(cast, actions, time, {lead, relaxed, drift, accent, lift}) {
  const motion = findLast(actions, action => action.start <= time && time < action.end);
  const pose = {...cast.REST, rightGrip:relaxed+drift, leftGrip:relaxed-drift};
  if (motion) {
    for (const side of motion.sides) reach(pose,cast.REST,motion,side,time,accent);
    if (motion.kind === 'temple' && time >= motion.at && time < motion.end-motion.release) {
      const tap = cast.poseAt(motion.gesture.track,time-motion.start,false);
      for (const side of motion.sides) {
        pose[side] = tap[side];
        pose[side+'Hand'] = tap[side+'Hand'];
      }
    }
    return pose;
  }
  // Fade conversational beats out before a reach and back in after
  // the wrist has settled, even for closely spaced stressed words.
  let free = .68*lift;
  for (const {start,end} of actions) free *= 1 - pulse(Math.max(start-time,time-end),.35,.35);
  if (free > 0) {
    const [upper, forearm] = pose[lead];
    pose[lead] = [upper + 6*free, forearm - 14*free];
    pose[lead+'Lift'] = .18*free;
    pose[lead+'Hand'] += 6*free;
  }
  return pose;
}

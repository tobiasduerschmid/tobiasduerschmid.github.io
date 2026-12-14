import { interviewEmotions } from './scenario.mjs';
import { traitsOf } from './persona.mjs';
import { findLast } from './reverse-search.mjs';

const listening = { smile: .56, happy: .39, brow: .13, browBias: .06, cornerBias: .05 };
// A lifted sternum opens the shoulders, a small bend at the waist lets
// the listener lean into a confidence. The actor's style sets the side.
// Values are rise in figure units, inclination in degrees and eye squeeze.
const stance = {
  listening: [.1, .28], warm: [.38, .45], amused: [.5, .78, .19],
  laughing: [.63, .84, .86], wry: [.05, -.68, .14], confident: [.83, -.54, .18],
  excited: [.95, .59], relieved: [-.24, .32, .29], tender: [-.24, .85, .14],
  wistful: [-.51, .79, .1], sheepish: [-.58, -.74, .26], thoughtful: [-.12, .56],
  earnest: [.32, .51], concerned: [-.35, .57], sad: [-.94, .33, .21],
  hurt: [-1.12, .91, .24], weary: [-.91, -.22, .35], sighing: [-1, .36, .45],
  firm: [.45, -.26, .19], exasperated: [.52, -.72], skeptical: [.08, .7, .28],
  surprised: [.68, -.45],
};
const neutral = {...interviewEmotions.neutral, chest:0, spine:0, squeeze:0};
const channels = Object.keys(neutral);
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t*t*(3-2*t);
const posture = new Set(['nod', 'tilt', 'chest', 'spine']);

/** Both reading and speaking use the same expression at rest. */
export function expressionPose(style, name, strength = 1) {
  const {brow, cheek, bias, tilt, expressiveness = 1} = traitsOf(style);
  const [rise, lean, squeeze = 0] = stance[name] ?? [0, 0];
  const mood = name === 'listening' ? listening : interviewEmotions[name];
  const pose = {...neutral};
  // Let a stronger feeling read mostly in the face. A larger head tilt
  // or a wider sidelong glance can instead make the speaker turn away.
  const weight = strength > 1 ? 1 + .38 * (strength-1) : strength;
  const face = name === 'listening' ? strength : strength * expressiveness;
  for (const [key,value] of Object.entries(mood)) {
    const amount = posture.has(key) || key === 'gaze' || key === 'glance' ? weight : face;
    pose[key] += (value - neutral[key]) * amount;
  }
  // The inner brow is already near the hairline on a hurt expression.
  // Extra intensity can still move the lids, cheeks and mouth.
  if (pose.misery > .72) pose.misery = .72 + .28*Math.tanh((pose.misery-.72)/.28);
  // Let the cheeks relax on a hard line. A deliberately mixed smile
  // (relief, tenderness) still lifts them.
  if (mood.happy === undefined) pose.happy *= 1 - Math.min(1, pose.misery + pose.frown);
  pose.brow *= brow;
  pose.browBias *= bias;
  pose.cornerBias *= bias;
  pose.tilt *= tilt;
  pose.happy *= cheek;
  pose.chest = rise * weight * tilt;
  pose.spine = lean * weight * bias;
  pose.squeeze = squeeze * weight;
  return pose;
}

// How far a second feeling colours the first one named with it.
const tint = .36;

/**
 * The face for a feeling as a direction gives it: `face` at `strength`, coloured by the feeling
 * `also` where the direction names a second one. People rarely show one feeling alone.
 */
export function feelingPose(style, {face, strength = 1, also, alsoStrength = 1}) {
  const pose = expressionPose(style, face, strength);
  if (!also || also === face) return pose;
  const colour = expressionPose(style, also, strength);
  for (const key of channels) pose[key] += (colour[key] - pose[key]) * tint * alsoStrength;
  return pose;
}

// A difficult answer leaves a trace even after the speaker looks back up.
// Let the mouth relax and keep a little of the thought around the eyes,
// without holding a grimace, a sidelong glance or an open speaking mouth.
export function afterReply(style, feeling) {
  const rest = expressionPose(style, 'listening');
  const last = feelingPose(style, feeling);
  // A knitted brow paired with a smile can be fondness. The same
  // brow over lowered lip corners can be a quiet but firm boundary.
  const concern = Math.max(last.misery, last.frown) + .66 * Math.max(0, neutral.smile - last.smile);
  const weight = ease((concern - .27) / .32);
  if (!weight) return rest;
  for (const key of ['misery', 'frown', 'brow', 'squeeze', 'tilt', 'spine', 'chest']) {
    rest[key] += (last[key] - rest[key]) * .36 * weight;
  }
  rest.smile += (.24 * last.smile - rest.smile) * weight;
  rest.happy += (.45 * last.happy - rest.happy) * weight;
  return rest;
}

// Stay engaged while the question lands, without mouthing the answer
// or assuming its full expression before it has been spoken.
export function listeningPose(current, reply, anticipation) {
  if (!reply || !anticipation) return current;
  const pose = {...current};
  const concern = Math.min(1, Math.max(reply.misery,reply.frown));
  for (const key of ['brow','browBias','wide','misery','frown','squeeze','happy','smile','cornerBias']) {
    const lips = key === 'smile' || key === 'cornerBias';
    const weight = lips ? .28 + .38*concern : .4;
    pose[key] += (reply[key]-pose[key]) * weight * (lips ? anticipation*anticipation : anticipation);
  }
  return pose;
}

// Let the eyes find the listener before a smile develops. The cheek and
// corners do not peak together. The heavier head settles last.
const timing = {
  glance: .42, gaze: .48, wide: .58, brow: .64, browBias: .71,
  happy: .78, cornerBias: .85, squeeze: .91, nod: 1.31, tilt: 1.44,
  chest: 1.6, spine: 1.94,
};
const durations = {
  excited: .36, surprised: .31, amused: .4, confident: .47,
  tender: .64, sad: .69, wistful: .65, hurt: .61,
};
// How far each part of a held face eases back toward the speaker's face at rest.
const settling = Object.entries({wide:.2, brow:.2, browBias:.22, cornerBias:.22, smile:.14, happy:.14, misery:.14, frown:.15, press:.15});
// How much longer the mouth and cheeks take to let go of a listening smile.
const linger = {smile:1.9, happy:1.9, cornerBias:1.9};

function poseAt(turn, time) {
  const u = (time - turn.start) / turn.span;
  if (u <= 0) return {...turn.from};
  const pose = {};
  for (const key of channels) {
    const weight = ease(u / ((timing[key] ?? 1) * (turn.linger?.[key] ?? 1)));
    pose[key] = turn.from[key] + (turn.to[key] - turn.from[key]) * weight;
  }
  // The initial reaction passes before the sentiment does. Keeping a
  // surprised brow or a sidelong glance locked for a whole sentence
  // makes even a small expression read as a stare.
  const age = time - turn.start;
  const release = ease((age - .47) / 1.04);
  const soften = ease((age - .84) / 1.7);
  const bright = turn.face === 'excited' || turn.face === 'surprised';
  pose.wide *= 1 - (bright ? .56 : .27) * release;
  pose.brow *= 1 - (bright ? .46 : .23) * release;
  pose.browBias *= 1 - .32 * soften;
  pose.glance *= 1 - .86 * release;
  pose.gaze *= 1 - .65 * soften;
  pose.tilt *= 1 - .31 * soften;
  pose.nod *= 1 - .31 * soften;
  pose.smile *= 1 - .2 * soften;
  pose.happy *= 1 - .18 * soften;
  pose.misery *= 1 - .23 * soften;
  pose.chest *= 1 - .31 * soften;
  pose.spine *= 1 - .33 * soften;
  // A face held through a long stretch goes on easing toward rest: nobody keeps one brow up for a
  // quarter of a minute. The stresses of the words lift it again (portrait-body.mjs).
  const settle = ease((age - 2.6) / 6);
  if (settle && turn.calm) {
    for (const [key, share] of settling) pose[key] -= share * settle * (turn.to[key] - turn.calm[key]);
  }
  return pose;
}

// Cheeks rise before the laugh opens out. Let the skull and rib cage
// follow more slowly, preserving the speaker's underlying attitude. Ease
// the progress before applying the size, including for a small chuckle.
function react(pose, target, {size, start, end}, time) {
  const envelope = (lead, attack, release) =>
    size * ease((time - start + lead)/attack) * ease(1 + (end - time)/release);
  const eyes = envelope(.1,.28,.42);
  const face = envelope(.05,.32,.5);
  const head = .58 * envelope(.03,.48,.67);
  const trunk = .42 * envelope(0,.62,.84);
  for (const key of channels) {
    let weight = face;
    if (key === 'chest' || key === 'spine') weight = trunk;
    else if (key === 'nod' || key === 'tilt') weight = head;
    else if (key === 'happy' || key === 'squeeze' || key === 'wide' || key === 'brow') weight = eyes;
    pose[key] += (target[key] - pose[key]) * weight;
  }
}

// A short aside has its own attack and release inside a longer thought.
// Blend into the moving delivery beneath it, including when two phrases
// touch. The eye reaction gives way before the smile or the posture does.
function inflect(pose, {start, end, target, pace}, time) {
  const age = time-start;
  const onset = Math.min(.24,start);
  const entry = (age+onset)*pace;
  const rest = time-end;
  const eyes = ease(entry/.38)*ease(1-rest/.53);
  const cheeks = ease(entry/.49)*ease(1-rest/.72);
  const face = ease(entry/.61)*ease(1-rest/.78);
  // A short aside can lift one cheek without changing the whole stance.
  const body = (.34 + .52*ease((end-start)/1.55))*ease(entry/.94)*ease(1-rest/1.04);
  const soften = ease((age-.42)/1.18);
  for (const key of channels) {
    const quick = (timing[key] ?? 1) < .75;
    const amount = posture.has(key) ? body : quick ? eyes
      : key === 'happy' || key === 'squeeze' ? cheeks : face;
    const held = quick ? .32 : .12;
    pose[key] += (target[key]-pose[key])*amount*(1-held*soften);
  }
}

/**
 * Compile from the authored phrase directions once per recording. A pause,
 * rate change or seek then has exactly one clock for the whole performance.
 * Overlapping cues inherit the face actually reached by the previous cue.
 */
export function performanceTrack(faces, style, {opening, sounds = [], phrases = []} = {}) {
  const {pace} = traitsOf(style);
  const rest = opening ?? expressionPose(style, 'listening');
  const calm = expressionPose(style, 'neutral');
  const turns = [];
  for (const cue of faces) {
    const {time, face} = cue;
    const start = Math.max(0, time - .085);
    const previous = turns.at(-1);
    const from = previous ? poseAt(previous, start) : rest;
    const to = feelingPose(style, cue);
    // A listener's smile does not drop the moment they begin a plain answer. It fades over the first words.
    const plain = !previous && opening && to.misery + to.frown < .15 && to.smile < from.smile;
    // Crossing from distress to delight takes more time than lifting
    // an eyebrow. Allow the old expression to pass through rest.
    const reversal = Math.max(0, Math.abs(to.smile - from.smile) - 1);
    const span = ((durations[face] ?? .52) + .19 * reversal) / pace;
    turns.push({start, face, from, to, calm, span, ...(plain && {linger})});
  }
  const reactions = {laugh:expressionPose(style, 'laughing'), sigh:expressionPose(style, 'sighing')};
  const asides = phrases.map(cue => ({...cue, pace, target:feelingPose(style, cue)}));
  const directed = sounds.filter(cue => reactions[cue.kind]);
  return (time, sound) => {
    const turn = findLast(turns, item => item.start <= time);
    const pose = turn ? poseAt(turn,time) : {...rest};
    for (const cue of asides) {
      if (time >= cue.start-.24 && time < cue.end+1.04) inflect(pose, cue, time);
    }
    for (const cue of directed) {
      if (time >= cue.start - .1 && time < cue.end + .84) react(pose, reactions[cue.kind], cue, time);
    }
    // Undirected playback may only supply a current sound level.
    const overlay = reactions[sound?.kind];
    if (!directed.length && overlay) {
      const weight = ease(sound.level);
      for (const key of channels) pose[key] += (overlay[key] - pose[key]) * weight;
    }
    return pose;
  };
}

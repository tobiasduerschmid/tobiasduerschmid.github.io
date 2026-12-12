import { expressionStyles, interviewEmotions } from './scenario.mjs';
import { findLast } from './reverse-search.mjs';

const listening = { smile: .84, happy: .57, brow: .17, browBias: .08 };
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

/** Both reading and speaking use the same expression at rest. */
export function expressionPose(style, name, strength = 1) {
  const {brow, cheek, bias, tilt} = expressionStyles[style] ?? expressionStyles.natural;
  const [rise, lean, squeeze = 0] = stance[name] ?? [0, 0];
  const mood = name === 'listening' ? listening : interviewEmotions[name];
  const pose = {...neutral};
  for (const [key,value] of Object.entries(mood)) {
    pose[key] += (value - neutral[key]) * strength;
  }
  pose.brow *= brow;
  pose.browBias *= bias;
  pose.cornerBias *= bias;
  pose.tilt *= tilt;
  pose.happy *= cheek;
  pose.chest = rise * strength * tilt;
  pose.spine = lean * strength * bias;
  pose.squeeze = squeeze * strength;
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

function poseAt(turn, time) {
  const u = (time - turn.start) / turn.span;
  if (u <= 0) return {...turn.from};
  const pose = {};
  for (const key of channels) {
    const weight = ease(u / (timing[key] ?? 1));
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
  return pose;
}

/**
 * Compile from the authored phrase directions once per recording. A pause,
 * rate change or seek then has exactly one clock for the whole performance.
 * Overlapping cues inherit the face actually reached by the previous cue.
 */
export function performanceTrack(faces, style) {
  const {pace} = expressionStyles[style] ?? expressionStyles.natural;
  const rest = expressionPose(style, 'listening');
  const turns = [];
  for (const {time, face, strength} of faces) {
    const start = Math.max(0, time - .085);
    const previous = turns.at(-1);
    const from = previous ? poseAt(previous, start) : rest;
    const to = expressionPose(style, face, strength);
    turns.push({start, face, from, to, span:(durations[face] ?? .52) / pace});
  }
  const laugh = expressionPose(style, 'laughing');
  const sigh = expressionPose(style, 'sighing');
  return (time, sound) => {
    const turn = findLast(turns, item => item.start <= time);
    const pose = turn ? poseAt(turn,time) : {...rest};
    const overlay = sound?.kind === 'laugh' ? laugh : sound?.kind === 'sigh' ? sigh : null;
    if (overlay) {
      const weight = ease(sound.level);
      for (const key of channels) pose[key] += (overlay[key] - pose[key]) * weight;
    }
    return pose;
  };
}

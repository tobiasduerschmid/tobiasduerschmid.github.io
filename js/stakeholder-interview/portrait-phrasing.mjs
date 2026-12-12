import { soundedSpan } from './portrait-speech.mjs';
import { findLast } from './reverse-search.mjs';

const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t*t*(3-2*t);
// Separate attack and release. A nod lands quickly, but takes its time
// coming back up. All timings below are seconds on the recording.
export const pulse = (t, attack, release) => ease(1 + t/attack) * ease(1 - t/release);

// Pick a sustained vowel inside a stress, rather than the loudest single
// sample or the beginning of a word mark that still contains silence.
function nucleus(start, end, voice) {
  const middle = start + .46 * (end - start);
  if (!voice) return {at:middle, energy:.65};
  let at = middle, energy = 0, best = -Infinity;
  for (let t = start; t <= end; t += .04) {
    const level = .5*voice(t) + .25*(voice(t-.055) + voice(t+.055));
    const score = level - .22 * Math.abs(t - middle);
    if (score > best) {
      best = score;
      at = t;
      energy = level;
    }
  }
  return {at, energy};
}

/** Plan once per take. Authored stresses outrank the smaller conversational
 * beats. Leave space around them and keep a short run of words one thought. */
export function phrasingTrack(track, words, voice) {
  const spans = words.map(([a,b]) => soundedSpan(a,b,voice));
  const beats = [];
  const intakes = [];
  const candidates = [];
  for (const {time, lasts, size} of track.accents) {
    const {at, energy} = nucleus(time, time + Math.min(1.55,lasts), voice);
    if (energy > .12) candidates.push({at, strength:size, accent:true});
  }
  for (let i=0; i<spans.length; i++) {
    const [start,end] = spans[i];
    const gap = start - (spans[i-1]?.[1] ?? 0);
    if (gap > .22 && i) {
      intakes.push({at:start-.07, depth:Math.min(1, gap*1.4)});
    }
    if (end - start < .24 && gap < .25) continue;
    const {at, energy} = nucleus(start,end,voice);
    if (energy < .22) continue;
    const weight = .21*energy + .18*Math.min(1,(end-start)/.58) + (gap > .22 ? .14 : 0);
    candidates.push({at, strength:weight, accent:false});
  }
  candidates.sort((a,b) => Number(b.accent) - Number(a.accent) || b.strength-a.strength);
  for (const candidate of candidates) {
    const gap = candidate.accent ? .82 : 1.72;
    if (beats.some(beat => Math.abs(beat.at - candidate.at) < gap)) continue;
    const {face} = findLast(track.faces, cue => cue.time <= candidate.at) ?? {};
    beats.push({...candidate,face});
  }
  beats.sort((a,b) => a.at-b.at);
  return {beats, intakes, spans};
}

/** The brows anticipate the vowel. The chin follows through after it.
 * Shoulder motion spans a longer breath, with no per-syllable bobbing. */
export function phrasingAt({beats,intakes}, time) {
  let brow = 0, stress = 0, nod = 0, lift = 0, inhale = 0;
  for (const {at,strength} of beats) {
    const t = time-at;
    if (t < -.6) break;
    if (t > .94) continue;
    brow += strength*pulse(t+.12,.29,.42);
    stress += strength*pulse(t,.24,.45);
    nod += strength*(pulse(t-.065,.27,.46) - .36*pulse(t+.21,.26,.28));
    lift += strength*pulse(t+.035,.54,.89);
  }
  for (const {at,depth} of intakes) {
    const t = time-at;
    if (t < -.42) break;
    if (t < 1.36) inhale = Math.max(inhale,depth*pulse(t,.42,1.36));
  }
  return {brow,stress,nod,lift,inhale};
}

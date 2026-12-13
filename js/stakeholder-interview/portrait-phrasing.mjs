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

// A phrase is a run of speech between breaths. Its duration and strongest
// word set the scale of the longer shift of weight under the smaller beats.
function phrasesOf(spans, beats) {
  const phrases = [];
  for (const [start,end] of spans) {
    const last = phrases.at(-1);
    if (!last || start - last.end > .22) phrases.push({start,end});
    else last.end = Math.max(end,last.end);
  }
  for (const phrase of phrases) {
    const {start,end} = phrase;
    const points = beats.filter(b => b.at >= start && b.at <= end);
    const strongest = points.reduce((best,b) => b.strength > best.strength ? b : best, {strength:0});
    const span = end-start;
    phrase.at = strongest.at ?? start+.42*span;
    phrase.weight = Math.min(1,span/.82)*(.46+.46*strongest.strength);
    for (const beat of points) {
      // Choose a single clear head accent. A second stress in the same
      // breath can carry in the brow and voice without a repeated dip.
      beat.dip = beat === strongest ? 1 : .36;
      beat.hold = Math.max(0,end-beat.at);
    }
  }
  return phrases;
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
    if (energy > .12) candidates.push({at, start:time, strength:size, accent:true, span:lasts});
  }
  for (let i=0; i<spans.length; i++) {
    const [start,end] = spans[i];
    const gap = start - (spans[i-1]?.[1] ?? 0);
    if (gap > .22 && i) {
      intakes.push({at:start-.07, depth:Math.min(1, gap*1.4), gap});
    }
    if (end - start < .24 && gap < .25) continue;
    const {at, energy} = nucleus(start,end,voice);
    if (energy < .22) continue;
    const weight = .21*energy + .18*Math.min(1,(end-start)/.58) + (gap > .22 ? .14 : 0);
    candidates.push({at, start, strength:weight, accent:false, span:end-start});
  }
  candidates.sort((a,b) => Number(b.accent) - Number(a.accent) || b.strength-a.strength);
  for (const candidate of candidates) {
    const gap = candidate.accent ? .82 : 1.72;
    if (beats.some(beat => Math.abs(beat.at - candidate.at) < gap)) continue;
    const {at} = candidate;
    const aside = track.phrases?.find(cue => cue.start <= at && at <= cue.end);
    const {face} = aside ?? findLast(track.faces, cue => cue.time <= at) ?? {};
    // A wince, shake or laugh already gives this thought a visible accent.
    const occupied = track.faces.some(cue => cue.action && at >= cue.time-.6 && at < cue.time+1.6)
      || track.sounds?.some(cue => cue.kind !== 'pause' && at >= cue.start-.6 && at < cue.end+.55);
    beats.push({...candidate,face,occupied});
  }
  beats.sort((a,b) => a.at-b.at);
  return {beats, intakes, spans, phrases:phrasesOf(spans,beats)};
}

/** The brows anticipate the vowel. The chin follows through after it.
 * Shoulder motion spans a longer breath, with no per-syllable bobbing. */
export function phrasingAt({beats,intakes,phrases}, time) {
  let brow = 0, stress = 0, nod = 0, lift = 0, inhale = 0;
  let carry = 0, release = 0;
  for (const {start,end,at,weight} of phrases) {
    if (time < start-.28) break;
    if (time < end+.5) carry = Math.max(carry,weight*pulse(time-at,at-start+.28,end-at+.5));
  }
  for (const {at,strength,span,dip = 1} of beats) {
    const t = time-at;
    if (t < -.74) break;
    if (t > 1.14) continue;
    const length = Math.min(.88,span);
    brow += strength*pulse(t+.12,.29,.32+.29*length);
    stress += strength*pulse(t,.24,.45);
    nod += dip*strength*(pulse(t-.065,.24+.09*length,.36+.28*length) - .36*pulse(t+.21,.26,.28));
    lift += strength*pulse(t+.035,.46+.23*length,.7+.43*length);
  }
  for (const {at,depth,gap} of intakes) {
    const t = time-at;
    if (t < -gap-.24) break;
    const quiet = Math.min(gap,.96);
    release = Math.max(release,depth*pulse(t+.5*quiet,.5*quiet+.24,.5*quiet+.14));
    if (t < 1.36) inhale = Math.max(inhale,depth*pulse(t,.42,1.36));
  }
  return {brow,stress,nod,lift,inhale,carry,release};
}

import { soundedSpan } from './portrait-speech.mjs';
import { findLast } from './reverse-search.mjs';

const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t*t*(3-2*t);
const hash = n => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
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
      beat.dip = beat.occupied ? .18 : beat === strongest ? 1 : .31;
      beat.hold = Math.max(0,end-beat.at);
    }
  }
  return phrases;
}

/**
 * A thought is one or more phrases said in a single attitude. A speaker re-sets for the next one
 * in the silence before it: the head settles a little to one side, usually the other, and the chin
 * a little up or down. Short phrases stay inside the thought they follow, so the head does not
 * re-set on every clause.
 */
function thoughtsOf(phrases, seed) {
  const thoughts = [];
  for (const {start, end} of phrases) {
    const last = thoughts.at(-1);
    const gap = last ? start - last.end : 0;
    if (!last || (gap >= .3 && last.end - last.start >= 1.5)) thoughts.push({start, end, gap});
    else last.end = end;
  }
  let side = hash(seed + 2.3) < .5 ? -1 : 1;
  thoughts.forEach((thought, k) => {
    if (k && hash(seed + k*7.13) < .7) side = -side;
    thought.lean = side*(.5 + .5*hash(seed + k*3.31));
    thought.lift = 2*hash(seed + k*5.77) - 1;
    // The move begins in the silence and is over a little after the first word.
    thought.from = Math.max(0, thought.start - Math.min(.32, .6*thought.gap));
    // Crossing from one side to the other takes longer than settling
    // further into the same inclination.
    const travel = Math.abs(thought.lean - (thoughts[k-1]?.lean ?? 0));
    thought.lasts = .62 + .16*travel + .12*hash(seed + k*1.91);
  });
  return thoughts;
}

/**
 * At the end of some thoughts a speaker checks in with the listener: the eyes meet theirs, the brows
 * lift a little and the face opens for a moment. Not after every sentence, and not twice in a row.
 */
function checkInsOf(thoughts, duration, seed) {
  const checkIns = [];
  thoughts.forEach(({end}, k) => {
    const final = k === thoughts.length - 1;
    if (final && !Number.isFinite(duration)) return;
    if (!final && (hash(seed + k*4.47) > .58 || end - (checkIns.at(-1)?.at ?? -9) < 3.2)) return;
    checkIns.push({at:end - .16, size:final ? 1 : .55 + .45*hash(seed + k*2.09)});
  });
  return checkIns;
}

/** Plan once per take. Authored stresses outrank the smaller conversational
 * beats. Leave space around them and keep a short run of words one thought. */
export function phrasingTrack(track, words, voice, {seed = 0, duration} = {}) {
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
    // A look into the distance, wince, shake or laugh already gives this thought a visible accent.
    const occupied = aside?.focus === 'recall'
      || track.faces.some(cue => cue.action && at >= cue.time-.6 && at < cue.time+1.6)
      || track.sounds?.some(cue => cue.kind !== 'pause' && at >= cue.start-.6 && at < cue.end+.55);
    beats.push({...candidate,face,occupied});
  }
  beats.sort((a,b) => a.at-b.at);
  const phrases = phrasesOf(spans,beats);
  const thoughts = thoughtsOf(phrases,seed);
  return {beats, intakes, spans, phrases, thoughts, checkIns:checkInsOf(thoughts,duration,seed)};
}

/**
 * The brows anticipate the vowel. The chin follows through after it.
 * Shoulder motion spans a longer breath, with no per-syllable bobbing.
 * `lean` (-1 to 1) and `chin` (-1 to 1) are the attitude of the thought being spoken, and `engage`
 * (0 to 1) rises while the speaker checks in with the listener.
 */
export function phrasingAt({beats,intakes,phrases,thoughts = [],checkIns = []}, time) {
  let brow = 0, stress = 0, nod = 0, lift = 0, inhale = 0;
  let carry = 0, release = 0, lean = 0, chin = 0, engage = 0;
  for (const thought of thoughts) {
    if (time <= thought.from) break;
    const u = ease((time - thought.from)/thought.lasts);
    lean += (thought.lean - lean)*u;
    chin += (thought.lift - chin)*u;
  }
  for (const {at,size} of checkIns) {
    if (time < at-.4) break;
    engage = Math.max(engage,size*pulse(time-at-.08,.32,.85));
  }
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
    nod += dip*strength*(pulse(t-.1,.34+.12*length,.53+.31*length) - .18*pulse(t+.21,.33,.32));
    lift += strength*pulse(t+.035,.46+.23*length,.7+.43*length);
  }
  for (const {at,depth,gap} of intakes) {
    const t = time-at;
    if (t < -gap-.24) break;
    const quiet = Math.min(gap,.96);
    release = Math.max(release,depth*pulse(t+.5*quiet,.5*quiet+.24,.5*quiet+.14));
    if (t < 1.36) inhale = Math.max(inhale,depth*pulse(t,.42,1.36));
  }
  return {brow,stress,nod,lift,inhale,carry,release,lean,chin,engage};
}

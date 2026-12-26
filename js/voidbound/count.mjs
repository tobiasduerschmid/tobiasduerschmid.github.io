import { clipCues as sheet, phrase } from './clip-clock.mjs';
import { timing } from './edit.mjs';
import { interludes } from './narrative.mjs';
import { openingAudio } from './opening-cues.mjs';
import { openingPerformances } from './speech-cues.mjs';

// The star's count: when a scene's light dims, in seconds on its voice clock.
// Sound, captions and pictures all read this one schedule.

/** Seconds from the start of one dim to the start of the next within a group. */
export const beat = .43;
/** Seconds one dim lasts. */
export const dimLength = .24;
/** The last prime the star counts before it starts again at two. Sophia names it in scene 1. */
export const lastPrime = 157;

// Full light between groups, from the end of one group to the next.
const rest = .9;
// The narrator names some groups in quick succession. Even then the
// rest stays well over the gap within a group, so the groups read apart.
const shortestRest = .5;
// Sophia says a number only once she has seen its group end.
const recognition = .25;

// [line, word, optional beats before the word]. Sophia says “three”
// on the middle dip. On the bridge she counts each group after it ends.
const cues = {
  lost: { named: [[3, 'twice'], [4, 'three', 1], [4, 'five']] },
  'arrival-dark': { counted: [[4, 'seven'], [5, 'eleven']] },
};

function onset(id, [line, word]) {
  return openingAudio[id].starts[line] + openingPerformances[id+'-'+line][1][word]/100;
}

function schedule(shot) {
  const { named = [], counted = [] } = cues[shot.id] ?? {};
  const end = openingAudio[shot.id].duration + timing(shot.id).tail/1000;
  const times = [];
  let free = -rest;
  for (const [group, size] of shot.count.entries()) {
    const span = (size-1)*beat + dimLength;
    const cue = named[group] ? Math.max(onset(shot.id, named[group]), free+shortestRest)
      : counted[group] ? onset(shot.id, counted[group]) - recognition - span
      : free + rest;
    // Borrow from the preceding silence but keep the next cue in place.
    const lead = named[group]?.[2] ?? 0;
    const start = lead ? Math.max(cue - lead*beat, free+shortestRest) : cue;
    for (let i = 0; i < size; i++) {
      if (start + i*beat + dimLength <= end) times.push(start + i*beat);
    }
    free = cue + span;
  }
  return times;
}

/** How far the plates are shut at a SHARE of one dim. */
export const dip = share => share > 0 && share < 1 ? Math.sin(Math.PI*share) ** 2 : 0;

// The star counts whether anybody speaks of it or not: every prime in turn,
// with a rest before each group.
const rounds = [];
for (let size = 2, end = 0; size <= lastPrime; size++) {
  if (rounds.some(round => size % round.size === 0)) continue;
  const start = end + rest;
  end = start + (size-1)*beat + dimLength;
  rounds.push({ size, start, end });
}

/** The dimming of a star that nobody interrupts, from two to the last prime and round again. */
export function primeCount(seconds) {
  if (seconds < 0) return 0;
  const time = seconds % rounds.at(-1).end, { start } = rounds.find(({ end }) => time < end);
  return time < start ? 0 : dip((time-start) % beat / dimLength);
}

/** Seconds of full light left before the next group, 0 while a group runs. */
export function restLeft(seconds) {
  const time = seconds % rounds.at(-1).end, { start } = rounds.find(({ end }) => time < end);
  return Math.max(0, start - time);
}

/**
 * Leads a count of its own over into that of a scene, for whoever presses play
 * in the middle of it. The group under way still ends on a prime number of
 * dims, the nearest one. After a clear rest the scene goes on with its next group.
 * `seconds` is the time on the old count at the moment `voiceTime` of the scene.
 */
export function carryOver(seconds, shot, voiceTime) {
  const shift = seconds - voiceTime, time = seconds % rounds.at(-1).end;
  const { start } = rounds.find(({ end }) => time < end), begun = Math.floor((time-start) / beat) + 1;
  const { size } = rounds.find(round => round.size >= begun);
  const end = begun < 1 ? voiceTime : voiceTime + start + (size-1)*beat + dimLength - time;
  const next = rounds.find(round => round.start >= end + shortestRest).start;
  return now => now < end ? primeCount(now + shift) : now < next ? 0 : dimming(shot, now);
}

// The first scene opens long before its narrator speaks of the groups. Until
// then the star counts by itself, as far as she will tell.
function untold(shot, voiceTime) {
  return shot?.id === 'lost' && voiceTime < rounds[shot.count.length-1].end;
}

const schedules = new WeakMap();
function scheduleOf(shot) {
  if (!shot?.count) return [];
  if (!schedules.has(shot)) schedules.set(shot, schedule(shot));
  return schedules.get(shot);
}

// Clip 1 lies between two groups of the real count. The one of 137 dims has been running
// since long before it. Its last dim falls on the word “flies”: once it really gets dark, and
// the plates stay shut for a moment and open slowly. Then the star rests, as it does between groups.
// The next one begins on the captain’s word “breakfast”,
// and still runs when Malik reads that the count is at one hundred and thirty-nine.
//
// The star stands in the middle of these pictures, and people talk before it. So it dims seldom here, about three times in ten
// seconds, and the plates shut only so far that it loses a little more than half of its light. The one on “flies” shuts them.
const clip = interludes['dead-air'];
const heard = (id, line, word) => sheet[id].lines[line] + openingPerformances[id+'-'+line][1][word]/100;
/**
 * The dims of clip 1, in seconds: from one to the next, how long the plates take to shut, stay and open again, and how
 * far they shut. With this step none of them comes near a cut.
 */
export const clipDims = { step:3.12, shuts:.16, stays:.12, opens:.22, depth:.30 };
const { step, shuts, stays, opens:reopens, depth } = clipDims, dimLasts = shuts+stays+reopens;
const darkest = heard('theories', 3, 'flies') + .14;
export const clipRuns = [
  [137, darkest - 136*step - shuts - stays/2],
  [139, heard('past-the-rings', 1, 'breakfast')],
].map(([size, start]) => ({ size, start, end:start + (size-1)*step + dimLasts }));
const softly = t => { const u = Math.min(1, Math.max(0, t)); return u*u*(3-2*u); };
/** How far the plates are shut so long after a group of clip 1 has begun. */
export function clipDim(since) {
  const own = since % step;
  return since < 0 || own > dimLasts ? 0 : depth*softly(own/shuts)*softly((dimLasts-own)/reopens);
}
// It stays dark while nobody speaks, and full light is back when the music goes on.
const staysShut = .95, opensSlowly = 1.15;
function clipCount(shot, voiceTime) {
  const time = sheet[shot.id].start + timing(shot.id).lead/1000 + voiceTime;
  const shuts = darkest-dimLength/2, opens = darkest+staysShut;
  if (time > shuts && time < opens+opensSlowly) return time < darkest ? dip((time-shuts)/dimLength) : dip(.5 + .5*Math.max(0, time-opens)/opensSlowly);
  const run = clipRuns.find(({ start, end }) => time >= start && time <= end);
  // The last one has just been told.
  return run && !(run === clipRuns[0] && time > darkest-step/2) ? clipDim(time-run.start) : 0;
}

/**
 * How far the light of the star on everything around has fallen while its plates are SHUT so far, from 0 to 1. In a dim of
 * clip 1 it falls by a third, see `blocked` in scene-sun.mjs, and with the plates all shut as far as in the opening.
 */
export function lightLost(shot, shut) {
  if (!clip.includes(shot)) return shut;
  return shut < depth ? .67*shut/depth : .67+.33*(shut-depth)/(1-depth);
}
export const lightLoss = (shot, voiceTime) => lightLost(shot, dimming(shot, voiceTime));

/** Ascending start times of every dim that the scene tells of; [] for a scene without a count. */
export function dims(shot) {
  return [...scheduleOf(shot)];
}

/** 0 at full light, rising smoothly to 1 at the deepest point of a dim and back. */
export function dimming(shot, voiceTime) {
  if (untold(shot, voiceTime)) return primeCount(voiceTime);
  if (clip.includes(shot)) return clipCount(shot, voiceTime);
  // Where nobody follows the count, a dim takes the whole beat to come and go,
  // so that it does not blink. Its deepest point stays where it is.
  const length = shot?.unspoken ? beat : dimLength, early = (length-dimLength) / 2;
  return scheduleOf(shot).reduce((sum, start) => sum + dip((voiceTime-start+early) / length), 0);
}

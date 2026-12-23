import { timing } from './edit.mjs';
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

const dip = share => share > 0 && share < 1 ? Math.sin(Math.PI*share) ** 2 : 0;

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

/** Ascending start times of every dim that the scene tells of; [] for a scene without a count. */
export function dims(shot) {
  return [...scheduleOf(shot)];
}

/** 0 at full light, rising smoothly to 1 at the deepest point of a dim and back. */
export function dimming(shot, voiceTime) {
  if (untold(shot, voiceTime)) return primeCount(voiceTime);
  // Where nobody follows the count, a dim takes the whole beat to come and go,
  // so that it does not blink. Its deepest point stays where it is.
  const length = shot?.unspoken ? beat : dimLength, early = (length-dimLength) / 2;
  return scheduleOf(shot).reduce((sum, start) => sum + dip((voiceTime-start+early) / length), 0);
}

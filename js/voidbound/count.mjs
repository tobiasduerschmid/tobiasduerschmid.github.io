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

const schedules = new WeakMap();
function scheduleOf(shot) {
  if (!shot?.count) return [];
  if (!schedules.has(shot)) schedules.set(shot, schedule(shot));
  return schedules.get(shot);
}

/** Ascending start times of every dim the scene shows; [] for a scene without a count. */
export function dims(shot) {
  return [...scheduleOf(shot)];
}

/** 0 at full light, rising smoothly to 1 at the deepest point of a dim and back. */
export function dimming(shot, voiceTime) {
  for (const start of scheduleOf(shot)) {
    const t = (voiceTime - start) / dimLength;
    if (t > 0 && t < 1) return Math.sin(Math.PI*t) ** 2;
  }
  return 0;
}

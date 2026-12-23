/**
 * The exercises in play order: the one place a shared module reaches an exercise. Each registration is light,
 * so the bridge can read an exercise's words and steps without loading Architecture Studio's simulation engine:
 *
 *   { content, scenario, load() → Promise<{ entry }> }
 *
 * `content` is the exercise's teaching data (exercises/<id>.mjs), `scenario(crewScenario) → Scenario` its crew
 * interview, and `load` imports exercises/<id>-entry.mjs, whose `entry` adds the architecture, the measuring,
 * the instrument, Guard's words and the ship log. What an entry supplies is written down in
 * docs/superpowers/plans/2026-12-21-stargazer-exercises-2-to-5.md ("Contract as built") and checked by
 * exercise-contract.mjs. A later exercise is added here and nowhere else.
 */
import { deadAir, listenScenario } from './exercises/dead-air.mjs';
import { newInstrument, newInstrumentScenario } from './exercises/new-instrument.mjs';
import { keepWatching, keepWatchingScenario } from './exercises/keep-watching.mjs';
import { lastLight, lastLightScenario } from './exercises/last-light.mjs';
import { buildersMachine, buildersMachineScenario } from './exercises/builders-machine.mjs';

export const exercises = Object.freeze([
  Object.freeze({ content: deadAir, scenario: listenScenario, load: () => import('./exercises/dead-air-entry.mjs') }),
  Object.freeze({ content: newInstrument, scenario: newInstrumentScenario, load: () => import('./exercises/new-instrument-entry.mjs') }),
  Object.freeze({ content: keepWatching, scenario: keepWatchingScenario, load: () => import('./exercises/keep-watching-entry.mjs') }),
  Object.freeze({ content: lastLight, scenario: lastLightScenario, load: () => import('./exercises/last-light-entry.mjs') }),
  Object.freeze({ content: buildersMachine, scenario: buildersMachineScenario, load: () => import('./exercises/builders-machine-entry.mjs') }),
]);

export function exerciseById(id) {
  return exercises.find(exercise => exercise.content.id === id) ?? null;
}

/** The exercise played at mission `index` (from 0), or null past the last. */
export function exerciseForMission(index) {
  return exercises.find(exercise => exercise.content.missionIndex === index) ?? null;
}

/** The exercise after `id`, or null after the last. */
export function nextExercise(id) {
  const index = exercises.findIndex(exercise => exercise.content.id === id);
  return index === -1 ? null : exercises[index + 1] ?? null;
}

/** Library lessons whose words now live on an exercise's handbook cards, so the library index leaves them out. */
export const movedLessons = Object.freeze([...new Set(exercises.flatMap(exercise => exercise.content.handbook.movedLessons ?? []))]);

/** The full entry of `id`, loading its architecture, measuring and instrument on first use. */
export async function loadEntry(id) {
  const exercise = exerciseById(id);
  if (!exercise) throw new Error('There is no exercise ' + id + ' in the registry.');
  return (await exercise.load()).entry;
}

/** Every registered entry, in play order. */
export function loadEntries() {
  return Promise.all(exercises.map(exercise => loadEntry(exercise.content.id)));
}

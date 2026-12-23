/**
 * The browser entry of an exercise: one `localStorage` item for each exercise, apart from the Studio's own draft. Pure:
 * the key, and the text an entry is stored as. The entry is listed on the cookies page (`/cookies/`).
 *
 * An entry is `{ version, project, progress }`: the exercise file's `version` when it was saved, the student's project
 * as the Studio's project text (every version of their design), and their progress (exercise-progress.mjs).
 */

const entryFormat = 1;
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

/** The `localStorage` key of the exercise with this id. */
export const exerciseKey = id => `architecture-studio-exercise-${id}`;

export function encodeEntry({ version, project, progress }) {
  return JSON.stringify({ v: entryFormat, version, project, progress });
}

/** The entry that `text` stores, or null when it is not an entry of this format. */
export function decodeEntry(text) {
  let stored;
  try {
    stored = JSON.parse(text);
  } catch {
    return null;
  }
  const fits = isRecord(stored) && stored.v === entryFormat && Number.isInteger(stored.version)
    && typeof stored.project === 'string' && isRecord(stored.progress);
  return fits ? { version: stored.version, project: stored.project, progress: stored.progress } : null;
}

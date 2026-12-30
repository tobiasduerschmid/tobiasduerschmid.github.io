// Clip 3, "The First Word": every shot in order, and what draws it.
import { drawCorners, painters as crewPainters, shots as crewShots } from './first-word-crew-shots.mjs';
import { painters as glassPainters, shots as glassShots } from './first-word-glass-shots.mjs';
import { painters as libraryPainters, shots as libraryShots } from './first-word-library-shots.mjs';
import { length, plan } from './first-word-times.mjs';

const built = { ...libraryShots, ...crewShots, ...glassShots };
/** Seconds that a shot takes to melt into the next one. */
const melting = 1.2;
export const film = {
  length,
  crew:['captain', 'hana', 'pilot', 'engineer'],
  painters:{ ...libraryPainters, ...crewPainters, ...glassPainters },
  // The storyboard says of a shot that it melts into the next one, the film asks how long it takes to come out of the last one.
  shots:plan.map(({ name, from }, i) => ({ name, from, ...(plan[i-1]?.melts ? { melts:melting } : {}), ...built[name] })),
  drawCorners,
};

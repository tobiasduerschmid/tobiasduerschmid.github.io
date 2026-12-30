// The shots of clip 3 that show the crew, by the name of their picture: { name: { needs, fine, draw(stage, time) } }, and the portraits in the corners of all others. Shots that are missing here show their sketch.
import * as hall from './first-word-crew-hall.mjs';
import * as hangar from './first-word-crew-hangar.mjs';
import * as bridgeWindow from './first-word-crew-window.mjs';
import { takeNames, takeOf } from './first-word-acting.mjs';

export { drawCorners } from './first-word-crew-corners.mjs';
/** The painters by name. A module is only loaded when its first shot comes near. */
export const painters = { ...hall.painters, ...bridgeWindow.painters, ...hangar.painters };
export const shots = { ...hall.shots, ...bridgeWindow.shots, ...hangar.shots };

/** What costs up to a tenth of a second when somebody asks for it first, and the film would stop for so long: every take. They are made while the page is still loading, one piece in each quiet moment. */
function makeAhead([piece, ...others]) {
  piece();
  if (others.length) globalThis.requestIdleCallback(() => makeAhead(others));
}
if (globalThis.requestIdleCallback) globalThis.requestIdleCallback(() => makeAhead(takeNames.map(name => () => takeOf(name))));

import { moonAfar } from './moon-afar.mjs';
import { outsideFarther, outsideShader } from './orbit-view.mjs';
import { orbitFarther, planetLeaving, planetShader } from './planet.mjs';
import { enriched } from './rich-heavens.mjs';
import { touches, withRising } from './star-rise.mjs';

// What the engine draws only for a shot that asks for it: a ship that leaves her first orbit, seen from close by, and
// what lies around her then. vista.mjs loads this module for the first such shot, so all others neither
// fetch nor compile any of it.
const sky = withRising(orbitFarther(moonAfar)), window = [planetShader, withRising(planetLeaving(moonAfar))];
/** The shaders that take the place of others. */
export const shaders = new Map([[outsideShader, outsideFarther(enriched(sky))], window]);
/** The same for a weak computer, without the richer sky and sea. */
export const simpleShaders = new Map([[outsideShader, outsideFarther(sky)], window]);
export { rubble, rubbleShader, rubbleVertex } from './golden-rubble.mjs';
export { closeDesign } from './wanderer-detail.mjs';
export { simpleSteel, steel } from './wanderer-steel.mjs';
/** How far the light on what floats beside the ship has fallen, as `fallen` of scene-sun.mjs, while the star is still SUNK. */
export const besideHer = (light, { sunk = 0 }) => Math.max(light, 1.94*Math.min(1, sunk/touches));

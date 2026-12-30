import { inPicture, soft } from './library-cameras.mjs';
import { ground } from '../crater-shape.mjs';
import { lampsAt } from './glass-visit.mjs';

// What the wide shots of the library share: how the light of the flashes spreads, where the ship hangs, and the two lamps that the pods and the people carry.

// The star counts by dimming, and with every dim its plates send light into the crater. The rim's shadow goes back a little farther each time.
export const beat = .59, flash = .36, spreads = { way:[.62, -.785], soft:5.5 };
/** How many flashes have come at a TIME, when the first one comes at BEGINS. Within each of them the number goes up softly, and then it waits. */
export function flashes(time, begins) {
  const n = Math.floor((time-begins)/beat);
  return n < 0 ? 0 : n+soft(time, begins+n*beat, begins+n*beat+flash);
}
/** How much of the light reaches something high above the floor, as platesAt of library-valley-light.mjs has it for the monoliths. */
export const reachedAt = ([x, y, z], come) => soft(come-(x*spreads.way[0]+z*spreads.way[1])+4.2*(y-.5), -spreads.soft, spreads.soft);

/** She hovers over the library, and stays there for the whole clip. */
export const hovering = { at:[-16.5, 10, -1.5], bow:[-.574, .02, -.819] };

// --- The two lamps. The library and the archive of glass both follow them, see lampsAt in glass-visit.mjs. ---------------------------------------------------
/** The speed of something that VALUE tells for each second. */
export const speedOf = (value, time, h = .004) => { const a = value(time-h), b = value(time+h); return a.map((v, i) => (b[i]-v)/(2*h)); };
export const turnedTo = ({ look }) => [Math.atan2(-look[8], -look[6])*180/Math.PI, Math.asin(-look[7])*180/Math.PI];
/** Where the camera of the archive is, how it is turned, and where its two lamps are, at a TIME. */
export const theirs = { place:time => lampsAt(time).camera.eye, turned:time => { const [heading, rises] = turnedTo(lampsAt(time).camera); return [(heading+360)%360, rises]; }, lamp:n => time => lampsAt(time).lamps[n].at };
/** A place given [to the right, up, ahead] of a camera, in metres, and the way back. */
export const from_ = ({ eye, look }, [right, up, ahead]) => eye.map((v, i) => v+.001*(right*look[i]+up*look[3+i]-ahead*look[6+i]));
export const seenBy = ({ eye, look }, place) => [0, 3, 6].map((axis, k) => (k === 2 ? -1000 : 1000)*place.reduce((sum, v, i) => sum+(v-eye[i])*look[axis+i], 0));
/** The lamp of a pod sits on an arm under its bow. */
export const underBow = [0, -.0010, -.0034];
/** How strong the lamp of a pod AT a place is in the dark. The nearer the ground, the less light they need, so the spot under them stays about as bright all the way down. */
export const lampByHeight = ([x, y, z]) => Math.max(.0016, .27*Math.min(.6, y-ground(x, z))**2);
export const lampSpot = (camera, at, bright) => { const ahead = seenBy(camera, at)[2]; return { picture:inPicture(camera, at), size:1+7/Math.max(ahead, .5), bright:ahead > 0 ? bright : 0 }; };

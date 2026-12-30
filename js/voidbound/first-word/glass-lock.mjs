import { soft } from '../cold-plates-cameras.mjs';
import { said, shot } from './first-word-times.mjs';
import { smoothly } from './glass-curves.mjs';
import { lampsInTheLock, peopleInTheLock } from './glass-lock-people.mjs';
import { fullyOpen, lock } from './glass-lock-measures.mjs';
import { gas as gasComes, when } from './glass-scenes.mjs';
import { viewFrom } from '../orbit-camera.mjs';

// What happens in the lock, at any second of the film. The two stand in a small round room of glass between two clear floors. First it is empty: the light is hard, no beam can be seen, and the dust that has come in with them lies on
// the floor. Then gas streams in under the plates. It whirls the dust up, the dust floats and glitters, and now one sees the light on its way. Sophia lifts her glove through it, and she understands.
// Places are metres in the lock, see glass-lock-measures.mjs.

export { gloveInTheRoom } from './glass-lock-people.mjs';
let times;
/** The seconds of the film on which everything hangs: the glare of her lamp CLEARS, the GAS comes in, she LIFTS her glove, she KNOWS what it is, and when the shot is over the floor OPENS. */
export function lockTimes() {
  const { from, to } = shot('17d-the-lock');
  return times ??= { from, to, clears:from+.60, gas:gasComes, lifts:said('dust is floating')-.55, knows:said('gas in here'), opens:to };
}

// The first petal gives way under Sophia, then the other eleven follow
// round the ring. Each hinge settles after a slight recoil at its stop.
const firstPetal = 5, later = .033, falls = 1.15, meets = .5;
function hangsAfter(seconds) {
  const x = seconds/falls;
  if (x <= 0) return 0;
  if (x < 1) return fullyOpen*x*x*(3-meets+(meets-2)*x);
  const since = seconds-falls, sways = 16.3;
  return fullyOpen*(1+meets/falls/sways*Math.exp(-7*since)*Math.sin(sways*since));
}

/** Angle from the closed floor, in radians, on the archive clock.
 * Advancing, replaying and seeking all give the same hinge positions. */
export function turnOfPetal(after, n) {
  const delay = later*((n-firstPetal+lock.stems)%lock.stems);
  if (after >= when.writes) return hangsAfter(after-when.opensAgain-delay);
  const closes = soft(after, when.herFace-.28, when.herFace+1.45);
  return (1-closes)*hangsAfter(after-when.dark+.56-delay);
}

// --- Where we are --------------------------------------------------------------------------------------------------------------------
let way;
/** We begin low, over the dust on the floor. When the gas lifts it we rise with it, to her open hand and her face, and there we stay. What is sharp goes along: first the dust, then her eyes. */
export function lockCamera(time) {
  const { from, to, gas, lifts, knows } = lockTimes();
  way ??= smoothly([
    [from-.4, .47, .514, -1.74, .081, .786, .04], [gas+.1, .47, .524, -1.72, .081, .76, .05],
    [lifts-.32, .475, .63, -1.603, .069, .789, .15],
    [lifts+1.1, .47, 1.12, -1.40, .06, 1.17, .28], [knows+.6, .39, 1.46, -1.13, .04, 1.38, .28], [to, .35, 1.49, -1.03, .035, 1.41, .28], [to+1, .35, 1.49, -1.02, .035, 1.41, .28],
  ], ['first', 'last']);
  const [x, y, z, ...aim] = way(time), rises = soft(time, gas+.5, lifts+.9), toHer = Math.hypot(x+.12, y-1.51, z+.12);
  // Leave room for both helmets on descent and see their boots
  // lift clear. Draw in with the flake as she catches it in her palm.
  const focal = 788+332*soft(time, lifts-.02, lifts+2.20);
  return { ...viewFrom([x, y, z], aim, { focal }), focus:1.60+(toHer-1.60)*rises, aperture:.38+.04*rises };
}

// --- All of it -------------------------------------------------------------------------------------------------------------------------
/**
 * Everybody and everything in the lock at a second of the film: the two as { pose, wears }, hers first, and their lamps as { at, aim, power, inDust }: in a room of two metres they are turned
 * down, but in thick dust one sees their beams.
 */
export function lockAt(time) {
  const lamps = lampsInTheLock(time);
  return { people:peopleInTheLock(time, lamps), lamps, camera:lockCamera(time) };
}

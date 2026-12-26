import { gentle } from './gentle-light.mjs';

// The clock of the story clip "Cold plates", in seconds from its first picture.
//
// Its music is First Contact(8) with a shaped swell, and its time is never touched: the film lies on it. The players breathe, so there is no even beat to
// count on. Every cut lies on a change of the bass, and the star dims on beats measured near by.

/** Where the bass changes and a new phrase begins, measured in the recording. */
export const phrases = { captain:9.57, console:16.95, dawn:22.01, mirrors:35.65, thin:52.76, shell:67.24, doubt:90.98, plot:109.95, outside:133.56, moon:138.83, rests:150.1, waits:156.2, looks:159.2, bridge:171.34, sweeps:175.9, sophia:200.3, reads:205.4,
  decision:208.84, together:214.95, order:221.98, setsOut:236.10, architect:245.55, chord:259.32 };
export const length = 269.4;
/** The last dim, on the last chord. It does not open again. */
export const closes = phrases.chord;
/** The light that everything around us loses in a dim. In long bursts it is a third, or a conversation would drown in flicker. */
const all = 1, some = .5;
/**
 * The star's count: how many dims, when the first, how far apart, and how much light things lose in them. LOSES can depend on the dim.
 *
 * Dawn: two, three and five. With the last of them the film cuts to the plain of mirrors. There the probe has recorded a five.
 * The next count runs in real time from the countdown to the end of the twenty-three: the seven begin on the great chord, the eleven
 * on the strongest stroke of the music, the twenty-three on the cut to the Captain. The order is given later, in calm light, and she
 * flies while the star is quiet. She arrives when it counts again: two, three, five, seven, eleven, and the last of the eleven is
 * the last chord. In the dark that follows, the light ahead goes on with the thirteen.
 */
export const bursts = [
  { size:2, at:28.72, step:.594, loses:all }, { size:3, at:30.50, loses:some }, { size:5, at:32.84, loses:some },
  { size:5, at:81.98, loses:all },
  { size:2, at:159.36, loses:all }, { size:3, at:160.94, loses:all }, { size:5, at:163.11, loses:all }, { size:7, at:166.47, loses:all }, { size:11, at:171.17, loses:some },
  { size:13, at:178.23, loses:some }, { size:17, at:186.40, loses:some }, { size:19, at:197.06, loses:some }, { size:23, at:208.82, loses:k => k < 5 ? all : some },
  { size:2, at:241.30, loses:all }, { size:3, at:243.04, loses:all }, { size:5, at:245.37, step:.592, loses:all }, { size:7, at:248.89, step:.592, loses:all }, { size:11, at:253.40, step:.592, loses:all }, { size:13, at:260.50, step:.592, loses:all },
].map(burst => ({ step:.59, ...burst }));
export const dim = { lasts:.36 };
/** With reduced flicker each dim is a wave as long as the step to the next one, and the plates shut only so far. */
const wave = .3;
const soft = x => { const t = Math.min(1, Math.max(0, x)); return t*t*t*(t*(6*t-15)+10); };
const dims = bursts.flatMap(({ size, at, step, loses }) => Array.from({ length:size }, (_, k) => ({ at:at+k*step, k, step, loses:typeof loses === 'function' ? loses(k) : loses })));
/** The last dim that has begun, with the seconds since. */
export const lastDim = time => {
  const found = dims.findLast(({ at }) => at <= time);
  return found && { ...found, since:time-found.at };
};
/** How far the plates of the star are shut, 0 to 1. A dim has a flat bottom, so that one sees in it. */
export function countAt(time) {
  const { since = 9, step } = lastDim(time) ?? {};
  if (gentle()) return since < step ? wave*Math.sin(Math.PI*since/step)**2 : 0;
  return since > dim.lasts ? 0 : soft(since/.12)*soft((dim.lasts-since)/.12);
}
/** How much of the star's light everything around us has lost. After the last chord it does not come back: there the film goes dark. */
export function shutAt(time) {
  if (time >= closes) return soft((time-closes)/(gentle() ? 1.4 : .14));
  return countAt(time)*(lastDim(time)?.loses ?? 0);
}

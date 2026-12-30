// The landing of the two pods beside the one place where no monolith stands, at any second of the film. Each carries a lamp at its nose. One comes down on our side of the place and the other one to the left of it, and as they sink they turn towards each
// other. When both stand, their lamps go out. We glide past the nose of the first one, and while it hides the place from us, the two people have come out and have knelt down there.
import { soft } from '../cold-plates-cameras.mjs';
import { shot } from './first-word-times.mjs';
import { cameraAt, inCrater, smoothly } from './glass-path.mjs';
import { besideALamp } from './library-cameras.mjs';

const degrees = Math.PI/180, plus = (a, b, k = 1) => a.map((v, i) => v+k*b[i]);
const begins = shot('17b-under-the-floor').from;

/** The way of each pod: seconds after the shot begins, where the middle of its feet is, how many degrees its nose points to the right of ahead, and how many degrees its nose is up, because it brakes. */
const ways = [
  [[-3, 10, 96, -58, 0, 0], [-1.94, 8.5, 41, -33, 0, 4], [-1.2, 6, 17.5, -21, -8, 9], [-.6, 3.2, 7.4, -15.5, -40, 7], [-.12, 1.3, 2.2, -13.4, -76, 3], [.28, .6, 0, -13, -90, 0]],
  [[-3, -20, 118, -40, 0, 0], [-1.94, -17.5, 57, -22, 0, 3], [-1.2, -16, 28, -13, 8, 8], [-.5, -14.7, 10.5, -8, 34, 7], [.12, -13.9, 3.2, -6.4, 58, 3], [.62, -13.6, 0, -6, 68, 0]],
].map(marks => smoothly(marks, ['last']));
/** Between which seconds the jet of each pod moves dust, on a place [x, z] of the ground, and when its lamp goes out. */
const jets = [[.6, -13, -1.15, .32], [-13.6, -6, -.90, .66]], lampsOut = [1.16, 1.02];
/** From here on the two kneel at the place. */
export const landed = 1.5;
/** And from here on the pod that has hidden them is behind us. */
export const passed = 1.98;
/** How much of the light of the crater's night there is around them. The nearer we come to her lamp, the more our iris closes, and at last it is black around it. */
export const nightAround = time => 1-soft(time-begins, 2.25, 2.72);

/** The lamp of a pod under its bow: so far ahead of its middle, and so far up from the ground on which it stands. */
const noseLamp = { ahead:3.5, up:.85 };
/** The ways right, ahead and up of a pod whose nose points HEADING degrees to the right of ahead and RISES degrees up. */
function axesOf(heading, rises) {
  const [ch, sh, cr, sr] = [heading, rises].flatMap(a => [Math.cos(a*degrees), Math.sin(a*degrees)]);
  return { right:[ch, 0, -sh], ahead:[sh*cr, sr, ch*cr], up:[-sh*sr, cr, -ch*sr] };
}
/** Both pods at a TIME of the film: where the middle of its feet is, its axes, its lamp with its place and how much of its light there is, and its JET as glass-pods.mjs has it. */
export function podsAt(time) {
  const after = time-begins;
  return ways.map((way, n) => {
    const [x, y, z, heading, rises] = way(after), axes = axesOf(heading, rises), on = 1-soft(after, lampsOut[n], lampsOut[n]+.10);
    return { at:[x, y, z], axes, lamp:{ at:plus(plus([x, y, z], axes.ahead, noseLamp.ahead), axes.up, noseLamp.up), on }, jet:jets[n] };
  });
}
/** The lamps as they stand in the bare glass under the pods, for somebody who looks from EYE: each with its place, upside down, and how bright it is there compared with the lamp itself. */
export function mirroredLamps(time, [eyeX, eyeY, eyeZ]) {
  const after = time-begins;
  return podsAt(time).map(({ lamp:{ at:[x, y, z], on }, jet:[jetX, jetZ, from, to] }) => {
    const share = eyeY/(eyeY+y), place = [eyeX+(x-eyeX)*share, eyeZ+(z-eyeZ)*share], high = eyeY/Math.hypot(x-eyeX, eyeY+y, z-eyeZ), bare = 7*soft(after, from+.15, to-.1)-Math.hypot(place[0]-jetX, place[1]-jetZ);
    return { at:[x, -y, z], bright:on*soft(bare, -.15, 1.5)*(.10+.90*(1-high)**2) };
  });
}

/** What the painter of the library has to know while they land. SEEN is what lampsAt of glass-visit.mjs tells about this TIME. */
export function landingFrom({ camera, lamps, mirrored = [] }, time) {
  const pods = podsAt(time);
  // Its lamps are soft and have no size. So near the ground they stay a little over it, or they would light nothing around them.
  const lights = pods.map(({ lamp:{ at:[x, y, z], on } }) => { const high = Math.max(13, y); return [...inCrater([x, high, z]), .66*on*Math.max(.0016, .27*Math.min(600, high)**2*1e-6)]; });
  const night = nightAround(time);
  return {
    camera:{ ...camera, near:.004 }, plates:[0, 0, 1], returned:0, rake:[.31, .50, -.80], deep:2.3, golden:.8, night:.8*night, star:.3*night, faint:night, stars:besideALamp+(1-besideALamp)*night, shines:.32, falls:.45, covered:time >= begins+landed,
    smallLamps:lights, lamps:[...mirrored, ...lamps], landing:{ camera:cameraAt(time), pods, after:time-begins },
  };
}

import { sceneTime, timing } from './edit.mjs';
import { collapseStart, fieldOff, hullStrike, jumpCommand, onWord } from './flight-clock.mjs';
import { collapse, emerged, jumpTime } from './flight-time.mjs';

// What the jump drive does, and when. Every step waits for a word: on “brace”
// the lower arms swing down and close both arches to rings around the hull.
// Only then the engines feed the lines along the flank, and the gold runs
// along them to the rings. The pilot reads out
// the jump, and with each phrase the rings take up more charge and the light
// inside them turns faster. When the passage collapses the same steps run back, faster. Once their light is out the
// rings open again.
const lead = timing('crossing').lead/1000;
/** The film clock of the shot at a moment of its narration. */
export const filmAt = voice => jumpTime(sceneTime('crossing',lead+voice));
// The rings let go as soon as the passage is down.
const releases = fieldOff;
const brace = onWord(1,'brace'), order = onWord(1,'quarter'), ready = onWord(1,'closer');
const twelve = onWord(2,'twelve'), light = onWord(2,'light');
const seconds = onWord(2,'seconds'), jumping = onWord(2,'jumping');

// Each step is [start, end, change] on the clock of the film.
const step = (voice, lasts, change) => [filmAt(voice), filmAt(voice+lasts), change];
const falls = (from, to, change) => [collapse+from*(emerged-collapse), collapse+to*(emerged-collapse), -change];
// A heavy arm starts slowly, runs evenly and stops softly. Steps that overlap
// by two thirds add up to that. Then the arms touch, and a moment later the
// latch pulls them together over the rest of the way.
const latch = .015, parts = 7, touches = .14, pull = .12;
const swing = (voice, lasts, way) => {
  const each = lasts*3/(parts+2);
  return Array.from({ length:parts }, (_, i) => step(voice+i*each/3,each,way*(1-latch)/parts));
};
const closes = ([voice,lasts]) => [...swing(voice,lasts,1), step(voice+lasts+touches,pull,latch)];
// The latch lets go first. Springs pull the arms in, so they need no power.
const opens = ([voice,lasts]) => [step(voice,pull,-latch), ...swing(voice+pull,lasts,-1)];
const swings = [[brace,1.9], [brace+.7,1.9]];
/** When each ring starts to close and when it locks, on the clock of the voices. */
export const ringRuns = swings.map(([voice,lasts]) => ({ start:voice, locked:voice+lasts+touches+pull }));
export const driveSteps = {
  // How far each arch has closed to a ring: 0 open, 1 locked.
  aftRing: [...closes(swings[0]), ...opens([releases,1.6])],
  foreRing: [...closes(swings[1]), ...opens([releases+.7,1.6])],
  // How much light runs around inside the locked rings.
  spin: [step(order-.2,.6,.15), step(twelve,.5,.25), step(seconds,.5,.25), step(jumping,.4,.35), falls(.1,.95,1)],
  // The power of the whole drive: 0 at rest, 1 from the jump to the collapse.
  power: [step(order,.5,.2), step(twelve,.35,.25), step(seconds,.35,.25), step(jumping,.38,.3), falls(.1,1.3,1)],
  // How far the gold has run along the lines, from the engines to the arches.
  feed: [step(order,1.2,1), falls(.3,1.5,1)],
  // Charge in the aft and in the fore arch.
  aft: [step(order+1.05,.6,.22), step(twelve,.35,.26), step(seconds,.35,.26), step(jumping,.3,.26),
    falls(.15,.98,1)],
  fore: [step(ready,.7,.22), step(light,.35,.26), step(seconds+.2,.35,.26), step(jumping+.12,.28,.26),
    falls(.3,1.3,1)],
};

// How fast that light runs, in turns on the clock of the film. This clock is
// slower than the voices, and at a different rate before and after the
// opening. For a viewer it never passes one turn a second.
const spinSpeed = [step(order-.2,.8,1.1), step(twelve,.6,.9), step(seconds,.6,.8), step(jumping,.5,.7),
  step(jumpCommand+.45,1.5,-1), falls(.1,1,2.5)];

const ease = value => {
  const x = Math.max(0,Math.min(1,value));
  return x*x*(3-2*x);
};
/** How far the arches have closed to rings, aft and fore: 0 open, 1 locked. */
export function ringsClosed(t) {
  const { aftRing, foreRing } = driveAt(t);
  return [aftRing,foreRing];
}
// The way run at a speed that changes in steps. It has no kink.
const wayOf = (t, [from,to,change]) => {
  const x = Math.max(0,Math.min(1,(t-from)/(to-from)));
  return change*((to-from)*x*x*x*(1-.5*x)+Math.max(0,t-to));
};
/**
 * How far the light in the aft and in the fore ring has run, in turns,
 * clockwise as seen from behind the ship. The two run against each other and
 * equally fast. Each alone would twist the ship; together they do not.
 */
export function ringSpin(t) {
  const way = spinSpeed.reduce((sum,step) => sum+wayOf(t,step),0);
  return [way,-way];
}
const sumAt = (steps,t) => steps.reduce((sum,[from,to,change]) => sum+change*ease((t-from)/(to-from)),0);
/** The state of the drive at a moment of the film clock, each part from 0 to 1. */
export function driveAt(t) {
  return Object.fromEntries(Object.entries(driveSteps).map(([part,steps]) => [part,sumAt(steps,t)]));
}

const number = value => value.toFixed(6);
const sum = steps => steps.map(([from,to,change]) =>
  `${number(change)}*smoothstep(${number(from)},${number(to)},t)`).join('\n    +');
// The passage tightens on the two strong attacks of the exposed score
// (131.67 and 137.07 s). Sustain each gain, reaching full strain on
// "twelve". Neither the pilot's count nor the ship's speed changes.
const strain = [
  step(hullStrike-11.5,2.4,.14),
  step(hullStrike-6.7,3.6,.31),
  step(collapseStart-3.48,3.48,.55),
];
/** How far the passage has closed in, for the painting and the live camera. */
export const passageTension = t => sumAt(strain,t);
export const tensionCurve = `float tension(float t) { return ${sum(strain)}; }`;

// The same steps for the shaders. Needs jumpTravel.
export const driveClock = `
const vec3 deepGold = vec3(1.,.50,.10), gold = vec3(1.,.70,.27), paleGold = vec3(1.,.90,.66);
// The JavaScript of the same names tells what these mean.
vec2 ringsClosed(float t) {
  return vec2(${sum(driveSteps.aftRing)},
    ${sum(driveSteps.foreRing)});
}
float spinShare(float t) { return ${sum(driveSteps.spin)}; }
float wayRun(float t, float from, float to) {
  float x = clamp((t-from)/(to-from),0.,1.);
  return (to-from)*x*x*x*(1.-.5*x)+max(0.,t-to);
}
vec2 ringSpin(float t) {
  float way = ${spinSpeed.map(([from,to,change]) => `${number(change)}*wayRun(t,${number(from)},${number(to)})`).join('\n    +')};
  return vec2(way,-way);
}
float drivePower(float t) { return ${sum(driveSteps.power)}; }
float lineFeed(float t) { return ${sum(driveSteps.feed)}; }
// Charge in the aft and the fore arch.
vec2 archCharge(float t) {
  return vec2(${sum(driveSteps.aft)},
    ${sum(driveSteps.fore)});
}
`;

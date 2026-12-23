import {smoothstep} from '../../../solid.mjs';

/**
 * How someone walks who pushes a load at an easy pace: heel strike, foot flat, heel off, toe off, swing. He takes
 * about seventy steps of half a metre a minute. Who walks this slowly keeps both feet down for a third of the time,
 * rolls less over the foot, and bends the knee less than at full pace; with the full bend he would seem to prance.
 * Everything follows from how far the body has come, so a slow start is a slow first step and a planted foot stays
 * where it is. Distances are metres along the way; a foot's place is that of its ankle when it stands flat.
 *
 * The knee follows measured walking. It gives a little after the foot has landed, is nearly straight as the body passes
 * over it, bends to about 50 degrees as the leg swings through, and straightens again before the heel comes down. On
 * the ground the knee decides how high the hips are; in the air it decides how high the foot is.
 */

const DEGREE = Math.PI / 180;
const REACH = .43;                         // a foot lands this share of a step ahead of the hips, a little less than in free walking
const BOTH_DOWN = .33;                     // and the other leaves after this share of the next step
const FLAT_UNTIL = .1;                     // the heel starts to rise once the hips are this far past it
const TOE_OFF = 43 * DEGREE, HEEL_FIRST = 12 * DEGREE;
const TOES_BEND = 28 * DEGREE;             // as far as the toes stay down while the heel rises
/**
 * Degrees by which the knee of the leg on the ground is bent, for each 5 % of its two steps. They are some 5 more than
 * measured in walking, because the leg also stands a little aslant.
 */
const STANDING = [7, 12, 15, 15, 13, 11, 9, 8, 8, 9];
const SWINGING = 49 * DEGREE;              // the most it bends on its way through
const PASSES = .32;                        // at this share of the swing
const LANDING = 6 * DEGREE;
const LEAVING = 31 * DEGREE;               // it already bends while the other foot takes over the weight
const MOST_RISEN = 66 * DEGREE;            // as far as a heel can rise
/** How long a leg is whose knee is bent so far, and how far a leg of this length is bent. */
const legBent = (bend, straight) => straight * Math.cos(bend / 2);
const bendOf = (length, straight) => 2 * Math.acos(Math.min(1, length / straight));
const TOES_CLEAR = .018;
const HANGS = 3 * DEGREE;                  // a foot in the air is nearly square to its shin: its toes point down while the shin still leans
const SOFT = [[-.07, .12], [-.035, .23], [0, .3], [.035, .23], [.07, .12]];      // metres before and after, and how much each counts
const KEEPS_UP = .003;                     // metres that such softening would cost him in height
const UNEVEN = .05;                        // no two steps are quite as long
/** The boot from the side, in metres from the ankle's place on the ground. */
export const FOOT = {heel: -.055, ball: .135, tip: .205, ankle: .095};

/**
 * The places where the feet land. The first two are the painted ones, right and left. `strideAt` gives the length
 * of a step that is taken at this point of the way; the first steps are shorter, until the load rolls.
 */
function footfalls([right, left], strideAt, end) {
  const steps = [{at: right, strike: -Infinity}, {at: left, strike: -Infinity}];
  const first = [{length: .74, reach: .26}, {length: .9, reach: .36}];
  while (steps.at(-1).at < end + 1) {
    const {at} = steps.at(-1);
    const {length, reach} = first[steps.length - 2] ?? {length: 1, reach: REACH};
    const stride = strideAt(at) * length * (1 + UNEVEN * Math.sin(steps.length * 2.4));
    steps.push({at: at + stride, stride, strike: at + stride * (1 - reach)});
  }
  steps.slice(0, -1).forEach((step, i) => {
    step.lift = i === 0 ? .01 : steps[i + 1].strike + BOTH_DOWN * steps[i + 1].stride;
  });
  return steps;
}

const heelRise = ({at, lift}, gone) => TOE_OFF * Math.min(1, Math.max(0, (gone - at - FLAT_UNTIL) / (lift - at - FLAT_UNTIL))) ** 1.5;

/** A point ahead of and above another, after the heel has risen by `pitch` about it. */
const risen = (forward, up, pitch) => [forward * Math.cos(pitch) + up * Math.sin(pitch), up * Math.cos(pitch) - forward * Math.sin(pitch)];

/** Ankle and ball of the foot from its place on the ground: it rolls over the heel, then over the ball, then over the tip. */
export function footRolled(pitch, up = 0) {
  if (pitch < 0) {
    const ankle = risen(-FOOT.heel, FOOT.ankle, pitch);
    return {pitch, toes: 0, up, ankle: [FOOT.heel + ankle[0], up + ankle[1]]};
  }
  const toes = Math.min(pitch, TOES_BEND);
  const ball = risen(FOOT.ball - FOOT.tip, 0, pitch - toes);
  const ankle = risen(-FOOT.ball, FOOT.ankle, pitch);
  return {pitch, toes, up, ankle: [FOOT.tip + ball[0] + ankle[0], up + ball[1] + ankle[1]]};
}

/** A smooth way from one value to another that starts and ends at these speeds. */
function eased(from, to, starts, ends, u) {
  const v = 1 - u;
  return from * v * v * (1 + 2 * u) + to * u * u * (3 - 2 * u) + starts * u * v * v - ends * u * u * v;
}

/** Where the ankle of a foot on the ground is: ahead of the hips, and up. */
function ankleOnGround(step, gone) {
  const landing = Number.isFinite(step.strike) ? HEEL_FIRST * (1 - smoothstep(0, .09, gone - step.strike)) : 0;
  const rolled = footRolled(heelRise(step, gone) - landing);
  return {rolled, ahead: step.at + rolled.ankle[0] - gone, up: rolled.ankle[1]};
}

/** Feet and body for someone with legs `straight` metres long from hip to ankle, who starts in the painted step, right foot behind, and walks `end` metres. */
export function createGait({feet, strideAt, end, straight}) {
  const steps = footfalls(feet, strideAt, end);

  /** How high the hips are at the moment a foot lands at the end of a nearly straight leg. */
  function hipsLanding(step) {
    const {ahead, up} = ankleOnGround(step, step.strike), leg = legBent(LANDING, straight);
    return up + Math.sqrt(leg * leg - ahead * ahead);
  }

  /**
   * The height of the hips over a standing leg whose knee is bent as it should be by now. From the middle of its time
   * on they sink towards the next landing, while the heel behind rises.
   */
  function hipsOver(i, gone) {
    const step = steps[i];
    const {ahead, up} = ankleOnGround(step, gone);
    const share = Number.isFinite(step.strike) ? (gone - step.strike) / (2 * step.stride) : .3 + gone;
    const at = Math.min(STANDING.length - 1.001, Math.max(0, share * 20)), k = Math.floor(at);
    const leg = legBent((STANDING[k] + (STANDING[k + 1] - STANDING[k]) * (at - k)) * DEGREE, straight);
    const standing = up + Math.sqrt(Math.max(.01, leg * leg - ahead * ahead));
    const sinks = smoothstep(.28, .5, share);
    return standing * (1 - sinks) + hipsLanding(steps[i + 1]) * sinks;
  }

  /** The hips ride on the front leg. As a foot lands, the weight passes over to it from the one behind. */
  function carried(gone) {
    let i = 1;
    while (steps[i + 1].strike <= gone) i++;
    const front = hipsOver(i, gone);
    if (i === 1) return front;
    const passed = smoothstep(0, BOTH_DOWN, (gone - steps[i].strike) / steps[i].stride);
    return passed < 1 ? hipsOver(i - 1, gone) * (1 - passed) + front * passed : front;
  }

  /** Muscles take the edge off every landing: the body rises and sinks in soft waves. */
  const hips = gone => SOFT.reduce((sum, [ahead, share]) => sum + share * carried(gone + ahead), 0) + KEEPS_UP;

  /**
   * The foot of a step on the ground. Once the other foot has landed, its heel rises as far as it takes for the knee to
   * bend: that is what makes a leg swing off instead of being torn off.
   */
  function grounded(i, gone) {
    const step = steps[i], free = ankleOnGround(step, gone), landed = steps[i + 1].strike;
    if (gone <= landed || !Number.isFinite(landed)) return free;
    const u = Math.min(1, (gone - landed) / (step.lift - landed));
    const wanted = legBent(LANDING + (LEAVING - LANDING) * u * u, straight), high = hips(gone);
    const at = pitch => {
      const rolled = footRolled(pitch);
      return {rolled, ahead: step.at + rolled.ankle[0] - gone, up: rolled.ankle[1]};
    };
    const tooLong = pitch => {
      const {ahead, up} = at(pitch);
      return Math.hypot(ahead, high - up) > wanted;
    };
    let [from, to] = [free.rolled.pitch, MOST_RISEN];
    if (!tooLong(from)) return free;
    const natural = from;
    for (let k = 0; k < 18; k++) {
      const middle = (from + to) / 2;
      if (tooLong(middle)) from = middle; else to = middle;
    }
    return at(natural + (from - natural) * smoothstep(0, .35, u));
  }

  /** Length and angle of the leg from hip to ankle at a moment when the foot of this step is on the ground. */
  function leg(i, gone) {
    const {ahead, up} = grounded(i, gone), high = hips(gone) - up;
    return {length: Math.min(straight, Math.hypot(ahead, high)), angle: Math.atan2(ahead, high)};
  }

  /**
   * One foot of the two. `from` and `to` are its last and its next place, `forward` how far it is between them.
   * In the air the leg swings about the hips: it leaves and lands as fast as the ground goes by.
   */
  function foot(first, gone) {
    let i = first;
    while (steps[i + 2].strike <= gone) i += 2;
    const [step, next] = [steps[i], steps[i + 2]];
    if (gone <= step.lift) return {from: step.at, to: next.at, forward: 0, ...grounded(i, gone).rolled};
    const covers = next.strike - step.lift, u = (gone - step.lift) / covers;
    const left = leg(i, step.lift), lands = leg(i + 2, next.strike);
    const angle = eased(left.angle, lands.angle, -covers / left.length, -.6 * covers / lands.length, u);
    const [bent, straightens] = [bendOf(left.length, straight), Math.max(LANDING, bendOf(lands.length, straight))];
    const most = Math.max(SWINGING, bent + 8 * DEGREE);
    const bend = u < PASSES
      ? eased(bent, most, Math.min(3 * (most - bent), 60 * DEGREE), 0, u / PASSES)
      : eased(most, straightens, 0, 0, (u - PASSES) / (1 - PASSES));
    // By the time it lands the leg is exactly as long as the ground asks for.
    const length = legBent(bend, straight) + (lands.length - legBent(straightens, straight)) * u;
    // The ankle bends from what it was at the push to what the landing needs; the shin decides the rest.
    const square = (bend, angle) => bend / 2 - angle;
    const [pushed, landed] = [square(bent, left.angle) - grounded(i, step.lift).rolled.pitch, square(straightens, lands.angle) + HEEL_FIRST];
    const ankleBent = pushed + (HANGS - pushed) * smoothstep(0, .42, u) + (landed - HANGS) * smoothstep(.55, 1, u);
    const pitch = square(bend, angle) - ankleBent;
    const rolled = footRolled(pitch);
    const [ankleAt, ankleUp] = [gone + length * Math.sin(angle), hips(gone) - length * Math.cos(angle)];
    // The toes are lifted over the floor by a finger's breadth.
    const lifted = TOES_CLEAR * smoothstep(.15, .45, u) * (1 - smoothstep(.62, .92, u));
    const up = Math.max(0, ankleUp - rolled.ankle[1]) + lifted;
    return {from: step.at, to: next.at, forward: (ankleAt - rolled.ankle[0] - step.at) / (next.at - step.at), ...footRolled(pitch, up)};
  }

  /** Counts steps, with the part of the present one: whole numbers are the moments a foot lands. */
  const count = gone => {
    let i = 1;
    while (steps[i + 1].strike <= gone) i++;
    const from = i === 1 ? steps[2].strike - steps[2].stride : steps[i].strike;
    return i + (gone - from) / (steps[i + 1].strike - from);
  };
  return {
    right: gone => foot(0, gone),
    left: gone => foot(1, gone),
    hips,
    rhythm(gone) {
      const beat = count(gone);
      return {
        beat,
        side: Math.cos(Math.PI * (beat - .6)),              // over the right foot 1, over the left -1
        rise: -Math.cos(2 * Math.PI * (beat - .1)),         // highest over the straight leg
        turn: Math.cos(Math.PI * (beat - .05)),             // the right hip leads when the right foot lands
        surge: -Math.sin(2 * Math.PI * (beat - .12)),       // each foot brakes as it lands, then drives him on
        late: Math.cos(Math.PI * (beat - .15)),             // the shoulders answer the hips a little later
        after: Math.cos(Math.PI * (beat - .78)),            // the head follows the hips from side to side a little later
      };
    },
  };
}

/**
 * Metres covered at a time: after `wait` seconds the load gathers way, and `paceAt` slows the walk down on parts of
 * the way.
 */
export function createJourney({speed, wait, gathers, paceAt, end}) {
  const STEP = .02;
  const covered = [0];
  for (let time = STEP / 2; covered.at(-1) < end; time += STEP) {
    const going = 1 - Math.exp(-Math.max(0, time - wait) / gathers);
    covered.push(covered.at(-1) + STEP * speed * going * paceAt(covered.at(-1)));
  }
  return time => {
    const at = Math.min(covered.length - 1.001, time / STEP);
    const i = Math.floor(at);
    return covered[i] + (covered[i + 1] - covered[i]) * (at - i);
  };
}

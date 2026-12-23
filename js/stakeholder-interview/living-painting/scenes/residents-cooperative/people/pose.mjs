import {minus, smoothstep} from '../../../solid.mjs';
import {groundAt, onRamp} from './airlock.mjs';
import {acts, breath} from './calm.mjs';
import {standing} from './floor.mjs';
import {FOOT, footRolled} from './gait.mjs';
import {sunShadow} from './shadows.mjs';
import {bonesFor, MAN, placed, turned} from './skeleton.mjs';

/** How a man stands and walks behind his trolley, in metres. */

const DEGREE = Math.PI / 180;
const FOOT_SIDE = .072, TURNED_OUT = 6 * DEGREE;     // each foot from the middle, and turned out
const SWAY = .02, SURGE = .012;                 // metres by which the hips go from side to side, and ahead and back
const KEEPS_RIGHT = .15;                         // of the first distance from the middle of the trolley
const TO_MIDDLE = [.3, 3.2];                     // on this part of the way he comes to walk right behind the trolley
const LEAN = {standing: 7, going: 10, climbing: 7};      // degrees; he puts his weight into it
const LEANS_BACK = .06;                          // hips further from the handle while the trunk leans into the climb
const GRIP = {pitch: 14 * DEGREE, yaw: 9 * DEGREE};      // fists around the bar, turned in a little

/** How a trolley stands whose rear axle has come this far: both axles on the ground. */
export function trolleyStance(way, gone, wheelbase) {
  const [at, heading] = way.along(gone);
  const level = standing(at, heading);
  const [rear, front] = [0, wheelbase].map(forward => {
    const [x, , z] = level.place(forward, 0, 0);
    return groundAt([x, z]);
  });
  return standing(at, heading, {raised: rear, slope: Math.asin((front - rear) / wheelbase)});
}

/**
 * How far he has come when his trolley has come `rolled` metres. He sets off closer to it than he walks. On the
 * ramp its handle tips back and he gives way, with his hips a little further behind while he leans into the climb.
 */
export function walkerGone({way, build, wheelbase}, rolled) {
  const trolley = trolleyStance(way, rolled, wheelbase);
  const [forward, side, up] = build.grips.R;
  const [x, , z] = trolley.place(forward, side, up), [flatX, , flatZ] = trolley.place(forward, side, 0);
  const [hipX, , hipZ] = trolley.place(build.pelvis, 0, 0);
  return rolled - Math.hypot(x - flatX, z - flatZ) - LEANS_BACK * onRamp([hipX, hipZ]) - build.follows * smoothstep(.1, 1.5, rolled);
}

const between = (a, b, share) => a + (b - a) * share;
/** The three directions of a place on the ground or on a trolley. */
const directions = stance => [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(axis => minus(stance.place(...axis), stance.place(0, 0, 0)));

const LEG = (MAN.thigh + MAN.shank) * .9997, GIVES_WAY = .001, MOST_ROLLED = 34 * DEGREE;
const above = value => GIVES_WAY * Math.log(1 + Math.exp(value / GIVES_WAY));      // the larger of a value and zero, without a corner
/** On a slope the ground `behind` him is lower. There the foot rolls further over its ball until the leg reaches it, softly, as the knee straightens. */
function onSlope(foot, stands, hip, behind) {
  if (behind <= 0) return foot;
  const far = foot => Math.hypot(...minus(stands.place(foot.ankle[0], 0, foot.ankle[1]), hip));
  const now = far(foot), wanted = now - above(now - LEG);
  if (now - wanted < 1e-4) return foot;
  let [from, to] = [foot.pitch, foot.pitch + MOST_ROLLED];
  for (let k = 0; k < 16; k++) {
    const middle = (from + to) / 2;
    if (far(footRolled(middle, foot.up)) > wanted) from = middle; else to = middle;
  }
  return {...foot, ...footRolled(foot.pitch + (from - foot.pitch) * behind, foot.up)};
}

/**
 * The bones of a man whose trolley has come `rolled` metres, and where his feet are. `time` is for what he does
 * whether he walks or not: he breathes and looks around.
 */
export function walkerPose({way, gait, build, wheelbase}, rolled, time = 0) {
  const trolley = trolleyStance(way, rolled, wheelbase);
  const gone = walkerGone({way, build, wheelbase}, rolled);
  const middle = gone => build.side * (1 - (1 - KEEPS_RIGHT) * smoothstep(...TO_MIDDLE, gone));
  const [at, heading] = way.along(gone);
  const flat = standing(at, heading);
  const ahead = [Math.sin(heading), 0, Math.cos(heading)];
  const [x, , z] = flat.place(build.pelvis, 0, 0);
  const near = [-.3, -.15, 0, .15, .3].map(step => groundAt([x + ahead[0] * step, z + ahead[2] * step]));
  const ground = near.reduce((sum, value) => sum + value, 0) / near.length;
  const climbing = onRamp([x + ahead[0] * .2, z + ahead[2] * .2]);
  const stance = standing(at, heading, {raised: ground});
  const upright = [ahead, [ahead[2], 0, -ahead[0]], [0, 1, 0]];

  const {side, rise, turn, surge, late, after} = gait.rhythm(gone);
  const walks = smoothstep(0, .5, gone);
  const swing = degrees => degrees * DEGREE * (.4 + .6 * walks);
  const lean = (LEAN.standing + (LEAN.going - LEAN.standing) * walks + LEAN.climbing * climbing) * DEGREE;
  const breathing = breath(time);
  const [aside, down] = [build.looks.aside, build.looks.down].map(list => acts(time, list) * DEGREE);

  // The hips swing with the leg, and drop on the side of the free one, about the hip that carries.
  const list = swing(2) * side;
  const pelvis = {
    at: stance.place(build.pelvis + SURGE * surge * walks, middle(gone) + SWAY * side * (.4 + .6 * walks), gait.hips(gone) - MAN.hip * Math.sin(list) * side),
    axes: turned(upright, {yaw: -swing(3) * turn, pitch: 6 * DEGREE + .5 * lean, roll: list}),
  };

  const sides = {}, feet = {}, short = [];
  for (const [name, sign] of [['R', 1], ['L', -1]]) {
    const {from, to, forward, ...level} = (sign > 0 ? gait.right : gait.left)(gone);
    // A foot belongs to the place on the way where it was set down, turned out a little, and lies on the ground there.
    const [left, next] = [from, to].map(place => {
      const [spot, faces] = way.along(place);
      const here = standing(spot, faces);
      const [heel, tip] = [FOOT.heel, FOOT.tip].map(reach => {
        const [px, , pz] = here.place(build.pelvis + reach, middle(place) + sign * FOOT_SIDE, 0);
        return groundAt([px, pz]);
      });
      const [px, , pz] = here.place(build.pelvis, middle(place) + sign * FOOT_SIDE, 0);
      return {at: [px, pz], faces: faces + sign * TURNED_OUT, raised: groundAt([px, pz]), slope: Math.asin((tip - heel) / (FOOT.tip - FOOT.heel))};
    });
    const stands = standing([0, 1].map(i => between(left.at[i], next.at[i], forward)), between(left.faces, next.faces, forward), {
      raised: between(left.raised, next.raised, forward), slope: between(left.slope, next.slope, forward),
    });
    const onGround = directions(stands), hip = placed(pelvis, [0, sign * MAN.hip, 0]);
    const ahead = minus(stands.place(level.ankle[0], 0, 0), hip), foot = onSlope(level, stands, hip, smoothstep(.02, -.14, ahead[0] * upright[0][0] + ahead[2] * upright[0][2]));
    const ankle = {at: stands.place(foot.ankle[0], 0, foot.ankle[1]), axes: turned(onGround, {pitch: foot.pitch})};
    short.push(Math.hypot(...minus(ankle.at, hip)) - LEG);
    feet[name] = {...foot, stands, ground: groundAt([ankle.at[0], ankle.at[2]])};
    sides[name] = {
      foot: ankle,
      toes: {at: placed(ankle, [FOOT.ball, 0, -FOOT.ankle]), axes: turned(onGround, {pitch: foot.pitch - foot.toes})},
      grip: {at: trolley.place(...build.grips[name]), axes: turned(directions(trolley), {pitch: GRIP.pitch, yaw: -sign * GRIP.yaw})},
    };
  }

  // Where the floor rises or falls under a foot ahead of him, he goes down with it.
  pelvis.at[1] -= above(Math.max(...short));

  const bones = bonesFor({
    pelvis, upright, sides,
    // The chest turns against the hips, as far as the hands on the bar allow. The head stays quiet.
    belly: {yaw: -swing(1) * turn, pitch: .8 * lean + swing(.7) * rise, roll: swing(.8) * side},
    chest: {yaw: swing(2.6) * late, pitch: lean + 4 * DEGREE + swing(1.5) * rise - .5 * DEGREE * breathing, roll: -swing(1.6) * side},
    neck: {yaw: .5 * aside + swing(1) * late, pitch: .6 * lean + 12 * DEGREE + .5 * down, roll: -swing(.8) * after},
    head: {yaw: aside, pitch: 1 * DEGREE + .8 * down - swing(.8) * rise, roll: swing(1.4) * after},
    shoulders: .004 * breathing,
  });
  return {bones, feet, ground, view: heading - Math.atan2(x, z)};
}

/** Shadows on the ground: a faint one under the body, one that the sun throws, and a dark one that each foot leaves as it lifts. */
export function walkerShadows({way, build}, gone, {feet}) {
  const [at, heading] = way.along(gone);
  const stance = standing(at, heading);
  const under = Object.values(feet).map(({stands, up, pitch}) => {
    const lifted = up + .1 * Math.max(0, Math.sin(pitch));
    return {stance: stands, middle: [.07, 0], size: [.13, .05], dark: Math.exp(-lifted * 14), soft: .04 + lifted * .4};
  });
  const [x, , z] = stance.place(build.pelvis, build.side, 0);
  return [
    {stance, middle: [build.pelvis + .02, build.side], size: [.22, .16], dark: .38, soft: .2},
    {...sunShadow([x, z]), size: [.42, .13], dark: .5},
    ...under,
  ];
}

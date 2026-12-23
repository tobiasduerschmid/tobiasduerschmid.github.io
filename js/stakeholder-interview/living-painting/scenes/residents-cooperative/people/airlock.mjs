import {smoothstep} from '../../../solid.mjs';
import {DOORWAY_OUTLINE} from './sheets.mjs';

/**
 * The ramp and the airlock behind it, in metres. The ramp's front edge and the direction of its bars are read from
 * the painting; its rise is what brings the bars and the corridor's floor where they were painted.
 */

const DEGREE = Math.PI / 180;
const EDGE = {left: [.149, 17.342], right: [1.848, 15.774]};
const BARS = 17 * DEGREE;
const RUN = 1.3, RISE = .23;
const DOOR = .32;                         // from the top of the ramp to the door

const across = (() => {
  const [x, z] = [EDGE.right[0] - EDGE.left[0], EDGE.right[1] - EDGE.left[1]];
  return [x / Math.hypot(x, z), z / Math.hypot(x, z)];
})();
/** Straight into the wall, and how much of that one metre along the bars covers. */
const inwards = [-across[1], across[0]];
const share = Math.sin(BARS) * inwards[0] + Math.cos(BARS) * inwards[1];

/** How far a place lies behind the ramp's front edge, measured along the bars. */
const climbed = ([x, z]) => ((x - EDGE.left[0]) * inwards[0] + (z - EDGE.left[1]) * inwards[1]) / share;

/** How high the ground is at a place on the floor: up the ramp, and level again in the corridor. */
export const groundAt = place => RISE * Math.min(1, Math.max(0, climbed(place) / RUN));
/** How far a place lies behind the door, in metres straight into the wall. */
export const behindDoor = place => (climbed(place) - RUN - DOOR) * share;
/** 1 on the ramp, 0 on the floor before it and in the corridor. */
export const onRamp = place => smoothstep(-.25, .1, climbed(place)) * (1 - smoothstep(RUN - .1, RUN + .25, climbed(place)));

/** The clear way through the door as we see it: whoever is behind the door shows only here. Box in painted pixels. */
const DOORWAY = [2140, 880, 2460, 1320];

const number = value => value.toFixed(5);
const [doorX, doorZ] = [0, 1].map(i => EDGE.left[i] + (RUN + DOOR) * [Math.sin(BARS), Math.cos(BARS)][i]);
/** For shaders: metres behind the door for a painted pixel at a distance. */
export const BEHIND_DOOR = `
float behindDoor(float x, float z) { return (x - ${number(doorX)}) * ${number(inwards[0])} + (z - ${number(doorZ)}) * ${number(inwards[1])}; }`;

/** For shaders that draw into the airlock: 0 where its frame stands in front of something behind the door. */
export const THROUGH_DOOR = `
uniform sampler2D uPeopleOutlines;
const vec4 DOORWAY = vec4(${DOORWAY}), DOORWAY_OUTLINE = vec4(${DOORWAY_OUTLINE});
float throughDoor(vec2 p, float behind) {
  if (behind < 0.) return 1.;
  vec2 at = (DOORWAY_OUTLINE.xy + clamp(boxed(p, DOORWAY), 0., 1.) * DOORWAY_OUTLINE.zw) / vec2(textureSize(uPeopleOutlines, 0));
  return textureLod(uPeopleOutlines, at, 0.).r * within(p, DOORWAY, 1.);
}`;

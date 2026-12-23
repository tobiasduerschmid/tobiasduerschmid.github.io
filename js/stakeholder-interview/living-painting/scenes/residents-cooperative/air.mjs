import {smoothstep} from '../../solid.mjs';

/** What the whole greenhouse shares: the sun through thin cloud, and the shafts it draws in the air. */

const CLEARER = .07;               // brighter than painted while no cloud stands before the sun
const VEILED = .4;                 // what the thickest cloud takes away
const THICK = [-.1, .95];
const BEGINS = 3.5;                // seconds until the sun may differ from the painting

// Two broad veils cross the picture from the left. The first dims the room at about 9 s; by 15 s the sun is back.
const VEILS = [
  {share: .6, pace: .42, across: [.00045, .0003], start: -.5},
  {share: .4, pace: .27, across: [.00086, .00057], start: 2.13},
];

/** The direct sun at a place of the painting: 1 as painted, about .7 under a cloud. */
export function sunlight(time, [x, y]) {
  const cloud = VEILS.reduce((sum, {share, pace, across, start}) =>
    sum + share * Math.sin(time * pace - x * across[0] - y * across[1] + start), 0);
  return 1 + smoothstep(0, BEGINS, time) * (CLEARER - VEILED * smoothstep(...THICK, cloud));
}

/** The same for shaders. */
export const SUNLIGHT = `
float sunlight(vec2 at) {
  float cloud = ${VEILS.map(({share, pace, across, start}) =>
    `${share} * sin(uTime * ${pace} - dot(at, vec2(${across.map(value => value.toFixed(5)).join(', ')})) + ${start.toFixed(2)})`).join(' + ')};
  return 1. + smoothstep(0., ${BEGINS}, uTime) * (${CLEARER} - ${VEILED} * smoothstep(${THICK.map(value => value.toFixed(2)).join(', ')}, cloud));
}`;

/**
 * Shafts of the low sun beyond the upper right corner, 0 to 1. They come in through the windows and cross the air
 * above everybody's head, where the vines and lamps hang.
 */
export const SUNBEAMS = `
float shaft(float at, float middle, float wide) { return smoothstep(wide, wide * .35, abs(at - middle)); }
float sunbeams(vec2 at) {
  float reach = smoothstep(1180., 930., at.y) * smoothstep(420., 1000., at.x) * smoothstep(2750., 1900., at.x);
  if (reach == 0.) return 0.;
  vec2 from = vec2(4350., -260.) - at;
  float fan = -from.y / from.x + .004 * sin(uTime * .11);          // the same all along one shaft
  float shafts = .8 * shaft(fan, .335, .021) + shaft(fan, .392, .025) + .7 * shaft(fan, .452, .019);
  return reach * shafts * (.75 + .5 * noise(vec2(fan * 160., uTime * .05))) * smoothstep(0., 4., uTime);
}`;

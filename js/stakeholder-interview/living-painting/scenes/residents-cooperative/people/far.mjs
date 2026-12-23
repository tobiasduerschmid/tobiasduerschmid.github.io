import {BLUE, FAR, GREEN, RED} from './sheets.mjs';

/** The man in the orange overalls follows along the planters with two crates, to the same airlock. */

const DEGREE = Math.PI / 180;
const start = {at: [-5.017, 16.58], heading: 52 * DEGREE};          // the middle of the painted rear axle
const side = .1;

const shell = {...FAR.place, channel: GREEN, wheels: [[887.7, 1354.6, 13, 15.5], [1015, 1345.7, 12.5, 17.5]]};
const farWheels = [[834.6, 1348.5, 13, 16.5], [955, 1343, 12.5, 14.5]];
const trolley = {
  wheelbase: .66, wheelRadius: .075, middle: [.34, .01],
  parts: [
    ...[[819, 1330, 850, 1368], [940, 1326, 970, 1360]].map(pixels =>
      ({pixels, side: -.19, look: {...FAR.place, channel: BLUE, wheels: farWheels}})),
    {pixels: [802, 1316, 1046, 1374], side: .2, end: [878, .2], narrows: .47, look: shell},
    {pixels: [802, 1118, 1046, 1316], side: .2, end: [870, .2], look: shell},
  ],
};

export const farMan = {
  start,
  walk: {
    // Along the planters, and up the ramp from its left.
    places: [
      start, {at: [-4, 16.95], heading: 82 * DEGREE}, {at: [-.1, 16.95], heading: 84 * DEGREE},
      {at: [1.85, 18.3], heading: 38 * DEGREE}, {at: [3.7, 20], heading: 72 * DEGREE},
    ],
    speed: .55, wait: 3.6, gathers: .9, uphill: .85, feet: [-.27, .01], stride: {level: .48, uphill: .44},
  },
  trolley,
  shadows: [
    {middle: [.34, .1], size: [.5, .22], dark: .8, soft: .08},
    ...[[.05, .2], [0, -.19], [.68, .2], [.63, -.19]].map(middle => ({middle, size: [.05, .025], dark: .6, soft: .035})),
  ],
  // Where his hips are behind the axle, where his fists hold the bar, and where he looks: [when, how long he turns, degrees].
  build: {
    pelvis: -.345, side, follows: .08,
    grips: {R: [-.034, .12, .945], L: [-.034, -.13, .945]},
    looks: {aside: [[.8, .8, 14], [2, .8, 2], [4.6, .8, -16], [6.4, .9, 0], [9, .8, 26], [10.6, .9, 4], [13, .8, 0]], down: [[.1, .9, 4], [2, .8, 7], [4.6, .8, 0], [6.6, .9, 5], [9, .8, 0], [10.8, .8, 8], [13.4, .9, 3]]},
  },
  // The colours of his overalls and cap, and of the light behind him, in shares of the light.
  look: {cloth: [.135, .0215, .0052], cap: [.1, .096, .102], glow: [.62, .43, .17], bar: [.3, .1, .022], skin: [.235, .098, .054], boots: [.062, .027, .0125]},
  sun: {patches: [[0, 0], [.7, .5], [1.4, .3], [2.4, .7], [3.4, .4], [4.4, .6], [5.4, .3], [6.2, 0]], colour: [.1, .07, .03]},
};

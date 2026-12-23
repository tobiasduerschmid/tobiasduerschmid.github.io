import {BLUE, GREEN, NEAR, RED} from './sheets.mjs';

/** The man in the teal overalls pushes his trolley from the planters through the airlock. */

const DEGREE = Math.PI / 180;
const start = {at: [-1.722, 10.454], heading: 49 * DEGREE};          // the middle of the painted rear axle
const side = .1;                                                     // he walks a little right of the middle

// Seen from behind, the load shows its end behind the handle: crates, a bag on top of them, and the frame in front.
const deckWheels = [[1390, 1555.5, 24, 25], [1641, 1525, 22, 25.5]], farWheels = [[1298.5, 1536, 23.5, 25], [1544, 1512, 21.5, 24]];
const trolley = {
  wheelbase: .87, wheelRadius: .068, middle: [.43, .02],
  parts: [
    ...[[1272, 1500, 1326, 1566], [1518, 1484, 1570, 1540]].map(pixels =>
      ({pixels, side: -.247, look: {...NEAR.place, channel: BLUE, wheels: farWheels}})),
    {pixels: [1240, 1464, 1700, 1586], side: .27, end: [1350, .27], look: {...NEAR.load, channel: BLUE, wheels: deckWheels}},
    {pixels: NEAR.cratesEnd.box, end: [1386, .27], look: {cloth: NEAR.cratesEnd, dressed: 1}},
    {pixels: [1384, 1290, 1700, 1496], side: .27, look: {...NEAR.load, channel: RED}},
    {pixels: NEAR.bagEnd.box, end: [1413, .25], look: {cloth: NEAR.bagEnd, dressed: 1}},
    {pixels: [1411, 1190, 1562, 1322], side: .25, look: {...NEAR.load, channel: GREEN}},
    {pixels: NEAR.handle.box, end: [1370, .25], look: {...NEAR.frame, cloth: NEAR.handle}, wears: true},
  ],
};

export const nearMan = {
  start,
  walk: {
    // From the planters to the ramp, up through the door, and to the right behind the airlock's frame.
    places: [start, {at: [1, 16.2], heading: 22 * DEGREE}, {at: [1.85, 18.3], heading: 26 * DEGREE}, {at: [3.7, 20], heading: 72 * DEGREE}],
    speed: .7, wait: 0, gathers: .8, uphill: .85, feet: [-.27, .02], stride: {level: .54, uphill: .48},
  },
  trolley,
  shadows: [
    {middle: [.43, .12], size: [.58, .24], dark: .82, soft: .07},
    ...[[0, .25], [0, -.25], [.9, .27], [.86, -.19]].map(middle => ({middle, size: [.05, .025], dark: .6, soft: .035})),
  ],
  // Where his hips are behind the axle, where his fists hold the bar, and where he looks: [when, how long he turns, degrees].
  build: {
    pelvis: -.51, side, follows: .06,
    grips: {R: [-.064, .15, 1.045], L: [-.064, -.17, 1.045]},
    looks: {aside: [[1.2, .7, 9], [2.6, .8, 0], [5.4, .7, -24], [6.9, .9, -3], [9.6, .8, 6], [11.4, .9, 0]], down: [[.1, .9, 7], [1.3, .7, 2], [2.8, .8, 6], [5.4, .7, 1], [7, .8, 5], [8.2, .8, 11], [10.2, .9, 3]]},
  },
  // The colours of his overalls and cap, and of the light behind him, in shares of the light.
  look: {cloth: [.0265, .0355, .0335], cap: [.017, .028, .028], glow: [.5, .42, .32], bar: [.05, .045, .05], skin: [.235, .098, .054], boots: [.062, .027, .0125], rolled: .1},
  // Light patches on the floor along his way: metres, and how much sun falls there.
  sun: {patches: [[0, 0], [1, .1], [1.6, .85], [2.4, 1], [3, .5], [3.8, .35], [4.6, .6], [5.6, .4], [6.6, 0]], colour: [.17, .13, .07]},
};

import {smoothstep} from '../../../solid.mjs';
import {standing} from './floor.mjs';
import {BLUE, bone, GREEN, NEAR, RED} from './sheets.mjs';
import {onHandle} from './trolley.mjs';

/** The woman in the teal overalls pushes her trolley from the planters through the airlock. */

const DEGREE = Math.PI / 180;
const start = {at: [-1.722, 10.454], heading: 49 * DEGREE};          // the middle of the painted rear axle
const painted = standing(start.at, start.heading);
const side = .18;                                                    // she walks a little right of the middle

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
const handle = {end: [1370, .25]};

const joints = {
  waist: [1214, 1212], seat: [1203, 1286],
  hipR: [1226, 1285], kneeR: [1217, 1416], ankleR: [1184, 1530], toeR: [1186, 1602],
  hipL: [1180, 1288], kneeL: [1168, 1412], ankleL: [1184, 1548], toeL: [1213, 1583],
};

/**
 * As she turns away from us, her bun comes round to the middle, and visor and face go round to the far side.
 * Each function gives how far a painted pixel of the head moves across for that.
 */
const BUN = [1252, 1056], COMES_ROUND = 34;
const head = {
  painted: {
    look: {...NEAR.figure, pixels: [1182, 984, 1318, 1098], channel: BLUE},
    round: ([x, y]) => {
      if (x < 1250) return COMES_ROUND * (1 - smoothstep(1232, 1246, x)) * smoothstep(1026, 1038, y);
      const visor = (1283 - x) * smoothstep(1280, 1286, x), face = .7 * (1280 - x) * smoothstep(1256, 1266, x);
      return visor + (face - visor) * smoothstep(1040, 1048, y);
    },
  },
  behind: {
    look: {pixels: NEAR.headBehind.box, cloth: NEAR.headBehind, dressed: 1},
    round: ([x, y]) => COMES_ROUND * (1 - smoothstep(14, 28, Math.hypot(x - BUN[0], y - BUN[1]))),
  },
  turn: [8 * DEGREE, 38 * DEGREE],      // from the painted view of her to the view from behind
};

export const nearWoman = {
  start,
  walk: {
    // From the planters to the ramp, up through the door, and to the right behind the airlock's frame.
    places: [start, {at: [1, 16.2], heading: 22 * DEGREE}, {at: [1.85, 18.3], heading: 26 * DEGREE}, {at: [3.7, 20], heading: 72 * DEGREE}],
    speed: .7, wait: 0, gathers: .8, uphill: .85, feet: [-.28, -.085], stride: {level: .5, uphill: .45},
  },
  trolley,
  shadows: [
    {middle: [.43, .12], size: [.58, .24], dark: .82, soft: .07},
    ...[[0, .25], [0, -.25], [.9, .27], [.86, -.19]].map(middle => ({middle, size: [.05, .025], dark: .6, soft: .035})),
  ],
  build: {
    pelvis: -.565, side, follows: .13, hipHeight: .896,
    waist: painted.behind([1214, 1212], side), neck: painted.behind([1233, 1080], side), crown: painted.behind([1240, 1002], side),
    shoulderR: painted.behind([1288, 1112], .35), shoulderL: painted.behind([1182, 1108], .01),
    elbowR: painted.behind([1328, 1190], .38), elbowL: painted.behind([1154, 1192], -.03),
    handR: onHandle(painted, handle, [1354, 1212]),
  },
  figure: {
    head,
    faces: 38 * DEGREE,                     // she was painted turned this far from straight away
    joints, seam: 1190, cell: 9, hipBlend: [1268, 1350], kneeBlend: [1385, 1450], farLight: [.8, .81, .84], bootsPass: {left: [.004, .03], right: [.02, .06]},
    upper: {...NEAR.figure, pixels: [1118, 984, 1382, 1340], channel: RED},
    arm: {...NEAR.arm, pixels: NEAR.arm.box},
    rightLeg: {
      ...NEAR.figure, pixels: NEAR.rightLeg.box, channel: GREEN, cloth: NEAR.rightLeg,
      bones: [bone(joints.waist, joints.seat), bone(joints.hipR, joints.kneeR), bone(joints.kneeR, joints.ankleR)],
    },
    leftLeg: {
      pixels: NEAR.leftLeg.box, cloth: NEAR.leftLeg, hem: {from: 1420, to: 1494, middle: 1170, aside: 8, down: 16, wide: .9},
      bones: [bone(joints.waist, joints.seat), bone(joints.hipL, joints.kneeL), bone(joints.kneeL, joints.ankleL)],
    },
    paintedRightBoot: {
      ...NEAR.figure, pixels: [1136, 1472, 1216, 1616], channel: BLUE,
      bones: [bone(joints.kneeR, joints.ankleR), bone(joints.ankleR, joints.toeR)],
    },
    bootLight: [1, 1, 1],
    paintedLeftBoot: {...NEAR.place, pixels: [1136, 1464, 1226, 1600], channel: RED},
  },
  // Light patches on the floor along her way: metres, and how much sun falls there.
  sun: {patches: [[0, 0], [1, .1], [1.6, .85], [2.4, 1], [3, .5], [3.8, .35], [4.6, .6], [5.6, .4], [6.6, 0]], colour: [.17, .13, .07]},
};

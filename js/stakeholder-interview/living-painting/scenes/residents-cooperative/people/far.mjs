import {standing} from './floor.mjs';
import {BLUE, bone, FAR, GREEN, RED} from './sheets.mjs';
import {onHandle} from './trolley.mjs';

/** The man in the orange overalls follows along the planters with two crates, to the same airlock. */

const DEGREE = Math.PI / 180;
const start = {at: [-5.017, 16.58], heading: 52 * DEGREE};          // the middle of the painted rear axle
const painted = standing(start.at, start.heading);
const side = .186;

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
const handle = {end: [870, .2]};

const joints = {
  waist: [797, 1147], seat: [796, 1177],
  hipR: [810, 1177], kneeR: [808, 1254], ankleR: [782, 1326], toeR: [783, 1374],
  hipL: [782, 1177], kneeL: [776, 1254], ankleL: [788, 1342], toeL: [805, 1367],
};

export const farMan = {
  start,
  walk: {
    // Along the planters, and up the ramp from its left.
    places: [
      start, {at: [-4, 16.95], heading: 82 * DEGREE}, {at: [-.1, 16.95], heading: 84 * DEGREE},
      {at: [1.85, 18.3], heading: 38 * DEGREE}, {at: [3.7, 20], heading: 72 * DEGREE},
    ],
    speed: .5, wait: 2.2, gathers: .9, uphill: .85, feet: [-.302, -.12], stride: {level: .4, uphill: .37},
  },
  trolley,
  shadows: [
    {middle: [.34, .1], size: [.5, .22], dark: .8, soft: .08},
    ...[[.05, .2], [0, -.19], [.68, .2], [.63, -.19]].map(middle => ({middle, size: [.05, .025], dark: .6, soft: .035})),
  ],
  build: {
    pelvis: -.376, side, follows: .11, hipHeight: .918,
    waist: painted.behind([797, 1147], side), neck: painted.behind([810, 1060], side), crown: painted.behind([818, 1010], side),
    shoulderR: painted.behind([844, 1076], .35), shoulderL: painted.behind([767, 1080], .02),
    elbowR: painted.behind([860, 1121], .37), elbowL: painted.behind([750, 1123], -.02),
    handR: onHandle(painted, handle, [872, 1162]),
  },
  figure: {
    faces: 42 * DEGREE,                     // he was painted turned this far from straight away
    joints, seam: 777, cell: 6, hipBlend: [1172, 1222], kneeBlend: [1238, 1276], farLight: [.8, .81, .84], bootsPass: {left: [.004, .03], right: [.02, .06]},
    upper: {...FAR.figure, pixels: [740, 1000, 884, 1218], channel: RED},
    arm: {...FAR.arm, pixels: FAR.arm.box},
    rightLeg: {
      ...FAR.figure, pixels: FAR.rightLeg.box, channel: GREEN, cloth: FAR.rightLeg, full: [1.04, 1.1],
      bones: [bone(joints.waist, joints.seat), bone(joints.hipR, joints.kneeR), bone(joints.kneeR, joints.ankleR)],
    },
    leftLeg: {
      pixels: FAR.leftLeg.box, cloth: FAR.leftLeg, hem: {from: 1256, to: 1304, middle: 777, aside: 7, down: 15, wide: 1.1}, full: [1.03, 1.28],
      bones: [bone(joints.waist, joints.seat), bone(joints.hipL, joints.kneeL), bone(joints.kneeL, joints.ankleL)],
    },
    paintedRightBoot: {
      ...FAR.figure, pixels: [752, 1296, 806, 1384], channel: BLUE,
      bones: [bone(joints.kneeR, joints.ankleR), bone(joints.ankleR, joints.toeR)],
    },
    bootLight: [.8, .84, .95],
    paintedLeftBoot: {...FAR.place, pixels: [748, 1298, 816, 1382], channel: RED},
  },
  sun: {patches: [[0, 0], [.7, .5], [1.4, .3], [2.4, .7], [3.4, .4], [4.4, .6], [5.4, .3], [6.2, 0]], colour: [.1, .07, .03]},
};

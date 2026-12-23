/**
 * What the woman at the board does, in the order of a round. She hangs up a photo of her friends on Earth: she
 * stretches to press the pin in, smooths the print, steps back to look, straightens it, puts the landscape beside it
 * right as well, looks at both with a hand on her hip, and then rests her hand on the photo of her friends for a while.
 *
 * Times are seconds. Most lists hold acts: [when, how long, the value it leads to]. Every list ends as it began.
 */

export const ROUND = 38;

/**
 * Where her feet are: metres to the right and away from us, and degrees they are turned to the right. `then` is the
 * share of her weight that the right foot carries once she has settled.
 */
export const STANDS = {R: [.017, 8.085, 60], L: [-.124, 8.265, 20], weight: .68};
export const STEPS = [
  // Back from the wall, to see it as a whole.
  {side: 'R', lifts: 5.75, lands: 6.25, to: [.065, 7.92, 42], then: .82},
  {side: 'L', lifts: 7.1, lands: 7.58, to: [-.1, 7.97, 12], then: .4},
  // In again, to its lower right corner.
  {side: 'L', lifts: 9.2, lands: 9.7, to: [-.06, 8.24, 18], then: .14},
  {side: 'R', lifts: 10.35, lands: 10.83, to: [.11, 8.1, 50], then: .7},
  // Aside to the landscape.
  {side: 'R', lifts: 13.05, lands: 13.55, to: [.33, 8.12, 50], then: .86},
  {side: 'L', lifts: 14.2, lands: 14.68, to: [.15, 8.25, 16], then: .56},
  // Back, to see both.
  {side: 'L', lifts: 17.4, lands: 17.9, to: [.09, 7.97, 8], then: .15},
  {side: 'R', lifts: 18.6, lands: 19.08, to: [.25, 7.9, 40], then: .86},
  // To her friends.
  {side: 'L', lifts: 23.2, lands: 23.7, to: [-.05, 8.25, 20], then: .14},
  {side: 'R', lifts: 24.4, lands: 24.88, to: [.1, 8.09, 54], then: .42},
  // A step away, and back to where she began.
  {side: 'R', lifts: 30.2, lands: 30.7, to: [.07, 7.95, 46], then: .7},
  {side: 'R', lifts: 33.55, lands: 34.03, to: [.017, 8.085, 60], then: .84},
  {side: 'L', lifts: 34.85, lands: 35.25, to: [-.124, 8.265, 20], then: .68},
];
/** Shifts of weight without a step. */
export const SHIFTS = [[2.1, 1.2, .62], [3.7, 1.2, .72], [11.5, 1.1, .6], [15.6, 1, .46], [20.7, 1.3, .74], [26.3, 1.7, .24], [31.6, 1.3, .36]];

/** How far she stands on the balls of her feet. */
export const TIPTOE = [[.5, .95, 1], [2.05, .9, 0], [35.7, .85, .22], [36.8, .95, 0]];

/** Which way her hips face, in degrees to the right. */
export const FACES = {first: 21, acts: [[5.6, 1.5, 17], [9.2, 1.5, 22], [12.9, 1.8, 28], [17.3, 1.8, 14], [23.1, 1.7, 22], [30, 1.6, 10], [33.5, 1.7, 21]]};
/** How far her trunk leans ahead, and to its right. */
export const LEANS = {first: 6, acts: [[.4, 1.1, 3], [2.05, 1.1, 11], [3.9, 1.2, 7], [5.4, 1.5, 1], [9.4, 1.4, 6], [10.7, .9, 8], [11.9, .9, 5], [13.3, 1.5, 10], [16.4, 1.4, 1], [19.2, 1.5, -1.5], [23.4, 1.5, 6], [26.3, 1.9, 9], [28.9, 1.5, 2], [34, 1.6, 6]]};
export const BENDS = {first: 1, acts: [[2.3, 1.2, 6], [3.8, 1.2, 1], [10.5, 1.1, 4], [12, 1.1, 1], [13.4, 1.4, 5], [16.3, 1.3, 0], [19.3, 1.5, -1.5], [23.4, 1.5, 2], [28.9, 1.4, 0], [34.2, 1.5, 1]]};

/** What she looks at. Her eyes and head go there first; the rest of her follows. */
export const LOOKS = [
  [.15, .5, 'pin'], [2.3, .5, 'rightHand'], [4.15, .6, 'friends'], [7.7, .5, 'upperLeft'], [8.45, .5, 'corner'], [9.5, .45, 'friends'], [10.15, .45, 'corner'],
  [11.65, .5, 'friends'], [12.35, .65, 'landscape'], [18.3, .75, 'friends'], [19.9, .75, 'landscape'], [21.5, .7, 'friends'],
  [28.6, .6, 'rightHand'], [29.6, 1, 'flowers'], [31, 1.1, 'notes'], [32.55, 1.2, 'friends'], [34.6, .5, 'pin'], [36.9, .6, 'friends'],
];
/** How far her head is tilted to its right, in degrees. */
export const TILTS = {first: 7, acts: [[.3, .9, 0], [2.6, .9, 5], [5.2, 1.2, 0], [7.4, 1.1, -8], [9, 1, 0], [10.6, .8, 5], [11.8, .8, 0], [19, 1.2, 8], [20.6, 1.1, -4], [22, 1.1, 0], [25.4, 1.7, 9], [28.4, 1.4, 0], [36.2, 1.4, 7]]};

/** Painted pixels on the wall: for a hand the place of its wrist. */
export const SIGHTS = {friends: [3428, 918], pin: [3302, 914], upperLeft: [3310, 862], corner: [3440, 946], landscape: [3433, 1078], flowers: [3215, 880], notes: [3080, 1105]};
const PIN = [3270, 964], HOLDS = [3353, 974];

/**
 * Her arms. `at` is where the wrist is on the wall, `off` how many metres more it keeps from it, and `cup` how far the
 * hand is closed around something small. `edge` is how far the palm turns to the side of what it holds, in degrees.
 * `down` is how far the arm hangs, `hip` how far the hand rests on her hip.
 */
export const ARMS = {
  R: {
    at: {first: HOLDS, acts: [[2.7, 1.05, [3375, 970]], [3.75, .9, [3360, 1000]], [7.6, .8, [3431, 996]], [11.05, .8, [3428, 1005]], [12.4, 1.2, [3462, 1112]], [15.05, .85, [3465, 1103]], [20, .8, [3364, 976]], [26.6, 1.7, [3368, 984]], [28.5, .85, [3372, 1010]], [31, 1, HOLDS]]},
    off: {first: 0, acts: [[2.5, .3, .012], [3, .35, 0], [5, .45, .05], [8.9, .4, .06], [10.55, .45, 0], [12.05, .5, .05], [14, .45, 0], [16.1, .45, .06], [23, .4, .07], [24.95, .45, 0], [28.85, .45, .05], [33.4, .4, .06], [35.3, .45, 0]]},
    cup: {first: .06, acts: [[7.6, .8, .42], [20, .8, .02], [31, 1, .06]]},
    edge: {first: 0, acts: [[7.6, .8, 25], [20, .8, 0]]},
    down: [[5.15, 1.55, 1], [9.15, 1.6, 0], [16.3, 1.55, 1], [23.3, 1.75, 0], [29.05, 1.5, 1], [33.65, 1.75, 0]],
    hip: [],
  },
  L: {
    at: {first: PIN, acts: [[11, .8, [3392, 1132]], [15.05, .85, [3390, 1139]], [21, 1, PIN]]},
    off: {first: 0, acts: [[4.15, .4, .05], [12.4, .4, .06], [14.45, .45, 0], [15.95, .4, .06], [33, .4, .06], [35.1, .45, 0]]},
    cup: {first: 1, acts: [[11, .8, .4], [21, 1, 1]]},
    edge: {first: 0, acts: [[11, .8, 62], [21, 1, 0]]},
    down: [[4.45, 1.55, 1], [12.75, 1.75, 0], [16.15, 1.5, 1], [33.5, 1.75, 0]],
    hip: [[19.3, 1.25, 1], [22.75, 1.25, 0]],
  },
};
/** Seconds at which the left hand presses the pin in, and how hard. */
export const PRESSES = [[1.25, .35, 1], [1.7, .35, .3], [2, .3, 1], [2.4, .45, 0], [36.1, .4, .6], [36.7, .6, 0]];

/** How far each photo has been turned, in degrees. In the painting the friends hang a little crooked, and so does the landscape. */
export const PHOTOS = {
  friends: {first: 0, straight: 2.4, acts: [[11.05, .8, 2.6], [11.85, .45, 2.4]], again: [[11.05, .8, 2.9], [11.85, .45, 2.4]]},
  landscape: {first: 0, straight: -1.6, acts: [[15.05, .85, -1.8], [15.9, .45, -1.6]], again: [[15.05, .85, -2], [15.9, .45, -1.6]]},
};

import {across, between, turned} from '../../lathe.mjs';
import {add, grid, unit} from '../../solid.mjs';

/**
 * The parts of the relay with an exact shape: the dish with its feed and struts, and the small antenna below the hull.
 * Measured on the painting, which drew them by eye, and turned on a lathe. Their colours are the painting's own, unwrapped along each surface and cleaned
 * (surfaces.webp, bowl.webp). The gimbal behind the dish has depth 0.
 */

// The rim, fitted to the painted one within a pixel.
export const RIM = {centre: [2265.9, 539.7, 149.6], radius: 466.8};
export const LONG = [.5744, .8186, 0];           // along the rim's long axis in the picture
export const NEAR = [-.342, .24, .9086];         // from the centre to the rim point nearest to us
export const FACING = [.7437, -.5219, .4178];    // the way the dish looks
const DISH = {origin: RIM.centre, axis: FACING, sides: [LONG, NEAR]};
const BOWL_DEPTH = 158;
const BOWL_EDGE = .985;                          // the bowl ends under the lip of the rim
const HUB_SHIFT = 34.1;                          // the painted hub sits a little down the long axis

/** A point on the inside of the bowl, in face-on coordinates where the rim is the unit circle. */
function bowlPoint(u, v) {
  const depth = 1 - u * u - v * v;
  return add(RIM.centre, [RIM.radius * u + HUB_SHIFT * depth, LONG], [RIM.radius * v, NEAR], [-BOWL_DEPTH * depth, FACING]);
}

function bowlNormal(u, v) {
  const slope = 2 * BOWL_DEPTH / RIM.radius;
  return unit(add([0, 0, 0], [-u * slope, LONG], [-v * slope, NEAR], [1, FACING]));
}

/** The bowl as a disc of rings, with its face-on coordinates. */
function bowl() {
  return {name: 'bowl', ...grid(96, 22, (around, out) => {
    const angle = around * 2 * Math.PI;
    const face = [Math.cos(angle), Math.sin(angle)].map(value => value * out * BOWL_EDGE);
    const [x, y, z] = bowlPoint(...face);
    return {x, y, z, face, normal: bowlNormal(...face)};
  })};
}

// The feed stands on the hub, a touch lower than the dish's own axis.
const HUB = bowlPoint(0, 0);
const FEED_AXIS = [.762, -.4948, .4178];
const FEED = {origin: HUB, axis: FEED_AXIS};
const [FEED_SIDE] = across(FEED_AXIS);
// Distances along the feed are read in the picture, where the slanted axis looks shorter than it is.
const FORESHORTENED = Math.hypot(FEED_AXIS[0], FEED_AXIS[1]);
const onFeed = seen => add(HUB, [seen / FORESHORTENED, FEED_AXIS]);
const alongFeed = profile => profile.map(([seen, radius]) => [seen / FORESHORTENED, radius]);

// Two struts carry the feed: where each stands on the bowl, and the lug that holds it beside the collar.
export const STRUTS = [{foot: [-.297, .1], side: -1}, {foot: [.342, .088], side: 1}];
const lug = ({side}) => [264, 299].map(seen => add(onFeed(seen), [side * 48, FEED_SIDE]));

/** The dish, from back to front. */
export function dishParts() {
  const {radius} = RIM;
  return [
    turned('shell', DISH, [[-212, 40], [-209, 118], [-190, 262], [-14, 463.6]], {round: 10, steps: 120}),
    bowl(),
    turned('rim', DISH, [[-24, 459], [-19.5, radius - .6], [1, radius], [4, radius - 2.5], [4, 453], [-4, 446]], {round: 2.2, steps: 180}),
    turned('tube', FEED, [[4, 1], [5, 28], [26.5, 29.5], [27.5, 36.5], [-14, 36.5]], {round: 2, inward: true}),
    ...STRUTS.map((strut, i) => between(`strut-${i}`, bowlPoint(...strut.foot), lug(strut)[0], 7)),
    ...STRUTS.map(({foot}) => turned('foot', {origin: bowlPoint(...foot), axis: bowlNormal(...foot)},
      [[-2, 15], [4, 15], [8, 10], [9, 2]], {round: 1.6, steps: 32})),
    between('stem', onFeed(14), onFeed(246), 9.6),
    turned('housing', FEED, alongFeed([[238, 10], [240, 31], [250, 33.5], [282, 33.5], [286, 27], [326, 27]]), {round: 2.4}),
    ...STRUTS.map(strut => between('lug', ...lug(strut),
      length => [[-5, 8], [-4, 10.5], [3, 12.5], [length, 12.5]], {round: 2, steps: 32})),
    turned('feed', FEED, alongFeed([
      [291, 40], [292, 55.5], [306.5, 56.5], [307.5, 49],                                        // collar
      [359, 48.5], [360, 43], [358, 42], [358, 7.5], [365, 7], [366, .1],                        // body, cap and bolt
    ]), {round: 2}),
  ];
}

// The small antenna looks down at Mars. We see into it from just below, and its cone rises behind the near edge.
const ANTENNA = {origin: [1981.5, 1279, 0], axis: unit([.075, .969, .233])};
const STAYS = [[[1961, 1178, 14], [1908, 1251, 62]], [[1994, 1176, 14], [2059, 1248, 62]]];

/** The small antenna, from back to front. */
export function antennaParts() {
  const stays = STAYS.map(ends => {
    const stay = between('stay', ...ends, 1.8, {steps: 12});
    // Its upper end stays on the mast while the antenna nods.
    return {...stay, points: stay.points.map(point => ({...point, hold: point.face[1]}))};
  });
  return [
    turned('cone', ANTENNA, [[-57, 14], [-55, 24], [-47, 33], [-11, 119], [-2, 130.5]], {round: 6, steps: 96}),
    turned('hollow', ANTENNA, [[-9, 1], [-8, 44], [-4, 88], [1, 126]], {round: 12, steps: 96, inward: true}),
    turned('edge', ANTENNA, [[-3.5, 129.5], [0, 131.5], [2.5, 130.5], [2.5, 126], [0, 124.5]], {round: 1.4, steps: 120}),
    turned('tip', ANTENNA, [[-9, 24], [-4, 24], [-2, 21.5], [-1, 15.5], [19, 13], [23, 10], [24, 7.4], [53, 7], [57, 4.5], [59, .1]], {round: 1.6, steps: 48}),
    ...stays,
  ];
}

/** Where each surface lies in surfaces.webp, in texels: left, top, width, height. */
export const SURFACES = {
  size: [2048, 512],
  rim: [0, 0, 2048, 64], shell: [0, 64, 2048, 192], feed: [0, 256, 1024, 192], tube: [1024, 256, 512, 128], housing: [1536, 256, 512, 128],
  'strut-0': [1024, 384, 128, 64], 'strut-1': [1152, 384, 128, 64], stem: [1280, 384, 128, 64], lug: [1408, 384, 128, 64], foot: [1536, 384, 128, 64],
  'side-below': [1664, 384, 128, 64], 'side-end': [1792, 384, 128, 64], stay: [1920, 384, 128, 64],
  cone: [0, 448, 512, 64], hollow: [512, 448, 512, 64], edge: [1024, 448, 512, 64], tip: [1536, 448, 512, 64],
};

import { smoothly } from './glass-curves.mjs';
import { ends, said } from './first-word-times.mjs';
import { begins, when } from './glass-scenes.mjs';

// In the light of the star: the two side by side in the mouth of the cleft, from the stroke in which the gold comes through her plate until both look up along the rays, as somebody has it who looks out
// of her cleft: to the right, up, and ahead. She is on our left and he on our right.
//
// She holds the plate up against the star, as one holds a slide, and what is cut into it lies as light on her cheek. She does not know it. He pulls himself forward to her from the upright and sees it. She keeps
// still. Then she looks at the glass, holds her left hand into the light behind it, and has the sign in her palm: so that is what it is. She moves the plate over to him, the sign leaves her hand, goes over his
// chest and lies on his visor. He blinks and draws back his head, and both laugh. And past her he sees the shelves outside: all of them do it. He points, she turns to it, and both look up along the rays.
//
// Both float here and weigh nothing: they have trimmed their suits, as divers do. Only their feet and his free hand scull a little.

const { half, answers, faces, gathers:writes } = when;
/** The seconds on which it hangs: he is beside her; she shifts her grip; her palm is in the light; she begins to move the plate; her palm lets the sign go; it is on his visor; he sees the shelves; she turns to them; they look up. */
const at = second => second-begins;
export const moments = {
  beside:at(said('Hold still'))+.26, shifts:at(ends('on your cheek'))-.07, inHerPalm:at(said('It’s the light through'))-.18, moves:at(said('Look, now'))+.02, letsGo:at(said('now it’s on'))+.12, onHim:at(said('on you!'))+.16,
  sees:at(said('Sophia, it’s all'))-.02, turns:at(said('Sophia, it’s all'))+.50, looksUp:at(ends('Sophia, it’s all'))+1.22,
};
const { beside, shifts, inHerPalm, moves, letsGo, onHim, sees, turns, looksUp } = moments;

export const places = {
  sophia:smoothly([
    [half-.3, .05, -18.49, -21.74], [half, .145, -18.495, -21.745], [half+.6, .265, -18.50, -21.75], [half+1.3, .325, -18.503, -21.757], [beside, .335, -18.505, -21.76], [shifts, .335, -18.51, -21.76], [inHerPalm, 0.33, -18.49, -21.72], [moves, 0.325, -18.49, -21.72], [onHim, .285, -18.51, -21.735], [sees, .300, -18.515, -21.735],
    [turns+.7, .36, -18.50, -21.66], [looksUp, .45, -18.47, -21.34], [faces-.4, .50, -18.44, -21.08], [faces+.2, .51, -18.43, -20.98],
  ], ['first']),
  malik:smoothly([
    [half-.3, -.82, -18.43, -22.46], [half+.25, -.80, -18.44, -22.44], [half+.75, -0.48, -18.455, -22.386], [half+1.32, -0.07, -18.49, -22.316], [beside+.1, 0.135, -18.515, -22.23], [half+3.2, 0.155, -18.52, -22.22],
    [shifts, 0.15, -18.525, -22.22], [inHerPalm, -0.23, -18.68, -21.89], [inHerPalm+.9, -0.235, -18.765, -21.885], [moves, -0.315, -18.835, -21.89], [onHim, -.265, -18.84, -21.87], [onHim+.35, -.285, -18.83, -21.875], [sees+.1, -.290, -18.81, -21.870], [turns+.45, -.440, -18.73, -21.90], [turns+.9, -.520, -18.66, -21.84], [looksUp, -.560, -18.55, -21.60],
    [faces-.4, -.540, -18.50, -21.38], [faces+.2, -.535, -18.48, -21.29],
  ], ['first']),
};
/** Where the chest faces, how far it lies on its front and leans to the right, how far it is turned against the hips, and how far the spine is bent back. */
export const attitudes = {
  sophia:smoothly([
    [half-.3, -7, 5, 0, 0, 9], [half+.5, -23, 5, -1, -1, 9], [half+1.5, -24, 4, -1, -1, 8], [beside, -25, 5, -1, -2, 9], [shifts, -24, 4, 0, -2, 8], [inHerPalm-.2, -44, 8, 1, -2, 4], [moves, -30, 7, 0, -3, 4], [onHim, -22, 7, -6, -15, 5], [onHim+.4, -20, 3, -5, -12, 8],
    [sees+.2, -13, 4, -2, -6, 7], [turns+.75, 20, 9, 8, 6, 5], [turns+1.3, 28, 13, 9, 5, 8], [turns+1.9, 32, 16, 7, 3, 11], [looksUp+.75, 31, 14, 10, 1, 13], [faces-.2, 29, 15, 8, 1, 14], [faces+.3, 28, 15, 8, 1, 14],
  ], ['first']),
  malik:smoothly([
    [half-.3, 11, 8, 2, 6, 4], [half+.35, 14, 14, 4, 8, 3], [half+1.0, 22, 15, 3, 9, 5], [beside, 7, 4, 1, 7, 9], [half+3.4, 8, 3, 2, 8, 8], [shifts, 6, 3, 1, 6, 8], [inHerPalm, 17, 9, 4, 5, 5], [moves, 15, 6, 2, 3, 7],
    [onHim-.25, 15, 8, -1, 3, 2], [onHim+.10, 11, 3, 0, 1, 6], [onHim+.38, 9, 3, -2, 0, 7], [sees, 14, 1, 1, 5, 8], [turns+.1, 22, 6, 0, 6, 4], [turns+.9, 29, 11, -7, 5, 6], [looksUp-.4, 31, 17, -10, 5, 9], [faces-.7, 27, 19, -8, 2, 12], [faces+.3, 26, 19, -8, 2, 12],
  ], ['first']),
};
/** The left and the right arm, where nothing is in the hand, and the legs: half bent, and slowly beating. For the way out into the hall each gives one soft kick. */
export const limbs = {
  sophia:smoothly([
    [half-.3, -.1, -.2, .35, .10], [half+2, -.1, -.2, .10, .45], [shifts, -.1, -.1, .45, .15], [moves, -.25, -.4, .15, .50], [onHim, -.95, -.35, .60, .20], [sees-.5, -1.10, -.34, .72, .28], [sees, -1.20, -.36, .77, .56], [turns+.6, -.75, -.4, .62, .90], [turns+1.3, -.55, -.4, .40, 1.05], [turns+1.9, -.40, -.4, .72, .62],
    [looksUp+.65, -.50, -.4, .38, .98], [faces, -.42, -.4, .60, .78],
  ], ['first']),
  malik:smoothly([
    [half-.3, .2, .2, .5, .3], [half+.28, -.5, .1, -.55, -.35], [half+.72, -.8, -.1, .95, 1.1], [half+1.35, .05, .1, .70, .90], [beside, .28, .1, .25, .45], [half+3.3, .02, .1, .55, .30], [shifts, .26, .1, .35, .60], [inHerPalm, .02, .1, .65, .40],
    [moves, .22, .1, .35, .55], [onHim, .05, .1, .60, .45], [onHim+.35, .32, .1, -.25, -.05], [sees, .15, .1, .50, .35], [turns+.2, .15, -.10, .55, .50], [turns+.9, -.25, -.25, 1.10, .45], [turns+1.6, .10, -.40, .80, .85], [looksUp+.2, -.20, -.30, 1.15, .50], [looksUp+1.0, .05, -.45, .85, .80],
    [faces, .02, -.35, 1.0, .60],
  ], ['first']),
};
/** How far each head is turned to the right and raised on the chest. Hers rises into the light; when he speaks she keeps still. The eyes do the rest. */
export const heads = {
  sophia:smoothly([
    [half-.3, 2, 10], [half+.5, -22, 11], [half+1.4, -22, 11], [beside, -18, 10], [half+3, -18, 10], [shifts-.1, -25, 10], [shifts+.45, -20, 5], [inHerPalm, -2, -8], [inHerPalm+.8, -8, -5], [moves-.25, 7, -7], [moves+.35, -8, -1], [onHim, 0, 1], [onHim+.4, -7, 4], [sees+.25, -15, 1], [turns+.3, 7, 2], [turns+.60, 12, 2],
    [turns+1.1, 6, 6], [turns+1.75, 3, 8], [looksUp+.55, 1, 11], [faces-.3, 1, 15], [faces+.3, 1, 13],
  ], ['first', 'last']),
  malik:smoothly([
    [half-.3, 22, 4], [half+.65, 19, 0], [half+1.3, 21, -2], [beside+.1, 8, -3], [half+3.5, 7, -1], [shifts, 6, -4], [inHerPalm, 10, -7], [moves, 6, 0], [onHim-.30, 8, 0], [onHim-.02, 10, 7], [onHim+.30, 9, 10], [sees-.15, 7, 8],
    [sees+.25, 14, 4], [turns+1.1, 14, 6], [looksUp, 5, 16], [faces-.3, 2, 15], [faces+.3, 2, 13],
  ], ['first', 'last']),
};


/** Both laugh: the chest shakes a few times, less and less. How far that bends the spine, in degrees, FROM a second TO a second. */
const laughs = (from, to, own) => after => after <= from || after >= to ? 0 : 1.1*Math.sin(2*Math.PI*(4.4*(after-from)+own))*Math.min(1, (after-from)/.18)*(1-(after-from)/(to-from));
export const shakes = { sophia:laughs(onHim+.10, sees+.75, 0), malik:laughs(onHim+.32, sees+.10, .4) };

/**
 * After the cut we are near both faces: still side by side and hand in hand, the plate at her chest. They look at each other, and up. In the same form as the steps above.
 */
export const near = {
  places:{
    sophia:smoothly([[faces, .28, -18.39, -21.10], [faces+1.4, .26, -18.41, -21.04], [writes, .25, -18.39, -20.98]], ['last']),
    malik:smoothly([[faces, -.27, -18.47, -21.15], [faces+1.5, -.25, -18.45, -21.07], [writes, -.24, -18.47, -21.02]], ['last']),
  },
  attitudes:{
    sophia:smoothly([[faces, -14, 10, -6, -6, 4], [faces+1.2, -17, 8, -3, -8, 6], [writes, -12, 9, -5, -5, 5]], ['last']),
    malik:smoothly([[faces, 15, 10, 5, 7, 5], [faces+1.3, 18, 9, 7, 7, 4], [writes, 13, 8, 4, 6, 6]], ['last']),
  },
  limbs:{
    sophia:smoothly([[faces, .10, -.25, .5, .3], [faces+1.3, -.05, -.10, .3, .6], [writes, .10, -.30, .6, .3]], ['last']),
    malik:smoothly([[faces, -.20, .10, .6, .4], [faces+1.2, .05, 0, .35, .7], [writes, -.25, .10, .7, .35]], ['last']),
  },
  heads:{
    sophia:smoothly([[faces, -11, 0], [faces+1.4, -9, -1], [writes, -8, 1]], ['first', 'last']),
    malik:smoothly([[faces, 11, -1], [faces+1.5, 9, 1], [writes, 10, 2]], ['first', 'last']),
  },
};
/**
 * The plate, told by what it does: where the light that comes through its sign falls, how far behind the glass that is, and where the plate looks, in degrees to the right of ahead and up. First on her cheek, then
 * on her palm, over his chest, and on his visor.
 */
export const signFalls = smoothly([
  // The ray follows the arc out of the shelf before it reaches her
  // cheek. Its velocity and direction have to agree with the lift.
  [half-.6, -.347, -18.176, -21.671, .34, -10, 8], [half-.3, -.016, -17.978, -21.666, .34, -12, 21],
  [half, 0.154, -17.899, -21.728, 0.36, -16, 36], [half+.2, 0.196, -17.892, -21.726, 0.36, -16, 36], [half+.6, 0.265, -17.886, -21.723, 0.36, -16, 36], [half+1.3, 0.297, -17.922, -21.715, 0.36, -16, 36], [half+2, 0.315, -17.931, -21.711, 0.36, -16, 36],
  [half+2.6, 0.326, -17.918, -21.724, 0.36, -16, 36], [half+3.6, 0.34, -17.909, -21.748, 0.36, -16, 36], [shifts, 0.337, -17.956, -21.726, 0.36, -16, 36],
  // Bring the pane out past her open hand. She rolls it towards her
  // visor and catches the beam a forearm's length below the writing.
  [shifts+.37, .188, -18.071, -21.617, .345, -28, 14],
  [inHerPalm-.40, .017, -18.209, -21.524, .320, -36, -4],
  [inHerPalm+.24, .001, -18.224, -21.509, .315, -40, -8],
  [inHerPalm+.95, .013, -18.221, -21.511, .309, -37, -6],
  [moves-.20, .020, -18.217, -21.515, .320, -37, -7],
  [moves+.34, -.029, -18.216, -21.632, .302, -27, 7],
  [onHim-.11, -0.173, -18.22, -21.788, 0.274, -26, 14], [onHim+.12, -0.213, -18.203, -21.85, 0.272, -34, 14], [onHim+.24, -0.24, -18.194, -21.861, 0.262, -34, 14], [onHim+.54, -0.27, -18.18, -21.888, 0.262, -33, 15], [onHim+.68, -0.258, -18.185, -21.88, 0.272, -31, 14],
  [sees+.06, -.145, -18.155, -21.79, .291, -23, 14], [sees+.35, .03, -18.245, -21.58, .30, -6, 14], [turns+.2, .22, -18.20, -21.50, .24, 0, 14],
  [faces, .30, -18.16, -21.45, .24, 0, 14],
], ['first', 'last']);
/**
 * The plate stays in her right hand, which holds it at its side. How far her left hand is at the lower edge, and how far it is open in the light behind the glass; and how far the plate has come to her chest, where she carries it like a book.
 */
export const grips = {
  left:smoothly([[shifts-.05, 0, 0], [inHerPalm-.40, 0, 1], [letsGo, 0, 1], [letsGo+.50, 0, 0], [faces, 0, 0]], ['first', 'last']),
  book:smoothly([[sees, 0], [turns+.31, .586], [turns+.88, 1]], ['first', 'last']),
};
// One fixed pinch above the midpoint. Keep the mark upright as she
// extends her arm. The shoulder and elbow supply the extra reach.
export const rimHeight = .114;
/** Something that ends with the cut to both faces. */
const untilTheCut = curve => after => after < faces ? curve(after) : [0];
/** His hands: the right one on her pack, and then it shows her the shelves; and at last it takes her left one. */

export const hisHands = {
  onHerPack:smoothly([[half+1.0, 0], [beside+.1, 1], [shifts+.2, 1], [inHerPalm+.05, 0], [faces, 0]], ['first', 'last']),
  points:untilTheCut(smoothly([[sees, 0], [turns+.30, 1], [turns+1.2, 1], [faces-2.1, 1], [faces-1.25, 0], [faces, 0]], ['first', 'last'])),
};
/** His pointing hand relaxes and their gloves turn towards one another before the close shot. */
export const joined = smoothly([[faces-1.25, 0, 0], [faces-.55, .86, .22], [faces, 1, 1]], ['first', 'last']);
/**
 * Our lens, as it goes with them: its place, the place that it looks at, and its length. Through the plate we are near before her, a little above her, and see him come in on the right. When she finds it out we draw back until the two are side by side,
 * and with his words our picture opens, back into the hall, round to its other side, until the burning shelves on our left stand in the picture. The star comes in from the side and reaches only those.
 */
export const lens = smoothly([
  [half-.3, .165, -17.590, -20.790, .085, -17.812, -21.73, 1800], [half+1.4, .162, -17.592, -20.800, .078, -17.815, -21.73, 1800], [half+2.8, .158, -17.596, -20.812, .072, -17.818, -21.73, 1800], [shifts, .155, -17.600, -20.820, .072, -17.824, -21.73, 1800], [inHerPalm, .130, -17.760, -20.560, .110, -17.965, -21.72, 1760], [moves, .085, -17.820, -20.390, .070, -17.985, -21.74, 1740],
  [onHim, .060, -17.845, -20.330, .040, -17.995, -21.74, 1690], [sees, .050, -17.860, -20.260, .035, -17.955, -21.70, 1610], [turns+.8, .025, -17.930, -19.700, .025, -17.780, -21.60, 1300], [looksUp, 0, -17.980, -18.950, .030, -17.480, -21.40, 1060], [faces, -.010, -17.990, -18.450, .035, -17.260, -21.20, 1000],
], ['first', 'last']);

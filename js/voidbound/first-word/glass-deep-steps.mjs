import { smoothly } from './glass-curves.mjs';
import { strokesAt } from './glass-dance.mjs';
import { when } from './glass-scenes.mjs';

// Over her shoulder into the deep. She lies in the gas and looks down, and he is already far under her in the gold, looks up to her and waves her down once. Then she tips over and dives after him
// along the wall that burns, and he goes ahead of her round its edge into the dark cleft. In the form of glass-dance.mjs, in metres of the hall, and headings count from its z.

const { leaves, swims } = when, waves = leaves+.55, tips = leaves+2;

export const places = {
  sophia:smoothly([
    [leaves-.4, -13.34, -12.22, 1.33], [leaves+1.2, -13.42, -12.38, 1.36], [tips-.25, -13.52, -12.68, 1.54], [tips+.3, -13.56, -12.86, 1.71], [tips+.9, -13.62, -13.13, 1.94], [tips+1.5, -13.67, -13.47, 2.28],
    [tips+2.1, -13.74, -13.85, 2.68], [tips+2.8, -13.84, -14.24, 3.07], [tips+3.4, -13.97, -14.52, 3.35], [tips+4, -14.17, -14.86, 3.67], [tips+4.7, -14.43, -15.27, 4.06], [swims, -14.67, -15.62, 4.42],
  ], ['first']),
  malik:smoothly([
    [leaves-.4, -13.20, -14.30, 2.72], [leaves+1.2, -13.30, -14.57, 2.90], [tips-.1, -13.47, -14.84, 3.05], [tips+.55, -13.78, -14.99, 3.19], [tips+1.1, -14.20, -15.20, 3.42], [tips+1.7, -14.71, -15.46, 3.74],
    [tips+2.4, -15.21, -15.72, 4.06], [tips+3.1, -15.69, -15.97, 4.40], [tips+3.8, -16.11, -16.19, 4.78], [tips+4.5, -16.44, -16.36, 5.09], [swims, -16.96, -16.62, 5.61],
  ], ['first']),
};
export const attitudes = {
  sophia:smoothly([
    [leaves-.4, -4, 74, 3, 3, 4], [leaves+1.1, -7, 78, -3, -4, 0], [tips-.2, -12, 90, -2, -3, -8], [tips+.35, -18, 118, 3, 2, -6], [tips+1, -22, 134, 5, 3, 6], [tips+1.6, -24, 139, 2, -2, 14],
    [tips+2.5, -25, 135, -5, -4, 9], [tips+3.6, -27, 133, -2, 3, 14], [tips+4.6, -32, 130, 4, 3, 9], [swims, -36, 129, 1, 0, 10],
  ], ['first']),
  malik:smoothly([
    [leaves-.4, 176, -30, 6, -6, 9], [waves+.4, 180, -34, -5, 8, 12], [waves+1.1, 190, -18, 8, 6, 6], [tips-.1, 226, 24, 12, 14, 2], [tips+.65, 278, 66, 10, 14, 0], [tips+1.35, 302, 98, 5, 5, 10],
    [tips+2.2, 309, 105, 2, 2, 12], [tips+3.1, 311, 102, 6, -4, 13], [tips+4.1, 315, 101, -3, 3, 8], [swims, 321, 101, 2, 0, 11],
  ], ['first']),
};
export const limbs = {
  sophia:smoothly([
    [leaves-.4, .10, 1.05, .9, 1.4], [leaves+.9, .35, 1.2, 1.3, .9], [tips-.3, .95, -.15, .2, .5], [tips+.2, .30, -.55, -.7, -.3], [tips+.75, 0, -.80, .5, .8], [tips+1.2, 0, 0, 1.1, 1.0],
    [tips+1.9, 0, 0, 1.35, 1.2], [tips+2.6, 0, 0, .9, 1.2], [tips+3.4, 0, 0, .75, .9], [tips+4, 0, 0, 1.35, 1.15], [swims, 0, 0, 1.2, .9],
  ], ['first']),
  malik:smoothly([
    [leaves-.4, .30, 1.3, .7, 1.2], [waves-.25, .25, 2.3, .9, .8], [waves+.40, .35, 2.7, 1.2, .7], [waves+1.15, .55, .80, .9, 1.1], [tips+.1, .85, .30, .4, .8], [tips+.8, 0, 0, -.1, .3],
    [tips+1.5, 0, 0, 1.2, 1.1], [tips+2.1, 0, 0, .8, 1.0], [tips+2.9, 0, 0, 1.35, 1.2], [tips+3.6, 0, 0, .85, .95], [tips+4.6, 0, 0, 1.3, 1.4], [swims, 0, 0, 1.2, .9],
  ], ['first']),
};
/** Both swim: a stroke, and then they let themselves glide. She makes two, he three. */
export const strokes = { sophia:{ kind:'swim', told:strokesAt([tips+1.5, tips+4.3], 1.3) }, malik:{ kind:'swim', told:strokesAt([tips+1.05, tips+3.95], 1.3) } };
/** In the foreground her right hand opens slowly, as if the deep could be felt: how far the fingers of the left and the right hand have opened. */
export const opens = { sophia:smoothly([[leaves-.4, 0, .4], [leaves+.1, 0, .6], [leaves+1.1, .1, 1.9], [tips-.3, .3, 1.6], [tips+.5, .5, .8], [tips+1.6, .1, .2]], ['first', 'last']) };
/** That hand, bent back at the wrist with its palm to the deep: where the wrist is from her hips, the ways of the fingers and of the back of the hand, all in the hall, and how far the arm follows. */
export const feels = smoothly([
  [leaves-.4, .57, .02, .42, .68, -.46, .55, .44, .89, .15, 1], [leaves+.5, .60, .06, .54, .60, -.33, .72, .33, .94, .15, 1], [leaves+1.05, .58, .05, .68, .53, -.29, .80, .29, .94, .15, 1],
  [leaves+1.6, .53, -.22, .72, .50, -.42, .75, .35, .89, .26, 1], [tips+.15, .46, -.42, .56, .42, -.78, .45, .50, .62, .60, .5], [tips+.6, .40, -.50, .30, .30, -.90, .20, .55, .40, .72, 0],
], ['first', 'last']);

export const heads = {
  sophia:smoothly([[leaves-.4, 2, -8], [leaves+1.2, -5, -12], [tips-.3, -3, -4], [tips+.6, 0, 14], [tips+1.5, 4, 26], [tips+3, 8, 20], [swims, 3, 14]], ['first', 'last']),
  malik:smoothly([[leaves-.4, 0, 14], [waves+.6, 4, 12], [tips-.2, 14, 4], [tips+.7, 22, 10], [tips+1.8, 6, 26], [tips+3.4, -4, 18], [swims, -3, 12]], ['first', 'last']),
};

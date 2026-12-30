import { smoothly } from './glass-curves.mjs';
import { when } from './glass-scenes.mjs';

// Into the dark. The floor of the lock opens under the two, who float already. She goes first: she bows, takes hold of the ring with her right hand, pulls herself through the opening head first, and
// what is left of that turns her slowly on, all around, until she lies on her back in the gas and looks up at him. He lets his legs down through the opening, comes after them, hangs at the ring by
// one hand and looks around with his lamp, and lets go. She asks him to turn off his lamp for a moment. Without light both drift, she turns over once more, he with a hand stretched out for something
// to hold. In the form of glass-dance.mjs, in metres of the hall; here `ways` are told as the hall has them.

const { dark, lampsDown, herFace } = when;

/** Where a right hand holds on to the ring of the lock, hers and his, FROM a second TO a second: the place, and the way of the ring there, to where the thumb points. */
export const holds = { sophia:{ from:dark+.72, to:dark+1.62, place:[-.68, -2.35, -.87], along:[-.787, 0, .617] }, malik:{ from:dark+1.45, to:dark+2.95, place:[.29, -2.35, 1.07], along:[-.966, 0, .26] } };

export const places = {
  sophia:smoothly([
    [dark-.3, -.20, -1.34, -.04], [dark+.3, -.25, -1.42, -.13], [dark+.85, -.39, -1.68, -.35], [dark+1.35, -.42, -2.10, -.42], [dark+1.9, -.37, -2.66, -.38], [dark+2.4, -.31, -3.13, -.24],
    [dark+3, -.28, -3.57, -.02], [lampsDown, -.36, -3.98, .28], [dark+5.2, -.64, -4.38, .70], [herFace, -1.15, -4.85, 1.30],
  ], ['first']),
  malik:smoothly([
    // The opening is 1.1 m wide to each side, and his pack stands out behind him, so he keeps to its inner half.
    [dark-.3, .44, -1.39, .42], [dark+.5, .43, -1.55, .43], [dark+1, .42, -1.88, .44], [dark+1.5, .42, -2.20, .45], [dark+2, .42, -2.60, .45], [dark+2.5, .42, -2.96, .43],
    [dark+2.95, .42, -3.12, .41], [dark+3.4, .42, -3.27, .39], [lampsDown, .44, -3.45, .38], [dark+5.2, .58, -3.95, .37], [herFace, .95, -4.85, .30],
  ], ['first']),
};
/** The way through the trunk to the head, and the way that the chest faces. */
export const ways = {
  sophia:smoothly([
    [dark-.3, .10, 1, -.06, .79, 0, -.62], [dark+.25, .50, .77, -.39, .62, -.62, -.49], [dark+.65, .77, .15, -.62, .15, -.98, -.12], [dark+1.05, .52, -.74, -.42, -.55, -.68, .46],
    [dark+1.45, .12, -.98, -.12, -.77, -.20, .60],
    [dark+2, -.22, -.95, .20, -.74, .26, .60], [dark+2.6, -.60, -.62, .50, -.48, .77, .42], [dark+3.3, -.77, -.12, .62, -.08, .98, .12], [dark+4.1, -.74, .30, .60, .26, .94, -.18],
    [dark+5, -.62, .60, .50, .30, .72, -.62],
    [dark+5.9, -.42, .80, .44, -.38, .32, -.87], [dark+6.8, -.22, .87, .45, -.94, -.20, -.10], [herFace+.1, -.10, .87, .48, -.55, -.45, .70],
  ], ['first']),
  malik:smoothly([
    [dark-.3, .03, 1, .06, -.80, -.08, -.58], [dark+.7, .14, .98, .13, -.80, 0, -.58], [dark+1.5, .22, .95, .20, -.78, .02, -.60], [dark+2.1, -.10, .98, -.16, -.86, -.10, -.48],
    [dark+2.7, -.22, .96, -.16, -.96, -.22, -.12],
    [dark+3.5, -.10, .99, .04, -.95, -.10, .28], [dark+4.6, .12, .98, .10, -.90, .05, .42], [dark+6, -.12, .97, .20, -.84, -.22, .50], [herFace+.1, -.30, .91, .29, -.73, -.41, .55],
  ], ['first']),
};
export const bends = {
  sophia:smoothly([[dark-.3, 2, -3], [dark+.3, 4, -20], [dark+.9, 6, -12], [dark+1.6, -2, 12], [dark+2.5, -4, 10], [dark+3.5, 0, 4], [dark+5, 6, -6], [dark+6.4, -5, 4], [herFace, 6, 13]], ['first']),
  malik:smoothly([[dark-.3, 3, -5], [dark+.8, 2, -16], [dark+1.6, 6, -10], [dark+2.4, 10, 6], [dark+3.1, 4, 8], [dark+4.4, -5, -6], [dark+6, 5, 2], [herFace, 4, 9]], ['first']),
};
export const limbs = {
  sophia:smoothly([
    [dark-.3, .1, .55, .3, .5], [dark+.3, 1.4, 1.6, -.4, -.1], [dark+.85, 2.3, 2.2, -.9, -.6], [dark+1.4, 2.4, 0, .6, .3], [dark+1.9, 2.2, -.8, 1.35, 1.2], [dark+2.5, 1.2, -.6, 1.0, 1.3],
    [dark+3.2, .5, .7, .3, .7], [dark+4, .6, 1.1, .1, .5], [dark+5.1, .9, .4, .7, .2], [dark+6.2, .4, .9, .4, 1.0], [dark+7.5, .3, 1.42, .9, 1.4],
  ], ['first']),
  malik:smoothly([
    [dark-.3, .2, .4, .2, .1], [dark+.6, .5, .8, -.9, -.6], [dark+1.1, .9, .6, -1.9, -1.6], [dark+1.6, 1.0, .3, -.9, -1.3], [dark+2.2, 1.1, .2, .7, .3], [dark+2.9, .7, .4, .9, .6],
    [dark+3.6, .4, 1.0, .3, .8], [dark+4.6, .6, 1.5, .8, .4], [dark+5.8, .3, 1.7, .4, .9], [dark+7, .7, 1.3, 1.0, .5], [dark+7.6, .35, 1.3, 1.25, .7],
  ], ['first']),
};
/** She looks where she goes, and then back up at him. He looks down after her, around, and at her. */
export const heads = {
  sophia:smoothly([
    [dark-.3, 0, -8], [dark+.4, 0, -6], [dark+1.1, 2, 20], [dark+1.9, 6, 24], [dark+2.8, -14, 10], [dark+3.8, -22, 4], [dark+4.9, -10, 10], [dark+6.3, 10, 14], [herFace, 3, 5],
  ], ['first', 'last']),
  malik:smoothly([
    [dark-.3, 0, -10], [dark+.8, 6, -16], [dark+1.7, 8, -16], [dark+2.4, -22, 4], [dark+3.1, 16, -6], [dark+4, 12, -14], [dark+5.2, -16, 14], [dark+6.6, 8, 18], [herFace, -4, 8],
  ], ['first', 'last']),
};
/**
 * Where the lamps in their left hands point, as the own body has it: to the right, up along the body, and ahead. Hers goes ahead of her into the deep, and then finds him; his goes down after her,
 * around under the vault, and to her.
 */
export const lampWays = {
  sophia:smoothly([[dark-.3, .10, -.90, .35], [dark+.4, .05, .10, 1], [dark+1.1, .10, .90, .45], [dark+2, .05, .95, .30], [dark+2.7, -.45, .45, .70], [dark+3.3, -.75, -.30, .60], [lampsDown+.4, -.70, -.45, .55]]),
  malik:smoothly([[dark-.3, .05, -.95, .30], [dark+1.3, .15, -.90, .40], [dark+2, -.35, -.55, .75], [dark+2.6, -.75, .05, .65], [dark+3.1, .05, -.25, .97], [dark+3.7, .45, -.65, .60], [lampsDown+.4, .40, -.70, .58]]),
};

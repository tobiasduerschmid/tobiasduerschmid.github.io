import { smoothly } from './glass-curves.mjs';
import { asWeSee, strokesAt } from './glass-dance.mjs';
import { ends } from './first-word-times.mjs';
import { begins, when } from './glass-scenes.mjs';

// The steps of the two in the shaft of light, from the cut to her face in the dark to the cut over her shoulder, told by the names of its moments. In the form of glass-dance.mjs, in the coordinates
// of the shaft. What comes before and after that is told in the other files whose names end like this one.
//
// The light finds her alone. She turns, and he comes gliding in from the side, at her height. She lays her hand in his, he takes it in both of his. They let go, and what is left of his way carries him over
// her, flat, with long legs, until he sinks down on her other side. There he opens his hand and she takes it again. Both hang nearly still, hand in hand, and look into the deep. They let go. The second gold finds his face. She makes
// one slow stroke with both arms, as the builders did, he sees it and does the same. Then she tells the Captain what she sees, and he floats behind her.
//
// Nobody moves all at once, no arm is ever quite straight, and the two never do the same.

const { dark, lampsDown, light, flies, together, moonlit, parts, again, stands, asks, speaks, leaves } = when, lastWord = ends('full of plates')-begins;
/** He comes in from the side, at her height. The hands hold each other quietly, and then he begins to go over her. */
export const comes = flies+1.5, turnsOver = together+2;

/** Where the hips of each are as long as they do not hold each other: metres down the shaft of light, over its middle and to the right of it. */
export const places = {
  sophia:{
    before:[[dark+6, 4.45, -.35, .50], [light, 6.05, -.10, .40], [light+3, 7.20, -.05, .22], [flies, 8.10, 0, .02]],
    after:[
      [again, 12.12, -.01, .77], [again+.9, 12.27, -.03, .87], [again+1.7, 12.46, -.03, .92], [again+2.6, 12.72, 0, .96], [again+3.4, 13.06, .01, 1.01], [again+4.4, 13.66, .01, 1.07], [again+5.4, 14.32, .03, 1.15],
      [again+6.6, 14.96, .05, 1.22], [again+8.1, 15.50, .06, 1.25], [stands, 16.18, .02, 1.18], [speaks, 17.30, 0, 1.00], [leaves, 18.75, 0, .92],
    ],
  },
  malik:{
    before:[[dark+5.4, 2.70, -.70, -.05], [dark+7.4, 3.55, -.60, 1.30], [light, 5.10, -.75, 2.10], [light+2.6, 6.35, -1.15, 2.60], [flies-.6, 7.20, -1.75, 2.78]],
    after:[
      [again, 12.82, 0, -.62], [again+.9, 13.20, .04, -.64], [again+1.7, 13.48, .06, -.66], [again+3.1, 13.80, 0, -.77], [again+4.7, 13.94, -.02, -.98], [again+5.6, 13.78, .10, -1.16], [again+6.7, 13.46, .26, -1.38],
      [again+8.2, 13.18, .30, -1.64], [stands-.6, 13.06, .30, -1.84], [stands+1.2, 13.10, .36, -1.94], [stands+3.2, 13.32, .30, -1.98],
      // While she speaks he hangs upright a little behind her, sinks as slowly as she, and looks round.
      [speaks, 13.70, .18, -1.92], [speaks+1.5, 13.98, .20, -1.90], [speaks+3, 14.24, .17, -1.86], [speaks+4.5, 14.56, .12, -1.78], [speaks+5.8, 14.86, .06, -1.68], [speaks+7, 15.16, 0, -1.55], [leaves, 15.50, -.06, -1.38],
    ],
  },
};
/**
 * From the moment in which he comes in until they let go: where their right shoulders are in a plane that stands before us like a picture. How far she is from the common middle, in metres, and where
 * she is, in degrees; the same for him; and how much farther away from us than she he is. His 0 is on our left, at her height, a quarter turn later he is over her, and after half a turn on our right,
 * and she is always counted from the other side. Until their hands meet she only sinks. He comes from below, rising, and passes her hand, and what is left of his way turns both of them around it.
 * When they pull each other closer they turn faster, and then the gas stops them. Over her he is nearer to us, and she holds him with an arm that goes up and ahead.
 */
export const circle = smoothly([
  [comes, .98, 4, 1.82, -40, -.10], [comes+1.7, .95, 1, 1.17, -28, 0], [together-.6, .70, 1, .75, -11, 0], [together, .57, 4, .57, 4, 0], [together+.65, .50, 20, .50, 20, 0], [together+1.4, .485, 42, .485, 42, -.08],
  [turnsOver, .495, 63, .495, 63, -.18], [turnsOver+.8, .52, 90, .52, 90, -.34], [turnsOver+1.5, .525, 116, .525, 116, -.36], [turnsOver+2.1, .51, 139, .51, 139, -.28], [turnsOver+2.8, .495, 163, .495, 163, -.14],
  [turnsOver+3.6, .485, 182, .485, 182, 0], [turnsOver+4.3, .475, 190, .475, 190, .02], [parts-1.5, .47, 193, .47, 193, .02], [parts, .48, 193, .48, 193, .02],
], ['first', 'last']);
/** How far their hands hang under the middle between these shoulders, and how far they are before it towards us, in metres. No arm hides a face. */
export const hang = smoothly([[together-1.5, .14, .05], [together, .10, .07], [together+.8, .10, .09], [turnsOver, .07, .07], [turnsOver+.8, 0, .02], [turnsOver+2.2, 0, .02], [turnsOver+2.9, .09, .08], [turnsOver+3.5, .18, .13], [parts, .22, .15]], ['first', 'last']);
/** The middle of the two as a calm way of its own, from the first gold to the end: there are their hips, and half a metre over it, as long as they hold each other, their heads. */
export const calmMiddle = smoothly([[light, 5.75, -.30, .90], [flies-.7, 7.85, 0, .95], [comes, 8.38, .04, .86], [together, 9.80, .24, .55], [turnsOver+.4, 10.52, .38, .45], [moonlit+.4, 11.02, .40, .36], [moonlit+2.6, 11.66, .32, .28], [parts, 12.24, .24, .24], [again+5, 13.60, 0, -.05], [stands, 15.10, -.05, -.25], [speaks, 16.40, .20, -.30], [leaves, 17.55, .27, -.30]]);
/**
 * Where we look while we see them: [second, to the right of the hall's z, up], in degrees. From the second gold on it is the view up into the light, also when our lens goes far around them, so
 * `towards us` is then the way down the shaft of light.
 */
const views = [[light, 180, 26], [flies, 181, 21], [comes+.8, 170, 27], [together-.7, 145, 32], [together+1.3, 135, 33], [moonlit-.7, 127, 34], [moonlit+1.3, 121, 35], [parts, 121, 35], [again+1, 122, 36], [leaves, 125, 35]];
/**
 * How they lie in our picture: the way through the trunk to the head, and the way that the chest faces, each to our right, up in the picture and towards us. Whoever flies or swims lies in the line of
 * the way, head first. Whoever comes to a stop brings the legs under the body. Whoever looks at somebody turns the chest there, too.
 */
export const ways = {
  sophia:smoothly(asWeSee(views, [
    [dark+7.8, .06, 1, .05, .51, -.07, .85], [light, .07, 1, .05, .46, -.08, .88], [light+2.1, .11, .98, .18, .48, -.21, .85], [light+4.1, .13, .97, .20, .50, -.24, .83], [flies, .16, .98, .14, .44, -.20, .88],
    [comes, .10, .98, .12, .12, -.14, .98], [comes+1.2, -.04, .99, .06, -.18, -.08, .98], [together-.7, -.20, .97, -.02, -.42, -.08, .90], [together, -.27, .96, -.04, -.45, -.10, .89],
    [together+.7, -.18, .98, .02, -.47, -.05, .88], [together+1.5, -.04, .99, .08, -.45, .03, .89], [turnsOver+.2, .08, .98, .17, -.25, .16, .95], [turnsOver+.9, .17, .96, .22, -.02, .24, .97],
    [turnsOver+1.6, .24, .95, .20, .18, .18, .97], [turnsOver+2.4, .28, .95, .06, .30, .04, .95], [turnsOver+3.4, .24, .97, -.05, .33, 0, .94],
    [turnsOver+4.1, .32, .94, -.13, .36, 0, .93], [turnsOver+5.1, .35, .93, -.14, .39, -.01, .92], [parts-.6, .35, .93, -.15, .47, -.03, .88], [parts+.4, .31, .94, -.16, .54, -.04, .84], [again+.4, .28, .95, -.06, .56, -.08, .82],
    [again+.85, .25, .95, .10, .53, -.14, .83], [again+1.4, .18, .89, .42, .46, -.37, .81], [again+2.3, .09, .71, .70, .28, -.67, .69], [again+3.1, .05, .52, .85, .16, -.85, .50], [again+4.1, 0, .25, .97, .08, -.96, .25],
    [again+5.6, -.03, .06, 1, -.05, -.99, .05], [again+6.3, -.03, .06, 1, -.76, -.64, .03], [again+7, -.03, .07, 1, -.78, .63, -.05], [again+7.7, -.02, .08, 1, .57, .82, -.07], [again+8.4, -.01, .10, .99, .91, -.42, .05],
    [again+9.1, 0, .16, .98, .28, -.95, .16], [again+9.9, .02, .42, .90, .10, -.88, .45], [stands, .08, .78, .62, .30, -.56, .77], [stands+1.1, .13, .95, .27, .45, -.24, .86], [stands+2.8, .16, .98, .08, .52, -.10, .85], [speaks+.2, .16, .99, -.01, .52, -.07, .85], [speaks+2, .18, .98, .06, .50, -.14, .86],
    [speaks+4.5, .15, .98, .09, .51, -.15, .85], [leaves, .14, .99, .11, .53, -.16, .83],
  ]), ['first']),
  malik:smoothly(asWeSee(views, [
    [dark+7.8, .29, .94, -.18, .71, -.08, .70], [light, .31, .94, -.14, .75, -.15, .64], [light+2.1, .40, .91, -.09, .84, -.33, .43], [light+4.1, .47, .84, -.29, .88, -.41, .24], [flies, .52, .50, -.70, .75, -.64, .10],
    [comes, .58, .42, -.70, .66, -.74, .08], [comes+1.7, .70, .46, -.55, .56, -.79, .15], [together-.7, .78, .50, -.36, .48, -.78, .32], [together, .78, .58, -.18, .45, -.68, .55],
    [together+.7, .72, .68, 0, .52, -.56, .64], [together+1.5, .72, .64, .20, .42, -.70, .56], [turnsOver+.2, .80, .42, .40, .10, -.84, .52], [turnsOver+.9, .82, .18, .54, -.20, -.83, .52],
    [turnsOver+1.6, .62, .14, .78, -.46, -.70, .52], [turnsOver+2.3, .06, .44, .90, -.52, -.66, .50], [turnsOver+3, -.12, .82, .56, -.52, -.36, .78],
    [turnsOver+3.7, -.30, .94, .10, -.42, -.02, .90], [turnsOver+4.4, -.42, .90, -.15, -.40, .03, .92], [parts-1.7, -.38, .90, -.20, -.41, .03, .91], [parts-.3, -.43, .89, -.12, -.48, -.12, .87], [parts+.7, -.50, .86, .02, -.44, -.28, .85],
    [again+1.1, -.51, .86, .04, -.42, -.29, .86], [again+2.4, -.45, .88, .10, -.55, -.20, .81], [again+3.5, -.36, .92, .12, -.60, -.22, .77], [again+4.4, -.26, .96, .10, -.55, -.12, .83],
    [again+5.2, -.15, .98, -.05, -.48, 0, .88], [again+6.5, -.10, .95, -.27, -.50, .20, .84], [again+8, -.10, .90, -.40, -.45, .30, .84], [stands, -.12, .93, -.33, -.45, .22, .87],
    [stands+2.3, -.28, .92, -.20, -.34, .10, .93], [speaks-.4, -.30, .94, -.05, -.38, .02, .92],
    [speaks+.6, -.20, .97, -.08, -.10, .06, .99], [speaks+1.6, -.08, .99, -.10, .26, .12, .96], [speaks+2.6, .08, .99, -.12, .42, .16, .89], [speaks+3.6, .16, .98, -.14, .40, .14, .90], [speaks+4.7, .08, .99, -.06, .12, .04, .99], [speaks+5.8, -.06, 1, 0, -.28, -.06, .96],
    [speaks+6.9, -.12, .99, .04, -.50, -.16, .85], [leaves, -.14, .98, .06, -.58, -.22, .78],
  ]), ['first']),
};
/** What the spine does besides, in degrees: how far the chest is turned to the right of the hips, and how far it is bent back. Bodies that rest are bent a little to the front, and whoever flies leads with the chest. */
export const bends = {
  sophia:smoothly([[dark+7.8, 6, 13], [light, 8, 16], [flies, 9, 15], [comes, 8, 10], [together-.7, 3, 6], [together+.7, 6, 1], [turnsOver, -2, 4], [turnsOver+1, -5, 14], [turnsOver+2.4, -4, 8], [parts-1.5, -2, 5], [again, 0, 4],
    [again+2.3, 2, 9], [again+3.3, 1, 16], [again+4.3, 0, 6], [again+7, 0, 10], [again+9.5, 2, -2], [stands+1, 3, 4], [speaks, 1, 9], [leaves, 0, 8]], ['first']),
  malik:smoothly([[dark+7.8, 4, 9], [light+3, -2, 10], [flies, -6, 12], [comes+1.7, -6, 10], [together, -6, 6], [together+1.2, -3, -2], [turnsOver+.6, 1, 10], [turnsOver+1.6, 3, 8], [turnsOver+2.6, 0, -8], [turnsOver+4, -3, 2],
    [parts-1.5, -2, 5], [again, -4, 5], [again+3.4, 4, 6], [again+4.6, 0, 16], [again+5.7, -2, 6], [again+8, 0, 9], [stands-.6, -4, -3], [stands+1.5, -3, 5], [speaks, 2, 4], [speaks+1.7, 5, 7], [speaks+3.5, -4, 10], [speaks+5.2, 3, 5], [leaves, 1, 10]], ['first']),
};
/** The left and the right arm and leg, as glass-swim.mjs has them. */
export const limbs = {
  sophia:smoothly([
    [dark+5, .34, 1.42, .8, 1.5], [light, .30, 1.72, .95, 1.80], [light+3, .36, 1.80, 1.0, 1.9], [light+5.4, .50, 1.65, .9, 1.6],
    [flies+.6, .50, 1.4, .9, 1.5], [comes+.6, .25, 1.3, 1.2, .8], [comes+2, .05, 1.2, .7, 1.4], [together-.4, .25, 1.2, 1.1, 1.0], [together+.3, .60, 1.2, .9, 1.3],
    [together+.95, .85, 1.2, .5, .9], [together+1.7, .70, 1.2, .8, .6], [turnsOver+.5, .60, 1.05, 1.4, .9], [turnsOver+1.3, .95, .45, 1.1, 1.6], [turnsOver+2.2, .80, .30, .8, 1.3],
    [turnsOver+3, .55, .35, .3, .9], [parts-3, .40, 1.2, 1.0, .5], [parts-1.7, .05, 1.1, .8, 1.3],
    [parts-.5, .55, 1.1, 1.3, .9],
    [again+.6, .12, .60, 1.2, .8], [again+1.4, -.35, .80, .65, 1.35], [again+2.1, .80, 1.20, 1.0, 1.1], [again+2.8, 1.80, 1.85, -.2, .1], [again+3.4, 2.05, 1.90, .1, .2],
    [again+4.1, 1.05, .85, 1.0, .9], [again+4.8, -.45, -.55, 1.35, 1.2], [again+5.6, -.95, -.90, 1.1, 1.25], [again+6.8, -.90, -.85, 1.25, 1.0], [again+7.8, -.90, -.85, 1.0, 1.25], [again+8.9, -.70, -.75, 1.25, 1.05],
    [again+10.1, .10, -.10, .30, .60],
    [stands, .80, .20, .8, 1.2], [asks+1.9, .20, .70, 1.3, .9], [speaks-.4, .15, .60, 1.1, 1.2], [speaks+.5, .10, -.15, .8, 1.3], [speaks+1.4, .20, .20, 1.1, .9], [speaks+2.3, .42, .05, 1.3, 1.0],
    [speaks+3.2, .30, .30, .9, 1.2], [speaks+4.4, .10, .25, 1.0, 1.1], [speaks+5.7, .35, .00, 1.3, .9], [speaks+7, .10, .30, 1.0, 1.2], [leaves, .20, .15, 1.1, 1.0],
  ], ['first']),
  malik:smoothly([
    [dark+5.6, .30, 1.50, 1.3, .7], [light, .35, 1.20, 1.2, .8], [light+2.6, .40, 1.70, .9, 1.3], [flies-1, .50, .90, .2, .6],
    [flies+.6, 1.8, -.70, 1.0, 1.5], [comes+.3, 2.45, -.95, 1.3, 1.8], [comes+1.6, 2.5, -1.0, 1.7, 1.2], [together-.5, 2.1, -.80, 1.2, 1.6], [together+.2, 1.4, .10, 1.0, 1.35],
    [together+.9, .60, 1.2, 1.35, 1.0], [together+1.6, 1.0, 1.5, 1.1, 1.4], [turnsOver+.1, 1.65, 1.35, 1.4, 1.15],
    [turnsOver+.6, 1.85, .85, 1.15, 1.45], [turnsOver+1.1, 1.80, .55, 1.0, 1.3], [turnsOver+1.75, 1.55, .45, .8, 1.1], [turnsOver+2.4, 1.10, .15, -.1, .4], [turnsOver+3, .45, .10, -.75, -.30],
    [turnsOver+3.7, .05, .45, -.1, .30], [parts-2.4, .35, 1.1, .9, 1.4], [parts-1.2, .62, 1.1, 1.3, .8], [parts-.3, .30, 1.0, 1.1, 1.0],
    [again+.35, .40, .85, 1.35, .75], [again+1.05, .25, .70, .70, 1.05], [again+1.7, .10, .60, .05, 1.35], [again+2.4, .30, .55, .65, 1.45], [again+3.1, .70, .45, 1.3, 1.0], [again+3.9, 1.40, 1.25, .3, .5], [again+4.6, 1.70, 1.60, -.3, -.2], [again+5.2, 1.05, .90, .6, .8],
    [again+5.9, -.35, -.45, 1.2, 1.3], [again+6.8, -.85, -.90, 1.1, 1.0], [again+8.3, -.25, -.45, 1.3, .9], [again+9.8, .50, .30, .9, 1.2],
    [stands+1, .85, .50, 1.2, .8], [stands+2.8, .30, .75, .7, 1.1], [speaks-.5, .10, .40, .50, .90], [speaks+.6, .55, .15, .95, .55],
    // Both arms want to show it, the left one does: it opens wide, all along the wall, and comes back, before hers opens.
    [speaks+1.25, 1.30, .30, .60, .95], [speaks+1.9, 1.75, .45, .85, .55], [speaks+2.6, 1.30, .25, 1.05, .80], [speaks+3.5, .40, .10, .65, 1.05], [speaks+5.0, .15, .35, 1.05, .60], [speaks+6.6, .15, .40, 1.0, .75],
    [leaves, .30, .45, 1.2, 1.0],
  ], ['first']),
};
/** Her wings, wide and long, which the gas pulls back while she shoots down; his second try, under the window; and his three strokes in the dive. */
export const strokes = {
  sophia:{ kind:'wings', told:smoothly([
    [again+1.1, 0, -.2], [again+1.9, 1, .3], [again+2.6, 1, 1.15], [again+3.2, 1, 2], [again+3.8, 1, 2.85], [again+4.4, 1, 3.6], [again+5.1, 1, 4.6], [again+5.8, 1, 5], [again+8.8, 1, 5.05], [again+10.3, 0, 5.1],
  ], ['first', 'last']) },
  malik:{ kind:'wings', told:strokesAt([stands-1.6], 1.5) },
};
/**
 * What she shows the Captain with her hands: it goes down for kilometres, and every wall is full of plates. For the right and the left hand: how much it does so, where the wrist is, as her chest has it,
 * to the right, up and ahead, in metres of somebody 1.75 m tall, the way of the fingers, and the way of the back of the hand.
 */
export const tells = {
    right:smoothly([
    [speaks-1.9, 0, .30, .24, .36, -.10, .10, .99, .45, .88, -.10], [speaks-.5, .6, .27, .27, .38, -.10, .20, .97, .45, .86, -.15], [speaks+.35, 1, .25, .31, .42, -.05, .15, .98, .40, .90, -.10], [speaks+.75, 1, .27, .27, .46, .05, -.25, .96, .30, .90, .22],
    [speaks+1.45, 1, .31, .11, .50, .20, -.72, .66, .25, .64, .72], [speaks+2, 1, .32, .10, .48, .20, -.68, .70, .25, .68, .68], [speaks+3.1, 0, .33, .26, .36, .15, -.30, .94, .45, .80, .20],
  ], ['first', 'last']),
  left:smoothly([
    [speaks+1.5, 0, -.30, .30, .34, .10, .10, .98, -.40, .85, 0], [speaks+2.15, 1, -.28, .42, .42, -.25, .30, .92, -.55, -.10, -.80], [speaks+2.85, 1, -.52, .50, .30, -.70, .40, .59, -.35, -.62, -.70],
    [speaks+3.7, 1, -.58, .56, .20, -.78, .46, .42, -.25, -.72, -.64], [speaks+4.5, .8, -.52, .44, .28, -.55, .25, .80, -.40, -.30, -.85], [speaks+5.6, 0, -.36, .30, .34, -.10, 0, 1, -.45, .60, -.60],
  ], ['first', 'last']),
};
/**
 * The light has just become strong. She lifts her open right hand against it, and past it she sees him: the same hand goes on, out to him. In the form of `tells`. For a moment the glove hides her face
 * from our lens, and `handCovers` is the middle of that time.
 */
const covers = when.handCovers;
export const shades = smoothly([
  [covers-1.30, 0, .44, .30, .30, .10, .60, .75, -.55, .50, -.60], [covers-.80, .75, .38, .38, .37, -.02, .84, .45, -.48, .28, -.80], [covers-.42, .97, .300, .500, .420, -.14, .93, .20, -.44, .02, -.90],
  [covers-.10, 1, .250, .583, .452, -.24, .96, .06, -.42, -.12, -.90], [covers+.10, 1, .248, .589, .455, -.19, .97, .07, -.42, -.10, -.90], [covers+.45, .96, .34, .56, .42, .12, .90, .36, -.58, .34, -.70],
  [covers+1.0, 0, .50, .50, .34, .60, .40, .65, -.25, .88, -.30],
], ['first', 'last']);
/** The head on the chest, turned to the right and raised, in degrees, as long as nobody and nothing holds the look. It goes first. When he has let go of her he looks past us into the hall, so that the second gold finds his face, and then looks for her. Diving they raise it, to see
 * where they go. */
export const heads = {
  sophia:smoothly([
    [lampsDown+.8, 3, -8], [light-1.5, 2, -4], [light, 0, -3], [light+2.5, 1.5, 6], [light+4.6, 0, 5], [flies, 9, 3], [comes+.5, 6, 0], [together, 3, -3], [together+.8, 6, 1], [turnsOver+1, -2, 5],
    [turnsOver+2.6, 4, 0], [parts-1, 3, -2],
    [again+1.5, 3, 9], [again+4, -8, 14], [again+7, 17, 12], [stands, 4, 8], [asks+1.2, -6, 2], [speaks-.4, 1, 2], [speaks+2, 4, 2], [lastWord-.2, 1, 2], [leaves-.85, 1, 2], [leaves-.1, 0, -14],
  ], ['first', 'last']),
  malik:smoothly([
    [dark+5, 12, -4], [light, -18, -2], [light+2.6, -14, 8], [flies-.6, -6, 5], [comes, 20, -6], [together-.9, 20, -9], [together, 11, -5], [together+.7, 6, -3], [turnsOver, 6, 0],
    [turnsOver+1.4, 3, 2], [turnsOver+2.6, -6, -4], [parts-2.8, -8, -2], [parts-1.6, -4, 0], [parts-.7, -2, 9], [parts+.3, -15, 17],
    [again, -9, 18], [again+1.6, -4, 14], [again+2.6, 24, 11], [again+3.8, 32, 12], [again+5, 24, 13], [again+7.6, -14, 10], [stands, -6, 6], [asks+1.2, 12, 4], [speaks-.6, 6, -4], [speaks+.4, 14, 8], [speaks+1.4, 20, 14], [speaks+2.5, 16, 20], [speaks+3.7, 10, 22], [speaks+4.8, -10, 10], [speaks+5.9, -20, 2], [speaks+7, -14, -6],
    [leaves, -6, -12],
  ], ['first', 'last']),
};

// Where the things on Sophia's console stand at night, and where each lies in the sheet that tools/bake-night-desk.mjs traces.
//
// The world is measured in units of the 1600 x 900 frame at the distance of the cups: x to the right, y up from the desk, z away
// from the camera. The camera looks level, so that upright things stay upright.
export const eye = 338, lens = 1200, level = 290;
/** The panel: its lower left corner, the ways along its lower edge and up it, and its size. */
export const pane = { at:[-505, 98, 1290], along:[.95697, 0, .29018], up:[-.0668, .9730, .2203], size:[553, 392] };

/** The size of the sheet in texels, and the empty rows between two pictures in it. */
export const sheet = { size:[2688, 1232], gap:4 };
/**
 * Every thing: the part of the frame that its picture holds (left, top, wide, high), the texels for a unit, the corner of
 * the picture in the sheet, and for upright things how far away they usually are and where their distances lie, which are
 * kept a quarter as fine. In the film that was approved the cups and the bird pass by as if they stood a little NEARER.
 */
export const things = {
  desk:{ box:[-40, 545, 1680, 365], fine:1.6, corner:[0, 0] },
  far:{ box:[-40, -10, 1680, 620], fine:.6, corner:[0, 588] },
  pane:{ box:[270, 90, 610, 530], fine:1, corner:[1016, 588], distance:1370, distances:[430, 966] },
  cold:{ box:[700, 376, 340, 296], fine:1.6, corner:[1632, 588], distance:1180, nearer:46, distances:[590, 966] },
  fresh:{ box:[1070, 376, 310, 320], fine:1.6, corner:[2184, 588], distance:1110, nearer:46, distances:[734, 966] },
  bird:{ box:[1325, 490, 262, 165], fine:1.6, corner:[0, 966], distance:1196, nearer:58, distances:[866, 966] },
};
/** The size of a thing's picture in texels. */
export const texels = ({ box:[, , wide, high], fine }) => [Math.round(wide*fine), Math.round(high*fine)];

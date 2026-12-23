/**
 * Where the pieces of the people lie in their two sheets. An outline is one channel of `people-outlines.webp`:
 * a box of the painting, and the left, top, width and height of its outline. Cloth is coloured and has its own
 * outline: parts of a load, painted on where the painting hides them.
 */

export const figureImages = {
  peopleOutlines: {file: 'people-outlines.webp', mipmaps: true, maxLod: 4}, peopleColours: {file: 'people-colours.webp', mipmaps: true, maxLod: 5},
  peopleShade: {file: 'people-shade.webp'}, peopleCloth: {file: 'people-cloth.webp', mipmaps: true},
};

/**
 * Some browsers multiply colour by alpha when they decode a picture, and then nothing is left of a colour whose
 * alpha is 0. So in our pictures alpha starts at a fifth, and shaders read it through this.
 */
export const UNVEILED = 'float unveiled(float alpha) { return max(0., (alpha - .2) / .8); }';

export const RED = [1, 0, 0], GREEN = [0, 1, 0], BLUE = [0, 0, 1];

export const NEAR = {
  place: {box: [1080, 984, 1720, 1624], patch: [0, 0, 320, 320]},
  load: {box: [1240, 1190, 1700, 1590], patch: [0, 450, 230, 200]},      // crates, bag, and the deck with its wheels
  frame: {box: [1240, 1190, 1700, 1590], patch: [234, 450, 230, 200], channel: RED},      // the handle as painted
  handle: {box: [1254, 1206, 1384, 1492], patch: [544, 2, 130, 286]},
  cratesEnd: {box: [1276, 1298, 1392, 1494], patch: [544, 296, 116, 196]},
  bagEnd: {box: [1330, 1204, 1420, 1322], patch: [544, 500, 90, 118]},
};
export const FAR = {
  place: {box: [716, 988, 1076, 1412], patch: [476, 0, 360, 424]},
};
/** The board without the woman and her photos, and the two photos on their own. */
export const BOARD = {box: [3104, 826, 3464, 1776], patch: [0, 0, 360, 950]};
export const FRIENDS = {box: [3276, 828, 3462, 984], patch: [544, 640, 186, 156]}, LANDSCAPE = {box: [3364, 1006, 3504, 1146], patch: [372, 4, 140, 140]};

/** The doorway of the airlock in the sheet of outlines. */
export const DOORWAY_OUTLINE = [1180, 0, 160, 220];

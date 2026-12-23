/**
 * Where the pieces of the people lie in their two sheets. An outline is one channel of `people-outlines.webp`:
 * a box of the painting, and the left, top, width and height of its outline. Cloth is coloured and has its own
 * outline: the walkers' trousers and parts of a load, painted on where the painting hides them.
 */

export const figureImages = {
  peopleOutlines: {file: 'people-outlines.webp', mipmaps: true, maxLod: 4}, peopleColours: {file: 'people-colours.webp', mipmaps: true, maxLod: 5},
  peopleShade: {file: 'people-shade.webp'},
};

/**
 * Some browsers multiply colour by alpha when they decode a picture, and then nothing is left of a colour whose
 * alpha is 0. So in our pictures alpha starts at a fifth, and shaders read it through this.
 */
export const UNVEILED = 'float unveiled(float alpha) { return max(0., (alpha - .2) / .8); }';

export const RED = [1, 0, 0], GREEN = [0, 1, 0], BLUE = [0, 0, 1];

export const NEAR = {
  place: {box: [1080, 984, 1720, 1624], patch: [0, 0, 320, 320]},
  figure: {box: [1110, 984, 1390, 1624], patch: [328, 0, 140, 320]},
  arm: {box: [1250, 1070, 1400, 1236], patch: [0, 330, 75, 83], channel: RED},
  headBehind: {box: [1190, 990, 1314, 1088], patch: [544, 798, 124, 98]},      // his head from behind
  rightLeg: {box: [1140, 1236, 1284, 1536], patch: [372, 2, 144, 300]},
  leftLeg: {box: [1116, 1280, 1236, 1530], patch: [372, 308, 120, 250]},
  load: {box: [1240, 1190, 1700, 1590], patch: [0, 450, 230, 200]},      // crates, bag, and the deck with its wheels
  frame: {box: [1240, 1190, 1700, 1590], patch: [234, 450, 230, 200], channel: RED},      // the handle as painted
  handle: {box: [1254, 1206, 1384, 1492], patch: [544, 2, 130, 286]},
  cratesEnd: {box: [1276, 1298, 1392, 1494], patch: [544, 296, 116, 196]},
  bagEnd: {box: [1330, 1204, 1420, 1322], patch: [544, 500, 90, 118]},
};
export const FAR = {
  place: {box: [716, 988, 1076, 1412], patch: [476, 0, 360, 424]},
  figure: {box: [736, 1000, 884, 1388], patch: [844, 0, 148, 388]},
  arm: {box: [836, 1060, 884, 1172], patch: [84, 330, 48, 112], channel: RED},
  rightLeg: {box: [766, 1160, 846, 1332], patch: [372, 564, 80, 172]},
  leftLeg: {box: [740, 1180, 824, 1330], patch: [372, 742, 84, 150]},
};
export const BOARD = {box: [3104, 826, 3464, 1716], patch: [996, 0, 180, 445], wall: [0, 0, 360, 890]};
/** What the photo shows where her hands lie on it. */
export const PHOTO = {box: [3276, 828, 3462, 984], patch: [544, 640, 186, 156]};

/** The doorway of the airlock in the sheet of outlines. */
export const DOORWAY_OUTLINE = [1180, 0, 160, 220];

/** A bone in the plane of the picture, from one painted pixel to another. */
export const bone = ([x0, y0], [x1, y1]) => ({from: [x0, y0, 0], to: [x1, y1, 0], side: [0, 0, 1]});

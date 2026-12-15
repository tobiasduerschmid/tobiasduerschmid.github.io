import { svg, MIRROR, SCENE_LIGHT, grainWeave, brush, drape, detailing, seam, broadLight, torsoLayer, sleeveArt, insertSleeveArt } from './wardrobe-paint.mjs';

// The crew's flight jacket at interview size, painted like the face beside it: a matte nylon
// twill with a soft sheen, padded seams, welts and pockets shaped by light and shade in the
// cloth's own colours, metal hardware, an embroidered patch, and the scene's light along the
// edges that face it.

// Nylon twill shows only a faint grain at this size, drawn out along the twill's diagonal.
const TWILL = { seed: 4242, blur: 1, streak: 3, spread: 2.4, light: [236, 246, 250, 30], dark: [0, 10, 20, 44] };

export const flightJacketCloth = {
  // Nickel hardware in a cool cabin.
  metal: [[0, '#495355'], [.25, '#faf6e3'], [.48, '#b6bec1'], [.62, '#505d64'], [1, '#eae8db']],
  weave: grainWeave(TWILL, 4.4, 'rotate(-24)'),
};

function chest(figure, paint, fromRight) {
  const layer = torsoLayer(figure, paint);
  // A padded seam: a soft furrow, and a broad, faint ridge of light beside it.
  seam(figure.querySelector('.oc-seam-line'), paint, .8, .3);
  broadLight(layer, paint, fromRight);
  drape(layer, paint, [
    [64, 104, 12, 2.5, -54, .44], [93, 94, 10, 1.9, 67, .55],
    [61, 112, 14, 2.7, 28, .76], [59, 115, 9, 1.4, 37, .64],
    [98, 110, 13, 3.1, -31, .71], [100, 111, 8, 1.3, -49, .56],
    [94, 116, 13, 2, -16, .46], [68, 122, 13, 3.9, 15, .45],
    [94, 125, 13, 3, -26, .52], [100, 142, 11, 2, -22, .58],
    [62, 147, 9, 2.1, 23, .52], [94, 151, 13, 2.6, -13, .68],
  ]);
  // The shoulder and the side towards the key light catch the scene's light at their edge.
  // Drawn for light from the picture's right; the torso layer's clip keeps it inside the edge.
  const edge = svg('g', fromRight ? {} : { transform: MIRROR }, layer);
  brush(edge, SCENE_LIGHT, [87.6, 79.2], [96.4, 81.2], [103.6, 85.6], 1.8, .72);
  brush(edge, SCENE_LIGHT, [101.4, 84.4], [108.6, 88.4], [106.4, 99.4], 2, .6);
  brush(edge, SCENE_LIGHT, [106.2, 99], [101.8, 118], [101.6, 152], 2.2, .4);
  detailing(figure.querySelector('.oc-rib-band'), paint);
  seam(figure.querySelector('.oc-rib'), paint, .45);
}

/**
 * What a sewn part's edge throws on the cloth beneath it, shade or light: the part's own shape,
 * moved by [x, y] and kept off the part itself, under it in the same frame.
 */
function beneath(paint, part, name, fill, [x, y], opacity) {
  const d = part.getAttribute('d');
  const mask = svg('mask', { id: paint.id('beneath-' + name), maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 200, height: 200 }, paint.defs);
  svg('rect', { width: 200, height: 200, fill: '#fff' }, mask);
  svg('path', { d, fill: '#000' }, mask);
  const layer = svg('g', { mask: 'url(#' + mask.id + ')' });
  part.before(layer);
  svg('path', { d, fill, opacity, transform: `translate(${x} ${y})` }, layer);
}

// The stand collar is drawn round the neck by collars.mjs, with the zip's slider and pull.
function hardware(figure, paint, fromRight) {
  // The zip lies in a shallow channel, and each rounded tooth catches the light on the side that
  // faces it. The ramp spans one row of teeth and repeats for the other (opera-cast.js
  // FLIGHT_JACKET.zipTeeth: two rows .76 wide, from x 79.24 to 80.76).
  for (const tape of figure.querySelectorAll('.oc-zip-tape')) {
    tape.before(svg('path', { d: tape.getAttribute('d'), stroke: paint.shade, 'stroke-width': 1.5, opacity: .26 }));
  }
  const ramp = [[0, '#4f5b62'], [.45, '#76838a'], [.78, '#a6b2b7'], [1, '#6b787f']];
  const lit = fromRight ? ramp : ramp.map(([at, colour]) => [1 - at, colour]).reverse();
  figure.style.setProperty('--oc-zip-teeth', paint.gradient('linearGradient', 'zip-teeth',
    { gradientUnits: 'userSpaceOnUse', x1: 79.24, y1: 0, x2: 80, y2: 0, spreadMethod: 'repeat' }, lit));
  // The welts are slits in the cloth, sunk in a soft furrow, the light on their lower lips.
  for (const [i, welt] of figure.querySelectorAll('.oc-welt-band').entries()) {
    seam(welt, paint, .5, 0);
    beneath(paint, welt, 'welt-' + i, 'var(--oc-cloth-light)', [0, .6], .34);
  }
  // The patch is embroidered: raised a little off the twill, with a fine shade beneath its rim.
  const patch = figure.querySelector('.oc-flight-patch');
  patch.before(svg('circle', { cx: .16, cy: .4, r: 5, fill: paint.shade, opacity: .42 }));
  patch.after(svg('circle', { r: 4.5, fill: paint.weave, stroke: paint.glint, 'stroke-width': .18, opacity: .76 }));
  const planet = figure.querySelector('.oc-patch-planet');
  planet.after(svg('circle', { cx: -.58, cy: -.62, r: 1.3, fill: paint.shine, opacity: .8 }));
  // The pen pocket is a second layer of cloth: its edge and its flap's edge cast a soft shade.
  beneath(paint, figure.querySelector('.oc-sleeve-pocket'), 'pocket', paint.shade, [.32, .5], .34);
  beneath(paint, figure.querySelector('.oc-sleeve-pocket-flap'), 'flap', paint.shade, [.1, .62], .4);
}

// The scene's light along the outer edge of the arm that faces it, from the shoulder's round
// head down the forearm, in the rest pose of the picture's right arm.
function rimLight(paint) {
  const lit = { upper: svg('g', { id: paint.id('upper-lit') }, paint.defs), fore: svg('g', { id: paint.id('fore-lit') }, paint.defs) };
  brush(lit.upper, SCENE_LIGHT, [99.6, 89.6], [106, 84], [112.8, 92.4], 2.2, .7);
  brush(lit.upper, SCENE_LIGHT, [112.6, 91.8], [115.2, 108], [116.2, 130], 2.2, .5);
  brush(lit.fore, SCENE_LIGHT, [115.6, 140.4], [116.2, 151], [115.2, 164], 1.8, .36);
  return lit;
}

function sleeves(figure, paint, fromRight) {
  const art = sleeveArt(paint);
  drape(art.upper, paint, [
    [107, 103, 9, 2.3, 62, .42], [111, 121, 10, 2.7, -57, .45],
    [105, 125, 10, 2.1, 31, .4], [112, 129, 8, 2.3, -34, .39],
    [107, 133, 8, 1.9, 16, .22],
  ]);
  drape(art.fore, paint, [
    [111, 145, 8, 2.3, -18, .29], [105, 147, 7, 1.9, 13, .31],
    [112, 154, 7, 2.8, -45, .33], [108, 158, 7, 1.5, 24, .59],
    [113, 162, 7, 2.1, -23, .65], [109, 166, 8, 1.3, 17, .76],
  ]);
  insertSleeveArt(figure, paint, art, { side: fromRight ? 'right' : 'left', ...rimLight(paint) });
}

/** The flight jacket's detail on a built figure; `fromRight` when the scene's key light is on the picture's right. */
export function detailFlightJacket(figure, paint, fromRight) {
  chest(figure, paint, fromRight);
  sleeves(figure, paint, fromRight);
  hardware(figure, paint, fromRight);
}

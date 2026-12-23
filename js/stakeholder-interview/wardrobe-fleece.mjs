import { svg, grainWeave, MIRROR, SCENE_LIGHT, brush, softFold, detailing, seam, ribbed, falloff, broadLight, torsoLayer, sleeveArt, insertSleeveArt, SET_IN_SLEEVE } from './wardrobe-paint.mjs';

// A cotton fleece hoodie at interview size, painted like the face beside it: a fine pile
// instead of outlines, soft folds, raglan shoulders, rib-knit cuffs and hem, and twisted
// cords with metal tips.

// Fleece has no weave to see at this size, only an uneven pile of soft tufts.
const PILE = { seed: 9001, light: [255, 236, 214, 34], dark: [24, 8, 2, 52] };

export const fleeceCloth = {
  // Nickel hardware in a warm room.
  metal: [[0, '#4a3d34'], [.25, '#f6e7cf'], [.48, '#b8ab9b'], [.62, '#53463c'], [1, '#e9dcc8']],
  weave: grainWeave(PILE, 3.6, 'rotate(-4)'),
};

// A raglan sleeve runs up to the collar, so past its seam the shoulder is the sleeve's own
// surface. The torso fades out there over the sleeve beneath it, which keeps its own edge
// light up to the seam: without this, the torso's outline shows as a ridge on each shoulder.
// The torso stays opaque within three units of the seam, where the sleeve beneath ends.
const RAGLAN_PANEL = 'M73.6 78.6 L68.5 83.1 C65.2 90.1 60.4 98.5 55.5 105.7 C56.8 108 58 110.6 58.4 114 ' +
  'C59 124 58.6 134 58.8 142 C58.9 148 58.2 153 57.6 157.4 C66 159.2 94 159.2 102.4 157.4 C101.8 153 101.1 148 101.2 142 ' +
  'C101.4 134 101 124 101.6 114 C102 110.6 103.2 108 104.5 105.7 C99.6 98.5 94.8 90.1 91.5 83.1 L86.4 78.6 ' +
  'C84 80.2 76 80.2 73.6 78.6 Z';
const RAGLAN_YOKE = 'M88.4 72 L90.2 83.5 L103.4 106.8 L140 115 L140 50 Z';

function raglanShoulders(figure, paint) {
  const outline = figure.querySelector('clipPath[id^="oc-sleeve-outline"] path');
  outline?.setAttribute('d', 'M-500 -500 H500 V500 H-500 Z ' + RAGLAN_PANEL);
  // Across the right seam's chord, from three units past it to seven and a half.
  const fade = paint.gradient('linearGradient', 'yoke-fade', { gradientUnits: 'userSpaceOnUse', x1: 99.3, y1: 93.6, x2: 103.2, y2: 91.3 },
    [[0, '#000', 0], [.5, '#000', .5], [1, '#000', .9]]);
  const mask = svg('mask', { id: paint.id('raglan'), maskUnits: 'userSpaceOnUse', x: 0, y: 40, width: 160, height: 160 }, paint.defs);
  svg('rect', { x: 0, y: 40, width: 160, height: 160, fill: '#fff' }, mask);
  svg('path', { d: RAGLAN_YOKE, fill: fade }, mask);
  svg('path', { d: RAGLAN_YOKE, fill: fade, transform: MIRROR }, mask);
  const layer = figure.querySelector('.oc-top-layer');
  layer.setAttribute('mask', 'url(#' + mask.id + ')');
  // Beneath the whole body, the torso's shoulders as they were before the fade: where an arm
  // swings its sleeve off the shoulder, the body shows through the faded torso, not the room.
  const yoke = svg('clipPath', { id: paint.id('raglan-yoke') }, paint.defs);
  svg('path', { d: RAGLAN_YOKE }, yoke);
  svg('path', { d: RAGLAN_YOKE, transform: MIRROR }, yoke);
  const top = layer.querySelector('.oc-top');
  const backing = svg('g', { 'clip-path': 'url(#' + yoke.id + ')' });
  for (const fill of [top.getAttribute('fill'), paint.weave]) svg('path', { d: top.getAttribute('d'), fill }, backing);
  layer.parentNode.prepend(backing);
}

function chest(figure, paint, fromRight) {
  const layer = torsoLayer(figure, paint);
  // A raglan seam is a shallow furrow in soft fleece, its edge too round to catch a line of light.
  seam(figure.querySelector('.oc-seam-line'), paint, .5, .14);
  broadLight(layer, paint, fromRight);
  // Fleece hangs in a few broad folds: dragged from each armpit towards the
  // middle, gathered down the sides into the hem, and bloused over the rib.
  for (const f of [
    [[[57.4, 108], [60, 117], [68, 123]], 4.6, .5],
    [[[59.2, 119], [62.4, 130], [61, 143]], 4, .36],
    [[[60, 149.2], [80, 151.6], [100, 149.2]], 2.6, .5],
  ]) {
    softFold(layer, ...f);
    const [[a, c, b], width, opacity] = f;
    const mirror = ([x, y]) => [160 - x, y];
    if (a[0] < 75 && b[0] < 75) softFold(layer, [mirror(b), mirror(c), mirror(a)], width, opacity);
  }
  const hem = figure.querySelector('.oc-rib-band');
  detailing(hem, paint);
  ribbed(hem, paint);
  // The room's light comes from above: the cloth darkens towards the hem, pocket and all.
  const top = figure.querySelector('.oc-top');
  top.closest('.oc-top-layer').append(svg('path', { d: top.getAttribute('d'), fill: falloff(paint, 'torso', 108, 160, .16, .36) }));
}

// The window behind lights the tops of the shoulders and the outer arms with a warm rim, in
// the rest pose of the picture's right sleeve: along its round head and down its outer edge.
function rimLight(layer) {
  brush(layer, SCENE_LIGHT, [97.6, 89.6], [106.6, 83.4], [113.8, 93.4], 2.6, .7);
  brush(layer, SCENE_LIGHT, [113.4, 91.6], [115.4, 104], [116.2, 124], 2.2, .42);
}

// The hood and its rolled edge are drawn round the neck by collars.mjs. Here: the pouch pocket,
// and the cords that hang from the hood's edge.
function pouchAndCords(figure, paint, fromRight) {
  const pocket = detailing(figure.querySelector('.oc-pocket-patch'), paint);
  // The pouch sags between its sewn top and hem, and gathers at the openings.
  softFold(pocket, [[64, 141.4], [80, 145], [96, 141.4]], 5, .34);
  softFold(pocket, [[63.4, 131.4], [65, 137.4], [62.8, 144.4]], 2.6, .3);
  softFold(pocket, [[97.2, 144.4], [95, 137.4], [96.6, 131.4]], 2.6, .3);
  // A twisted cotton cord: the strands wind round it in fine diagonal turns, each one rounded,
  // so the furrow between two strands darkens softly instead of in a painted stripe.
  const twist = svg('pattern', { id: paint.id('twist'), patternUnits: 'userSpaceOnUse', width: .8, height: .8,
    patternTransform: 'rotate(38)' }, paint.defs);
  svg('rect', { width: .8, height: .8, fill: paint.gradient('linearGradient', 'strand', { x2: 0, y2: 1 },
    [[0, paint.shade, .06], [.3, paint.shade, .34], [.45, paint.shade, .26], [.75, paint.shade, 0], [1, paint.shade, .06]]) }, twist);
  // Round cotton cords: the strands' twist, and a soft sheen along the side towards the light.
  const cord = figure.querySelector('.oc-drawstring');
  const d = cord.getAttribute('d');
  const toward = fromRight ? 1 : -1;
  cord.before(svg('path', { d, stroke: paint.shade, 'stroke-opacity': .4, 'stroke-width': 1.85,
    transform: `translate(${-.33 * toward} .36)`, fill: 'none' }));
  cord.after(svg('path', { d, stroke: 'url(#' + twist.id + ')', 'stroke-width': 1.1, fill: 'none' }));
  cord.after(svg('path', { d, stroke: '#fff4e2', 'stroke-width': .3, 'stroke-linecap': 'round',
    transform: `translate(${.24 * toward} 0)`, fill: 'none', opacity: .42 }));
  // Matte metal tips, round in section: dark at their edges, lit down the side towards the light.
  // One ramp serves both tips (opera-cast.js HOODIE.aglets): it repeats from one tip's left edge to the other's.
  const width = 1.8 / 6.6;
  const ramp = [[0, '#3f3229'], [.3, '#7a6756'], [.6, '#d8c6ab'], [.74, '#9c8973'], [1, '#463930']];
  const lit = fromRight ? ramp : ramp.map(([at, colour]) => [1 - at, colour]).reverse();
  figure.style.setProperty('--oc-aglet', paint.gradient('linearGradient', 'aglet',
    { gradientUnits: 'userSpaceOnUse', x1: 75.8, y1: 0, x2: 82.4, y2: 0, spreadMethod: 'repeat' },
    lit.map(([at, colour]) => [at * width, colour])));
}

// A raglan sleeve's round: its top runs on from the chest to the shoulder's head in the same
// light, and its inner side is shaded only below the armpit, where the arm turns from the body.
const RAGLAN_SLEEVE = {
  upper: [['shine', 102.6, 91.6, 9, 4.2, 31, .3], ['shine', 108.4, 96, 6, 9, -27, .2],
    ['shadow', 104, 121, 5, 15, -10, .5], ['shine', 109, 116, 5, 22, -6, .22]],
  fore: SET_IN_SLEEVE.fore,
};

function sleeves(figure, paint) {
  const art = sleeveArt(paint, RAGLAN_SLEEVE);
  rimLight(art.upper);
  // Drag folds from the armpit, and the slack gathered above the elbow. The forearm takes
  // over below the line through the elbow (y 139 at rest), so nothing here may reach it.
  softFold(art.upper, [[103, 108], [104.8, 116.4], [111, 123.4]], 4.2, .46);
  softFold(art.upper, [[105.2, 129.4], [110.4, 133.2], [115.8, 130.6]], 3, .4);
  // Shade from the elbow down. It starts at nothing below the line where the forearm takes
  // over from the upper sleeve (y 139 at rest), so the two meet without a step.
  svg('rect', { x: 95, y: 130, width: 30, height: 50, fill: falloff(paint, 'forearm', 142, 174, .14, .3) }, art.fore);
  // A long fold down the forearm, then the sleeve bunched in rings above the cuff.
  softFold(art.fore, [[106.6, 142.6], [108.6, 149.6], [114.4, 153.6]], 3.4, .36);
  softFold(art.fore, [[105.2, 156.8], [110.2, 160.2], [115.4, 156.2]], 3, .44);
  softFold(art.fore, [[105.2, 161.2], [110, 164.2], [115.2, 161.2]], 3, .48);
  softFold(art.fore, [[105.6, 164.8], [110.2, 167.2], [115, 164.6]], 2.4, .44);
  insertSleeveArt(figure, paint, art);
  for (const cuff of figure.querySelectorAll('.oc-cuff')) ribbed(cuff, paint);
}

/** The hoodie's detail on a built figure; `fromRight` when the scene's key light is on the picture's right. */
export function detailFleece(figure, paint, fromRight) {
  chest(figure, paint, fromRight);
  sleeves(figure, paint);
  pouchAndCords(figure, paint, fromRight);
  raglanShoulders(figure, paint);
}

import { detailHands } from './hands.mjs';

// Interview-size cloth detail. All coordinates are in the cast's rest pose.
// The actor owns the transforms, joint clips, hand shapes and moving shadows.
const svg = (tag, attributes, parent) => window.SongKit.svg(tag, attributes, parent);
let serial = 0;

function materials(figure, fleece, tailored) {
  const defs = svg('defs', {}, figure);
  const prefix = 'mars-cloth-' + ++serial + '-';
  function gradient(kind, name, geometry, stops) {
    const id = prefix + name;
    const ramp = svg(kind, { id, ...geometry }, defs);
    for (const [offset, color, opacity = 1] of stops) {
      svg('stop', { offset, 'stop-color': color, 'stop-opacity': opacity }, ramp);
    }
    return 'url(#' + id + ')';
  }
  const halo = (name, color) => gradient('radialGradient', name, {}, [
    [0, color, .9], [.46, color, .42], [1, color, 0],
  ]);
  detailHands(figure, { defs, prefix, gradient, halo });
  if (!tailored) return;
  const light = 'var(--oc-cloth-light)';
  const shade = 'var(--oc-occlusion)';
  const glint = 'var(--mars-glint)';
  const cloth = 'var(--oc-cloth)';
  const edge = 'var(--oc-cloth-shade)';
  const across = { x1: 0, x2: 1, y1: 0, y2: 0 };
  const depth = gradient('linearGradient', 'panels', across, [
    [0, glint, .13], [.035, glint, .04], [.11, shade, .4], [.17, shade, .24],
    [.27, light, .2], [.36, light, .04], [.45, shade, .2], [.6, light, .06],
    [.7, light, .15], [.79, shade, .13], [.89, shade, .46], [.97, light, .08], [1, glint, .12],
  ]);
  const shadow = halo('shade', shade);
  const shine = halo('light', glint);
  const band = gradient('linearGradient', 'rib', across, [
    [0, shade], [.1, edge], [.31, cloth], [.55, edge], [.9, shade], [1, edge],
  ]);
  const metal = gradient('linearGradient', 'metal', { x2: .83, y2: .36 }, [
    [0, '#495355'], [.25, '#faf6e3'], [.48, '#b6bec1'], [.62, '#505d64'], [1, '#eae8db'],
  ]);
  // A small tile keeps the weave independent of the number of painted pixels.
  const weave = svg('pattern', {
    id: prefix + 'weave', patternUnits: 'userSpaceOnUse', width: 4, height: 4,
    patternTransform: fleece ? 'rotate(-11) scale(.76)' : 'rotate(28) scale(.72)',
  }, defs);
  svg('path', { d: 'M.2 .4h1.4m.6 0h.7M.9 1.45h.7m.6 0h1.6M.1 2.4h.8m.8 0h1.4M1 3.5h1.3m.5 0h.9',
    stroke: glint, 'stroke-width': .24, 'stroke-opacity': .18 }, weave);
  svg('path', { d: fleece ? 'M.7 .7l.6 .4M2.1 1.9l.6 .3M2.8 3l.7 .3M.2 2.8l1 .4'
    : 'M.35 0v4M1.4 0v4M2.35 0v4M3.4 0v4', stroke: shade, 'stroke-width': .24, 'stroke-opacity': .22 }, weave);
  // Only instance-specific paint references need to cross into the stylesheet.
  figure.style.setProperty('--mars-band', band);
  figure.style.setProperty('--mars-metal', metal);
  return { defs, prefix, depth, shadow, shine, weave: 'url(#' + weave.id + ')', shade, glint };
}

// Two feathered lobes give a raised ridge and the hollow beneath it. They
// taper in both directions, even on a moving joint, without a blur filter.
function lobe(layer, fill, x, y, rx, ry, angle, opacity) {
  svg('ellipse', { cx: x, cy: y, rx, ry, fill, opacity, transform: 'rotate(' + angle + ' ' + x + ' ' + y + ')' }, layer);
}

function drape(layer, paint, folds) {
  for (const [x, y, length, depth, angle, opacity] of folds) {
    const direction = angle * Math.PI / 180;
    lobe(layer, paint.shadow, x, y, length, depth, angle, opacity);
    lobe(layer, paint.shine, x + depth * Math.sin(direction), y - depth * Math.cos(direction),
      length * .87, depth * .8, angle, opacity * .57);
  }
}

function detailing(surface, paint) {
  const layer = svg('g');
  surface.after(layer);
  const d = surface.getAttribute('d');
  svg('path', { d, fill: paint.depth }, layer);
  svg('path', { d, fill: paint.weave }, layer);
  return layer;
}

function seam(path, paint, strength = 1) {
  const d = path.getAttribute('d');
  path.before(svg('path', { d, stroke: paint.shade, 'stroke-width': 1.65, 'stroke-opacity': .22 * strength, fill: 'none' }));
  path.after(svg('path', { d, stroke: paint.glint, 'stroke-width': .26, 'stroke-opacity': .48 * strength,
    transform: 'translate(-.32 -.25)', fill: 'none' }));
}

function chest(figure, paint) {
  const layer = detailing(figure.querySelector('.oc-top'), paint);
  seam(figure.querySelector('.oc-seam-line'), paint);
  // Follow the costume's own clip, including the different cuts at the waist.
  const contact = figure.querySelector('.oc-contact-shadow');
  layer.setAttribute('clip-path', contact.parentNode.getAttribute('clip-path'));
  lobe(layer, paint.shadow, 81, 82, 19, 12, 5, .84);
  lobe(layer, paint.shine, 60, 86, 17, 5, -27, .68);
  lobe(layer, paint.shine, 99, 85, 13, 2.4, 27, .43);
  lobe(layer, paint.shine, 69, 102, 14, 18, -6, .34);
  lobe(layer, paint.shadow, 92, 137, 21, 23, 8, .47);
  drape(layer, paint, [
    [64, 104, 12, 2.5, -54, .44], [93, 94, 10, 1.9, 67, .55],
    [61, 112, 14, 2.7, 28, .76], [59, 115, 9, 1.4, 37, .64],
    [98, 110, 13, 3.1, -31, .71], [100, 111, 8, 1.3, -49, .56],
    [94, 116, 13, 2, -16, .46], [68, 122, 13, 3.9, 15, .45],
    [94, 125, 13, 3, -26, .52], [100, 142, 11, 2, -22, .58],
    [62, 147, 9, 2.1, 23, .52], [94, 151, 13, 2.6, -13, .68],
  ]);
  const hem = figure.querySelector('.oc-rib-band');
  detailing(hem, paint);
  seam(figure.querySelector('.oc-rib'), paint, .45);
}

function hood(figure, paint) {
  for (const part of ['.oc-hood', '.oc-hood-band']) detailing(figure.querySelector(part), paint);
  const pocket = detailing(figure.querySelector('.oc-pocket-patch'), paint);
  drape(pocket, paint, [
    [66, 136, 7, 1.5, -66, .55], [94, 136, 8, 1.6, 65, .65],
    [74, 144, 12, 2.3, 9, .32], [92, 144, 8, 1.4, -9, .33],
  ]);
  const cord = figure.querySelector('.oc-drawstring');
  const d = cord.getAttribute('d');
  cord.before(svg('path', { d, stroke: paint.shade, 'stroke-opacity': .4, 'stroke-width': 1.85,
    transform: 'translate(.33 .36)', fill: 'none' }));
  cord.after(svg('path', { d, stroke: '#ffffff', 'stroke-width': .38, 'stroke-dasharray': '.26 .31',
    transform: 'translate(-.22 0)', fill: 'none', opacity: .74 }));
}

function flightJacket(figure, paint) {
  detailing(figure.querySelector('.oc-collar'), paint);
  for (const tape of figure.querySelectorAll('.oc-zip-tape')) {
    const d = tape.getAttribute('d');
    tape.before(svg('path', { d, stroke: paint.shade, 'stroke-width': 1.8, opacity: .44 }));
    tape.after(svg('path', { d, stroke: paint.glint, 'stroke-width': .23, 'stroke-dasharray': '.43 .28',
      fill: 'none', opacity: .55 }));
  }
  const patch = figure.querySelector('.oc-flight-patch');
  patch.before(svg('circle', { cx: .35, cy: .68, r: 5.2, fill: paint.shade, opacity: .72 }));
  patch.after(svg('circle', { r: 4.5, fill: paint.weave, stroke: paint.glint, 'stroke-width': .18, opacity: .76 }));
  const planet = figure.querySelector('.oc-patch-planet');
  planet.after(svg('circle', { cx: -.58, cy: -.62, r: 1.3, fill: paint.shine, opacity: .8 }));
  for (const welt of figure.querySelectorAll('.oc-welt-band,.oc-sleeve-pocket-flap')) seam(welt, paint, .65);
}

function sleeves(figure, paint) {
  const upper = svg('g', { id: paint.prefix + 'upper' }, paint.defs);
  lobe(upper, paint.shine, 107, 94, 8, 13, -27, .23);
  lobe(upper, paint.shadow, 101, 96, 8, 16, -23, .36);
  lobe(upper, paint.shadow, 102, 112, 6, 24, -10, .58);
  lobe(upper, paint.shine, 109, 114, 5, 26, -6, .23);
  drape(upper, paint, [
    [107, 103, 9, 2.3, 62, .42], [111, 121, 10, 2.7, -57, .45],
    [105, 125, 10, 2.1, 31, .56], [112, 129, 8, 1.9, -34, .73],
    [107, 133, 8, 1.6, 16, .49],
  ]);
  const fore = svg('g', { id: paint.prefix + 'fore' }, paint.defs);
  lobe(fore, paint.shine, 111, 152, 4, 18, -2, .32);
  lobe(fore, paint.shadow, 105, 153, 3, 16, -4, .47);
  drape(fore, paint, [
    [111, 145, 8, 2, -18, .55], [105, 147, 7, 1.6, 13, .54],
    [112, 154, 7, 2.8, -45, .33], [108, 158, 7, 1.5, 24, .59],
    [113, 162, 7, 2.1, -23, .65], [109, 166, 8, 1.3, 17, .76],
  ]);
  // Paint a continuous weave through the bend, including the exposed
  // outer elbow between the two rotating sections of the sleeve.
  for (const surface of figure.querySelectorAll('.oc-sleeve + g[clip-path]')) {
    surface.prepend(svg('rect', { x: 12, y: 4, width: 188, height: 183, fill: paint.weave }));
  }
  // Both the back and front passes use the same upper-arm artwork. Insert
  // into the existing moving fold groups so all detail stays inside the
  // elbow and sleeve clips through foreshortening and crossed arms.
  for (const fold of figure.querySelectorAll('.oc-sleeve-fold')) {
    const d = fold.getAttribute('d');
    if (d === window.OperaCast.SLEEVE_FOLDS) fold.before(svg('use', { href: '#' + upper.id }));
    if (d === window.OperaCast.FORE_SLEEVE_FOLDS) fold.before(svg('use', { href: '#' + fore.id }));
  }
}

export function detailWardrobe(figure, stakeholder) {
  if (!figure.classList.contains('oc-art--close-up') || !figure.classList.contains('oc-art--hero')) return;
  const fleece = stakeholder.cast === 'casual-hoodie';
  const crew = stakeholder.cast === 'flight-crew';
  figure.dataset.interviewHands = '';
  const paint = materials(figure, fleece, fleece || crew);
  if (!paint) return;
  figure.dataset.interviewCostume = stakeholder.cast;
  chest(figure, paint);
  sleeves(figure, paint);
  if (fleece) hood(figure, paint);
  else flightJacket(figure, paint);
}

import { castPaint } from '../song-video/cast-paint.mjs';
import { detailHands } from '../song-video/articulated-hands.mjs';
import { svg } from './wardrobe-paint.mjs';
import { fleeceCloth, detailFleece } from './wardrobe-fleece.mjs';
import { flightJacketCloth, detailFlightJacket } from './wardrobe-flight-jacket.mjs';

// Interview-size cloth detail for the costumes that carry it: each one's cloth (its weave and
// hardware) and its detail on a built figure.
const TAILORED = {
  'casual-hoodie': { cloth: fleeceCloth, detail: detailFleece },
  'flight-crew': { cloth: flightJacketCloth, detail: detailFlightJacket },
};

/**
 * The shared paints of a costume's cloth, in the figure's own namespace (castPaint), for a key
 * light on the picture's right when `fromRight`.
 */
function materials(paint, cloth, fromRight) {
  const { defs, id, gradient, halo } = paint;
  const light = 'var(--oc-cloth-light)';
  const shade = 'var(--oc-occlusion)';
  const glint = 'var(--mars-glint)';
  const fabric = 'var(--oc-cloth)';
  const edge = 'var(--oc-cloth-shade)';
  const across = { x1: 0, x2: 1, y1: 0, y2: 0 };
  // One light across the whole front, in the figure's frame, from the side the key light is on:
  // brightest on the plane that faces it, falling off over the far side, and both sides of the
  // body turning away at its edges.
  const [lit, far] = fromRight ? [106, 54] : [54, 106];
  const front = gradient('linearGradient', 'front', { gradientUnits: 'userSpaceOnUse', x1: lit, x2: far, y1: 0, y2: 0 }, [
    [0, shade, .14], [.1, light, .05], [.26, light, .13], [.44, light, .03], [.56, shade, .04],
    [.74, shade, .16], [.9, shade, .32], [1, shade, .4],
  ]);
  const shadow = halo('shade', shade);
  const shine = halo('light', glint);
  const band = gradient('linearGradient', 'rib', across, [
    [0, shade], [.1, edge], [.31, fabric], [.55, edge], [.9, shade], [1, edge],
  ]);
  const metal = gradient('linearGradient', 'metal', { x2: .83, y2: .36 }, cloth.metal);
  // Rib knit: close ribs along a cuff or hem, each a soft ridge and furrow.
  const rib = svg('pattern', { id: id('rib-knit'), patternUnits: 'userSpaceOnUse', width: .72, height: 4 }, defs);
  svg('rect', { width: .72, height: 4, fill: gradient('linearGradient', 'rib-ridge', across,
    [[0, glint, .12], [.3, glint, .03], [.62, shade, .34], [1, glint, .12]]) }, rib);
  // A small tile keeps the weave independent of the number of painted pixels.
  const { size, transform, draw } = cloth.weave;
  const weave = svg('pattern', { id: id('weave'), patternUnits: 'userSpaceOnUse', width: size, height: size, patternTransform: transform }, defs);
  draw(weave, { glint, shade });
  // Only instance-specific paint references need to cross into the stylesheet.
  return { ...paint, front, shadow, shine, band, metal, weave: 'url(#' + weave.id + ')', rib: 'url(#' + rib.id + ')', shade, glint };
}

// A character's own colours: the cloth of a shared costume and the skin of the hands.
// Each is a custom property the cast's stylesheet reads, with the costume's colours as defaults.
const clothProperties = { cloth: '--oc-cloth', light: '--oc-cloth-light', shade: '--oc-cloth-shade', occlusion: '--oc-occlusion', glint: '--mars-glint' };
const handProperties = { tone: '--oc-hand-tone', pad: '--oc-hand-pad', light: '--oc-hand-light', rim: '--oc-hand-rim', shade: '--oc-hand-shade',
  mid: '--oc-hand-mid', flush: '--oc-hand-flush', palm: '--oc-hand-palm', lines: '--oc-hand-lines', veins: '--oc-hand-veins' };

function tint(figure, properties, colours) {
  for (const [name, value] of Object.entries(colours ?? {})) {
    if (properties[name]) figure.style.setProperty(properties[name], value);
  }
}

/** Skin colours for the hands: a sheet's own, or those read from the painted face (portrait-skin.mjs). */
export function tintHands(figure, colours) {
  tint(figure, handProperties, colours);
}

export function detailWardrobe(figure, actor) {
  tintHands(figure, actor.hands);
  const rim = actor.lighting?.rim;
  if (rim) figure.style.setProperty('--oc-scene-light', rim.color);
  if (!figure.classList.contains('oc-art--close-up') || !figure.classList.contains('oc-art--hero')) return;
  const paint = castPaint(figure);
  detailHands(figure, paint);
  const tailored = TAILORED[actor.costume];
  if (!tailored) return;
  const fromRight = rim?.offset > 0;
  const cloth = materials(paint, tailored.cloth, fromRight);
  figure.style.setProperty('--mars-band', cloth.band);
  figure.style.setProperty('--mars-metal', cloth.metal);
  // The body's own cloth, its light already turned to the scene's, for the parts sewn onto it.
  figure.style.setProperty('--oc-garment', figure.querySelector('.oc-top').getAttribute('fill'));
  figure.dataset.interviewCostume = actor.costume;
  tint(figure, clothProperties, actor.palette);
  if (actor.palette?.body) {
    figure.dataset.castBody = '';
    actor.palette.body.forEach((colour, i) => figure.style.setProperty('--cast-body-' + i, colour));
  }
  tailored.detail(figure, cloth, fromRight);
}

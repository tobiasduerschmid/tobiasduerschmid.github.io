// Skin folds where the muscles under it bunch: between the brows in a frown, across the
// forehead when the brows lift, beside the mouth in a smile and at the outer corners of
// smiling eyes. A painted face holds one expression. These creases come and go with the
// live features, so a raised brow belongs to the forehead above it.
//
// Coordinates are the wearable head's: the pupils on y = 185, the mouth 40 below.
const svg = (tag, attrs, parent) => window.SongKit.svg(tag, attrs, parent);
const clamp = n => Math.min(1, Math.max(0, n));
const point = (x, y) => x.toFixed(2) + ' ' + y.toFixed(2);

/** One family of creases: a fold reads as a soft valley of shade, with only a hint of a line at its bottom. */
function creases(parent, d, width = .5) {
  const group = svg('g', { opacity: 0, fill: 'none', 'stroke-linecap': 'round' }, parent);
  for (const [spread, opacity] of [[4.2, .16], [2.4, .22], [1.1, .3], [.55, .3]]) {
    svg('path', { d, stroke: '#35160c', 'stroke-width': width * spread, opacity }, group);
  }
  return group;
}

/**
 * Draw the creases on the face's own skin layer, under the brows, eyes and lips.
 * Returns the function that shows them for a mood. `map.lines` is how readily this
 * skin creases: about 1 for an adult, more with age.
 */
export function fitLines({ skin, map, scale }) {
  const eye = i => 400 + (map.pupils[i] - map.x) * scale;
  const span = eye(1) - eye(0);
  const brow = (map.brows[0][2] + map.brows[1][2]) / 2;
  const [mouthX, mouthY, halfWidth] = [400 + (map.lips[0] - map.x) * scale, 185 + (map.lips[1] - map.eyes) * scale, map.lips[2] * scale];
  const layer = svg('g', { 'data-portrait-lines': '' }, skin);

  // The two short furrows a frown draws between the brows.
  const knit = creases(layer, [-1, 1].map(side =>
    `M${point(400 + side * 1.7, brow - 3.4)}Q${point(400 + side * 2.7, brow - .6)} ${point(400 + side * 2.1, brow + 2.3)}`).join(''));
  // Sorrow and worry pull the inner ends of the brows up and together: a short fold
  // leans in from each toward the middle of the forehead.
  const ache = creases(layer, [-1, 1].map(side =>
    `M${point(400 + side * 4.6, brow - .4)}Q${point(400 + side * 3.2, brow - 3.4)} ${point(400 + side * 1.1, brow - 5.2)}`).join(''), .44);
  // Lifting the whole brow folds it from temple to temple.
  const lift = creases(layer, [6.4, 10.4, 14.2].map((up, i) =>
    `M${point(eye(0) - 7 + 2 * i, brow - up + 1.2)}Q${point(400, brow - up - 1.9)} ${point(eye(1) + 7 - 2 * i, brow - up + 1.2)}`).join(''), .46);
  // A smile's cheeks push a fold from each wing of the nose around the corner of the mouth.
  const cheek = creases(layer, [-1, 1].map(side =>
    `M${point(400 + side * .29 * span, 205.5)}Q${point(400 + side * .5 * span, 213)} ${point(mouthX + side * (halfWidth + 2.6), mouthY - .6)}`).join(''), .56);
  // And crinkle the outer corners of the eyes.
  const crinkle = creases(layer, [0, 1].map(i => {
    const side = i ? 1 : -1;
    const x = eye(i) + side * .33 * span;
    return `M${point(x, 184.6)}l${point(side * 3.1, -1.5)}M${point(x + side * .3, 186)}l${point(side * 3.4, .4)}M${point(x, 187.3)}l${point(side * 2.7, 1.9)}`;
  }).join(''), .4);

  const readiness = map.lines;
  let shown;
  return mood => {
    const { brow: raised, misery, frown, wide, happy, smile, squeeze = 0 } = mood;
    const joy = clamp(smile / 1.65);
    const amounts = [
      [knit, 1.25 * frown + .2 * misery - .08],
      [ache, 1.05 * misery - .22 * frown - .12],
      [lift, .85 * Math.max(0, raised) + .25 * wide - .26],
      [cheek, .9 * joy + .3 * Math.max(0, -smile) - .2],
      [crinkle, 1.6 * (happy - .55) + .6 * squeeze],
    ].map(([group, amount]) => [group, +(.5 * readiness * clamp(amount)).toFixed(3)]);
    const state = amounts.map(([, amount]) => amount).join() + '|' + raised.toFixed(2);
    if (state === shown) return;
    shown = state;
    for (const [group, amount] of amounts) group.setAttribute('opacity', amount);
    // The forehead's folds ride up with the brows.
    lift.setAttribute('transform', 'translate(0 ' + (-1.4 * Math.max(0, raised)).toFixed(2) + ')');
  };
}
